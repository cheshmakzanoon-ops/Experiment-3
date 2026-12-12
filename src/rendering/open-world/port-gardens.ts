import * as T from 'three';
import { carvedGroundHeight } from '../../simulation/open-world/ground-height.ts';
import { hash01 } from '../../simulation/open-world/noise.ts';
import { StructureGrid, type Structure } from '../../simulation/open-world/placement.ts';
import { roadCandidates } from '../../simulation/open-world/road-network.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { PortReturn } from './port-canopies.ts';
import type { Terrace } from './port-terraces.ts';

export interface PortGarden {
  x: number;
  y: number;
  z: number;
  yaw: number;
  treeHeight: number;
  seed: number;
}

/** Small planted islands follow the public edges of the wider courts.
 * Leave a clear walkway between the café seats and the planter. */
export function portGardens(
  world: OpenWorld,
  structures: readonly Structure[],
  returns: readonly PortReturn[],
  terraces: readonly Terrace[],
) {
  const grid = new StructureGrid(structures),
    roads = roadCandidates();
  const plan: PortGarden[] = [];
  const plant = (x: number, z: number, yaw: number, height: number) => {
    const c = Math.cos(yaw),
      n = Math.sin(yaw);
    if (
      grid.blocks(x, z, 2.85) ||
      world.network.covering(x, z, NaN, 2.8, roads) ||
      world.field.flatWeight('town', x, z) < 0.92 ||
      plan.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 7.4 ** 2) ||
      terraces.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 3.97 ** 2)
    )
      return false;
    const y = carvedGroundHeight(world.carver, x, z);
    let flat = true;
    for (const q of [-1, 1])
      for (const r of [-1, 1]) {
        const h = carvedGroundHeight(
          world.carver,
          x + q * c * 1.6 + n * r,
          z - q * n * 1.6 + c * r,
        );
        if (Math.abs(h - y) > 0.095) flat = false;
      }
    if (!flat) return false;
    const seed = hash01(Math.round(x), Math.round(z), 279);
    plan.push({ x, y, z, yaw, treeHeight: height + seed * 2.31, seed });
    return true;
  };
  for (const { centre, yaw, nearEnd, building: s } of returns) {
    const c = Math.cos(yaw),
      n = Math.sin(yaw);
    const area = hash01(Math.round(centre.x), Math.round(centre.z), 173);
    for (let i = 0; i < 2; i++) {
      if (i && (s.hz < 6.8 || area < 0.38)) continue;
      // On sloping returns, move the whole island back into the court
      // instead of tilting seats or burying one end of the plinth.
      for (let trial = 0; trial < 2; trial++) {
        const u = nearEnd * (s.hz - 2.1 - 8.35 * i - 4.15 * trial);
        const out = 7.26 + area * 1.7 + 3.39 * trial;
        const x = centre.x + c * u + n * out,
          z = centre.z - n * u + c * out;
        if (plant(x, z, yaw, 4.96)) break;
      }
    }
  }
  // Inside the wider town blocks, an avenue of seated islands follows
  // the natural slope of the square parallel to the seafront. Leave the
  // middle of the court and both entrances open.
  if (returns.length) {
    const p = trackPoint();
    for (const edge of world.network.edges) {
      if (edge.roadClass !== 'town') continue;
      for (let along = 67; along < edge.length - 54; along += 109) {
        world.network.at(edge.offset + along, p);
        if (Math.abs(p.tx) < 0.98) continue;
        const spread = hash01(edge.index, along, 537);
        const yaw = Math.atan2(-p.tz, p.tx);
        for (const side of [-1, 1]) {
          if (side > 0 && spread < 0.61) continue;
          const v = side * (40 + spread * 8) * Math.sign(p.tx);
          const cx = p.x + v * p.nx,
            cz = p.z + v * p.nz;
          if (!returns.some((f) => (f.centre.x - cx) ** 2 + (f.centre.z - cz) ** 2 < 42 ** 2))
            continue;
          for (let j = -1; j <= 1; j++) {
            const u = j * (9.76 + spread);
            plant(cx + u * p.tx, cz + u * p.tz, yaw, 7.6);
          }
        }
      }
    }
  }
  return plan;
}

/** Compact sculpted flower mound. Tilted broad leaves, a lower layer of
 * shaded foliage and projecting five-petal florets share one colour batch. */
