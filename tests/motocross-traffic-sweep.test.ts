import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { mod } from '../src/core/math.ts';
import { mxCourseWearSample, sampleMxCourseWear } from '../src/rendering/offroad/mx-course-wear.ts';
import { MxTrafficSweep } from '../src/rendering/offroad/mx-traffic-sweep.ts';
import { TerrainView } from '../src/rendering/offroad/terrain-view.ts';
import type { TrackTerrainSurface } from '../src/simulation/offroad/course-terrain.ts';
import { rigTrack } from '../src/simulation/offroad/jump-rig.ts';
import { Track, trackPoint } from '../src/simulation/track.ts';

describe.each(['valley-ridge-mx', 'arena-nord-sx'] as const)('%s prepared wheel passages', id => {
  it('fans out on the flat, follows both surveyed lines and stays monotone across the lane', () => {
    const track = rigTrack(id),
      course = (Track.offroadOf(track) as TrackTerrainSurface).course,
      p = trackPoint(),
      wear = mxCourseWearSample(),
      sweep = new MxTrafficSweep();
    function row(station: number) {
      track.at(station, p);
      sampleMxCourseWear(course, station, p.curvature, wear);
      sweep.prepare(course, station, p.curvature);
    }
    for (const bank of course.spec.berms) {
      const apex = mod(bank.from + 0.5 * mod(bank.to - bank.from, track.length), track.length);
      row(apex);
      const centre = bank.side! * bank.lines!.reduce((sum, line) => sum + line.apex, 0) / bank.lines!.length;
      expect(Math.abs(sweep.at(centre) - centre)).toBeLessThanOrEqual(0.201);
    }
    const sides = [-4, 0, 4],
      last = [0, 0, 0];
    let minScale = Infinity, maxScale = 0, rate = 0, minimum = Infinity, maximum = -Infinity;
    for (let i = 0; i <= Math.ceil(track.length * 4); i++) {
      row(0.25 * i);
      if (wear.berm === 0 && wear.launch === 0) {
        minimum = Math.min(minimum, sweep.at(0));
        maximum = Math.max(maximum, sweep.at(0));
      }
      for (let j = 0; j < sides.length; j++) {
        const x = sweep.at(sides[j]);
        if (i) rate = Math.max(rate, Math.abs(x - last[j]) / 0.25);
        last[j] = x;
      }
      for (let x = -p.width; x < p.width; x += 0.5) {
        const scale = 1 - 2 * (sweep.at(x + 0.5) - sweep.at(x));
        minScale = Math.min(minScale, scale);
        maxScale = Math.max(maxScale, scale);
      }
    }
    expect(maximum - minimum).toBeGreaterThan(1.4);
    expect(minScale).toBeGreaterThan(0.5);
    expect(maxScale).toBeLessThan(1.5);
    expect(rate).toBeLessThan(0.78);
  });

  it('shares an immutable lateral offset at the course closure and every chunk boundary', () => {
    const track = rigTrack(id),
      terrain = (Track.offroadOf(track) as TrackTerrainSurface).terrain,
      row = terrain.renderColumns + 1,
      view = new TerrainView(track),
      meshes = view.group.children as Mesh[];
    try {
      const fields = meshes.map(m => m.geometry.getAttribute('mxSoilTopo'));
      for (let i = 0; i < fields.length; i++) {
        const field = fields[i], next = fields[(i + 1) % fields.length];
        expect(field.itemSize).toBe(id === 'valley-ridge-mx' ? 4 : 2);
        for (let j = 0; j < row; j++) {
          expect(field.getY(field.count - row + j)).toBe(next.getY(j));
        }
      }
      const original = fields[0].array.slice();
      view.record({ reset: true, wetness: 0.38, blocks: new Float32Array([3, 0.04, 0.61]) }, 7, true);
      view.showAt(0);
      view.showLive();
      expect(fields[0].array).toEqual(original);
    } finally {
      view.dispose();
    }
  });
});
