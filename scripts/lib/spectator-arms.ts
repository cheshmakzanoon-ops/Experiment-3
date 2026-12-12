import type { SculptedMesh } from './human-sculpt.ts';

/** Cross-section in the seated sculpt frame, metres. Pitch measures the
 * section normal from down (upper arm) towards +Z (forearm). The extra
 * loops at the olecranon and the wrist keep their shape during flexion. */
type Ring = [x: number, y: number, z: number, across: number, depth: number, pitch: number];
const arm: Ring[] = [
  [0.149, 0.528, -0.087, 0.031, 0.031, 0.02],
  [0.161, 0.504, -0.088, 0.047, 0.052, 0.02],
  [0.171, 0.477, -0.088, 0.054, 0.058, 0.02],
  [0.176, 0.451, -0.085, 0.056, 0.058, 0.04],
  [0.181, 0.419, -0.081, 0.053, 0.054, 0.14],
  [0.185, 0.386, -0.074, 0.051, 0.051, 0.17],
  [0.186, 0.352, -0.066, 0.046, 0.049, 0.19],
  [0.188, 0.313, -0.059, 0.041, 0.044, 0.21],
  [0.19, 0.288, -0.054, 0.037, 0.039, 0.22],
  [0.191, 0.264, -0.047, 0.036, 0.037, 0.33],
  [0.191, 0.247, -0.036, 0.037, 0.035, 0.68],
  [0.188, 0.236, -0.018, 0.039, 0.035, 1.05],
  [0.181, 0.229, 0.008, 0.039, 0.036, 1.29],
  [0.174, 0.223, 0.039, 0.037, 0.034, 1.36],
  [0.164, 0.215, 0.078, 0.032, 0.029, 1.41],
  [0.149, 0.209, 0.122, 0.027, 0.022, 1.46],
  [0.137, 0.206, 0.158, 0.026, 0.018, 1.49],
  [0.131, 0.204, 0.178, 0.028, 0.017, 1.49],
  [0.124, 0.203, 0.2, 0.035, 0.018, 1.5],
  [0.121, 0.202, 0.221, 0.038, 0.016, 1.49],
  [0.12, 0.201, 0.235, 0.036, 0.012, 1.46],
  [0.12, 0.199, 0.247, 0.032, 0.008, 1.41],
];

/** Four individually tapered fingers. Successive knuckles fold towards the
 * knee. Their MCP joints follow the arch of the palm rather than a flat row. */
function finger(index: number): Ring[] {
  const x = 0.12 + (index - 1.5) * 0.018;
  const y = 0.202 - 0.0019 * Math.abs(index - 1.25);
  const z = 0.231 - 0.002 * Math.abs(index - 1);
  const length = [0.068, 0.075, 0.069, 0.056][index];
  const radius = [0.0107, 0.0103, 0.0097, 0.0088][index];
  const spread = (index - 1.5) * 0.0019 - 0.0024;
  const curl = 0.016 + index * 0.0027;
  const knot = (t: number, r: number): Ring => [
    x + t * spread,
    y - curl * (0.04 * t + 0.67 * t * t + 0.29 * t * t * t),
    z + length * t,
    radius * r,
    radius * r * 0.92,
    1.56 - 0.65 * t,
  ];
  return [
    knot(-0.09, 1.12),
    knot(0.09, 1.04),
    knot(0.43, 0.94),
    knot(0.73, 0.78),
    knot(0.92, 0.77),
    knot(1, 0.42),
  ];
}

const thumb: Ring[] = [
  [0.112, 0.202, 0.18, 0.014, 0.015, 1.55],
  [0.101, 0.199, 0.193, 0.015, 0.016, 1.48],
  [0.089, 0.195, 0.206, 0.013, 0.014, 1.41],
  [0.082, 0.191, 0.22, 0.011, 0.012, 1.38],
  [0.076, 0.189, 0.235, 0.01, 0.01, 1.44],
  [0.076, 0.189, 0.242, 0.005, 0.005, 1.5],
];

/** Both arms in 1,600 triangles including ten separately closed digits.
 * The loft replaces the SDF at close range only. Keep the same elbow,
 * accessory and standing rig, so supporting props do not need another draw. */
export function spectatorArms(slim: boolean, bend: number[]): SculptedMesh {
  // Constant coordinates per cross-section keep an even crease and sleeve
  // hem on a bent elbow. The former nearest-bone projection jumped at the
  // inside of a joint, reversing the derivative on occasional triangles.
  const coordinates = [
    0, 0.02, 0.055, 0.1, 0.16, 0.227, 0.292, 0.367, 0.41, 0.451, 0.5, 0.545, 0.59, 0.65, 0.728,
    0.808, 0.89, 0.92, 0.955, 0.979, 0.992, 1,
  ];
  const p: number[] = [],
    indices: number[] = [];
  for (const side of [-1, 1]) {
    const face = (a: number, b: number, c: number) => {
      if (side === 1) indices.push(a, b, c);
      else indices.push(a, c, b);
    };
    const scale = slim ? 0.913 : 1;
    const vertex = (x: number, y: number, z: number) => {
      const i = p.length / 3;
      const along = Math.max(0, Math.min(1, (0.173 - z) / 0.2));
      p.push(side * (x - (slim ? 0.016 : 0) * along), y, z);
      return i;
    };
    const section = (rings: Ring[], segments: number, coordinate?: number[], tipMark = 1) => {
      const first = p.length / 3;
      for (const [ring, [x, y, z, w, d, a]] of rings.entries()) {
        const start = p.length / 3;
        for (let j = 0; j < segments; j++) {
          bend.push(coordinate?.[ring] ?? tipMark);
          const angle = (j * Math.PI * 2) / segments;
          const depth = d * Math.sin(angle) * scale;
          const id = vertex(
            x + w * scale * Math.cos(angle),
            y + depth * Math.sin(a),
            z + depth * Math.cos(a),
          );
          if (start > first) {
            const next = start + ((j + 1) % segments);
            face(id - segments, next - segments, id);
            face(id, next - segments, next);
          }
        }
      }
      const last = p.length / 3 - segments;
      const cap = (r: Ring, sign: number) => {
        const [x, y, z, , d, a] = r;
        return vertex(x, y - sign * 0.42 * d * Math.cos(a), z + sign * 0.42 * d * Math.sin(a));
      };
      const base = cap(rings[0], -1),
        tip = cap(rings[rings.length - 1], 1);
      bend.push(coordinate?.[0] ?? tipMark, tipMark);
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        face(base, first + next, first + i);
        face(tip, last + i, last + next);
      }
    };
    section(arm, 10, coordinates);
    for (let i = 0; i < 4; i++) section(finger(i), 6);
    // One unused hand coordinate identifies the thumb after the wrist
    // blend (t > .925) without spending another vertex attribute.
    section(thumb, 6, undefined, 241 / 255);
  }
  const n = new Float32Array(p.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3;
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    for (const id of [a, b, c]) {
      n[id] += x;
      n[id + 1] += y;
      n[id + 2] += z;
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const length = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (!length) throw new Error('Degenerate spectator arm');
    n[i] /= length;
    n[i + 1] /= length;
    n[i + 2] /= length;
  }
  return { positions: new Float32Array(p), normals: n, indices: new Uint32Array(indices) };
}
