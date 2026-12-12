import { expect, it } from 'vitest';
import type * as T from 'three';
import {
  BroadcastGradePass,
  DISPLAY_TOE,
  GRADE_PROFILES,
  shadowLatitude,
} from '../src/rendering/broadcast-grade.ts';

it('preserves black and neutral daylight while separating adjacent dark tyre samples', () => {
  for (const gain of [DISPLAY_TOE.day, DISPLAY_TOE.sunset]) {
    const grade = (x: number) => shadowLatitude(x, gain);
    expect(grade(0)).toBe(0);
    expect(grade(0.05) - grade(0.04)).toBeGreaterThan(0.012);
    expect(grade(0.5)).toBe(0.5);
    expect(grade(1)).toBe(1);
    for (let i = 0; i < 1024; i++) expect(grade((i + 1) / 1024)).toBeGreaterThan(grade(i / 1024));
  }
});
it('limits shadow recovery to ACES exterior gameplay without leaking across camera or weather changes', () => {
  const pass = new BroadcastGradePass();
  try {
    const toe = (pass as unknown as { material: T.ShaderMaterial }).material.uniforms.toeStrength;
    expect(toe.value).toBe(DISPLAY_TOE.day);
    for (const mode of ['night', 'studio'] as const) {
      pass.apply(mode);
      expect(toe.value).toBe(0);
    }
    pass.filmic = true;
    pass.apply('sunset');
    expect(toe.value).toBe(0);
    pass.filmic = false;
    pass.sessionOverride = GRADE_PROFILES.day;
    pass.apply('day');
    expect(toe.value).toBe(0);
    pass.sessionOverride = null;
    pass.photoOverride = GRADE_PROFILES.day;
    pass.apply('day');
    expect(toe.value).toBe(0);
    pass.photoOverride = null;
    pass.apply('sunset');
    expect(toe.value).toBe(DISPLAY_TOE.sunset);
  } finally {
    pass.dispose();
  }
});
