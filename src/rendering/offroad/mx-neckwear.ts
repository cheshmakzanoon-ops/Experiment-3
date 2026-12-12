import * as T from 'three';
import type { RiderDetail } from '../rider.ts';

// Height, fore-aft centre, half-width, front and rear radius (metres),
// and knit dye. The last rings tuck under the turned helmet padding.
type Row = readonly [number, number, number, number, number, number];
const GAITER: readonly Row[] = [
  [0.484, 0.022, 0.137, 0.085, 0.08, 0x1a1d1f],
  [0.514, 0.023, 0.107, 0.078, 0.071, 0x303638],
  [0.533, 0.026, 0.087, 0.07, 0.067, 0x242a2f],
  [0.544, 0.029, 0.078, 0.065, 0.065, 0x181d21],
  [0.553, 0.03, 0.076, 0.066, 0.063, 0x434950],
  [0.559, 0.031, 0.07, 0.06, 0.06, 0x272b30],
  [0.566, 0.032, 0.073, 0.061, 0.063, 0x3b4248],
  [0.576, 0.033, 0.067, 0.057, 0.06, 0x23272c],
  [0.592, 0.035, 0.065, 0.056, 0.059, 0x1a1d20],
  [0.627, 0.036, 0.06, 0.053, 0.056, 0x131416],
];
const COLLAR: readonly Row[] = [
  [0.505, 0.024, 0.122, 0.084, 0.079, 0x1c2024],
  [0.522, 0.025, 0.11, 0.081, 0.074, 0x353a42],
  [0.536, 0.026, 0.096, 0.076, 0.072, 0x22282c],
  [0.541, 0.027, 0.094, 0.075, 0.071, 0x4f5961],
  [0.545, 0.028, 0.09, 0.072, 0.069, 0x2b333b],
  [0.542, 0.029, 0.074, 0.06, 0.056, 0x141a1f],
];
// Helmet-local coordinates. A flared foam edge sits below the shell and
// cups the base of the skull, which rotates independently of the gaiter.
const LINER: readonly Row[] = [
  [0.009, 0.005, 0.049, 0.042, 0.044, 0],
  [0.012, 0.005, 0.066, 0.056, 0.062, 0],
  [0.024, 0.008, 0.078, 0.064, 0.07, 0],
  [0.042, 0.012, 0.083, 0.076, 0.081, 0],
  [0.058, 0.015, 0.086, 0.085, 0.088, 0],
  [0.103, 0.02, 0.092, 0.11, 0.097, 0],
];

/** The jersey opening drapes downhill to the breastbone, with folds
 * running around the neck towards the nape. The helmet roll overlaps
 * that fabric instead of leaving a bare joint as the rider looks up. */
export function mxNeckwear(detail: RiderDetail, kind: 'gaiter' | 'collar' | 'liner') {
  const fabric = kind !== 'liner';
  const rows = kind === 'gaiter' ? GAITER : kind === 'collar' ? COLLAR : LINER;
  const sides = detail === 'high' ? 20 : detail === 'mid' ? 14 : 8;
  const vertices: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    uv: number[] = [];
  const dye = new T.Color();
  let ring = 0;
  for (let i = 0; i < rows.length; i++) {
    if (detail === 'far' && i % 2 && i < rows.length - 1) continue;
    const [y, centre, width, front, back, tone] = rows[i];
    dye.setHex(tone);
    for (let j = 0; j <= sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const throat = Math.max(0, s);
      const fall = fabric ? 0.007 * s + 0.006 * throat ** 3 : 0.016 * throat + 0.003 * c * c;
      const fold = fabric ? 0.003 * Math.sin(3 * angle + 27 * y) : 0;
      // Paired raised neck muscles run from behind each ear towards
      // the inner clavicle, with a shallow hollow low in the throat.
      const ridge = (s - 0.51 + 3.5 * (y - 0.54)) / 0.28;
      const drape = fabric ? 0.005 * Math.exp(-ridge * ridge) - 0.003 * throat ** 4 : 0;
      vertices.push(
        c * (width + drape),
        y - fall + fold,
        centre + s * ((s > 0 ? front : back) + drape),
      );
      uv.push(j / sides, i / (rows.length - 1));
      if (fabric) colors.push(dye.r, dye.g, dye.b);
      if (ring && j) {
        const d = ring * (sides + 1) + j,
          b = d - sides - 1;
        indices.push(b - 1, d - 1, b, b, d - 1, d);
      }
    }
    ring++;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (fabric) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Join the two normal samples at the UV seam before skinning.
  const normals = g.getAttribute('normal');
  const n = new T.Vector3(),
    other = new T.Vector3();
  for (let i = 0; i < ring; i++) {
    const a = i * (sides + 1),
      b = a + sides;
    n.fromBufferAttribute(normals, a).add(other.fromBufferAttribute(normals, b)).normalize();
    for (const v of [a, b]) normals.setXYZ(v, n.x, n.y, n.z);
  }
  return g;
}
