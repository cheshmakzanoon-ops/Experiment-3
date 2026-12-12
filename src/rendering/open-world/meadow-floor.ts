import * as T from 'three';
import { fieldAt } from '../../simulation/open-world/farm-fields.ts';
import { hash01, valueNoise } from '../../simulation/open-world/noise.ts';
import {
  insideFootprint,
  StructureGrid,
  type Structure,
} from '../../simulation/open-world/placement.ts';
import { roadCandidates } from '../../simulation/open-world/road-network.ts';
import {
  gridHeight,
  TILE_RES,
  TILE_SIZE,
  TILE_STEP,
} from '../../simulation/open-world/terrain-tiles.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import type { TileMeshData } from '../../workers/open-world-protocol.ts';
import { installCanopyNormals } from '../canopy-normals.ts';
import type { QualityPreset } from '../options.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import { useStudioUniforms } from '../studio/studio-frame.ts';
import type { TerrainStreamer } from './terrain.ts';

// Cells divide the 256 m physics tiles exactly. Even at a cell boundary the
// outside ring starts beyond the last visible blade, including the wind bend.
const CELL = 16;
const RADIUS = 2;
const STRIDE = 8;
const PER_CELL = CELL * CELL;
export const MEADOW_FLOOR = Object.freeze({
  range: { low: 0, medium: 0, high: 21, ultra: 26 },
  capacity: (2 * RADIUS + 1) ** 2 * PER_CELL,
  cellsPerFrame: 2,
  clearance: 0.85,
  sink: 0.025,
});
const offsets: { dx: number; dz: number }[] = [];
for (let dz = -RADIUS; dz <= RADIUS; dz++)
  for (let dx = -RADIUS; dx <= RADIUS; dx++) offsets.push({ dx, dz });
offsets.sort((a, b) => a.dx ** 2 + a.dz ** 2 - b.dx ** 2 - b.dz ** 2);

/** Fourteen narrow blades. The long blades have a joint and a tapered tip,
 * the short basal ones are single triangles. Upward normals represent the
 * whole tuft so views from below the tips never light alternate blades black. */
function tuft() {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    index: number[] = [];
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.399963,
      x = Math.cos(angle),
      z = Math.sin(angle),
      radius = 0.008 + 0.024 * hash01(i, 1, 819),
      bend = 0.055 + 0.18 * hash01(i, 2, 819),
      length = (i < 3 ? 0.65 : 0.32) + 0.35 * hash01(i, 3, 819),
      start = position.length / 3;
    const vertex = (t: number, width: number) => {
      const d = radius + bend * t * t;
      position.push(x * d - z * width, length * t, z * d + x * width);
      normal.push(x * 0.36, Math.sqrt(1 - 0.36 ** 2), z * 0.36);
      color.push(0.048 + 0.11 * t, 0.085 + 0.14 * t, 0.021 + 0.05 * t);
    };
    vertex(0, -0.014);
    vertex(0, 0.014);
    index.push(start, start + 1, start + 2);
    if (i < 3) {
      vertex(0.56, -0.009);
      vertex(0.56, 0.009);
      index.push(start + 2, start + 1, start + 3, start + 2, start + 3, start + 4);
    }
    vertex(1, 0);
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.instanceCount = 0;
  return geometry;
}

/** Wind follows the same world-space direction as the harbour pennants.
 * A planar bend about the rooted end shortens the vertical projection.
 * A vehicle on a bridge cannot press down grass in the valley below. */
