import * as T from 'three';
import { expect, it } from 'vitest';
import { Stadium } from '../src/rendering/offroad/stadium.ts';
import { MxArenaHaze } from '../src/rendering/offroad/mx-arena-haze.ts';
import { mxSupporterRail } from '../src/rendering/offroad/mx-supporter-rail.ts';
import { MxCrowdPass } from '../src/rendering/offroad/mx-crowd-pass.ts';
import { STADIUM, stadiumFloor } from '../src/rendering/offroad/stadium-dimensions.ts';
import { rigTrack } from '../src/simulation/offroad/jump-rig.ts';
import { H, HEADER } from '../src/simulation/protocol.ts';
import { PHASE } from '../src/simulation/race.ts';

it('pins the cloth to actual balcony rails and keeps every moving hem outside the arena floor', () => {
  const floor = new T.Box3(new T.Vector3(-84, -1, -62), new T.Vector3(96, 3, 68));
  const pass = new MxCrowdPass(86);
  const mesh = mxSupporterRail(floor, pass, { value: new T.Vector2() });
  const position = mesh.geometry.getAttribute('position');
  const fold = mesh.geometry.getAttribute('mxRailFold');
  const uv = mesh.geometry.getAttribute('uv');
  let pins = 0, moving = 0, invalid = 0;
  const tiers = [9, STADIUM.tiers - 1];
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position, i);
    const normal = new T.Vector3(fold.getX(i), 0, fold.getY(i));
    const edge = Math.max(floor.min.x - p.x, p.x - floor.max.x, floor.min.z - p.z, p.z - floor.max.z);
    const valid = Math.abs(normal.lengthSq() - 1) < 1e-6 && edge > 8.8
      && uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1;
    if (!valid) invalid++;
    if (fold.getZ(i) > 0) moving++;
    else if (tiers.some(tier => {
      const upper = tier >= 10;
      const out = (tier + .5) * STADIUM.depth + (upper ? STADIUM.concourse : 0) - .56;
      const y = floor.min.y + (tier + 1) * STADIUM.rise + (upper ? 1.6 : 0) + 1.03;
      return Math.abs(edge - out) < .03 && Math.abs(y - p.y) < .05;
    })) pins++;
  }
  expect(moving).toBeGreaterThan(pins);
  expect(pins).toBeGreaterThan(100);
  expect(invalid).toBe(0);
  mesh.material.map!.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
});

it('aims optical scatter with the light and evaluates the air current at the presented replay time', () => {
  const haze = new MxArenaHaze();
  const origin = new T.Vector3(2, 29, 5), target = new T.Vector3(-3, 1, 1);
  const axis = target.clone().sub(origin).normalize();
  const lens = haze.diffuser(origin, target), shaft = haze.beam(origin, target);
  const material = haze.material();
  const directions = lens.getAttribute('mxBeam');
  expect(directions.count).toBe(4);
  expect(directions.getW(0)).toBe(-1);
  expect(shaft.getAttribute('mxBeam').getW(0)).toBe(0);
  expect(new T.Vector3().fromBufferAttribute(directions, 0).dot(axis)).toBeCloseTo(1, 6);
  const frame = new Float32Array(HEADER);
  for (const t of [11.25, 11.25, 27.5, 0, 11.25]) {
    frame[H.TIME] = t;
    haze.update(frame);
    expect(material.uniforms.beamClock.value).toBe(t);
  }
  lens.dispose();
  shaft.dispose();
  material.dispose();
});

it('all six screens share the official lap and clock with four unobstructed faces above the course', () => {
  const track = rigTrack('arena-nord-sx');
  const floor = stadiumFloor(track);
  const centre = floor.getCenter(new T.Vector3());
  const arena = new Stadium(track);
  try {
    const { geometry } = arena.timing.mesh;
    const glyphs = 14 * 4;
    const vertices = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    expect(vertices.count).toBe(6 * glyphs);
    const sameClock = () => {
      const face = glyphs * 2;
      for (let i = 1; i < 6; i++) {
        expect(uv.array.slice(i * face, (i + 1) * face)).toEqual(uv.array.slice(0, face));
      }
    };
    sameClock();
    const opening = uv.array.slice();
    const frame = new Float32Array(HEADER);
    frame[H.PHASE] = PHASE.RACING;
    frame[H.RACE_TIME] = 187;
    frame[H.LAP_LEADER] = 11;
    arena.timing.update(frame);
    sameClock();
    expect(uv.array).not.toEqual(opening);
    const housings = arena.root.getObjectByName('Merged arena lamp housings') as T.Mesh;
    const point = (i: number) => new T.Vector3().fromBufferAttribute(vertices, i);
    for (let i = 2; i < 6; i++) {
      const first = glyphs * i;
      const left = point(first), right = point(first + 1), top = point(first + 2);
      const normal = right.clone().sub(left).cross(top.clone().sub(left)).normalize();
      expect(normal.y).toBeLessThan(-0.1);
      expect(normal.dot(left.clone().lerp(right, 0.5).sub(centre))).toBeGreaterThan(0);
      const bottom = point(first + 4).lerp(point(first + 5), 0.5);
      expect(bottom.y).toBeGreaterThan(floor.min.y + 19);
      for (const pixel of [bottom, top.lerp(right, 0.5)]) {
        const origin = pixel.clone().addScaledVector(normal, 40);
        origin.y = floor.min.y + 1.7;
        const ray = new T.Raycaster(origin, pixel.clone().sub(origin).normalize(),
          0.2, origin.distanceTo(pixel) - 0.001);
        expect(ray.intersectObject(housings, false)).toHaveLength(0);
      }
    }
    const lenses = arena.root.getObjectByName('Merged arena round floodlight lenses') as T.Mesh;
    const tint = lenses.geometry.getAttribute('color');
    expect(tint.count).toBe(lenses.geometry.getAttribute('position').count);
    expect(tint.array.some(value => value === 1)).toBe(true);
    expect(tint.array.some(value => value > 0 && value < 0.2)).toBe(true);
  } finally {
    arena.dispose();
  }
});
