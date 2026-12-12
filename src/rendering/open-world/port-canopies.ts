import * as T from 'three';
import {
  frontageBays,
  StructureGrid,
  type Structure,
} from '../../simulation/open-world/placement.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';

/** Folded canvas in a frame one bay wide. Only the scalloped, free lower
 * edge responds to the same coastal wind field as the parasols. */
export function shopCanopy(colour: number, striped: boolean) {
  const vertices: number[] = [],
    uv: number[] = [],
    colours: number[] = [],
    triangles: number[] = [];
  const canvas = new T.Color(colour);
  const linen = new T.Color(0xf4e3bf);
  const parts = 11,
    low = -0.255;
  for (let i = 0; i < parts; i++) {
    const c = striped && i % 2 ? linen : canvas;
    const l = i / parts - 0.5,
      r = (i + 1) / parts - 0.5;
    const point = (u: number, v: number, w: number, free = false) => {
      vertices.push(u, v, w);
      colours.push(c.r, c.g, c.b);
      uv.push(u + 0.5, free ? (low - v) / 0.88 : 0);
    };
    const start = vertices.length / 3;
    point(l, 0, 0);
    point(l, low, 1);
    point(r, low, 1);
    point(r, 0, 0);
    point(l, low, 1);
    point(l, low - 0.115, 1, true);
    point((l + r) / 2, low - 0.157, 1, true);
    point(r, low - 0.115, 1, true);
    point(r, low, 1);
    triangles.push(
      start,
      start + 1,
      start + 2,
      start,
      start + 2,
      start + 3,
      start + 4,
      start + 5,
      start + 6,
      start + 4,
      start + 6,
      start + 8,
      start + 8,
      start + 6,
      start + 7,
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

export interface PortReturn {
  building: Structure;
  centre: T.Vector3;
  yaw: number;
  street: number;
  bays: number;
  nearEnd: number;
  tint: number;
}

export const shopTints = [0x46716f, 0xa54334, 0x404f65, 0xc68945, 0x58714f, 0x963b4e];

/** A segmental relieving arch (or a flat, splayed lintel), built as seven
 * individual stones with a raised central key. The shaped soffit actually
 * catches the sun. Depth is in metres, width is scaled to the casement. */
export function windowArch(curved: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    index: number[] = [];
  type Point = [number, number, number];
  let shade = 1;
  const face = (a: Point, b: Point, c: Point, d: Point, k: number) => {
    const i = xyz.length / 3;
    xyz.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) rgb.push(k * shade, k * shade, k * shade);
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let i = 0; i < 7; i++) {
    const key = i === 3;
    shade = key ? 1.095 : 0.926 + 0.129 * ((i * 0.618) % 1);
    const point = (end: number, top: number, front: number): Point => {
      const u = (i + end + (end ? -0.016 : 0.016)) / 7 - 0.5;
      const x = u * (0.881 + 0.119 * top);
      const y =
        (curved ? 0.173 * (1 - u * u * 4) : 0.028) +
        0.143 * top +
        (key ? (top ? 0.049 : -0.026) : 0);
      return [x, y, front ? (key ? 0.151 : 0.102) : -0.01];
    };
    const a = point(0, 0, 1),
      b = point(1, 0, 1),
      c = point(1, 1, 1),
      d = point(0, 1, 1);
    const e = point(0, 0, 0),
      f = point(1, 0, 0),
      g = point(1, 1, 0),
      h = point(0, 1, 0);
    face(a, b, c, d, 1);
    face(d, c, g, h, 1.06);
    face(e, f, b, a, 0.69);
    face(e, a, d, h, 0.76);
    face(b, f, g, c, 0.76);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function lintelType(s: Structure) {
  if (!s.frontSide || s.floors < 2 || (s.kind !== 'block' && s.kind !== 'shop')) return -1;
  const pattern = (s.style >>> 14) % 6;
  return pattern === 4 ? 1 : pattern === 1 ? 0 : -1;
}

/** Identify the *exposed* returns of the blocks, separately from their
 * existing street-front fixtures. Keep canopies out of party walls and
 * narrow access gaps. Resolve the street name from the street-facing door,
 * which avoids changing the name near a junction. */
export function portReturns(world: OpenWorld, structures: readonly Structure[]) {
  const grid = new StructureGrid(structures);
  const streets = world.region.roads.filter((r) => r.roadClass === 'town');
  const faces: PortReturn[] = [];
  const p = trackPoint();
  for (const s of structures) {
    if (!s.frontSide || (s.kind !== 'shop' && s.kind !== 'block')) continue;
    const c = Math.cos(s.heading),
      n = Math.sin(s.heading);
    const kerb = s.frontSide * (s.hz + 2.1);
    const net = world.network;
    net.nearest(s.x - n * kerb, s.z + c * kerb, p);
    const street = streets.findIndex(
      (r) => r.id === net.edges[net.edgeOf[net.lastSegment]].road.id,
    );
    if (street < 0 || street >= 8) continue;
    for (const side of [-1, 1]) {
      const x = s.x + side * s.hx * c,
        z = s.z + side * s.hx * n;
      let clear = true;
      for (let v = 1 - s.hz; v < s.hz; v += 1.8) {
        if (grid.blocks(x + c * side * 2.6 - n * v, z + n * side * 2.6 + c * v, 2.45)) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      faces.push({
        building: s,
        centre: new T.Vector3(x, s.base, z),
        yaw: side * Math.PI * 0.5 - s.heading,
        street,
        nearEnd: -s.frontSide * side,
        bays: frontageBays(2 * s.hz),
        tint: (s.style >>> 2) % shopTints.length,
      });
    }
  }
  return { faces, streets: streets.slice(0, 8) };
}
