import { expect, it, vi } from 'vitest';
import { Rumble, rumbleFrom } from '../src/input/rumble.ts';
import {
  B,
  BIKE_BASE,
  F,
  H,
  HEADER,
  O,
  OFFROAD_BASE,
  R,
  RACE_BASE,
  CAR_STRIDE,
  W,
  WHEEL_BASE,
  WHEEL_CONTACT_BASE,
} from '../src/simulation/protocol.ts';
import { vehicleIndex, vehicleAt } from '../src/simulation/vehicles.ts';
import { MATERIAL } from '../src/simulation/surface-material.ts';

const mix = { traction: 1, impact: 1, engine: 0 };
function snapshot(id: string) {
  const f = new Float32Array(HEADER + CAR_STRIDE);
  f[H.CARS] = 1;
  f[HEADER + RACE_BASE + R.VEHICLE] = vehicleIndex(id);
  f[HEADER + F.SPEED] = 22;
  return f;
}
const wheel = HEADER + WHEEL_BASE;

it('feels a loaded slide but ignores free spin above a jump', () => {
  const f = snapshot('mx450');
  f[HEADER + F.MASS] = 184;
  f[wheel + W.SLIP] = 0.8;
  f[wheel + W.LOAD] = 1200;
  f[wheel + W.SURFACE] = MATERIAL.KERB;
  f[HEADER + OFFROAD_BASE + O.AIRBORNE] = 1;
  f[HEADER + OFFROAD_BASE + O.LANDING_SPEED] = 6;
  expect(rumbleFrom(f, mix)).toEqual({ weak: 0, strong: 0 });
  f[HEADER + OFFROAD_BASE + O.AIRBORNE] = 0;
  expect(rumbleFrom(f, mix).strong).toBeCloseTo(0.35);
  expect(rumbleFrom(f, mix).weak).toBe(1);
  f[wheel + W.LOAD] = 0;
  f[HEADER + BIKE_BASE + B.FRONT_LOAD] = 1900;
  f[HEADER + BIKE_BASE + B.REAR_LOAD] = 5100;
  expect(rumbleFrom(f, mix).strong).toBeGreaterThan(0.7);
  expect(rumbleFrom(f, mix).weak).toBe(0);
  f[HEADER + BIKE_BASE + B.FRONT_LOAD] = 800;
  f[HEADER + BIKE_BASE + B.REAR_LOAD] = 1000;
  expect(rumbleFrom(f, mix)).toEqual({ weak: 0, strong: 0 });
});

it('distinguishes front scrub from steering without work, and respects channel settings', () => {
  const f = snapshot('eh3');
  f[HEADER + WHEEL_CONTACT_BASE] = 15;
  f[wheel + W.LOAD] = 4300;
  f[wheel + W.ANGLE] = 0.22;
  expect(rumbleFrom(f, mix).weak).toBe(0);
  f[wheel + W.SLIP_POWER] = 8500;
  expect(rumbleFrom(f, mix).weak).toBeGreaterThan(0.3);
  f[wheel + W.LOAD] = 0;
  expect(rumbleFrom(f, mix).weak).toBe(0);
  f[wheel + W.LOAD] = 4300;
  f[wheel + W.SURFACE] = MATERIAL.GRAVEL;
  expect(rumbleFrom(f, { ...mix, traction: 0 })).toEqual({ weak: 0, strong: 0.2 });
  expect(rumbleFrom(f, { ...mix, impact: 0 }).strong).toBe(0);
});
it.each(['apx01', 'gpr1', 'mx450', 'eh3'])('scales engine feedback to %s', (id) => {
  const f = snapshot(id);
  f[HEADER + F.RPM] = vehicleAt(vehicleIndex(id)).spec.limiterRPM / 2;
  expect(rumbleFrom(f, { ...mix, engine: 1 }).weak).toBeCloseTo(0.125);
});

it('preserves a brief touchdown between motor commands but cannot replay it after suspension', () => {
  const pad = {
    vibrationActuator: {
      playEffect: vi.fn().mockResolvedValue('complete'),
      reset: vi.fn(),
      pulse: vi.fn().mockResolvedValue(true),
    },
  };
  const rumble = new Rumble();
  const mild = { weak: 0.1, strong: 0 };
  const spike = { weak: 0, strong: 0.85 };
  rumble.update(pad, mild, 100);
  rumble.update(pad, spike, 138);
  rumble.update(pad, mild, 150);
  expect(pad.vibrationActuator.playEffect).toHaveBeenCalledTimes(1);
  rumble.update(pad, mild, 200);
  expect(pad.vibrationActuator.playEffect.mock.calls[1][1].strongMagnitude).toBeGreaterThan(0.68);
  rumble.update(pad, mild, 300);
  expect(pad.vibrationActuator.playEffect.mock.calls[2][1].strongMagnitude).toBe(0);
  rumble.update(pad, spike, 360);
  rumble.stop(pad);
  rumble.update(pad, mild, 390);
  expect(pad.vibrationActuator.playEffect.mock.calls.at(-1)![1].strongMagnitude).toBe(0);
  rumble.update(pad, spike, 420);
  rumble.update(pad, mild, 650);
  expect(pad.vibrationActuator.playEffect.mock.calls.at(-1)![1].strongMagnitude).toBe(0);
});
