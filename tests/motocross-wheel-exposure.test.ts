import * as T from 'three';
import { expect, it } from 'vitest';
import { RoadWheelExposure, wheelExposureTurns } from '../src/rendering/road-wheel-exposure.ts';
import {
  installMotocrossTyreFinish,
  MX_WHEEL_SHUTTER_HZ,
} from '../src/rendering/offroad/motocross-tyre-finish.ts';
import { motocrossWheelSpokes } from '../src/rendering/offroad/motocross-wheel-detail.ts';

it('holds an exact MX shutter through slow roll, lock, free spin, pause and rewind', () => {
  const metal = new T.MeshStandardMaterial(), rubber = new T.MeshStandardMaterial();
  const finish = installMotocrossTyreFinish(rubber, 0.352, 0.2667, 0.338, 0.2286);
  const exposure = new RoadWheelExposure();
  const wheels = [true, false].map(front => {
    const rim = front ? 0.2667 : 0.2286, width = front ? 0.042 : 0.06;
    const g = motocrossWheelSpokes(rim, 'high', width);
    const layer = exposure.layer(g, metal, 'cross-laced motocross', rim, width,
      0.051, front, 'high', rim - 0.001)!;
    return { g, layer };
  });
  const set = (frontOmega: number, rearOmega: number) => {
    finish.update({ frontOmega, rearOmega });
    exposure.update(frontOmega, rearOmega, MX_WHEEL_SHUTTER_HZ);
    return { visible: wheels.map(w => w.layer.visible), span: finish.sweep.value.toArray() };
  };
  try {
    const fast = set(62, 81);
    expect(fast.visible).toEqual([true, true]);
    expect(fast.span[0]).toBeCloseTo(62 / 120, 7);
    expect(fast.span[1]).toBeCloseTo(81 / 120, 7);
    expect(set(62, 81)).toEqual(fast);
    expect(set(0, 75).visible).toEqual([false, true]);
    expect(set(44, 0).visible).toEqual([true, false]);
    expect(set(2, -3).visible).toEqual([false, false]);
    expect(set(-62, -81)).toEqual(fast);
    expect(set(0, NaN).span).toEqual([0, 0]);
    expect(set(62, 81)).toEqual(fast);
    expect(wheelExposureTurns(79)).toBeCloseTo(79 / (360 * Math.PI), 9);
  } finally {
    exposure.dispose();
    for (const {g, layer} of wheels) {
      g.dispose();
      layer.geometry.dispose();
    }
    metal.dispose();
    rubber.dispose();
  }
});
