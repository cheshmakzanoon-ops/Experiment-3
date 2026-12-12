import * as T from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { MxEarthWindrows } from '../src/rendering/offroad/mx-earth-windrows.ts';
import { setMxQuality } from '../src/rendering/offroad/mx-quality.ts';
import { TerrainView } from '../src/rendering/offroad/terrain-view.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import type { TrackTerrainSurface } from '../src/simulation/offroad/course-terrain.ts';
import { rigTrack } from '../src/simulation/offroad/jump-rig.ts';
import { Track, trackPoint } from '../src/simulation/track.ts';

describe('MX shoulder earth', () => {
  afterEach(() => setMxQuality('high'));
  it.each(['valley-ridge-mx', 'arena-nord-sx'] as const)(
    'keeps %s crests off both lanes, follows live and replayed triangles, then releases every strip',
    id => {
      const track = rigTrack(id);
      const { course, terrain } = Track.offroadOf(track) as TrackTerrainSurface;
      const hash = terrain.hash();
      const soil = new TerrainView(track);
      const banks = new MxEarthWindrows(track);
      const p = trackPoint();
      const meshes = banks.root.children as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>[];
      const count = meshes.length;
      let releases = 0;
      try {
        expect(banks.root.visible).toBe(false);
        banks.conform(soil);
        expect(banks.root.visible).toBe(true);
        expect(count).toBeLessThanOrEqual(Math.ceil(track.length / 144));
        expect(new Set(meshes.map(mesh => mesh.material)).size).toBe(1);
        const source = T.ShaderLib.physical;
        const shader = {
          vertexShader: source.vertexShader, fragmentShader: source.fragmentShader,
          uniforms: T.UniformsUtils.clone(source.uniforms),
        } as StudioShader;
        meshes[0].material.onBeforeCompile(shader, {} as T.WebGLRenderer);
        expect(shader.vertexShader).toContain('vMxLooseLift = mxLooseLift;');
        expect(shader.fragmentShader).toContain('vec4 mxCrustFacet');
        expect(shader.fragmentShader).toContain('varying vec3 vApexWorld;');
        expect(meshes[0].material.flatShading).toBe(false);
        let clearance = Infinity, highest = 0, deepest = 0, tris = 0, positive = 0, total = 0;
        for (const mesh of meshes) {
          const g = mesh.geometry, pos = g.getAttribute('position'), n = g.getAttribute('normal');
          const lift = g.getAttribute('mxLooseLift');
          expect(lift.count).toBe(pos.count);
          expect(lift.array.every(v => v >= -.047 && v < .23)).toBe(true);
          g.addEventListener('dispose', () => releases++);
          tris += g.index!.count / 3;
          for (let i = 0; i < pos.count; i += 7) {
            const x = pos.getX(i), z = pos.getZ(i);
            const lateral = track.nearest(x, z, p);
            const above = pos.getY(i) - soil.heightAt(p.s, lateral);
            if (above > 0.01) {
              clearance = Math.min(clearance, Math.abs(lateral) - course.legalWidth(p.width, p.s, lateral));
              if (n.getY(i) > 0) positive++;
              total++;
            }
            highest = Math.max(highest, above);
            deepest = Math.min(deepest, above);
          }
        }
        expect(tris).toBeLessThan(50000);
        expect(tris).toBeGreaterThan(8000);
        expect(clearance).toBeGreaterThan(0.04);
        expect(positive / total).toBeGreaterThan(0.97);
        expect(highest).toBeLessThan(0.23);
        expect(highest).toBeGreaterThan(0.09);
        expect(deepest).toBeLessThan(-0.03);
        const mesh = meshes[0], g = mesh.geometry;
        const pos = g.getAttribute('position') as T.BufferAttribute;
        const target = 12;
        const lateral = track.nearest(pos.getX(target), pos.getZ(target), p);
        const cell = soil.heightCellAt(p.s, lateral);
        const patch = [cell, cell + 1, cell + terrain.renderColumns, cell + terrain.renderColumns + 1];
        const before = pos.array.slice();
        const version = pos.version;
        banks.conform(soil);
        expect(pos.version).toBe(version);
        setMxQuality('low');
        expect(banks.root.visible).toBe(false);
        soil.record({ reset: true, wetness: 0.63,
          blocks: new Float32Array(patch.flatMap(c => [c, 0.062, 0.5])) }, 3, true);
        banks.conform(soil);
        const live = pos.array.slice();
        setMxQuality('medium');
        expect(banks.root.visible).toBe(true);
        expect(mesh.material).not.toHaveProperty('defines.MX_HIGH_DETAIL');
        expect(mesh.material.userData.soil.apexSoilWetness.value).toBe(0.63);
        expect(before[target * 3 + 1] - pos.getY(target)).toBeCloseTo(0.062, 3);
        soil.showAt(0);
        banks.conform(soil);
        expect(pos.array).toEqual(before);
        soil.showLive();
        banks.conform(soil);
        expect(pos.array).toEqual(live);
        expect(terrain.hash()).toBe(hash);
      } finally {
        banks.dispose();
        banks.dispose();
        soil.dispose();
      }
      expect(releases).toBe(count);
      expect(banks.root.children).toHaveLength(0);
    },
  );
});
