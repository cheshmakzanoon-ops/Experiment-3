import { describe, expect, it } from 'vitest';
import {
  sampleMotocrossRiderMotion,
  type MotocrossRiderMotion,
  type MotocrossRiderMotionInput,
} from '../src/rendering/offroad/motocross-rider-motion.ts';

function sample(input: MotocrossRiderMotionInput) {
  return sampleMotocrossRiderMotion({
    motocrossRace: true, standing: 1, speed: 23, supportG: 0, mxFlightTime: 0.34,
    sight: { yaw: 0, weight: 1, gradeChange: 0, clearance: 0.85 },
    ...input,
  }, {} as MotocrossRiderMotion);
}

describe('Motocross airborne body control', () => {
  it('releases the takeoff, gathers at the apex and extends both legs before the tyre impulse', () => {
    const rising = sample({ mxVerticalSpeed: 4.3 });
    const apex = sample({ mxVerticalSpeed: 0 });
    const descent = sample({ mxVerticalSpeed: -4.8 });
    expect(apex.pelvisDrop - rising.pelvisDrop).toBeGreaterThan(0.024);
    expect(apex.pelvisDrop - descent.pelvisDrop).toBeGreaterThan(0.025);
    expect(descent.pelvisBack - apex.pelvisBack).toBeGreaterThan(0.03);
    expect(apex.torsoPitch - descent.torsoPitch).toBeGreaterThan(0.11);
    expect(apex.kneeSqueeze).toBeGreaterThan(0.75);
    expect(sample({ mxPitchRate: 1.3 }).gazePitch).toBeGreaterThan(sample({ mxPitchRate: -1.3 }).gazePitch);
    expect(sample({ mxVerticalSpeed: 0 })).toEqual(apex);
  });

  it('opposes a whip through the chest and elbows while suppressing the air response on contact', () => {
    const clockwise = sample({ travelYaw: 0.39, mxYawRate: -0.7 });
    const reverse = sample({ travelYaw: -0.39, mxYawRate: 0.7 });
    expect(clockwise.chestYaw).toBeGreaterThan(0.11);
    expect(clockwise.elbowBias).toBeGreaterThan(0.043);
    expect(reverse.elbowBias).toBeCloseTo(-clockwise.elbowBias, 6);
    expect(reverse.pelvisSide).toBeCloseTo(-clockwise.pelvisSide, 6);
    const landed = sample({ travelYaw: 0.39, mxYawRate: -0.7, supportG: 2 });
    expect(landed.elbowBias).toBe(0);
    const strike = sample({ supportG: 2, mxStrokeRate: 2.7 });
    expect(strike.pelvisDrop - landed.pelvisDrop).toBeGreaterThan(0.014);
    expect(strike.elbowLift).toBeGreaterThan(landed.elbowLift);
    const still = sample({ standing: 0, supportG: 1, mxFlightTime: 0, mxStrokeRate: -2.5 });
    expect(still.pelvisDrop).toBe(0);
    expect(sample({ mxVerticalSpeed: NaN, mxPitchRate: Infinity, mxYawRate: NaN })).toEqual(sample({}));
  });
});
