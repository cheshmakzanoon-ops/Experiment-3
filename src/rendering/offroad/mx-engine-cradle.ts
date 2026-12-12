import * as T from 'three';
import type { RiderDetail } from '../rider.ts';

type Section = [offset: number, y: number, z: number, width: number, depth: number];

/** The cradle follows the sump. Round steel on the two-stroke, swaged
 * alloy with wide flats and rolled corners on the four-stroke. Sections
 * are square to the centreline, including the tight return by the pivot. */
export function mxCradleRail(
  side: number, head: T.Vector3, steel: boolean, detail: RiderDetail,
) {
  const sections: Section[] = [
    [0.061, head.y - 0.041, head.z - 0.037, 0.018, 0.031],
    [0.071, head.y - 0.089, head.z - 0.058, 0.016, 0.027],
    [0.089, -0.153, 0.263, 0.014, 0.021],
    [0.096, -0.301, 0.194, 0.015, 0.020],
    [0.097, -0.348, 0.173, 0.015, 0.021],
    [0.098, -0.409, 0.146, 0.015, 0.022],
    [0.098, -0.444, 0.127, 0.016, 0.021],
    [0.098, -0.468, 0.106, 0.016, 0.021],
    [0.098, -0.485, 0.080, 0.016, 0.021],
    [0.098, -0.493, 0.049, 0.015, 0.020],
    [0.098, -0.496, 0.006, 0.014, 0.018],
    [0.098, -0.496, -0.118, 0.014, 0.018],
    [0.098, -0.493, -0.144, 0.015, 0.018],
    [0.099, -0.481, -0.169, 0.016, 0.020],
    [0.101, -0.455, -0.187, 0.017, 0.022],
    [0.104, -0.421, -0.194, 0.017, 0.025],
    [0.106, -0.367, -0.196, 0.019, 0.028],
    [0.109, -0.297, -0.187, 0.020, 0.033],
  ];
  const rings = detail === 'high' ? sections :
    sections.filter((_, i) => [0, 2, 3, 5, 7, 9, 11, 13, 15, 17].includes(i));
  const sides = detail === 'high' ? 10 : 6;
  const stride = sides + 1;
  const p: number[] = [], uv: number[] = [], ix: number[] = [];
  const direction = new T.Vector3(), across = new T.Vector3(), depth = new T.Vector3();
  const centre = new T.Vector3(), prev = new T.Vector3(), vertex = new T.Vector3();
  const axis = new T.Vector3(1, 0, 0);
  const profile = (n: number) => steel ? n : Math.sign(n) * Math.abs(n) ** 0.43;
  let length = 0;
  for (const [i, [offset, y, z, width, height]] of rings.entries()) {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(i + 1, rings.length - 1)];
    centre.set(side * offset, y, z);
    if (i) length += centre.distanceTo(prev);
    prev.copy(centre);
    direction.set(side * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]).normalize();
    depth.crossVectors(direction, axis).normalize();
    across.crossVectors(depth, direction);
    for (let j = 0; j <= sides; j++) {
      const phase = (2 * Math.PI * (j % sides)) / sides;
      const radius = 0.013 + 0.004 * T.MathUtils.smoothstep(height, 0.021, 0.032);
      vertex.copy(centre)
        .addScaledVector(across, profile(Math.cos(phase)) * (steel ? radius : width))
        .addScaledVector(depth, profile(Math.sin(phase)) * (steel ? radius : height));
      p.push(vertex.x, vertex.y, vertex.z);
      uv.push(length, j / sides);
      if (!i || !j) continue;
      const k = (i - 1) * stride + j - 1;
      ix.push(k, k + 1, k + stride, k + 1, k + 1 + stride, k + stride);
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    const end = (rings.length - 1) * stride;
    ix.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  for (let i = 0; i < rings.length; i++) {
    const k = i * stride;
    vertex.fromBufferAttribute(n, k).add(prev.fromBufferAttribute(n, k + sides)).normalize();
    n.setXYZ(k, vertex.x, vertex.y, vertex.z);
    n.setXYZ(k + sides, vertex.x, vertex.y, vertex.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Thermoplastic return around the sump. The narrow flange follows both
 * lower rails, and the upturned ends shield the water pump and the pivot.
 * Recessed drainage windows are cut through both skins. */
function shieldPoint(side: number, u: number, v: number, inset: number, out: T.Vector3) {
  const front = T.MathUtils.smoothstep(u, 0.61, 1);
  const tail = 1 - T.MathUtils.smoothstep(u, 0, 0.38);
  const arch = Math.sin(Math.PI * u);
  const rib = Math.sin(Math.PI * v);
  const z = -0.189 + 0.336 * u + (tail - front) * 0.014 * v;
  const y = -0.522 + 0.069 * front ** 2 + 0.052 * tail ** 2 +
    v * (0.057 + 0.031 * front + 0.012 * tail - 0.012 * arch);
  const width = 0.102 + 0.019 * T.MathUtils.smoothstep(v, 0, 0.45) +
    0.006 * rib + 0.004 * front;
  return out.set(side * (width - inset), y, z);
}

export function mxSumpReturn(side: number, detail: 'high' | 'mid') {
  const high = detail === 'high';
  const rows = high ? 4 : 2, cols = high ? 10 : 6;
  const band = cols + 1, layer = (rows + 1) * band;
  const positions: number[] = [], indices: number[] = [], uv: number[] = [];
  const p = new T.Vector3();
  for (const inset of [0, 0.004]) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        shieldPoint(side, i / cols, j / rows, inset, p);
        positions.push(p.x, p.y, p.z);
        uv.push(i / cols, j / rows);
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number) => {
    if (side > 0) indices.push(a, b, c, a, c, d);
    else indices.push(a, d, c, a, c, b);
  };
  const solid = (i: number, j: number) => i >= 0 && j >= 0 && i < cols && j < rows &&
    !(high && j === 2 && (i === 2 || i === 4 || i === 6));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (!solid(i, j)) continue;
      const a = i + j * band, b = a + band, c = b + 1, d = a + 1;
      quad(a, b, c, d);
      quad(d + layer, c + layer, b + layer, a + layer);
      if (!solid(i - 1, j)) quad(b, a, a + layer, b + layer);
      if (!solid(i, j + 1)) quad(c, b, b + layer, c + layer);
      if (!solid(i + 1, j)) quad(d, c, c + layer, d + layer);
      if (!solid(i, j - 1)) quad(a, d, d + layer, a + layer);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function mxSumpFasteners(side: number) {
  return [0.1, 0.9].map(u => shieldPoint(side, u, 0.75, 0, new T.Vector3()));
}
