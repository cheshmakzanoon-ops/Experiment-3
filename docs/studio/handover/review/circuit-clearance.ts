import * as T from 'three';
import { CircuitChaseClearance } from '../../../../src/rendering/circuit-chase-clearance.ts';
import { Track, trackPoint } from '../../../../src/simulation/track.ts';
import { CIRCUITS } from '../../../../src/simulation/circuits.ts';
const v = new T.Vector3(),
  eye = new T.Vector3(),
  gaze = new T.Vector3(),
  P = new T.Vector3(),
  up = new T.Vector3();
const center = new T.Vector3(),
  forward = new T.Vector3(),
  right = new T.Vector3(),
  c = new CircuitChaseClearance();
for (const [name, d] of Object.entries(CIRCUITS)) {
  if (d.offroad || !['aurel', 'vellamar', 'poggio-alto', 'cape-wrenna'].includes(name)) continue;
  const t = new Track('clear', false, undefined, d);
  const p = trackPoint(),
    q = trackPoint();
  const map = new T.PerspectiveCamera(50, 16 / 9, 0.05, 1600);
  const r = {
    name,
    n: 0,
    blocked: 0,
    still: 0,
    clamped: 0,
    clip: 0,
    subject: 0,
    closest: 100,
    maxProjection: 0,
    smallestMargin: 100,
    maxRise: 0,
    err: [],
  };
  const margin = (eye) => {
    let min = 100;
    for (let k = 1; k <= 6; k++) {
      v.lerpVectors(center, eye, k / 6);
      const l = t.nearest(v.x, v.z, q, v.y);
      const station = Math.min(Math.abs(q.s - p.s), t.length - Math.abs(q.s - p.s));
      if (station > 12) continue;
      min = Math.min(min, t.boundaryAt(q, Math.sign(l)) - Math.abs(l));
    }
    return min;
  };
  for (let i = 0; i < 81; i++) {
    t.at((i * t.length) / 81, p);
    for (const side of [-1, 1])
      for (let j = 0; j < 36; j++) {
        const a = (j * Math.PI) / 18;
        const sin = Math.sin(a),
          cos = Math.cos(a);
        right.set(cos * p.nx + sin * p.tx, 0, cos * p.nz + sin * p.tz);
        forward.set(cos * p.tx - sin * p.nx, 0, cos * p.tz - sin * p.nz);
        const buffer = Math.abs(cos) * 1.04 + Math.abs(sin) * 2.67;
        const l = side * (t.boundaryAt(p, side) - buffer);
        center.set(p.x + l * p.nx, p.y + 0.42 + l * p.bank, p.z + l * p.nz);
        eye.copy(center).addScaledVector(forward, -5.64);
        eye.y += 1.31;
        gaze.copy(center).addScaledVector(forward, 8.9);
        gaze.y -= 0.64;
        up.set(0, 1, 0);
        const prev = margin(eye);
        r.n++;
        if (prev < 0.28) r.blocked++;
        if (c.constrain(t, p.s, center, eye, gaze, up)) r.clamped++;
        const after = margin(eye);
        if (after < 0.28) {
          r.still++;
          if (r.err.length < 3) r.err.push([i, j, side, +prev.toFixed(3), +after.toFixed(3)]);
        }
        r.smallestMargin = Math.min(r.smallestMargin, after);
        r.closest = Math.min(r.closest, eye.distanceTo(center));
        r.maxRise = Math.max(r.maxRise, eye.y - center.y);
        map.position.copy(eye);
        map.up.copy(up);
        map.lookAt(gaze);
        map.updateMatrixWorld(true);
        let worst = 0;
        for (const x of [-1, 1])
          for (const z of [-2.54, 2.68])
            for (const y of [-0.42, 0.55]) {
              P.copy(center).addScaledVector(forward, z).addScaledVector(right, x);
              P.y += y;
              P.project(map);
              worst = Math.max(worst, Math.abs(P.x), Math.abs(P.y));
            }
        r.maxProjection = Math.max(worst, r.maxProjection);
        if (worst >= 1) r.clip++;
        if (P.copy(center).project(map).lengthSq() > 4) r.subject++;
      }
  }
  console.log(JSON.stringify(r));
}
