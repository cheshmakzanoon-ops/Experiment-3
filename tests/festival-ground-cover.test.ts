import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GUIDE_POSTS, GuidePosts, guidePostPlan } from '../src/rendering/open-world/guide-posts.ts';
import { MEADOW_FLOOR, MeadowFloor } from '../src/rendering/open-world/meadow-floor.ts';
import { studioUniforms } from '../src/rendering/studio/studio-frame.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { fieldAt, FARM_FIELDS } from '../src/simulation/open-world/farm-fields.ts';
import { carvedGroundHeight } from '../src/simulation/open-world/ground-height.ts';
import { insideFootprint, type Structure } from '../src/simulation/open-world/placement.ts';
import { roadCandidates } from '../src/simulation/open-world/road-network.ts';
import {
  gridHeight,
  TILE_RES,
  TILE_SIZE,
  TILE_STEP,
} from '../src/simulation/open-world/terrain-tiles.ts';
import { openWorld } from '../src/simulation/open-world/world.ts';
import type { TileMeshData } from '../src/workers/open-world-protocol.ts';

const world = openWorld();
const plan = guidePostPlan(world, []);

function shaderFor(material: T.Material) {
  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.standard.vertexShader,
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  } as StudioShader;
  material.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}

function tile(): TileMeshData {
  const n = (TILE_RES + 1) ** 2;
  const heights = Float32Array.from({ length: n }, (_, i) => 25 + Math.sin(i * 1.7) * 0.36);
  return {
    type: 'tile',
    id: 1,
    heights,
    normals: new Float32Array(n * 3),
    shade: new Float32Array(n * 4),
    splat: new Float32Array(n * 4),
    trees: new Float32Array(),
    minY: 24,
    maxY: 26,
    ms: 0,
  };
}

describe('Festival meadow undergrowth', () => {
  it('follows exact a-d triangles, excluding buildings, crop parcels and every road layer', () => {
    const surface = tile();
    const house: Structure = {
      kind: 'house',
      x: 2,
      z: -3,
      hx: 4,
      hz: 5,
      heading: 0.7,
      base: 25,
      height: 6,
      style: 1,
      floors: 2,
    };
    const floor = new MeadowFloor(world, [house], { exactSurface: () => surface });
    const g = floor.mesh.geometry;
    const roots = g.getAttribute('meadowRoot') as T.InterleavedBufferAttribute;
    const query = roadCandidates();
    const farm = FARM_FIELDS[0];
    const eyes = [
      new T.Vector3(0, 26, 0),
      new T.Vector3(farm.x + 28, 26, farm.z),
      new T.Vector3().setFromMatrixPosition(plan[0]),
    ];
    const frac = (x: number) => (x - TILE_SIZE * Math.floor(x / TILE_SIZE)) / TILE_STEP;
    try {
      expect(g.index!.count / 3).toBeLessThanOrEqual(20);
      expect(roots.count).toBe(MEADOW_FLOOR.capacity);
      for (const eye of eyes) {
        floor.update(eye, 'high', 1);
        expect(g.instanceCount).toBeLessThanOrEqual(MEADOW_FLOOR.cellsPerFrame * 16 * 16);
        for (let i = 0; i < 15; i++) floor.update(eye, 'high', 1);
        expect(g.instanceCount).toBeGreaterThan(220);
        expect(g.instanceCount).toBeLessThanOrEqual(MEADOW_FLOOR.capacity);
        for (let i = 0; i < g.instanceCount; i += 7) {
          const x = roots.getX(i),
            z = roots.getZ(i);
          const y = gridHeight(surface.heights, TILE_RES + 1, frac(x), frac(z), TILE_STEP);
          expect(roots.getY(i) + MEADOW_FLOOR.sink).toBeCloseTo(y, 4);
          expect(Math.hypot(eye.x - x, eye.z - z)).toBeLessThan(45);
          expect(insideFootprint(house, x, z, 0.54)).toBe(false);
          expect(fieldAt(x, z)).toBeNull();
          expect(world.network.covering(x, z, NaN, 0.84, query)).toBe(0);
        }
        const version = roots.data.version;
        floor.update(eye, 'high', 1);
        expect(roots.data.version).toBe(version);
      }
    } finally {
      floor.dispose();
    }
  });

  it('drops ineligible cells immediately, reuses the held pose and makes no extra GPU allocations for quality changes', () => {
    const eye = new T.Vector3(0, 26, 0);
    const open = tile();
    let surface: TileMeshData | null = open;
    const floor = new MeadowFloor(world, [], { exactSurface: () => surface });
    const { geometry, material } = floor.mesh;
    const roots = geometry.getAttribute('meadowRoot') as T.InterleavedBufferAttribute;
    const shader = shaderFor(material);
    expect(shader.uniforms.studioWind).toBe(studioUniforms.studioWind);
    expect(shader.uniforms.studioCarPose).toBe(studioUniforms.studioCarPose);
    floor.update(eye, 'ultra', 1);
    const initial = roots.data.array.slice(0, geometry.instanceCount * 8);
    expect(initial.length).toBeGreaterThan(0);
    surface = null; // Morphing or unavailable.
    floor.update(eye, 'ultra', 1);
    expect(geometry.instanceCount).toBe(0);
    for (const exclusions of ['rock', 'town', 'snow', 'sand', 'airfield'] as const) {
      surface = tile();
      for (let i = 0; i < surface.shade.length; i += 4) {
        if (exclusions === 'town' || exclusions === 'airfield')
          surface.shade[i + 3] = exclusions === 'town' ? 1 : -1;
        else surface.splat[i + { rock: 0, snow: 3, sand: 2 }[exclusions]] = 1;
      }
      floor.update(eye, 'ultra', 1);
      expect(floor.mesh.visible).toBe(false);
    }
    surface = open;
    floor.update(eye, 'ultra', 1);
    expect(roots.data.array.slice(0, geometry.instanceCount * 8)).toEqual(initial);
    floor.update(eye, 'medium', 1);
    expect(geometry.instanceCount).toBe(0);
    floor.update(eye, 'high', 0);
    expect(floor.mesh.visible).toBe(false);
    const release = vi.spyOn(geometry, 'dispose');
    const releaseMaterial = vi.spyOn(material, 'dispose');
    floor.dispose();
    floor.dispose();
    expect(release).toHaveBeenCalledOnce();
    expect(releaseMaterial).toHaveBeenCalledOnce();
  });
});

