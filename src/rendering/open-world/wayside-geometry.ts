import * as T from 'three';
import { hash01 } from '../../simulation/open-world/noise.ts';

/** A tuft of ribwort and flowering meadow herbs. Thin jointed stems end
 * at their actual heads. Angle and height vary within the tuft, including
 * the radial leaf fans that obscure the bare roots. */
export function waysideHerbs() {
  const p: number[] = [],
    n: number[] = [],
    c: number[] = [],
    index: number[] = [];
  const add = (
    x: number,
    y: number,
    z: number,
    d: number,
    w: number,
    r: number,
    g: number,
    b: number,
  ) => {
    p.push(x, y, z);
    const inv = 1 / Math.hypot(d, w, 1);
    n.push(d * inv, inv, w * inv);
    c.push(r, g, b);
  };
  for (let i = 0; i < 27; i++) {
    const a = i * 2.399963;
    const x = Math.cos(a),
      z = Math.sin(a);
    const d = 0.16 + 0.169 * hash01(i, 11, 77);
    const h = 0.18 + 0.35 * hash01(i, 11, 78);
    const w = 0.023 + 0.016 * hash01(i, 11, 79);
    const base = p.length / 3;
    add(x * 0.053 - z * w, 0, z * 0.053 + x * w, x, z, 0.026, 0.052, 0.015);
    add(x * 0.053 + z * w, 0, z * 0.053 - x * w, x, z, 0.037, 0.081, 0.017);
    add(d * x, h, d * z, 0.31 * x, 0.31 * z, 0.195, 0.269, 0.082);
    index.push(base, base + 1, base + 2);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 2.399963 + 0.58;
    const x = Math.cos(a),
      z = Math.sin(a);
    const r = 0.127 + 0.22 * hash01(i, 4, 71);
    const h = 0.53 + 0.42 * hash01(i, 3, 78);
    const width = 0.029 + 0.021 * hash01(i, 3, 79);
    const bx = x * r,
      bz = z * r;
    const base = p.length / 3;
    for (const side of [-1, 1])
      add(bx * 0.43 - z * side * 0.009, 0, bz * 0.43 + x * side * 0.009, x, z, 0.048, 0.087, 0.017);
    for (const side of [-1, 1])
      add(bx - z * side * 0.005, h, bz + x * side * 0.005, x, z, 0.172, 0.239, 0.052);
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    // A small branching stem and a tilted umbel.
    add(bx, h + 0.034, bz, x * 0.6, z * 0.6, 0.83, 0.69, 0.28);
    for (let j = 0; j < 5; j++) {
      const angle = a + (2 * Math.PI * j) / 5,
        co = Math.cos(angle),
        si = Math.sin(angle);
      add(
        bx + width * co,
        h + 0.006 + 0.021 * co,
        bz + width * si,
        0.78 * co,
        0.78 * si,
        0.91,
        0.85,
        0.73,
      );
      index.push(base + 4, base + 5 + ((j + 1) % 5), base + 5 + j);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  return g.setIndex(index);
}

/** Jointed limestone fragments, cut from a common bedding plane and
 * partly buried. Repeated vertices use the same offsets before computing
 * separate facet normals, so no crack opens between neighbouring faces. */
export function waysideScree() {
  const g = new T.DodecahedronGeometry(0.585, 0);
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const weather = hash01(Math.round(x * 813 + z * 284), Math.round(y * 283 + z * 71), 194) - 0.5;
    const h = Math.min(0.476, y + weather * 0.22) + 0.13 * x - 0.15 * z + 0.095;
    p.setXYZ(i, x * 0.937 + 0.123 * y, h, z * 0.788 - 0.136 * x + weather * 0.151);
    const light = 0.47 + 0.51 * T.MathUtils.smoothstep(h, -0.21, 0.32);
    colors.set([light, light * 0.99, light * 0.95], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Low-tier scrub keeps a divided, three-lobed contour on machines
 * without the photographic flowering shrub. */
export function waysideScrub() {
  const p: number[] = [],
    c: number[] = [],
    n: number[] = [];
  const lobe = new T.IcosahedronGeometry(1, 0);
  const src = lobe.getAttribute('position');
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 0.265,
      z = Math.sin(k * 3.6 + 2.3) * 0.15;
    const height = [0.35, 0.55, 0.412][k];
    for (let i = 0; i < src.count; i++) {
      const a = src.getX(i),
        b = src.getY(i),
        d = src.getZ(i);
      p.push(x + a * 0.312, (b + 0.87) * height, z + d * 0.386);
      const inv = 1 / Math.hypot(a, b + 0.84, d);
      n.push(a * inv, (b + 0.84) * inv, d * inv);
      const f = 0.57 + 0.43 * b;
      c.push(f * 0.117, f * 0.209, f * 0.049);
    }
  }
  lobe.dispose();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  return g;
}
