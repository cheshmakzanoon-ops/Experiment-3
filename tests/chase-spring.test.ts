import { Vector3, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { advanceChaseSpring } from '../src/rendering/chase-spring.ts';
import { FORMULA_CHASE as rig, formulaBoomLoad } from '../src/rendering/formula-chase.ts';

describe('chase boom and body loads', () => {
  it('matches the closed form for a moving boom at mixed cadence, including a slow GPU', () => {
    // Unit ramp response from rest at t=1. The chassis itself travels 75 m.
    for (const steps of [
      [1],
      [0.45, 0.05, 0.2, 0.3],
      ...[24, 60, 144].map((hz) => Array(hz).fill(1 / hz)),
    ]) {
      const p = new Vector3(0, 2, -6),
        v = new Vector3(),
        previous = p.clone();
      let t = 0;
      for (const dt of steps) {
        t += dt;
        const target = new Vector3(t, 2, 75 * t - 6);
        advanceChaseSpring(p, v, target, 9, dt, { x: 0, z: 75 * dt }, previous);
        previous.copy(target);
      }
      expect(p.x).toBeCloseTo(1 - 2 / 9 + Math.exp(-9) * (1 + 2 / 9), 10);
      expect(v.x).toBeCloseTo(1 - 10 * Math.exp(-9), 10);
      expect(p.y).toBe(2);
      expect(p.z).toBeCloseTo(69, 10);
      expect(v.z).toBeCloseTo(0, 10);
    }
  });
  it('holds a paused replay and handles a very small positive step', () => {
    const p = new Vector3(),
      v = new Vector3(),
      target = new Vector3(0, 1, 0);
    for (const dt of [0, -1, NaN]) advanceChaseSpring(p, v, target, 15, dt, { x: 1, z: 1 });
    expect(p.lengthSq() + v.lengthSq()).toBe(0);
    advanceChaseSpring(p, v, target, 15, 1e-8, undefined, new Vector3());
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(4e-15);
    expect(v.y).toBeCloseTo(1.125e-6, 11);
  });
  it('keeps a loaded Formula car framed and rejects reversed or disabled cues', () => {
    for (const [speed, gain] of [
      [0, 1],
      [-20, 1],
      [80, 0],
      [NaN, 1],
    ])
      expect(formulaBoomLoad(new Vector3(1, 2, 3), speed, 4, 2, gain).lengthSq()).toBe(0);
    for (const speed of [22, 40, 85]) {
      for (const g of [-6, 6]) {
        const eye = formulaBoomLoad(new Vector3(), speed, g, g, 1);
        expect(eye.x * g).toBeLessThan(0);
        expect(eye.y * g).toBeLessThan(0);
        expect(eye.z * g).toBeLessThan(0);
        const camera = new PerspectiveCamera(
          rig.fov + Math.min(rig.fovGain, speed * 0.06),
          16 / 9,
          0.07,
          1500,
        );
        camera.position
          .set(0, rig.height + speed * rig.heightPerMS, -rig.distance - speed * rig.distancePerMS)
          .add(eye);
        camera.lookAt(0, rig.lookLift, rig.lookAhead);
        camera.updateMatrixWorld();
        for (const x of [-1.04, 1.04]) {
          const corner = new Vector3(x, -0.5, -2.43).project(camera);
          expect(corner.y).toBeGreaterThan(-0.94);
          expect(Math.abs(corner.x)).toBeLessThan(0.55);
        }
      }
    }
  });
});
