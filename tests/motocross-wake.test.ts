import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { MxTyreWake } from '../src/rendering/offroad/mx-tyre-wake.ts';

function sample(hz: number, seconds: number, side: number, wet = 0, rear = true, speed = 26) {
  const wake = new MxTyreWake(2);
  const normal = new Float32Array([0, 0, 0, -0.6, 0.8, 0]);
  const position = new Float32Array(6);
  wake.entrain(1, new T.Vector3(0.8, 0.6, 0), rear, speed, 0, side, wet, 0.84);
  for (let i = 1; i <= Math.ceil(hz * seconds); i++) {
    wake.move(1, Math.min(i / hz, seconds), position, normal);
  }
  const result = new T.Vector3().fromArray(position, 3);
  wake.release(1);
  wake.move(1, seconds + 1, position, normal);
  expect(new T.Vector3().fromArray(position, 3)).toEqual(result);
  expect(position.slice(0, 3)).toEqual(new Float32Array(3));
  return {
    span: result.dot(new T.Vector3(0.8, 0.6, 0)),
    lift: result.dot(new T.Vector3(-0.6, 0.8, 0)),
  };
}

describe('MX tyre wake', () => {
  it('rises, rolls out on both sides of the banking and curls in as the vortex dissipates', () => {
    const young = sample(60, 0.17, 1);
    const outward = sample(60, 0.72, 1);
    const older = sample(60, 2, 1);
    const left = sample(60, 0.72, -1);
    expect(young.lift).toBeGreaterThan(0.34);
    expect(young.lift).toBeGreaterThan(young.span);
    expect(outward.span).toBeGreaterThan(young.span);
    expect(outward.span).toBeGreaterThan(older.span);
    expect(older.lift).toBeLessThan(outward.lift);
    expect(left.span).toBeCloseTo(-outward.span, 5);
    expect(left.lift).toBeCloseTo(outward.lift, 5);
    expect(sample(60, 0.72, 1, 1).span).toBeLessThan(outward.span * 0.5);
    expect(sample(60, 0.72, 1, 0, false).span).toBeLessThan(outward.span * 0.6);
    expect(sample(60, 0.72, 1, 0, true, 0)).toEqual({ span: 0, lift: 0 });
  });

  it('reaches the same place from a fractional first step or many smaller display steps', () => {
    for (const seconds of [0.022, 0.311, 1.351, 2.717]) {
      const direct = sample(1 / seconds, seconds, 1);
      for (const hz of [10, 24, 30, 60, 90, 144]) {
        const frames = sample(hz, seconds, 1);
        expect(frames.span).toBeCloseTo(direct.span, 5);
        expect(frames.lift).toBeCloseTo(direct.lift, 5);
      }
    }
  });
});
