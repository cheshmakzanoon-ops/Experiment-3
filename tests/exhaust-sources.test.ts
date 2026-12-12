import { expect, it } from 'vitest';
import * as T from 'three';
import { VEHICLES, vehicleIndex } from '../src/simulation/vehicles.ts';
import { F, R, RACE_BASE, carBase } from '../src/simulation/protocol.ts';
import { exhaustSources } from '../src/rendering/exhaust-sources.ts';
import { MX_SILENCER_MOUNT } from '../src/rendering/offroad/mx-silencer.ts';
import { HeatHaze } from '../src/rendering/heat-haze.ts';

it('traces the actual suspended MX silencer lip and the shorter street can', () => {
  const m = MX_SILENCER_MOUNT;
  const lip = new T.Vector3(0, 0, m.outletZ)
    .applyAxisAngle(new T.Vector3(1, 0, 0), m.pitch)
    .add(new T.Vector3(m.x, m.y, m.z));
  for (const id of ['mx450', 'mx250', 'sm450']) {
    const source = exhaustSources(VEHICLES[id])[0]!;
    expect(lip.distanceTo(new T.Vector3(...source.position))).toBeLessThan(1e-6);
  }
  expect(exhaustSources(VEHICLES.ss600)[0]!.position[2]).toBeGreaterThan(
    exhaustSources(VEHICLES.gpr1)[0]!.position[2],
  );
});
it('separates paired outlets, caches immutable survey data and excludes electric drives', () => {
  let electric = 0,
    pairs = 0;
  for (const def of Object.values(VEHICLES)) {
    const sources = exhaustSources(def);
    expect(exhaustSources(def)).toBe(sources);
    if (def.powertrain === 'electric') {
      electric++;
      expect(sources).toHaveLength(0);
    }
    for (const mouth of sources)
      if (mouth) {
        expect(mouth.position.every(Number.isFinite)).toBe(true);
        expect(Math.hypot(...mouth.direction)).toBeCloseTo(1, 6);
      }
    if (sources.length === 2) {
      pairs++;
      expect(sources[0]!.position[0]).toBeCloseTo(-sources[1]!.position[0], 6);
    }
  }
  expect(pairs).toBeGreaterThan(5);
  expect(electric).toBeGreaterThanOrEqual(4);
});
it('keeps the heat budget for the running engine when following an electric car', () => {
  const heat = new HeatHaze(),
    car = new T.Matrix4().makeTranslation(0, 0, -10),
    camera = new T.PerspectiveCamera();
  const f = new Float32Array(carBase(2));
  f[carBase(0) + RACE_BASE + R.VEHICLE] = vehicleIndex('eh3');
  f[carBase(1) + RACE_BASE + R.VEHICLE] = vehicleIndex('mx250');
  f[carBase(0) + F.RPM] = 9000;
  f[carBase(1) + F.RPM] = 5000;
  heat.update(f, camera, [car, car], 2, 0, 1080);
  expect(heat.count).toBe(1);
  expect(heat.uniforms.hazeOrigin.value[0].x).toBeCloseTo(MX_SILENCER_MOUNT.x, 6);
  f[carBase(1) + F.RPM] = 0;
  heat.update(f, camera, [car, car], 2, 0, 1080);
  expect(heat.count).toBe(0);
});