export function portFlowers() {
  const p: number[] = [],
    n: number[] = [],
    c: number[] = [],
    index: number[] = [];
  const point = (
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const inv = 1 / Math.hypot(nx, 1, nz);
    p.push(x, y, z);
    n.push(nx * inv, inv, nz * inv);
    c.push(r, g, b);
  };
  for (let i = 0; i < 24; i++) {
    const a = i * 2.39996,
      co = Math.cos(a),
      si = Math.sin(a),
      r = 0.18 + 0.18 * hash01(i, 3, 24);
    const h = 0.13 + 0.16 * hash01(i, 4, 71);
    const base = p.length / 3;
    point(co * r * 0.26, 0.012, si * r * 0.26, co, si, 0.032, 0.052, 0.015);
    point(
      co * r * 0.61 - 0.065 * si,
      h,
      si * r * 0.61 + 0.065 * co,
      co - 0.6 * si,
      si + 0.6 * co,
      0.052,
      0.12,
      0.022,
    );
    point(co * r, 0.68 * h, si * r, co, si, 0.082, 0.217, 0.055);
    point(
      co * r * 0.61 + 0.065 * si,
      h,
      si * r * 0.61 - 0.065 * co,
      co + 0.6 * si,
      si - 0.6 * co,
      0.043,
      0.147,
      0.036,
    );
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 2.39996,
      r = 0.175 * Math.sqrt(i / 6),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    const h = 0.234 + hash01(i, 1, 163) * 0.114;
    const base = p.length / 3;
    point(x, h - 0.023, z, 0, 0, 0.92, 0.44, 0.067);
    for (let j = 0; j < 10; j++) {
      const angle = a + (j * Math.PI) / 5;
      const co = Math.cos(angle),
        si = Math.sin(angle),
        radius = j % 2 ? 0.037 : 0.069;
      point(
        x + radius * co,
        h + (j % 2 ? 0 : 0.023),
        z + radius * si,
        co,
        si,
        0.92,
        j % 2 ? 0.082 : 0.18,
        0.075,
      );
      index.push(base, base + 1 + ((j + 1) % 10), base + 1 + j);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  return g.setIndex(index);
}

/** A wrought iron rail, returns and shallow platform. Its slender elements
 * present a web on the face and on each return, not a floating painted mask.
 * This is a two-sided component of the existing stone/iron street batch. */
export function galleryRail() {
  const p: number[] = [],
    c: number[] = [],
    idx: number[] = [];
  const iron = new T.Color(0x3c443e),
    stone = new T.Color(0xd8cbb2),
    copper = new T.Color(0x837257);
  const quad = (a: number[], b: number[], d: number[], e: number[], colour = iron) => {
    const start = p.length / 3;
    p.push(...a, ...b, ...d, ...e);
    for (let i = 0; i < 4; i++) c.push(colour.r, colour.g, colour.b);
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const width = 0.5;
  quad([-width, 0, 0], [-width, 0, 1], [width, 0, 1], [width, 0, 0], stone);
  quad([-width, -0.12, 1], [width, -0.12, 1], [width, 0, 1], [-width, 0, 1], stone);
  for (const y of [0.97, 0.088]) {
    const tint = y > 0.7 ? copper : iron;
    quad(
      [-0.478, y, 0.96],
      [0.478, y, 0.96],
      [0.478, y + 0.048, 0.96],
      [-0.478, y + 0.048, 0.96],
      tint,
    );
    quad(
      [-0.478, y + 0.048, 0.9],
      [-0.478, y + 0.048, 0.96],
      [0.478, y + 0.048, 0.96],
      [0.478, y + 0.048, 0.9],
      tint,
    );
    for (const side of [-1, 1]) {
      const x = 0.476 * side;
      quad([x, y, 0], [x, y, 0.96], [x, y + 0.048, 0.96], [x, y + 0.048, 0], tint);
    }
  }
  for (let i = 0; i <= 12; i++) {
    const x = (i - 6) * 0.078;
    const w = i % 3 ? 0.005 : 0.009;
    quad([x - w, 0, 0.942], [x + w, 0, 0.942], [x + w, 0.982, 0.942], [x - w, 0.982, 0.942]);
    if (i % 3 !== 0)
      quad([x, 0.334, 0.95], [x + 0.019, 0.497, 0.95], [x, 0.655, 0.95], [x - 0.019, 0.497, 0.95]);
  }
  for (const side of [-1, 1]) {
    const x = side * 0.5;
    quad([x, -0.12, 0], [x, -0.12, 1], [x, 0, 1], [x, 0, 0], stone);
    for (let i = 1; i <= 4; i++) {
      const u = i * 0.232;
      quad(
        [x * 0.94, 0, u - 0.022],
        [x * 0.94, 0, u + 0.022],
        [x * 0.94, 0.985, u + 0.022],
        [x * 0.94, 0.985, u - 0.022],
      );
    }
    quad(
      [x * 0.67, -0.52, 0.034],
      [x * 0.67, -0.111, 0.8],
      [x * 0.67, -0.111, 0.68],
      [x * 0.67, -0.43, 0.034],
      iron,
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
