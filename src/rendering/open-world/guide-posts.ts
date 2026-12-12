import * as T from 'three';
import { carvedGroundHeight } from '../../simulation/open-world/ground-height.ts';
import { StructureGrid, type Structure } from '../../simulation/open-world/placement.ts';
import { ROAD_FLAG, roadCandidates } from '../../simulation/open-world/road-network.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { QualityPreset } from '../options.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import { useStudioUniforms } from '../studio/studio-frame.ts';

export const GUIDE_POSTS = Object.freeze({
  pitch: { highway: 40, country: 36, mountain: 22 },
  range: { low: 90, medium: 135, high: 190, ultra: 245 },
  offset: 0.73,
  height: 1.02,
  capacity: 96,
});

/** A flexible marker takes over from the rail-mounted reflectors where a
 * public road has no barrier. Keep the whole foot off every road layer. */
export function guidePostPlan(world: OpenWorld, structures: readonly Structure[]) {
  const net = world.network,
    p = trackPoint(),
    occupied = new StructureGrid(structures);
  const roads = roadCandidates(),
    posts: T.Matrix4[] = [];
  for (const edge of net.edges) {
    const kind = edge.roadClass;
    if (kind !== 'country' && kind !== 'highway' && kind !== 'mountain') continue;
    const pitch = GUIDE_POSTS.pitch[kind];
    let segment = edge.first;
    for (let station = 26; station < edge.length - 26; station += pitch) {
      net.at(edge.offset + station, p);
      while (segment < edge.last - 1 && net.s[segment + 1] <= p.s) segment++;
      const flags = net.flags[segment] | net.flags[segment + 1];
      if (flags & (ROAD_FLAG.BRIDGE | ROAD_FLAG.JUNCTION)) continue;
      for (const side of [-1, 1]) {
        if (flags & (side > 0 ? ROAD_FLAG.BARRIER_RIGHT : ROAD_FLAG.BARRIER_LEFT)) continue;
        const lateral = side * (edge.spec.halfWidth + edge.spec.shoulder + GUIDE_POSTS.offset);
        const x = p.x + lateral * p.nx,
          z = p.z + lateral * p.nz;
        if (
          net.covering(x, z, NaN, 0.45, roads) ||
          occupied.blocks(x, z, 0.65) ||
          world.field.flatWeight('town', x, z) > 0.25 ||
          world.field.flatWeight('airfield', x, z) > 0.2
        )
          continue;
        const y = carvedGroundHeight(world.carver, x, z);
        const vergeY = net.surfaceHeight(
          p,
          side * edge.spec.halfWidth,
          edge.spec.halfWidth,
          edge.spec.crown,
        );
        if (y < world.region.seaLevel + 0.8 || Math.abs(y - vergeY) > 0.65) continue;
        // Turning the near-side assembly around gives the two travel
        // directions the same amber/off-white pairing.
        posts.push(
          new T.Matrix4().makeRotationY(Math.atan2(p.tx * side, p.tz * side)).setPosition(x, y, z),
        );
      }
    }
  }
  return posts;
}

/** Moulded, bevelled polymer extrusion with a sloping shoulder and separate
 * chamfered prism sockets. Each face keeps its real geometric normal. */
