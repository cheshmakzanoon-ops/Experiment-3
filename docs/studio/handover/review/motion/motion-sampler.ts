import { Simulation } from '../../src/simulation/world.ts';
import { DEFAULT_OPTIONS, controls } from '../../src/simulation/config.ts';
import { OpenWorldSimulation } from '../../src/simulation/open-world/session.ts';
import { H, F, B, BIKE_BASE, O, OFFROAD_BASE, carBase } from '../../src/simulation/protocol.ts';
import { digitalSteering, stickSteering } from '../../src/input/steering.ts';
import { writeFileSync } from 'node:fs';
const base = carBase(0);
let failed = false;
const special = (d: string) => d === 'gp' || d === 'mx' || d === 'sx';
const create = (d: string) => {
  if (d === 'festival') {
    const sim = new OpenWorldSimulation({ traffic: true, seed: 73021, weather: 'clear' });
    sim.command({ type: 'autopilot', value: true });
    return sim;
  }
  const circuit =
    d === 'gp'
      ? 'poggio-alto'
      : d === 'mx'
        ? 'valley-ridge-mx'
        : d === 'sx'
          ? 'arena-nord-sx'
          : 'aurel';
  const sim = new Simulation({
    ...DEFAULT_OPTIONS,
    mode: 'race',
    weather: 'clear',
    opponents: 1,
    circuit,
    vehicles: special(d) ? Array(2).fill(d === 'gp' ? 'gpr1' : 'mx450') : undefined,
  });
  sim.autoPlayer = true;
  return sim;
};
import { surfaceSample } from '../../src/simulation/track.ts';
import { HEADER, CAR_STRIDE, R, RACE_BASE } from '../../src/simulation/protocol.ts';
import { vehicleAt } from '../../src/simulation/vehicles.ts';
for (const [d, at] of [
  ['gp', 31.95],
  ['mx', 32.15],
  ['formula', 68.25],
  ['festival', 97.5],
]) {
  const sim = create(d),
    f = sim.makeFrame(),
    ground = surfaceSample();
  const snapshots = [],
    catalog = [];
  const frameSize = HEADER + CAR_STRIDE;
  let r = 0,
    dist = 0,
    priorSpeed = 0;
  const step = 3;
  const start = Math.round(at * 120);
  for (let i = 0; i < start + 96 * step; i++) {
    if (d === 'festival' && i % 120 === 0 && !sim.autopilot)
      sim.command({ type: 'autopilot', value: true });
    sim.step(1 / 120);
    if (i < start || (i - start) % step) continue;
    sim.writeFrame(f);
    const shot = f.slice(0, frameSize);
    shot[H.CARS] = 1;
    const q = (key) => f[HEADER + F[key]];
    const x = q('X'),
      y = q('Y'),
      z = q('Z'),
      qx = q('QX'),
      qy = q('QY'),
      qz = q('QZ'),
      qw = q('QW');
    const yaw = Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy));
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const t = sim.track;
    dist += ((q('SPEED') + priorSpeed) * step) / 240;
    priorSpeed = q('SPEED');
    const track = [];
    for (let nx = 0; nx <= 6; nx++)
      for (let nz = 0; nz <= 44; nz++) {
        const lx = nx * 0.66 - 1.98,
          lz = nz * 0.2 - 4.4;
        t.sample(x + lx * c + lz * s, z - lx * s + lz * c, ground, y);
        track.push(+ground.height.toFixed(4));
      }
    snapshots.push(shot);
    catalog.push({
      t: f[H.TIME],
      d,
      speed: q('SPEED'),
      id: vehicleAt(Math.round(f[HEADER + RACE_BASE + R.VEHICLE])).id,
      yaw,
      x,
      y,
      z,
      track,
      dist,
      g: q('G_LAT'),
      a: q('G_LONG'),
      lean: f[HEADER + BIKE_BASE + B.LEAN],
    });
  }
  writeFileSync('.cache/studio/motion/' + d + '.json', JSON.stringify(catalog));
  writeFileSync(
    '.cache/studio/motion/' + d + '.f32',
    Buffer.concat(snapshots.map((s) => Buffer.from(s.buffer))),
  );
  console.log(
    d,
    snapshots.length,
    catalog[0].id,
    Math.min(...catalog.map((c) => c.speed)),
    Math.max(...catalog.map((c) => c.speed)),
    Math.min(...catalog.map((c) => c.y - c.track[157])),
    Math.max(...catalog.map((c) => c.y - c.track[157])),
  );
}
