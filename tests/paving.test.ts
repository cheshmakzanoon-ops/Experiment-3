import { expect, it } from 'vitest';
import { PAVING, stripCoverage, pavingFinish } from '../src/rendering/studio/paving.ts';

it('conserves projected seal area through grazing views and subpixel camera travel', () => {
  for (const footprint of [0.001, 0.013, 0.055, 0.1, 0.3]) {
    for (const phase of [0.0, 0.23, 0.5, 0.91]) {
      let sum = 0;
      for (let i = -40; i <= 40; i++) {
        const value = stripCoverage((i + phase) * footprint, PAVING.seal, footprint);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
        sum += value;
      }
      expect(sum * footprint).toBeCloseTo(2 * PAVING.seal, 9);
    }
  }
});
it('closes both longitudinal fields at lap wrap and takes no extra texture samples', () => {
  for (const length of [1, 1234.56, 5880]) {
    const glsl = pavingFinish(length);
    expect(glsl).not.toContain('texture');
    expect(glsl.match(/apexLapNoise/g)).toHaveLength(2);
    expect(glsl).toContain('1. - snowCover');
    for (const scale of [32, 6.4]) {
      const repeat = Math.max(1, Math.round(length / scale)).toFixed(6);
      expect(glsl).toContain('station * ' + repeat + '), ' + repeat);
    }
  }
});
