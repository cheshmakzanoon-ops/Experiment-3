import { it, expect } from 'vitest';
import * as T from 'three';
import { carGroundingAt } from '../src/rendering/studio/car-grounding.ts';
import { StudioFrame, createStudioUniforms } from '../src/rendering/studio/studio-frame.ts';
import { MotionField } from '../src/rendering/studio/velocity.ts';
import {
  B,
  BIKE_BASE,
  CAR_STRIDE,
  F,
  H,
  HEADER,
  R,
  RACE_BASE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
  carBase,
} from '../src/simulation/protocol.ts';
import { VEHICLES, vehicleIndex } from '../src/simulation/vehicles.ts';
import { MotocrossAxles } from '../src/rendering/offroad/motocross-axles.ts';

function sample(id: string) {
  const f = new Float32Array(HEADER + CAR_STRIDE),
    o = carBase(0);
  const def = VEHICLES[id];
  f[H.CARS] = 1;
  f[o + RACE_BASE + R.VEHICLE] = vehicleIndex(id);
  f[o + F.QW] = 1;
  f[o + F.VZ] = 35;
  f[o + F.Y] = def.bike?.cgHeight ?? 0.6;
  if (def.bike?.offroad) {
    const { fork, shock } = MotocrossAxles.of(def).sag;
    f[o + BIKE_BASE + B.FORK] = fork;
    f[o + BIKE_BASE + B.SHOCK] = shock;
  }
  for (let i = 0; i < 4; i++) {
    const p = o + WHEEL_BASE + i * WHEEL_STRIDE;
    f[p + W.LENGTH] = 0.6 + def.wheelPositions[i][1] - 0.35;
    f[p + W.RADIUS] = 0.35;
  }
  const u = createStudioUniforms(),
    camera = new T.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  camera.position.set(0, 2, -6);
  camera.lookAt(0, 1, 2);
  camera.updateMatrixWorld();
  new StudioFrame(u).update(f, camera, new T.DirectionalLight(), 'chase');
  const motion = new MotionField();
  motion.update(f, camera, 0, 'attached', 0.008, u.studioCarNow.value, u.studioCarPose.value, 1);
  const streak = (x: number, y: number, z: number) =>
    motion.pixels(new T.Vector3(x, y, z), camera, new T.Vector2(1280, 720)).length();
  return { streak, u };
}
it('protects the standing rider while letting soil streak through the shutter behind both MX machines', () => {
  for (const id of ['mx450', 'mx250', 'sm450']) {
    const { streak, u } = sample(id);
    expect(streak(0, 1.85, 0)).toBeLessThan(0.001);
    expect(streak(0, 0.15, -0.78)).toBeLessThan(0.001);
    expect(streak(0, 0.17, -1.55)).toBeGreaterThan(1);
    expect(streak(0, 0, 0)).toBeGreaterThan(1);
    expect(carGroundingAt(0, 0, 0, u.studioFormulaAxles.value[0])).toBe(0);
  }
});
it('keeps the full-height truck cab crisp without catching a metre of scenery behind a kart', () => {
  expect(sample('dx8').streak(0.72, 1.95, 0)).toBeLessThan(0.001);
  expect(sample('sk125').streak(0, 0.42, -1.8)).toBeGreaterThan(1);
});
it('uses actual track widths and suspension mounts, and leaves no Formula wing shadow on a kart', () => {
  const { u } = sample('sk125');
  const axles = u.studioFormulaAxles.value[0],
    parts = u.studioFormulaParts.value[0];
  expect(u.studioCarPose.value[0].w).toBeCloseTo(0);
  expect(carGroundingAt(axles.x, 0, axles.y, axles, parts)).toBe(1);
  expect(carGroundingAt(0.83, 0, 1.82, axles, parts)).toBe(0);
});
it('loses the wing footprint after detachment and tyre contact on a pit jack', () => {
  expect(carGroundingAt(0.7, 0, 2.5)).toBeGreaterThan(0.4);
  expect(carGroundingAt(0.7, 0, 2.5, undefined, { x: 0, y: 1, w: 0 })).toBe(0);
  expect(carGroundingAt(0.83, -0.12, 1.82, undefined, { x: 1, y: 1, w: 0.12 })).toBe(0);
});