export function installMeadowMotion(
  material: T.MeshStandardMaterial,
  range: T.IUniform<number>,
  groundCover: boolean,
) {
  installCanopyNormals(material);
  chainShaderHook(
    material,
    groundCover ? 'festival-meadow-floor-v1' : 'festival-seedheads-v3',
    (shader) => {
      shader.uniforms.meadowRange = range;
      useStudioUniforms(shader, ['studioWind', 'studioCarPose', 'studioCarCount'], 'vertex');
      injectAfter(
        shader,
        'common',
        `
uniform float meadowRange;
${groundCover ? 'attribute vec4 meadowRoot;\nattribute vec4 meadowForm;' : ''}
`,
        'vertex',
      );
      if (groundCover) {
        injectAfter(
          shader,
          'beginnormal_vertex',
          `
mat2 meadowRotation = mat2(meadowForm.xy, vec2(-meadowForm.y, meadowForm.x));
objectNormal.xz = meadowRotation * objectNormal.xz / max(length(meadowForm.xy), 0.001);`,
          'vertex',
        );
        injectAfter(
          shader,
          'color_vertex',
          `
vColor.rgb *= mix(vec3(0.82,0.95,0.96), vec3(1.59,1.21,1.32), meadowForm.z) * meadowForm.w;`,
          'vertex',
        );
      }
      injectAfter(
        shader,
        'begin_vertex',
        `
{
  ${
    groundCover
      ? `
  vec3 root = meadowRoot.xyz;
  float height = meadowRoot.w;
  transformed.xz = meadowRotation * position.xz;
  transformed.y *= height;`
      : `
  vec3 root = instanceMatrix[3].xyz;
  float height = instanceMatrix[1].y;`
  }
  float fade = 1.0 - smoothstep(meadowRange * 0.66, meadowRange, distance(cameraPosition, root));
  vec2 wind = studioWind.xy / max(1.0, length(studioWind.xy));
  float phase = dot(root.xz, wind * 0.41 + vec2(0.09, -0.15)) - studioWind.z * 2.2;
  float gust = (0.23 + 0.11 * sin(phase) + 0.04 * sin(2.43 * phase + root.x)) * studioWind.w;
  vec2 bend = wind * gust;
  float crush = 0.0;
  if (studioCarCount > 0) {
    vec3 car = studioCarPoseLocal(studioCarPose[0], root);
    vec2 outside = max(abs(car.xz) - vec2(0.76, 1.68), vec2(0.0));
    crush = (1.0 - smoothstep(0.0, 0.75, length(outside))) * (1.0 - smoothstep(0.45, 1.35, abs(car.y)));
    vec2 away = root.xz - studioCarPose[0].xy;
    bend = mix(bend, away / max(0.25, length(away)), crush * 0.85);
  }
  transformed.xz *= fade;
  bend *= position.y * position.y * height * fade;
  transformed.y *= fade * (1.0 - 0.85 * crush) * (1.0 - 0.5 * gust * gust * position.y);
  ${
    groundCover
      ? 'transformed += root + vec3(bend.x, 0.0, bend.y);'
      : `
  mat2 axes = mat2(instanceMatrix[0].xz, instanceMatrix[2].xz);
  transformed.xz += (bend * axes) / max(dot(axes[0], axes[0]), 0.0001);`
  }
}`,
        'vertex',
      );
      injectAfter(
        shader,
        'lights_fragment_end',
        `
#if NUM_DIR_LIGHTS > 0
{
  float through = max(0.0, dot(-geometryViewDir, directionalLights[0].direction));
  float scatter = through * through;
  reflectedLight.directDiffuse *= 1.0 + vec3(0.38,0.52,0.19) * scatter * scatter;
}
#endif`,
        'fragment',
      );
    },
  );
}

interface Patch {
  x: number;
  z: number;
  tile: TileMeshData;
  roots: Float32Array;
}

/** Short growth between the tall photographed patches and on open fields.
 * One compact instance stream for the entire camera neighbourhood. No
 * terrain re-evaluation, worker message, per-blade draw or ownership of maps. */
