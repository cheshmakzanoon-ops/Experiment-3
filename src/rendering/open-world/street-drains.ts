import * as T from 'three';
import type { PavingBatch } from './festival-footway.ts';

export const DRAIN_PITCH = 19.4;
export const DRAIN_START = 6.1;
const open = 0.284;
const frame = 0.31;
const bed = -0.027;
const inside = 0.024;
const outside = 0.116;
const bars = 11;

type Corner = [number, number, number];

/** Replace a section of the 140 mm channel with an actual slotted casting.
 * The tyre rides on the same grade as the surrounding footway. Only the air
 * between the ribs is recessed. Never put a slot across a crossing ramp or
 * across a change of grade between two stations. All faces stay in the
 * paving batch, with a reserved UV strip for the iron and the silt bed. */
export function drainChannel(
  batch: PavingBatch,
  side: number,
  start: number,
  end: number,
  a: T.Vector3,
  b: T.Vector3,
  c: T.Vector3,
  d: T.Vector3,
) {
  const first =
    DRAIN_START + DRAIN_PITCH * Math.ceil((start + frame + 0.01 - DRAIN_START) / DRAIN_PITCH);
  if (first + frame + 0.01 >= end) return false;
  const points = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
  const normal = new T.Vector3(),
    delta = new T.Vector3();
  const draw = (chart: number, ...corners: [Corner, Corner, Corner, Corner]) => {
    for (let i = 0; i < 4; i++) {
      const [x, s, y] = corners[i],
        t = (s - start) / (end - start),
        u = x / 0.14;
      points[i].lerpVectors(a, b, u).lerp(delta.lerpVectors(c, d, u), t);
      points[i].y += y;
    }
    normal
      .subVectors(points[2], points[0])
      .cross(delta.subVectors(points[1], points[0]))
      .normalize();
    if (side < 0) normal.negate();
    const put = (i: number) => {
      const p = points[i];
      return batch.vertex(
        p.x,
        p.y,
        p.z,
        chart + corners[i][0],
        corners[i][1],
        normal.x,
        normal.y,
        normal.z,
      );
    };
    if (side > 0) batch.quad(put(0), put(1), put(2), put(3));
    else batch.quad(put(1), put(0), put(3), put(2));
  };
  const top = (chart: number, x: number, w: number, s: number, e: number, y = 0) =>
    draw(chart, [x, s, y], [w, s, y], [x, e, y], [w, e, y]);
  const shoulder = (s: number, y: number, h: number) =>
    draw(-13, [inside, s, y], [outside, s, y], [inside, s, h], [outside, s, h]);
  let cursor = start;
  for (let at = first; at + frame + 0.01 < end; at += DRAIN_PITCH) {
    const lo = at - open,
      hi = at + open;
    top(0, 0, 0.14, cursor, at - frame);
    top(-12, 0, 0.14, at - frame, lo);
    top(-12, 0, inside, lo, hi);
    top(-12, outside, 0.14, lo, hi);
    top(-12, 0, 0.14, hi, at + frame);
    top(-14, inside, outside, lo, hi, bed);
    draw(-13, [inside, lo, 0], [inside, lo, bed], [inside, hi, 0], [inside, hi, bed]);
    draw(-13, [outside, lo, bed], [outside, lo, 0], [outside, hi, bed], [outside, hi, 0]);
    shoulder(lo, 0, bed);
    shoulder(hi, bed, 0);
    for (let j = 1; j <= bars; j++) {
      const s = lo + ((hi - lo) * j) / (bars + 1);
      top(-11, inside, outside, s - 0.0085, s + 0.0085);
      shoulder(s - 0.0085, bed, 0);
      shoulder(s + 0.0085, 0, bed);
    }
    cursor = at + frame;
  }
  top(0, 0, 0.14, cursor, end);
  return true;
}
