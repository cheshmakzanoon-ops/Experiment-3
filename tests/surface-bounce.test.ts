import { expect, it } from 'vitest';
import { HemisphereLight, DirectionalLight, Vector3 } from 'three';
import {
  applyCircuitLightPalette,
  applySurfaceBounce,
  type LocalReflector,
} from '../src/rendering/lighting-coherence.ts';
import { circuitLightState, lightingDirection } from '../src/rendering/daylight.ts';

function measure(terrain: LocalReflector, water = 0, cover = 0.08, time: 'day' | 'sunset' = 'day') {
  const fill = new HemisphereLight(),
    key = new DirectionalLight();
  const light = circuitLightState(cover, 0, time);
  fill.intensity = light.fill;
  key.intensity = light.sun;
  applyCircuitLightPalette(key, fill, cover, time);
  const base = fill.groundColor.clone(),
    sky = fill.color.clone(),
    sun = key.color.clone();
  applySurfaceBounce(fill, key, lightingDirection(time), terrain, water, light.environment);
  expect(key.color.equals(sun)).toBe(true);
  expect(fill.color.equals(sky)).toBe(true);
  expect(fill.intensity).toBe(light.fill);
  const colour = fill.groundColor.clone();
  applyCircuitLightPalette(key, fill, cover, time);
  applySurfaceBounce(fill, key, lightingDirection(time), terrain, water, light.environment);
  expect(fill.groundColor.equals(colour)).toBe(true);
  return colour.sub(base).multiplyScalar(fill.intensity);
}
it('keeps diffuse bounce independent of camera exposure, darkening with rain, shade and low sun', () => {
  for (const ground of ['asphalt', 'earth', 'street'] as const) {
    const clear = measure(ground),
      wet = measure(ground, 1),
      cloudy = measure(ground, 0, 1),
      dusk = measure(ground, 0, 0.08, 'sunset');
    expect(clear.r).toBeGreaterThan(0.1);
    expect(clear.r).toBeLessThan(0.31);
    expect(wet.r).toBeCloseTo(0.4 * clear.r, 9);
    expect(cloudy.r).toBeLessThan(clear.r);
    expect(dusk.r).toBeLessThan(clear.r);
    expect(dusk.r).toBeGreaterThan(dusk.b);
    expect(dusk.b).toBeGreaterThan(0);
  }
});
it('reads warm clay separately from grey asphalt and a street lined with walls', () => {
  const road = measure('asphalt'),
    soil = measure('earth'),
    street = measure('street');
  expect(soil.r / soil.b).toBeGreaterThan((1.5 * road.r) / road.b);
  expect(street.g).toBeGreaterThan(road.g);
});
it('leaves an unlit or disabled hemisphere alone', () => {
  const fill = new HemisphereLight(),
    key = new DirectionalLight();
  const before = fill.groundColor.clone();
  applySurfaceBounce(fill, key, new Vector3(0, -1, 0), 'earth', 0, 0);
  expect(fill.groundColor.equals(before)).toBe(true);
  fill.intensity = 0;
  applySurfaceBounce(fill, key, new Vector3(0, 1, 0), 'earth', 0, 1);
  expect(fill.groundColor.equals(before)).toBe(true);
});