describe('Solvane flexible roadside markers', () => {
  it('plants lightweight assemblies on the unoccupied outer verge at actual carved heights', () => {
    const roads = roadCandidates();
    expect(plan.length).toBeGreaterThan(500);
    const post = new T.Vector3();
    for (let i = 0; i < plan.length; i += 19) {
      const { x, y, z } = post.setFromMatrixPosition(plan[i]);
      expect(world.network.covering(x, z, NaN, 0.45, roads)).toBe(0);
      expect(y).toBeCloseTo(carvedGroundHeight(world.carver, x, z), 6);
      expect(y).toBeGreaterThan(world.region.seaLevel + 0.79);
      expect(plan[i].determinant()).toBeCloseTo(1, 6);
    }
  });

  it('renders both lenses from one bounded instance stream and binds car motion to the presented frame', () => {
    const posts = new GuidePosts(plan);
    const eye = new T.Vector3().setFromMatrixPosition(plan[0]);
    const mesh = posts.mesh;
    const shader = shaderFor(mesh.material);
    expect(shader.uniforms.studioCarPose).toBe(studioUniforms.studioCarPose);
    expect(shader.uniforms.studioCarCount).toBe(studioUniforms.studioCarCount);
    const prism = mesh.geometry.getAttribute('prism');
    const normals = mesh.geometry.getAttribute('normal');
    const n = new T.Vector3(),
      lens = new Set<number>();
    for (let i = 0; i < normals.count; i++) {
      n.fromBufferAttribute(normals, i);
      expect(n.length()).toBeCloseTo(1, 5);
      if (prism.getX(i)) lens.add(n.z);
    }
    expect(lens).toEqual(new Set([-1, 1]));
    expect(mesh.geometry.index!.count / 3).toBeLessThan(150);
    posts.update(eye, 'high', 0);
    expect(mesh.count).toBeGreaterThan(0);
    expect(mesh.count).toBeLessThanOrEqual(GUIDE_POSTS.capacity);
    const version = mesh.instanceMatrix.version;
    posts.update(eye, 'high', 1);
    expect(mesh.instanceMatrix.version).toBe(version);
    expect(shader.uniforms.postNight.value).toBe(1);
    posts.update(eye.set(0, 4000, 0), 'ultra', 1);
    expect(mesh.visible).toBe(false);
    const release = vi.spyOn(mesh, 'dispose');
    posts.dispose();
    posts.dispose();
    expect(release).toHaveBeenCalledOnce();
  });
});
