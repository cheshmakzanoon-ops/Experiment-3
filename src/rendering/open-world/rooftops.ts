import { entranceBay, type Structure } from '../../simulation/open-world/placement.ts';
import type { Point3 } from './facade-layout.ts';

type Local = (x: number, y: number, z: number) => Point3;
type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: number,
) => void;
type Finish = readonly [number, number, number, number];
type Quad = readonly [Point3, Point3, Point3, Point3];
interface TrimSink {
  trim: number[];
  quad(
    points: readonly Point3[],
    normal: Point3,
    uv: readonly (readonly [number, number])[],
    color: number,
    finish: Finish,
    target: number[],
  ): void;
}

/** Rotating blades are part of the district mesh. Their uv is the offset
 * from the shaft in world xz, so every unit turns about its own centre.
 * One local rotation acts on both the blades and their actual normals. */
export const ROTOR_TAG = -2.25;

function normal([a, b, c]: Quad): Point3 {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2];
  const cx = c[0] - a[0],
    cy = c[1] - a[1],
    cz = c[2] - a[2];
  const x = by * cz - bz * cy,
    y = bz * cx - bx * cz,
    z = bx * cy - by * cx;
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** Twenty-four finish quads replace the four solid ribs on the original
 * air handler. The case carries the skyline, the small parts are culled
 * with the existing district trim. No moving CPU meshes or extra draws. */
export function addCondenser(m: TrimSink, s: Structure, local: Local, box: Box, trim: Finish) {
  const x = -s.hx * 0.735,
    z = s.hz * 0.45,
    roof = s.base + s.height;
  // Fit between the parapet and the cap of the optional service floor.
  const width = Math.min(2.14, s.hx * 0.53 - 0.94);
  if (width < 1.1 || s.hz < 2.2) return;
  box(x, roof + 0.46, z, width, 0.94, 1.4, 0x909b99);
  const at = (u: number, v: number, w: number) => local(x + u, roof + v, z + w);
  const centre = at(0, 0, 0);
  const face = (points: Quad, color: number, rotating = false) => {
    const uv = rotating
      ? points.map((p) => [p[0] - centre[0], p[2] - centre[2]] as const)
      : ([
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as const);
    m.quad(
      points,
      normal(points),
      uv,
      color,
      rotating ? [trim[0], trim[1], ROTOR_TAG, 0] : trim,
      m.trim,
    );
  };
  const lid = (a: number, b: number, y: number, color: number) =>
    face([at(-a, y, -b), at(-a, y, b), at(a, y, b), at(a, y, -b)], color);
  const polar = (r: number, a: number, y: number) => at(Math.cos(a) * r, y, Math.sin(a) * r);
  lid(0.49, 0.49, 0.935, 0x202725);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      b = ((i + 1) * Math.PI) / 5;
    face(
      [polar(0.49, a, 0.93), polar(0.424, a, 1.035), polar(0.424, b, 1.035), polar(0.49, b, 0.93)],
      0x586664,
    );
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    face(
      [
        polar(0.045, a, 0.99),
        polar(0.39, a + 0.42, 1.013),
        polar(0.39, a - 0.12, 0.954),
        polar(0.045, a - 0.63, 0.979),
      ],
      0x778480,
      true,
    );
  }
  lid(0.455, 0.025, 1.04, 0x9aa29c);
  lid(0.025, 0.455, 1.042, 0x9aa29c);
  const w = width / 2 - 0.087;
  face(
    [at(-w, 0.13, 0.703), at(w, 0.13, 0.703), at(w, 0.81, 0.703), at(-w, 0.81, 0.703)],
    0x242a2c,
  );
  for (let i = 0; i < 5; i++) {
    const y = 0.17 + 0.128 * i;
    face(
      [at(-w, y, 0.757), at(w, y, 0.757), at(w, y + 0.066, 0.704), at(-w, y + 0.066, 0.704)],
      0x73827f,
    );
  }
}

/** Fascia, soffit and sloping end returns under both sides of the roof.
 * All four exposed board edges follow the tile bed down to its drip line. */
export function addEaves(
  m: TrimSink,
  local: Local,
  halfLength: number,
  depth: number,
  ridge: number,
  edge: number,
  trim: Finish,
) {
  const face = (points: Quad, color: number) => {
    const u = Math.hypot(...points[1].map((v, i) => v - points[0][i]));
    const v = Math.hypot(...points[3].map((v, i) => v - points[0][i]));
    m.quad(
      points,
      normal(points),
      [
        [0, 0],
        [u, 0],
        [u, v],
        [0, v],
      ],
      color,
      trim,
      m.trim,
    );
  };
  for (const side of [-1, 1]) {
    const e = (end: number, drop: number) => local(end * halfLength, edge - drop, side * depth);
    const r = (end: number, drop: number) => local(end * halfLength, ridge - drop, 0);
    face([e(-side, 0.147), e(side, 0.147), e(side, 0), e(-side, 0)], 0x534a42);
    face([r(-side, 0.147), r(side, 0.147), e(side, 0.147), e(-side, 0.147)], 0x8c806d);
    for (const end of [-1, 1]) {
      const p: Quad = [e(end, 0), e(end, 0.147), r(end, 0.147), r(end, 0)];
      face(side === end ? p : [p[3], p[2], p[1], p[0]], 0x756658);
    }
    // Folded ridge flashing, overlapping the top tile course on both falls.
    const lip = (end: number) => local(end * halfLength, ridge - 0.052, side * 0.18);
    face([lip(-side), lip(side), r(side, -0.073), r(-side, -0.073)], 0x68544a);
  }
}

/** The street bay is left solid for a recessed-look panelled timber
 * entrance. The step clears the stone plinth. All relief fits within the
 * existing 30 cm frontage envelope. */
export function addHouseEntrance(
  s: Structure,
  side: number,
  bays: number,
  bayWidth: number,
  box: Box,
) {
  const x = side * ((entranceBay(bays) + 0.5) * bayWidth - s.hx);
  const paint = [0x314843, 0x6f3e34, 0x414d5d, 0x674e37][s.style & 3];
  const part = (u: number, y: number, d: number, w: number, h: number, t: number, color: number) =>
    box(x + side * u, s.base + y, side * (s.hz + d), w, h, t, color);
  part(0, 0.465, 0.16, 1.48, 0.18, 0.28, 0x85837a);
  part(0, 1.605, 0.02, 1.18, 2.13, 0.072, paint);
  for (const hand of [-1, 1]) {
    part(hand * 0.59, 1.62, 0.08, 0.115, 2.22, 0.18, 0xbfbbae);
    for (const v of [1.029, 2.071]) part(hand * 0.242, v, 0.066, 0.388, 0.74, 0.034, paint);
  }
  part(0, 2.75, 0.09, 1.43, 0.15, 0.21, 0xd1cbbb);
  part(0, 2.86, 0.122, 1.54, 0.072, 0.31, 0x75685d);
  part(0, 1.51, 0.069, 0.33, 0.074, 0.045, 0xb29c6c);
  part(0.44, 1.57, 0.097, 0.071, 0.098, 0.114, 0xb29c6c);
}
