import { expect, it } from 'vitest';
import { digitalSteering, stickSteering } from '../src/input/steering.ts';
import { FestivalChaseDynamics } from '../src/rendering/open-world/chase-dynamics.ts';

function run(
  from: number,
  request: number,
  seconds: number,
  hz: number,
  advance = digitalSteering,
) {
  const samples = Math.ceil(seconds * hz);
  let state = from;
  for (let i = 0; i < samples; i++)
    state = advance(state, request, Math.min(1 / hz, seconds - i / hz));
  return state;
}

it('allows fine digital taps and gets to full lock on sustained input', () => {
  for (const hz of [24, 30, 60, 90, 144, 240]) {
    const fine = run(0, 1, 0.05, hz);
    expect(fine).toBeGreaterThan(0.095);
    expect(fine).toBeLessThan(0.11);
    expect(run(0, 1, 0.32, hz)).toBe(1);
    expect(run(0, -1, 0.05, hz)).toBeCloseTo(-fine, 11);
    expect(run(1, 0, 0.21, hz)).toBe(0);
    expect(run(-1, 0, 0.21, hz)).toBe(0);
  }
});

it('handles a reversal that crosses neutral between two polls', () => {
  const expected = run(1, -1, 0.241, 240);
  expect(expected).toBeLessThan(-0.21);
  for (const hz of [5, 20, 30, 60, 90, 144]) {
    expect(run(1, -1, 0.241, hz)).toBeCloseTo(expected, 11);
    expect(run(-1, 1, 0.241, hz)).toBeCloseTo(-expected, 11);
    expect(run(0.15, -1, 0.02, hz)).toBeGreaterThan(0);
    expect(run(-0.15, 1, 0.03, hz)).toBeGreaterThan(0);
  }
});

it('follows the actual stick on tiny corrections and on a fast chicane', () => {
  for (const hz of [15, 30, 60, 90, 144]) {
    const next = run(0.96, -0.94, 0.08, hz, stickSteering);
    expect(next).toBeCloseTo(-0.94 + 1.9 * Math.exp(-0.08 / 0.032), 11);
    expect(next).toBeLessThan(-0.77);
    expect(run(0, 0.12, 0.25, hz, stickSteering)).toBe(0.12);
    expect(run(1, 0, 0.25, hz, stickSteering)).toBe(0);
  }
});

it('keeps steady controls fixed through duplicate polling and neutralizes invalid inputs', () => {
  for (const advance of [digitalSteering, stickSteering]) {
    expect(advance(0.3, -1, 0)).toBeCloseTo(0.3, 12);
    expect(advance(0.3, -1, -0.1)).toBeCloseTo(0.3, 12);
    expect(advance(0.3, NaN, 0.01)).toBe(0);
    expect(advance(0.3, 1, Infinity)).toBe(0);
  }
});

it('preserves the Festival corner exit with continuous accelerometer ramps and airborne releases', () => {
  const path = (hz: number) => {
    const camera = new FestivalChaseDynamics();
    const sample = (t: number) => ({
      speed: 40,
      forward: 40,
      lateral: 0,
      yawRate: t * 0.8,
      longitudinalG: -0.8 * t,
      lateralG: 1.25 * Math.atanh(0.85 * t),
    });
    for (let i = 0; i <= hz; i++) camera.update(sample(i / hz), i ? 1 / hz : 0);
    const corner = { ...camera.cues };
    const flight = camera.update({ ...sample(1), grounded: false }, 0, true);
    expect(flight.roll).toBe(0);
    expect(Math.abs(flight.shoulder)).toBe(0);
    expect(Math.abs(flight.distance)).toBe(0);
    return corner;
  };
  const expected = path(240);
  expect(expected.roll).toBeGreaterThan(0.014);
  expect(expected.shoulder).toBeLessThan(-0.15);
  for (const hz of [24, 30, 60, 90, 144]) {
    const actual = path(hz);
    for (const key of Object.keys(expected) as (keyof typeof expected)[])
      expect(actual[key]).toBeCloseTo(expected[key], 9);
  }
});
