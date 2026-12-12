import { expect, it } from 'vitest';
import type { InstancedBufferGeometry, Mesh } from 'three';
import { Effects } from '../src/rendering/effects.ts';
import { CAR_STRIDE, F, H, HEADER, W, WHEEL_BASE, carBase } from '../src/simulation/protocol.ts';

// One loaded wheel. The same birth sequence should produce the same wake at
// any frame rate, even with crosswind and a moving source.
function wake(hz: number, kind: 'water' | 'smoke' | 'dust') {
  const fx = new Effects();
  const f = new Float32Array(HEADER + CAR_STRIDE),
    o = carBase(0),
    w = o + WHEEL_BASE;
  f[H.CARS] = 1;
  f[H.WIND_X] = 7;
  f[o + F.QW] = 1;
  f[o + F.SPEED] = 80;
  f[o + F.VZ] = 80;
  f[w + W.LOAD] = 2500;
  if (kind === 'water') f[w + W.WATER] = 1.5;
  if (kind === 'dust') f[w + W.SURFACE] = 3;
  if (kind === 'smoke') {
    f[w + W.SLIP] = 0.8;
    f[w + W.SLIP_POWER] = 1e5;
  }
  for (let i = 1; i <= hz / 2; i++) {
    f[H.TIME] = i / hz;
    f[o + F.Z] = (80 * i) / hz;
    fx.update(f, 1 / hz);
  }
  const mesh = fx.group.getObjectByName(
    'Lit wheel-water spray clouds',
  ) as Mesh<InstancedBufferGeometry>;
  const { instanceCount: n, attributes: a } = mesh.geometry;
  return Array.from({ length: n }, (_, i) => [
    a.center.getX(i),
    a.center.getY(i),
    a.center.getZ(i),
    a.opacity.getX(i),
    a.size.getX(i),
  ]);
}
it.each(['water', 'smoke', 'dust'] as const)(
  'traces each %s birth back to the moving tyre and integrates its own travel',
  (kind) => {
    const low = wake(30, kind),
      high = wake(120, kind);
    expect(low.length).toBeGreaterThanOrEqual(40);
    expect(low.length).toBe(high.length);
    for (let i = 0; i < low.length; i++) {
      for (let n = 0; n < 5; n++) expect(low[i][n]).toBeCloseTo(high[i][n], 4);
    }
    // Neighbouring fresh puffs must be spaced along the road even when
    // several of them share the same update. They used to form one knot.
    expect(low.at(-1)![2] - low.at(-2)![2]).toBeGreaterThan(0.35);
  },
);