function guideGeometry() {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    lens: number[] = [];
  const a = new T.Vector3(),
    b = new T.Vector3();
  const face = (points: T.Vector3[], paint: number, prism = false) => {
    const start = position.length / 3;
    const n = a
      .subVectors(points[1], points[0])
      .cross(b.subVectors(points[2], points[0]))
      .normalize();
    const tint = new T.Color(paint);
    for (const p of points) {
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      const stain = 0.54 + 0.46 * T.MathUtils.smoothstep(p.y, -0.06, 0.42);
      color.push(tint.r * stain, tint.g * stain, tint.b * stain);
      lens.push(Number(prism));
    }
    for (let i = 1; i < points.length - 1; i++) index.push(start, start + i, start + i + 1);
  };
  const index: number[] = [];
  const profile = [
    [-1, -0.6],
    [-0.85, -1],
    [0.85, -1],
    [1, -0.6],
    [1, 0.6],
    [0.85, 1],
    [-0.85, 1],
    [-1, 0.6],
  ];
  const section = (height: number, width: number, depth: number, tilt: number) =>
    profile.map(([x, z]) => new T.Vector3(x * width, height + tilt * x, z * depth));
  let lower = section(-0.16, 0.069, 0.033, 0);
  for (const [height, width, depth, tilt, paint] of [
    [0.14, 0.069, 0.033, 0, 0x747773],
    [0.65, 0.064, 0.026, -0.024, 0xe2dfd0],
    [0.935, 0.064, 0.026, -0.024, 0x292c2e],
    [GUIDE_POSTS.height, 0.064, 0.026, -0.024, 0xe2dfd0],
    [GUIDE_POSTS.height + 0.008, 0.055, 0.019, -0.024, 0xd0cfc5],
  ]) {
    const upper = section(height, width, depth, tilt);
    for (let i = 0; i < profile.length; i++) {
      const j = (i + 1) % profile.length;
      face([lower[i], upper[i], upper[j], lower[j]], paint);
    }
    lower = upper;
  }
  face(lower.reverse(), 0xd0cfc5);
  for (const side of [-1, 1]) {
    const socket = (width: number, height: number, d: number) =>
      profile.map(([x, y]) => new T.Vector3(side * x * width, 0.79 + y * height, d * side));
    const lip = socket(0.046, 0.093, 0.025),
      pane = socket(0.035, 0.076, 0.037);
    for (let i = 0; i < profile.length; i++) {
      const j = (i + 1) % profile.length;
      face([lip[i], lip[j], pane[j], pane[i]], 0x646667);
    }
    face(pane, side > 0 ? 0xffae40 : 0xfff2d2, true);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setAttribute('prism', new T.Float32BufferAttribute(lens, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

const BLOCK = 96;
export class GuidePosts {
  private readonly material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  readonly mesh = new T.InstancedMesh(guideGeometry(), this.material, GUIDE_POSTS.capacity);
  private readonly cells = new Map<number, T.Matrix4[]>();
  private readonly night = { value: 0 };
  private readonly eye = new T.Vector3(1e6, 1e6, 1e6);
  private reach = 0;
  private disposed = false;

  constructor(plan: readonly T.Matrix4[]) {
    for (const post of plan) {
      const key =
        Math.floor(post.elements[12] / BLOCK) * 65536 + Math.floor(post.elements[14] / BLOCK);
      const cell = this.cells.get(key);
      if (cell) cell.push(post);
      else this.cells.set(key, [post]);
    }
    this.mesh.name = 'Solvane flexible edge markers';
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    chainShaderHook(this.material, 'festival-flex-posts-v1', (shader) => {
      useStudioUniforms(shader, ['studioCarCount', 'studioCarPose'], 'vertex');
      shader.uniforms.postNight = this.night;
      injectAfter(shader, 'common', 'attribute float prism;\nvarying vec2 postLens;', 'vertex');
      injectAfter(shader, 'common', 'uniform float postNight;\nvarying vec2 postLens;', 'fragment');
      // Fold the stem outward around its buried flexible foot under the
      // presented car. The direction is continuous across the centreline.
      injectAfter(
        shader,
        'beginnormal_vertex',
        `
mat3 postRotation = mat3(1.0);
vec3 marker = instanceMatrix[3].xyz;
postLens = vec2(prism, 0.0);
if (studioCarCount > 0) {
  vec3 local = studioCarPoseLocal(studioCarPose[0], marker);
  vec2 edge = max(abs(local.xz) - vec2(0.96, 2.15), vec2(0.0));
  float contact = (1.0 - smoothstep(0.0, 0.87, length(edge))) * (1.0 - smoothstep(0.5,1.4,abs(local.y)));
  if (contact > 0.0) {
    vec2 heading = vec2(sin(studioCarPose[0].z), cos(studioCarPose[0].z));
    vec2 tangent = heading * mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
    vec3 axis = vec3(tangent.y,0.0,-tangent.x);
    mat3 skew = mat3(0.0,axis.z,0.0, -axis.z,0.0,axis.x, 0.0,-axis.x,0.0);
    float angle = 1.54 * contact;
    postRotation += sin(angle) * skew + (1.0 - cos(angle)) * (skew * skew);
    objectNormal = postRotation * objectNormal;
  }
  // Return direct light towards the source, fading off-axis in free-camera views.
  vec3 source = studioCarPose[0].xwy - marker + vec3(0.0,0.72,0.0);
  vec3 eye = cameraPosition - marker;
  float alignment = dot(eye,source) / max(0.001,length(eye)*length(source));
  postLens.y = smoothstep(0.966,0.999,alignment) * smoothstep(0.0,5.0,local.z);
}`,
        'vertex',
      );
      injectAfter(shader, 'begin_vertex', 'transformed = postRotation * transformed;', 'vertex');
      injectAfter(
        shader,
        'roughnessmap_fragment',
        'roughnessFactor = mix(roughnessFactor, 0.24, postLens.x);',
        'fragment',
      );
      injectAfter(
        shader,
        'lights_fragment_end',
        `
reflectedLight.directDiffuse *= 1.0 + postLens.x * postLens.y * postNight * 32.0;`,
        'fragment',
      );
    });
  }

  update(eye: T.Vector3, quality: QualityPreset, night: number) {
    if (this.disposed) return;
    this.night.value = night;
    const reach = GUIDE_POSTS.range[quality];
    if (this.reach === reach && eye.distanceToSquared(this.eye) < 9) return;
    this.eye.copy(eye);
    this.reach = reach;
    let count = 0;
    for (let x = Math.floor((eye.x - reach) / BLOCK); x <= Math.floor((eye.x + reach) / BLOCK); x++)
      for (
        let z = Math.floor((eye.z - reach) / BLOCK);
        z <= Math.floor((eye.z + reach) / BLOCK);
        z++
      ) {
        const cell = this.cells.get(x * 65536 + z);
        if (!cell) continue;
        for (const post of cell) {
          const m = post.elements;
          if ((m[12] - eye.x) ** 2 + (m[13] - eye.y) ** 2 + (m[14] - eye.z) ** 2 > reach * reach)
            continue;
          if (count < GUIDE_POSTS.capacity) this.mesh.setMatrixAt(count++, post);
        }
      }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.cells.clear();
  }
}
