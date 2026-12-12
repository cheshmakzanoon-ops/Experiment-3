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

/** Broken-pitch slate roofs on older waterfront blocks. The lower skirt
 * rises steeply enough to contain a window. A shallow upper roof drains
 * back out to the hips. Only the roof and chimneys reach skyline LOD. */
export const MANSARD_TAG = -1.25;
export function streetMansard(s: Structure) {
  return (
    (s.kind === 'block' || s.kind === 'shop') &&
    s.frontSide !== undefined &&
    s.floors <= 5 &&
    Math.min(s.hx, s.hz) > 4.15 &&
    (s.style >>> 6) % 7 < 3
  );
}

export function addMansard(
  m: TrimSink & { index: number[] },
  s: Structure,
  local: Local,
  box: Box,
  trim: Finish,
) {
  const top = s.base + s.height;
  const inset = 1.08;
  const breakY = 2.24 + ((s.style >>> 13) % 4) * 0.125;
  const secondInset = Math.min(2.62, Math.min(s.hx, s.hz) * 0.56);
  const crown = breakY + 0.45;
  const slate = [0x45545b, 0x506261, 0x4f5359, 0x535e6b][(s.style >>> 9) % 4];
  const tile: Finish = [trim[0], trim[1], MANSARD_TAG, 0];
  const stone = [0xe0d9c4, 0xc6baa3, 0xdfcfba][s.style % 3];
  const frame = 0xb9b297;
  for (let face = 0; face < 4; face++) {
    const span = face % 2 ? s.hz : s.hx;
    const sign = face < 2 ? 1 : -1;
    // Increasing u runs right, v up, r back from the eave. The winding
    // stays consistent in this frame on every side of a rotated block.
    const at = (u: number, v: number, r: number) =>
      face % 2
        ? local(sign * (s.hx - r), top + v, -u * sign)
        : local(u * sign, top + v, sign * (s.hz - r));
    const fall = (lo: number, hi: number, h0: number, h1: number) => {
      const run = Math.hypot(hi - lo, h1 - h0);
      const a = span - lo,
        b = span - hi;
      const face: Quad = [at(-a, h0, lo), at(a, h0, lo), at(b, h1, hi), at(-b, h1, hi)];
      m.quad(
        face,
        normal(face),
        [
          [-a, 0],
          [a, 0],
          [b, run],
          [-b, run],
        ],
        slate,
        tile,
        m.index,
      );
    };
    fall(-0.05, inset, 0, breakY);
    fall(inset, secondInset, breakY, crown);
    const sheet = (points: Quad, color: number, finish = trim) =>
      m.quad(
        points,
        normal(points),
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        color,
        finish,
        m.trim,
      );
    // Lead flashing at the change in pitch.
    const end = span - inset;
    sheet(
      [
        at(-end - 0.06, breakY - 0.047, inset - 0.041),
        at(end + 0.06, breakY - 0.047, inset - 0.041),
        at(end + 0.03, breakY + 0.021, inset - 0.02),
        at(-end - 0.03, breakY + 0.021, inset - 0.02),
      ],
      0x73807c,
    );
    const bays = Math.min(4, Math.max(1, Math.floor((2 * span - 1.65) / 3.63)));
    for (let i = 0; i < bays; i++) {
      const u = ((i - (bays - 1) / 2) * (span * 2 - 1.65)) / bays;
      const depth = 0.105;
      const outer = (x: number, y: number, r = depth) => at(u + x, y, r);
      const width = 0.524,
        bottom = 0.46,
        head = 1.75;
      const room = ((s.style + 713 * face + 187 * i) % 257) / 257;
      // Real inset glazing, two side cheeks and a capped sill.
      const a = 0.42,
        b = 0.566,
        t = 1.627;
      const band = (
        x0: number,
        x1: number,
        v0: number,
        v1: number,
        r: number,
        color: number,
        finish = trim,
      ) =>
        sheet(
          [outer(x0, v0, r), outer(x1, v0, r), outer(x1, v1, r), outer(x0, v1, r)],
          color,
          finish,
        );
      band(-a, a, b, t, depth + 0.038, 0x424e54, [room, trim[1], -4, 0]);
      band(-width, width, bottom, b, depth, stone);
      band(-width, width, t, head, depth, stone);
      for (const side of [-1, 1]) {
        band(side < 0 ? -width : a, side < 0 ? -a : width, b, t, depth, frame);
        const x = side * width;
        const cheek: Quad = [
          outer(x, bottom),
          outer(x, bottom, 0.218),
          outer(x, head, 0.889),
          outer(x, head),
        ];
        sheet(side > 0 ? cheek : [cheek[3], cheek[2], cheek[1], cheek[0]], 0x727f83);
      }
      sheet(
        [
          outer(-0.59, b, 0.012),
          outer(0.59, b, 0.012),
          outer(0.59, b, depth + 0.04),
          outer(-0.59, b, depth + 0.04),
        ],
        stone,
      );
      // Cap with a small overhang and a dark drip lip under its nose.
      sheet(
        [
          outer(-0.611, head, 0.005),
          outer(0.611, head, 0.005),
          outer(0.611, head + 0.13, 0.92),
          outer(-0.611, head + 0.13, 0.92),
        ],
        0x62716f,
      );
      band(-0.611, 0.611, head - 0.046, head, 0.005, 0x526061);
    }
  }
  const x = s.hx - secondInset,
    z = s.hz - secondInset;
  const cap: Quad = [
    local(-x, top + crown, -z),
    local(-x, top + crown, z),
    local(x, top + crown, z),
    local(x, top + crown, -z),
  ];
  m.quad(
    cap,
    [0, 1, 0],
    [
      [0, 0],
      [0, z * 2],
      [x * 2, z * 2],
      [x * 2, 0],
    ],
    0x595c60,
    [trim[0], trim[1], -1, 0],
    m.index,
  );
  const sign = s.style & 2 ? 1 : -1;
  for (const end of [-1, 1]) {
    const cx = (s.hx - 1.92) * end,
      cz = z * 0.56 * sign;
    box(cx, top + crown + 0.26, cz, 0.64, 1.27, 1.015, stone);
    box(cx, top + crown + 0.877, cz, 0.73, 0.16, 1.125, 0x746d61);
    for (const side of [-1, 1])
      box(cx, top + crown + 1.131, cz + side * 0.24, 0.25, 0.37, 0.25, 0x95583f);
  }
}
