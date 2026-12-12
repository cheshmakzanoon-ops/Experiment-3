import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { outerRangeGeometry } from '../src/rendering/open-world/outer-range.ts';
import { WaysidePlan } from '../src/rendering/open-world/wayside-plan.ts';
import { WAYSIDES, Waysides } from '../src/rendering/open-world/waysides.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { studioUniforms } from '../src/rendering/studio/studio-frame.ts';
import { fieldAt } from '../src/simulation/open-world/farm-fields.ts';
import { regionStructures, StructureGrid } from '../src/simulation/open-world/placement.ts';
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
const structures = regionStructures(world);
const tiles = new Map<string, TileMeshData>();
const ground = {
  active: true,
  exactSurface(x: number, z: number) {
    if (!this.active) return null;
    const x0 = Math.floor(x / TILE_SIZE) * TILE_SIZE,
      z0 = Math.floor(z / TILE_SIZE) * TILE_SIZE;
    const key = x0 + ',' + z0;
    let tile = tiles.get(key);
    if (!tile) {
      const { heights } = world.carver.build(x0, z0, TILE_STEP, TILE_RES);
      tile = { heights } as TileMeshData;
      tiles.set(key, tile);
    }
    return tile;
  },
  exactHeight(x: number, z: number) {
    const tile = this.exactSurface(x, z);
    if (!tile) return null;
    const fx = (x - Math.floor(x / TILE_SIZE) * TILE_SIZE) / TILE_STEP;
    const fz = (z - Math.floor(z / TILE_SIZE) * TILE_SIZE) / TILE_STEP;
    return gridHeight(tile.heights, TILE_RES + 1, fx, fz, TILE_STEP);
  },
};

describe('Solvane landscape', () => {
  it('keeps the outer watershed beyond the playable boundary and opens onto the southern sea', () => {
    const geometry = outerRangeGeometry(world.region);
    try {
      expect(geometry.index!.count / 3).toBeLessThan(33000);
      const p = geometry.getAttribute('position'),
        normal = geometry.getAttribute('normal');
      let clearance = Infinity,
        seaHeight = -Infinity,
        minimumUp = Infinity;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i);
        clearance = Math.min(clearance, Math.max(Math.abs(x), Math.abs(z)));
        if (z < -3200) seaHeight = Math.max(seaHeight, p.getY(i));
        minimumUp = Math.min(minimumUp, normal.getY(i));
      }
      expect(clearance).toBeGreaterThan(world.region.half + 200);
      expect(seaHeight).toBeLessThan(world.region.seaLevel);
      expect(geometry.boundingBox!.max.y).toBeGreaterThan(1200);
      expect(minimumUp).toBeGreaterThan(0);
    } finally {
      geometry.dispose();
    }
  });

  it('grounds talus, wildflowers and hedges on the visible triangles clear of roads, crops and buildings', () => {
    const plan = new WaysidePlan(world, structures, ground);
    const grid = new StructureGrid(structures),
      query = roadCandidates();
    const counts = { herbs: 0, broom: 0, scree: 0 };
    let blocked = 0,
      error = 0;
    for (const [x, y, z] of [
      [-2599, 36, -2025],
      [504, 34, -845],
      [-2230, 410, 2447],
      [-2357, 62, -1359],
    ]) {
      for (const patch of plan.nearby(x, y, z, 91)) {
        plan.populate(patch);
        for (const root of patch.roots) {
          counts[root.kind]++;
          error = Math.max(error, Math.abs(root.y - ground.exactHeight(root.x, root.z)!));
          if (
            grid.blocks(root.x, root.z, 0.6) ||
            world.network.covering(root.x, root.z, NaN, 0.45, query) ||
            fieldAt(root.x, root.z) ||
            root.height <= 0 ||
            root.width <= 0
          )
            blocked++;
        }
      }
    }
    expect(error).toBeLessThan(1e-5);
    expect(blocked).toBe(0);
    expect(counts.herbs).toBeGreaterThan(240);
    expect(counts.broom).toBeGreaterThan(35);
    expect(counts.scree).toBeGreaterThan(5);
  });

  it('caps per-frame and resident work, reuses held frames and drops roots on terrain demotion', () => {
    const layer = new Waysides(world, structures, ground);
    const meshes = layer.root.children as T.InstancedMesh<
      T.BufferGeometry,
      T.MeshStandardMaterial
    >[];
    const [flowers, shrubs, stones] = meshes;
    const eye = new T.Vector3(-2230, 410, 2447);
    try {
      layer.update(eye, 'low', 1);
      expect(layer.root.visible).toBe(false);
      layer.update(eye, 'high', 1);
      expect(flowers.count).toBeLessThanOrEqual(WAYSIDES.patchesPerFrame * 20 * 2 * 3);
      for (let i = 0; i < 15; i++) layer.update(eye, 'high', 1);
      expect(flowers.count).toBeGreaterThan(0);
      expect(flowers.count).toBeLessThanOrEqual(WAYSIDES.capacity.herbs);
      expect(shrubs.count).toBeLessThanOrEqual(WAYSIDES.capacity.broom);
      expect(stones.count).toBeLessThanOrEqual(WAYSIDES.capacity.scree);
      const versions = meshes.map((m) => m.instanceMatrix.version);
      layer.update(eye, 'high', 1);
      expect(meshes.map((m) => m.instanceMatrix.version)).toEqual(versions);
      const shader = {
        uniforms: {},
        vertexShader: T.ShaderLib.standard.vertexShader,
        fragmentShader: T.ShaderLib.standard.fragmentShader,
      } as StudioShader;
      flowers.material.onBeforeCompile(shader, {} as T.WebGLRenderer);
      expect(shader.uniforms.studioWind).toBe(studioUniforms.studioWind);
      expect(shader.uniforms.studioCarPose).toBe(studioUniforms.studioCarPose);
      layer.update(eye, 'high', 0);
      expect(flowers.count + shrubs.count).toBe(0);
      ground.active = false;
      layer.update(eye, 'high', 1);
      expect(meshes.every((m) => m.count === 0 && !m.visible)).toBe(true);
    } finally {
      ground.active = true;
      layer.dispose();
    }
    expect(layer.root.children).toHaveLength(0);
  });
});
