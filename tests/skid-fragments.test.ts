import { expect, it } from 'vitest';
import { SkidFragments } from '../src/rendering/skid-fragments.ts';

function flight(steps: number) {
  const plane = new SkidFragments(1);
  plane.start(0, 0.6, 0.8, 0);
  const p = new Float32Array([0.003, 0.004, 0]),
    v = new Float32Array([0.9, 1.2, 30]);
  for (let i = 0; i < steps; i++) {
    expect(plane.step(0, p, v, -8, 0.55 / steps)).toBe(true);
    expect(p[0] * 0.6 + p[1] * 0.8).toBeGreaterThanOrEqual(-1e-6);
  }
  return [...p, ...v];
}
it('locates the bounce within the step on banked tarmac at coarse and fine replay rates', () => {
  const coarse = flight(3),
    fine = flight(66);
  expect(coarse[5]).toBeCloseTo(30 * 0.76, 5);
  for (let i = 0; i < 6; i++) expect(coarse[i]).toBeCloseTo(fine[i], 4);
});
it('retires a spent fragment at its contact instead of sinking below the road', () => {
  const plane = new SkidFragments(1);
  plane.start(0, 0, 1, 0);
  const p = new Float32Array([0, 0.005, 0]),
    v = new Float32Array([0, 0, 0]);
  expect(plane.step(0, p, v, -8, 0.05)).toBe(false);
  expect(p[1]).toBeCloseTo(0, 6);
});
