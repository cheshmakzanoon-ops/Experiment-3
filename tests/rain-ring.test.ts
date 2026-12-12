import { expect, it } from 'vitest';
import { rippleSlope } from '../src/rendering/materials/ripples.ts';

it('starts and retires each impact at zero slope, including the centre and edge of the search area', () => {
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    expect(rippleSlope(0, t)).toBe(0);
    expect(rippleSlope(1.1, t)).toBe(0);
    expect(rippleSlope(t, 0)).toBe(0);
    expect(rippleSlope(t, 1)).toBe(0);
    expect(Math.abs(rippleSlope(t, 1e-6))).toBeLessThan(3e-5);
    expect(Math.abs(rippleSlope(t, 1 - 1e-6))).toBeLessThan(2e-12);
  }
});
it('propagates a decaying wavefront in presented time', () => {
  let last = 0,
    amplitude = 1;
  for (const age of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    let r = 0,
      peak = 0;
    for (let i = 0; i < 1100; i++) {
      const s = Math.abs(rippleSlope(i / 1000, age));
      if (s > peak) {
        peak = s;
        r = i / 1000;
      }
    }
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(amplitude);
    expect(r).toBeGreaterThan(last);
    expect(Math.abs(r - age * 0.9)).toBeLessThan(0.09);
    last = r;
    amplitude = peak;
  }
});