export class MeadowFloor {
  private readonly material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.91,
  });
  readonly mesh = new T.Mesh(tuft(), this.material);
  private readonly range = { value: 0 };
  private readonly grid: StructureGrid;
  private readonly nearby: number[] = [];
  private readonly candidates = roadCandidates();
  private readonly normal = { x: 0, y: 1, z: 0 };
  private readonly patches = new Map<number, Patch>();
  private readonly scratch = new Float32Array(PER_CELL * STRIDE);
  private readonly buffer = new T.InstancedInterleavedBuffer(
    new Float32Array(MEADOW_FLOOR.capacity * STRIDE),
    STRIDE,
  );
  private lastX = NaN;
  private lastZ = NaN;
  private density = 0;
  private disposed = false;

  constructor(
    private readonly world: OpenWorld,
    structures: readonly Structure[],
    private readonly ground: Pick<TerrainStreamer, 'exactSurface'>,
  ) {
    this.grid = new StructureGrid(structures);
    this.mesh.name = 'Solvane windblown ground cover';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false; // Only camera-local cells enter the stream.
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.buffer.setUsage(T.DynamicDrawUsage);
    this.mesh.geometry.setAttribute(
      'meadowRoot',
      new T.InterleavedBufferAttribute(this.buffer, 4, 0),
    );
    this.mesh.geometry.setAttribute(
      'meadowForm',
      new T.InterleavedBufferAttribute(this.buffer, 4, 4),
    );
    installMeadowMotion(this.material, this.range, true);
  }

  private plant(x0: number, z0: number, tile: TileMeshData) {
    const { heights, shade, splat } = tile,
      tx = Math.floor(x0 / TILE_SIZE) * TILE_SIZE,
      tz = Math.floor(z0 / TILE_SIZE) * TILE_SIZE;
    this.grid.queryBounds(x0 - 1, z0 - 1, x0 + CELL + 1, z0 + CELL + 1, this.nearby);
    let k = 0;
    for (let i = x0; i < x0 + CELL; i++)
      for (let j = z0; j < z0 + CELL; j++) {
        const x = i + hash01(i, j, 917),
          z = j + hash01(i, j, 918),
          fx = (x - tx) / TILE_STEP,
          fz = (z - tz) / TILE_STEP,
          a = 4 * (Math.floor(fx) + Math.floor(fz) * (TILE_RES + 1)),
          d = a + 4 * (TILE_RES + 2),
          u = fx % 1,
          v = fz % 1,
          b = a + 4 * (u >= v ? 1 : TILE_RES + 1),
          wa = 1 - Math.max(u, v),
          wb = Math.abs(u - v),
          wd = Math.min(u, v);
        // Same a-d diagonal for material masks and roots, including cut banks.
        const mask = (m: Float32Array, channel: number) =>
          m[a + channel] * wa + m[b + channel] * wb + m[d + channel] * wd;
        const town = Math.abs(mask(shade, 3));
        if (town > 0.35 || mask(splat, 0) + mask(splat, 2) + mask(splat, 3) > 0.2) continue;
        const patch = 0.5 + 0.5 * valueNoise(x * 0.21, z * 0.21, 7453);
        const cover = (0.28 + patch) * (1 - 0.75 * mask(splat, 1)) * (1 - 0.64 * mask(shade, 1));
        if (hash01(i, j, 919) > cover * this.density) continue;
        const y = gridHeight(heights, TILE_RES + 1, fx, fz, TILE_STEP, this.normal);
        if (
          this.normal.y < 0.89 ||
          y < this.world.region.seaLevel + 1.5 ||
          this.world.network.covering(x, z, NaN, MEADOW_FLOOR.clearance, this.candidates) ||
          (this.world.region.id === 'solvane' && fieldAt(x, z)) ||
          this.nearby.some((index) => insideFootprint(this.grid.items[index], x, z, 0.55))
        )
          continue;
        const yaw = hash01(i, j, 920) * Math.PI * 2,
          width = 0.64 + 0.47 * hash01(i, j, 921);
        this.scratch[k++] = x;
        this.scratch[k++] = y - MEADOW_FLOOR.sink;
        this.scratch[k++] = z;
        this.scratch[k++] = 0.1 + 0.22 * patch + 0.15 * hash01(i, j, 922);
        this.scratch[k++] = Math.cos(yaw) * width;
        this.scratch[k++] = Math.sin(yaw) * width;
        this.scratch[k++] = 0.5 + 0.5 * valueNoise(x * 0.045, z * 0.045, 1681);
        this.scratch[k++] = 0.82 + 0.33 * hash01(i, j, 923);
      }
    return this.scratch.slice(0, k);
  }

  update(eye: T.Vector3, quality: QualityPreset, density: number) {
    if (this.disposed) return;
    const amount = T.MathUtils.clamp(density, 0, 1);
    let changed = this.range.value !== MEADOW_FLOOR.range[quality];
    this.range.value = MEADOW_FLOOR.range[quality];
    const cx = Math.floor(eye.x / CELL),
      cz = Math.floor(eye.z / CELL);
    const travel = Math.max(Math.abs(cx - this.lastX), Math.abs(cz - this.lastZ));
    if (!this.range.value || !(amount > 0) || this.density !== amount || travel > RADIUS * 2) {
      this.patches.clear();
      this.density = amount;
      this.mesh.visible = false;
      this.mesh.geometry.instanceCount = 0;
      if (!this.range.value || !(amount > 0)) return;
    }
    this.lastX = cx;
    this.lastZ = cz;
    if (travel > 0) {
      for (const [key, { x, z }] of this.patches) {
        if (Math.abs(x - cx) > RADIUS || Math.abs(z - cz) > RADIUS) {
          this.patches.delete(key);
          changed = true;
        }
      }
    }
    let budget = MEADOW_FLOOR.cellsPerFrame;
    for (const { dx, dz } of offsets) {
      const x = cx + dx,
        z = cz + dz,
        key = x * 65536 + z;
      const tile = this.ground.exactSurface(x * CELL, z * CELL);
      if (this.patches.get(key)?.tile === tile) continue;
      if (this.patches.delete(key)) changed = true;
      if (!tile || budget <= 0) continue;
      this.patches.set(key, { x, z, tile, roots: this.plant(x * CELL, z * CELL, tile) });
      budget--;
      changed = true;
    }
    if (!changed) return;
    let count = 0;
    // Pack only roots reachable from some point in this camera cell. A
    // stationary camera and a held frame reuse the same GPU buffer.
    for (const { roots } of this.patches.values()) {
      for (let k = 0; k < roots.length; k += STRIDE) {
        const dx = Math.max(0, Math.abs(roots[k] - (cx + 0.5) * CELL) - CELL / 2);
        const dz = Math.max(0, Math.abs(roots[k + 2] - (cz + 0.5) * CELL) - CELL / 2);
        if (dx * dx + dz * dz >= this.range.value ** 2) continue;
        for (let j = 0; j < STRIDE; j++) this.buffer.array[count++] = roots[k + j];
      }
    }
    this.mesh.geometry.instanceCount = count / STRIDE;
    this.mesh.visible = count > 0;
    this.buffer.clearUpdateRanges();
    if (count) this.buffer.addUpdateRange(0, count);
    this.buffer.needsUpdate = true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.patches.clear();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
