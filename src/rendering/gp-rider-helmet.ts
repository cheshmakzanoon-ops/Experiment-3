import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawWordmark, fitHeight } from './studio/brand-atlas.ts';
import { canvasTexture } from './geometry.ts';
import { sampleProfile } from './profile-sampling.ts';
import type { RiderColours, RiderDetail } from './rider.ts';

/** GP race helmet (REF_018 side, REF_056 PS5 crop, REF_003/052 front): a long,
 * low composite shell with a forward chin bar, flat cheeks, a broad iridium
 * eye port, a rear crown spoiler and small crown/chin vents. The shared
 * `helmet-shell.ts` profile stays unchanged for the F1 driver and pit crew.
 *
 * Metres in the GP head frame: the origin is the atlas (head/neck) pivot, +Y
 * up the head, +Z forward. The head centre sits GP_HELMET_CENTRE above it.
 * Rows are [height from the head centre, half width, forward, rearward]. A
 * size-M race shell is about 0.31 m long, 0.25 m wide and 0.29 m tall; these
 * are authored dimensions, not measurements from the reference stills. */
export const GP_HELMET_CENTRE = Object.freeze([0, 0.058, 0.028] as const);
export const GP_HELMET_PROFILE = Object.freeze([
  [-0.145, 0.074, 0.138, 0.094],
  [-0.115, 0.09, 0.152, 0.11],
  [-0.085, 0.103, 0.157, 0.126],
  [-0.055, 0.111, 0.153, 0.138],
  [-0.018, 0.116, 0.146, 0.147],
  [0.02, 0.117, 0.142, 0.15],
  [0.056, 0.112, 0.135, 0.147],
] as const);
/** Crown pole above the head centre; an ellipsoidal dome joins the last row. */
export const GP_HELMET_TOP = 0.146;
const HEIGHTS = GP_HELMET_PROFILE.map((row) => row[0]);
const AXES = [1, 2, 3].map((axis) => GP_HELMET_PROFILE.map((row) => row[axis]));
const DOME = GP_HELMET_PROFILE[GP_HELMET_PROFILE.length - 1][0];

/** Lower shell edge: the chin bar drops below the cheek pads and the nape
 * rises over the neck roll, so the side view slopes like a real shell. */
export function gpHelmetEdge(phi: number) {
  return -.114 - .016 * Math.sin(phi);
}

function radii(y: number, out: [number, number, number]) {
  const at = Math.min(y, DOME),
    dome = y > DOME ? Math.sqrt(Math.max(0, 1 - ((y - DOME) / (GP_HELMET_TOP - DOME)) ** 2)) : 1;
  for (let k = 0; k < 3; k++) out[k] = sampleProfile(HEIGHTS, AXES[k], at) * dome;
  return out;
}
const radius: [number, number, number] = [0, 0, 0];

/** phi = PI/2 faces forward (+Z); x = -cos(phi) * width like helmet-shell.
 * The section is a slightly square superellipse (flat cheeks) whose chin bar
 * narrows in plan view. `offset` is an outward skin offset in metres. */
export function gpHelmetPoint(y: number, phi: number, offset = 0, out = new T.Vector3()) {
  if (![y, phi, offset].every(Number.isFinite) || y < -0.15 || y > GP_HELMET_TOP + 1e-9)
    throw new Error('Invalid GP helmet surface coordinate');
  radii(y, radius);
  // The crown approaches a circular section. A flattened mandible
  // carries a pair of oblique intake shoulders and a recessed waist.
  const c = Math.cos(phi), s = Math.sin(phi);
  const forward = Math.max(0, s);
  const jaw = T.MathUtils.smoothstep(-y, .024, .108);
  const exponent = .92 + .08 * T.MathUtils.smoothstep(y, .028, .122) - .115 * jaw;
  const section = (v: number) => Math.sign(v) * Math.abs(v) ** exponent;
  const chin = jaw * forward ** 3;
  const bevel = (y + .065 + s * .025) / .015;
  const cheek = (.0038 * Math.exp(-bevel * bevel) - .0028 * jaw) * c * c;
  const brow = (y - .071) / .016;
  const browLip = .0025 * Math.exp(-brow * brow) * forward;
  const width = (radius[0] + offset + cheek) * (1 - .24 * chin);
  const depth = (s >= 0 ? radius[1] : radius[2]) + offset + .0065 * chin + browLip;
  return out.set(-section(c) * width, y + GP_HELMET_CENTRE[1], section(s) * depth + GP_HELMET_CENTRE[2]);
}

/** The two near meshes follow the rim of a real aperture. The distant
 * helmet bakes the shield into a closed, single-material silhouette. */
export function gpHelmetShell(detail: RiderDetail) {
  const columns = detail === 'high' ? 46 : detail === 'mid' ? 32 : 16,
    rows = detail === 'high' ? 20 : detail === 'mid' ? 14 : 7,
    stride = columns + 1,
    tau = 2 * Math.PI,
    left = Math.round(columns * GP_VISOR_PHI[0] / tau),
    right = Math.round(columns * GP_VISOR_PHI[1] / tau),
    bottom = Math.round(rows * .38),
    top = Math.round(rows * .59),
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    p = new T.Vector3();
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      let phi = column / columns * tau;
      if (detail !== 'far') {
        // Align shell columns with the two end posts of the shield.
        if (column <= left) phi = GP_VISOR_PHI[0] * column / left;
        else if (column <= right) phi = T.MathUtils.lerp(...GP_VISOR_PHI, (column - left) / (right - left));
        else phi = T.MathUtils.lerp(GP_VISOR_PHI[1], tau, (column - right) / (columns - right));
      }
      const edge = gpHelmetEdge(phi), eye = gpVisorBounds(phi);
      let y: number;
      if (detail === 'far') y = [edge, -0.082, eye[0], eye[1], 0.078, 0.108, 0.135, GP_HELMET_TOP][row];
      else if (row <= bottom) y = T.MathUtils.lerp(edge, eye[0], row / bottom);
      else if (row <= top) y = T.MathUtils.lerp(...eye, (row - bottom) / (top - bottom));
      else y = T.MathUtils.lerp(eye[1], GP_HELMET_TOP, Math.sin(Math.PI * .5 * (row - top) / (rows - top)));
      gpHelmetPoint(y, phi, 0, p);
      positions.push(p.x, p.y, p.z);
      uv.push(phi / tau, gpHelmetV(y));
      const opening = detail !== 'far' && column >= left && column < right && row >= bottom && row < top;
      if (row < rows && column < columns && !opening) {
        const a = row * stride + column,
          b = a + stride;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  // Neck opening: a recessed padded roll closes the shell (dark liner UV).
  const centre = positions.length / 3;
  positions.push(0, gpHelmetEdge(Math.PI / 2) + 0.012 + GP_HELMET_CENTRE[1], GP_HELMET_CENTRE[2]);
  uv.push(0.5, 0.004);
  for (let column = 0; column < columns; column++) indices.push(centre, column + 1, column);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  // The UV wrap duplicates a column; average it so no highlight seam shows.
  const n = g.getAttribute('normal'),
    average = new T.Vector3();
  for (let row = 0; row <= rows; row++) {
    const a = row * stride,
      b = a + columns;
    average.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, average.x, average.y, average.z);
    n.setXYZ(b, average.x, average.y, average.z);
  }
  // The crown pole shares one upward normal.
  for (let column = 0; column <= columns; column++) n.setXYZ(rows * stride + column, 0, 1, 0);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function gpHelmetV(y: number) {
  return T.MathUtils.clamp((y + 0.14) / (GP_HELMET_TOP + 0.14), 0, 1);
}

/** Eye port: full height across the face, narrowing to the side pivots. */
export const GP_VISOR_PHI = Object.freeze([0.3, Math.PI - 0.3] as const);
export function gpVisorBounds(phi: number) {
  const a = Math.min(1, Math.abs(phi - Math.PI / 2) / (Math.PI / 2 - GP_VISOR_PHI[0])),
    half = T.MathUtils.lerp(.043, .012, T.MathUtils.smoothstep(a, .47, .98)),
    centre = .014 - .005 * T.MathUtils.smoothstep(a, 0.35, 0.8);
  return [centre - half, centre + half] as const;
}

function patch(
  rows: number,
  columns: number,
  at: (u: number, v: number, out: T.Vector3) => T.Vector3,
  uvAt?: (u: number, v: number) => [number, number],
) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    p = new T.Vector3();
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= columns; j++) {
      at(j / columns, i / rows, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(...(uvAt ? uvAt(j / columns, i / rows) : [j / columns, i / rows]));
      if (i < rows && j < columns) {
        const a = i * (columns + 1) + j,
          b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Conformal iridium shield over the eye port, 3.5 mm proud of the shell. */
export function gpVisorGeometry(detail: RiderDetail) {
  const columns = detail === 'high' ? 32 : 18;
  return patch(detail === 'high' ? 6 : 4, columns, (u, v, out) => {
    const phi = T.MathUtils.lerp(GP_VISOR_PHI[0], GP_VISOR_PHI[1], u),
      [y0, y1] = gpVisorBounds(phi);
    return gpHelmetPoint(T.MathUtils.lerp(y0, y1, v), phi, 0.0035, out);
  });
}

const GP_FILM_STATION = .089;
function filmPost(u: number) {
  const phi = T.MathUtils.lerp(...GP_VISOR_PHI, u);
  const [bottom, top] = gpVisorBounds(phi);
  return { phi, y: T.MathUtils.lerp(bottom, top, .46) };
}

/** Folded PET release tab at the rider's left temple. The die-cut hole fits
 * over the shank. Both sides and the return fold have physical thickness.
 * UVs above 2 identify clear PET on the shield's existing transparent draw. */
export function gpVisorPullTab() {
  const { phi, y } = filmPost(GP_FILM_STATION);
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  const v = (x: number, z: number) => new T.Vector2(x, z);
  const outline = [
    v(-.0055,-.0028),v(-.0035,-.0057),v(.003,-.0062),v(.010,-.0047),
    v(.013,-.0047),v(.013,.0047),v(.006,.0060),v(-.002,.0059),v(-.0055,.003),
  ];
  const hole = Array.from({length: 10}, (_, i) => v(.0029*Math.cos(i*Math.PI/5),.0029*Math.sin(i*Math.PI/5)));
  const fold = [v(.013,-.0047),v(.020,-.0047),v(.020,.0044),v(.013,.0047)];
  const tip = [v(.020,-.0047),v(.030,-.0051),v(.033,-.0035),v(.033,.0026),v(.030,.0045),v(.020,.0044)];
  // The outboard end folds back on itself and clears the fixed visor pivot.
  const point = (p: T.Vector2, thick: number) => {
    const x = p.x <= .020 ? p.x : .020 - .72 * (p.x - .020);
    const lift = Math.max(0, Math.min(.007, p.x - .013)) * .50 + Math.max(0, p.x - .020) * .13;
    return gpHelmetPoint(y + p.y, phi - x / .145, .0043 + lift + thick);
  };
  const face = (poly: T.Vector2[], holes: T.Vector2[][], thick: number, outward: boolean) => {
    const points = [...poly, ...holes.flat()], start = positions.length / 3;
    const vertices = points.map(p => point(p, thick));
    for (let i = 0; i < points.length; i++) {
      positions.push(...vertices[i].toArray());
      uvs.push(2 + (points[i].x + .006)/.039, .5 + points[i].y/.013);
    }
    for (const [a,b,c] of T.ShapeUtils.triangulateShape(poly, holes)) {
      const pa = vertices[a], normal = vertices[b].clone().sub(pa).cross(vertices[c].clone().sub(pa));
      const positive = normal.x*pa.x + normal.z*(pa.z-GP_HELMET_CENTRE[2]) > 0;
      if (positive === outward) index.push(start+a,start+b,start+c);
      else index.push(start+a,start+c,start+b);
    }
  };
  for (const [poly, holes] of [[outline, [hole]], [fold, []], [tip, []]] as const) {
    face(poly, [...holes], .00022, true);
    face(poly, [...holes], 0, false);
  }
  const rim = (loop: T.Vector2[], inside: boolean) => {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length], start = positions.length / 3;
      for (const [q, h] of [[a, 0], [b, 0], [b, .00022], [a, .00022]] as const) {
        positions.push(...point(q, h).toArray());
        uvs.push(2 + (q.x + .006)/.039, .5 + q.y/.013);
      }
      if (inside) index.push(start,start+2,start+1,start,start+3,start+2);
      else index.push(start,start+1,start+2,start,start+2,start+3);
    }
  };
  rim([...outline.slice(0,5), fold[1], ...tip.slice(1,5), fold[2], ...outline.slice(5)],false);
  rim(hole,true);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** The lining rolls inward under the shell lip. Across the centre it sits
 * behind the eyes; around the temples and cheek it closes off the cavity. */
export function gpEyePortLiner(detail: RiderDetail) {
  return patch(detail === 'high' ? 6 : 4, detail === 'high' ? 24 : 16, (u, v, out) => {
    const phi = T.MathUtils.lerp(...GP_VISOR_PHI, u);
    const [lo, hi] = gpVisorBounds(phi);
    const temple = T.MathUtils.smoothstep(Math.min(u, 1 - u), 0, .22);
    const pad = T.MathUtils.smoothstep(Math.min(v, 1 - v), 0, .20);
    return gpHelmetPoint(T.MathUtils.lerp(lo - .0015, hi + .0015, v), phi, -.001 - .065 * temple * pad, out);
  });
}

/** The elastomer breath deflector rises over the bridge of the nose, then
 * returns into the lower gasket just inside the visor. */
function gpBreathDeflector(detail: RiderDetail) {
  return patch(3, detail === 'high' ? 22 : 14, (u, v, out) => {
    const across = 2 * u - 1, phi = Math.PI / 2 + .98 * across;
    const [lower] = gpVisorBounds(phi);
    const envelope = 1 - across * across;
    const rise = envelope * (.008 + .022 * Math.exp(-14 * across * across));
    const roll = Math.sin(Math.PI * v) * .003;
    return gpHelmetPoint(lower - .003 + rise * v, phi, -.004 - .014 * v + roll, out);
  });
}

/** Rubber eye-port gasket following the visor outline. */
export function gpVisorSealCurve() {
  const outline: T.Vector3[] = [];
  for (const edge of [1, 0])
    for (let i = 0; i <= 36; i++) {
      const t = edge ? i / 36 : 1 - i / 36,
        phi = T.MathUtils.lerp(GP_VISOR_PHI[0], GP_VISOR_PHI[1], t);
      outline.push(gpHelmetPoint(gpVisorBounds(phi)[edge], phi, 0.0042));
    }
  return new T.CatmullRomCurve3(outline, true);
}

/** Rear crown spoiler (REF_018/056): a ramp lifting off the shell toward a
 * trailing lip with end plates; both faces of each thin panel are present. */
export function gpHelmetSpoiler(detail: RiderDetail, road = false) {
  const columns = detail === 'high' ? 14 : 6,
    rows = detail === 'high' ? 4 : 2,
    positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    p = new T.Vector3(),
    rear = Math.PI * 1.5,
    half = .602,
    lead = .133,
    trail = .066,
    lift = road ? .012 : .024;
  const sheet = (
    nu: number,
    nv: number,
    at: (u: number, v: number) => T.Vector3,
    azimuth: (u: number, v: number) => number,
  ) => {
    for (const flip of [false, true]) {
      const base = positions.length / 3;
      for (let i = 0; i <= nv; i++)
        for (let j = 0; j <= nu; j++) {
          at(j / nu, i / nv);
          positions.push(p.x, p.y, p.z);
          // The spoiler is painted as a continuation of the shell. A full
          // 0..1 UV square here printed the entire helmet on every face.
          uvs.push(azimuth(j / nu, i / nv) / (2 * Math.PI), gpHelmetV(p.y - GP_HELMET_CENTRE[1]));
        }
      for (let i = 0; i < nv; i++)
        for (let j = 0; j < nu; j++) {
          const a = base + i * (nu + 1) + j,
            b = a + nu + 1;
          if (flip) indices.push(a, b, a + 1, a + 1, b, b + 1);
          else indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
    }
  };
  // The lip sweeps back at its centre and the panel tapers toward the tips.
  const y = (u: number, v: number) => T.MathUtils.lerp(lead, trail + 0.012 * (2 * u - 1) ** 2, v),
    ramp = (u: number, v: number) => lift * v ** 1.25 * (1 - 0.45 * (2 * u - 1) ** 2);
  const phi = (u: number) => rear - half + 2 * half * u;
  sheet(columns, rows, (u, v) => gpHelmetPoint(y(u, v), phi(u), ramp(u, v), p), phi);
  sheet(columns, 1, (u, v) => gpHelmetPoint(y(u, 1), phi(u), ramp(u, 1) * (1 - v), p), phi);
  for (const u of [0, 1])
    sheet(
      rows,
      1,
      (s, v) => gpHelmetPoint(y(u, s), phi(u), ramp(u, s) * (1 - v), p),
      () => phi(u),
    );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const surfaceNormal = (y: number, phi: number, out: T.Vector3) => {
  const a = gpHelmetPoint(y, phi + 0.01),
    b = gpHelmetPoint(y, phi - 0.01),
    c = gpHelmetPoint(Math.min(GP_HELMET_TOP, y + 0.004), phi),
    d = gpHelmetPoint(y - 0.004, phi);
  // Increasing azimuth runs across the front towards +X; height runs up.
  // Their cross product is the outward normal used by the shell triangles.
  return out.crossVectors(a.sub(b), c.sub(d)).normalize();
};

/** Place a detail on the shell with its +Y along the outward normal and its
 * +Z along the meridian (toward the crown). */
function onShell(mesh: T.Mesh, y: number, phi: number, lift: number) {
  const normal = surfaceNormal(y, phi, new T.Vector3()),
    up = gpHelmetPoint(Math.min(GP_HELMET_TOP, y + 0.004), phi).sub(gpHelmetPoint(y - 0.004, phi));
  const z = up.addScaledVector(normal, -up.dot(normal)).normalize(),
    x = new T.Vector3().crossVectors(normal, z);
  mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, normal, z));
  gpHelmetPoint(y, phi, 0, mesh.position).addScaledVector(normal, lift);
  return mesh;
}

const VENT_SEGMENTS = 18;

/** Flush-moulded air extractor with a raised rounded lip and a recessed
 * throat. Its local Y is the outward skin normal. Subtracting the recess
 * from the lip leaves real depth even with a head-on reflection. */
export function gpHelmetVent(width: number, length: number, lift: number, cheek = 0) {
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const segments = cheek ? 16 : VENT_SEGMENTS;
  for (const [scale, height] of [
    // The lip returns beneath the curved shell around its full perimeter.
    [1, -.0035],
    [.965, lift * .12],
    [.81, lift * .93],
    [.7, lift],
    [.68, .0002],
  ]) {
    for (let j = 0; j < segments; j++) {
      const a = (2 * Math.PI * j) / segments;
      const cx = Math.cos(a),
        cz = Math.sin(a);
      const x = (Math.sign(cx) * Math.abs(cx) ** 0.55 * width * scale) / 2;
      const z = (Math.sign(cz) * Math.abs(cz) ** 0.62 * length * scale) / 2;
      // The jaw inlets sweep along the chin bar and narrow towards the
      // ears. Taper the crown scoops into the flow over the helmet.
      const rake = cheek * x * .135;
      points.push(
        x * (.94 + (.15 * z) / length),
        height * (.84 - .28 * z / length),
        z * (1 - cheek * x / width * .45) + rake,
      );
      uv.push(0.5 + x / width, 0.5 + z / length);
    }
  }
  for (let r = 0; r < 4; r++)
    for (let j = 0; j < segments; j++) {
      const a = r * segments + j,
        b = r * segments + ((j + 1) % segments);
      index.push(a, a + segments, b, b, a + segments, b + segments);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** One rolled rubber binding across the lower edge of the composite
 * shell. The liner projects beneath the chin and tapers into the nape. */
export function gpHelmetBinding(detail: RiderDetail) {
  const columns = detail === 'high' ? 36 : 20;
  const heights = [.003, .0003, -.006, -.008, -.007];
  const offsets = [-.002, .0015, .0014, -.003, -.012];
  return patch(4, columns, (u, v, out) => {
    const phi = u * Math.PI * 2, y = gpHelmetEdge(phi), row = 4 - Math.round(4 * v);
    gpHelmetPoint(y, phi, offsets[row], out);
    out.y += heights[row];
    return out;
  });
}

/** Shell details on the existing helmet/visor/liner/trim materials: crown
 * intakes, chin vent, rear exhausts, visor pivot plates and the gasket. */
export function addGpHelmetDetails(
  head: T.Group,
  detail: RiderDetail,
  materials: { shell: T.Material; trim: T.Material; liner: T.Material; visor: T.Material },
  roadKit?: 'sport' | 'street' | 'classic',
) {
  const add = (geometry: T.BufferGeometry, material: T.Material, name: string) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    head.add(mesh);
    return mesh;
  };
  const vent = (
    width: number,
    length: number,
    lip: number,
    material: T.Material,
    name: string,
    y: number,
    phi: number,
    lift: number,
    cheek = 0,
  ) => {
    const rim = gpHelmetVent(width, length, lip, cheek);
    const mesh = onShell(add(rim, material, name), y, phi, lift);
    // Seat the dark duct behind the moulded lip. Reuse its inner outline
    // so no lacquer shows through a vent on a light-coloured helmet.
    const housing = rim.getAttribute('position');
    const segments = housing.count / 5;
    const first = housing.count - segments;
    // Tangent rectangles stick clear of the shell at their corners. Fit
    // the lip and dark throat to the two local radii of the actual shell.
    const origin = gpHelmetPoint(y, phi), inv = mesh.quaternion.clone().invert();
    const tangent = (h: number, a: number) =>
      gpHelmetPoint(h, a).sub(origin).applyQuaternion(inv);
    const x1 = tangent(y, phi - .09), x2 = tangent(y, phi + .09);
    const z1 = tangent(y - .007, phi), z2 = tangent(y + .007, phi);
    const kx = (x1.y + x2.y) / (x1.x * x1.x + x2.x * x2.x);
    const kz = (z1.y + z2.y) / (z1.z * z1.z + z2.z * z2.z);
    for (let i = 0; i < housing.count; i++) {
      const x = housing.getX(i), z = housing.getZ(i);
      housing.setY(i, housing.getY(i) + kx * x * x + kz * z * z);
    }
    rim.computeVertexNormals();
    const points = [0, 0.0002, 0],
      uv = [0.5, 0.5],
      index: number[] = [];
    for (let i = 0; i < segments; i++) {
      const x = housing.getX(first + i),
        z = housing.getZ(first + i);
      points.push(x, housing.getY(first + i), z);
      uv.push(0.5 + x / width, 0.5 + z / length);
      index.push(0, 1 + ((i + 1) % segments), 1 + i);
    }
    const throat = new T.BufferGeometry();
    throat.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    throat.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    throat.setIndex(index);
    throat.computeVertexNormals();
    const backing = add(throat, materials.liner, name + ' duct');
    backing.position.copy(mesh.position);
    backing.quaternion.copy(mesh.quaternion);
  };
  let glazing = gpVisorGeometry(detail);
  const circuit = !roadKit || roadKit === 'sport';
  if (detail === 'high' && circuit) {
    const tab = gpVisorPullTab(), layered = mergeGeometries([glazing, tab], false)!;
    glazing.dispose();
    tab.dispose();
    glazing = layered;
  }
  const shield = add(glazing, materials.visor, 'GP iridium race visor');
  shield.castShadow = false;
  add(gpEyePortLiner(detail), materials.liner, 'GP eye-port padding');
  add(gpBreathDeflector(detail), materials.liner, 'GP breath deflector');
  add(gpHelmetBinding(detail), materials.liner, 'GP chin binding and lower return');
  if (circuit) add(gpHelmetSpoiler(detail, !!roadKit), materials.shell, 'GP rear crown spoiler');
  if (detail !== 'high') return;
  add(
    new T.TubeGeometry(gpVisorSealCurve(), 64, .00225, 4, true),
    materials.liner,
    'GP eye-port gasket',
  );
  for (const side of [-1, 1]) {
    // phi measured from bike right: left side is PI - phi.
    const sidePhi = (phi: number) => (side > 0 ? Math.PI - phi : phi);
    if (circuit) {
      const mount = filmPost(side > 0 ? 1 - GP_FILM_STATION : GP_FILM_STATION);
      onShell(add(new T.CylinderGeometry(.00265, .00265, .0017, 8, 1, true),
        materials.liner, 'GP tear-off shank'), mount.y, mount.phi, .00435);
      onShell(add(new T.CylinderGeometry(.0036, .0041, .0015, 8),
        materials.trim, 'GP tear-off retaining head'), mount.y, mount.phi, .00575);
    }
    if (roadKit !== 'classic') vent(.041, .015, .0028, materials.trim, 'GP chin vent', -.074,
      Math.PI / 2 + side * .253, .00125, -side);
    if (roadKit !== 'classic') vent(
      .024,
      .041,
      .0038,
      materials.trim,
      'GP crown intake',
      0.118,
      sidePhi(Math.PI / 2 - .33),
      .0011,
    );
    // The captive shield ratchet has a moulded bezel, recessed hub
    // and a slotted tool face, all on the existing trim and liner draws.
    const hingePhi = sidePhi(.218);
    onShell(add(new T.CylinderGeometry(.017,.019,.008,16), materials.trim,
      'GP visor pivot plate'), .006, hingePhi, .0008);
    onShell(add(new T.CylinderGeometry(.012,.0135,.002,12), materials.liner,
      'GP recessed visor hub'), .006, hingePhi, .0052);
    onShell(add(new T.CylinderGeometry(.006,.0068,.0014,10), materials.trim,
      'GP captive visor nut'), .006, hingePhi, .0064);
    const slot = onShell(add(new T.BoxGeometry(.0078,.0005,.0015), materials.liner,
      'GP visor release slot'), .006, hingePhi, .00705);
    slot.rotateY(.64 * side);
    if (circuit) vent(
      0.03,
      0.011,
      0.0036,
      materials.liner,
      'GP rear exhaust',
      0.062,
      Math.PI * 1.5 + side * 0.3,
      0.0015,
    );
  }
}

/** Paint wraps from the right cheek (U0) past the chin (.25), left cheek
 * (.50), then nape (.75). Each sweep is authored in metres of elevation.
 * The join across the UV cut sits in the middle of a full paint pass. */
export function gpHelmetLivery(colours: RiderColours, raceNumber: number, title = 'VANTA') {
  const css = (value: number) => '#' + value.toString(16).padStart(6,'0');
  const width = 1024, height = 512;
  const py = (y: number) => (1 - gpHelmetV(y)) * height;
  const pearl = '#e2e4df', graphite = '#1b1f27', rubber = '#101318';
  const primary = css(colours.primary), signal = css(colours.accent);
  // Entrants keep their sponsor colours while changing the relative area of
  // the bare pearl and team-colour crown. The nape remains readable in a pack.
  const split = raceNumber % 3, cap = split === 1 ? primary : pearl;
  const blade = split === 1 ? pearl : primary;
  return canvasTexture(width, height, c => {
    c.fillStyle = cap;
    c.fillRect(0,0,width,height);
    const plate = (fill: string, key?: string, weight = 2) => {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      if (!key) return;
      c.lineWidth = weight;
      c.strokeStyle = key;
      c.stroke();
    };
    c.lineJoin = 'round';
    // Two continuous halves, with alternate left and right colour breaks.
    for (const shift of [0,width]) {
      for (const side of [-1,1]) {
        if (side > 0 && shift) continue;
        c.save();
        c.translate(width * .25 + shift,0);
        c.scale(side,1);
        const move = (u: number, y: number) => c.moveTo(width * u, py(y));
        const line = (u: number, y: number) => c.lineTo(width * u, py(y));
        const arc = (a: number,b: number,x: number,y: number,u: number,v: number) =>
          c.bezierCurveTo(a * width,py(b),x * width,py(y),u * width,py(v));
        // Broad enamel side that flows under the jaw, clear of the binding.
        c.beginPath();
        move(-.002,-.14);
        line(-.002,.057);
        arc(.055,.083,.162,.074,.226,.059);
        arc(.306,.038,.39,.057,.502,.085);
        line(.502,-.14);
        plate(primary);
        // Wrapped chin-bar rail, rising to the two pivot centres.
        c.beginPath();
        move(-.001,-.081);
        arc(.074,-.115,.14,-.082,.215,-.038);
        arc(.276,-.012,.345,-.04,.502,.006);
        line(.502,-.14);
        line(-.001,-.14);
        plate(graphite);
        c.beginPath();
        move(.025,-.111);
        arc(.172,-.103,.207,-.015,.285,-.031);
        line(.205,-.067);
        line(.234,-.046);
        arc(.167,-.071,.124,-.119,.025,-.116);
        plate(signal);
        c.beginPath();
        move(.11,-.126);
        arc(.197,-.104,.224,-.07,.366,-.08);
        line(.501,-.048);
        line(.501,-.073);
        line(.424,-.083);
        line(.45,-.079);
        arc(.346,-.089,.199,-.11,.11,-.13);
        plate(primary);
        // Pearl jaw and dark intake recesses around the actual ducts.
        c.beginPath();
        move(.003,-.097);
        line(.011,-.112);
        arc(.085,-.108,.141,-.067,.183,-.024);
        line(.119,-.062);
        line(.138,-.04);
        arc(.088,-.07,.07,-.091,.003,-.097);
        plate(pearl);
        c.beginPath();
        move(.004,-.065);
        line(.081,-.064);
        line(.098,-.062);
        line(.057,-.085);
        line(.008,-.089);
        plate(graphite,rubber,1.7);
        // Long slotted cheeks. The stepped trailing edge continues across
        // the rear wing and remains visible through the low tuck.
        c.beginPath();
        move(.168,.063);
        arc(.26,.043,.382,.063,.503,.098);
        line(.503,.068);
        arc(.423,.047,.356,.025,.287,.015);
        line(.298,.021);
        line(.209,-.004);
        plate(pearl,graphite,4);
        c.beginPath();
        move(.261,.042);
        arc(.379,.058,.442,.079,.502,.086);
        line(.502,.075);
        arc(.408,.052,.364,.041,.303,.033);
        line(.318,.038);
        plate(signal);
        c.beginPath();
        move(.32,.025);
        line(.421,.05);
        line(.404,.045);
        line(.497,.068);
        line(.46,.053);
        plate(graphite);
        // Colour sweeps converge around a quiet crown and bifurcate at
        // the brow. A broad dark keyline keeps the head distinct from the suit.
        c.beginPath();
        move(.002,.084);
        arc(.067,.105,.157,.143,.263,.137);
        arc(.369,.131,.379,.11,.501,.114);
        line(.501,.098);
        line(.431,.09);
        line(.454,.098);
        arc(.374,.098,.296,.109,.247,.116);
        arc(.164,.131,.089,.083,.002,.084);
        plate(blade,graphite,3);
        c.beginPath();
        move(.054,.094);
        arc(.108,.108,.17,.117,.217,.114);
        line(.295,.101);
        line(.198,.103);
        line(.219,.098);
        arc(.157,.102,.118,.091,.054,.094);
        plate(graphite);
        c.beginPath();
        move(.107,.099);
        line(.206,.11);
        line(.277,.102);
        line(.188,.105);
        plate(signal);
        c.beginPath();
        move(.17,.083);
        line(.224,.09);
        line(.32,.088);
        line(.408,.094);
        line(.309,.071);
        line(.336,.083);
        plate(blade);
        c.beginPath();
        move(.238,.084);
        line(.344,.085);
        line(.389,.09);
        line(.31,.08);
        plate(graphite);
        // Clear laminating strip follows the aperture instead of cutting
        // a rectangular label across the shaped brow.
        c.beginPath();
        move(-.002,.085);
        arc(.094,.086,.153,.069,.229,.024);
        line(.223,-.004);
        line(.156,.02);
        line(.102,.045);
        line(-.002,.049);
        plate(rubber);
        c.beginPath();
        move(-.002,.085);
        arc(.073,.084,.137,.074,.186,.047);
        arc(.123,.073,.066,.084,-.002,.082);
        plate(signal);
        c.restore();
      }
    }
    const header = title.toUpperCase();
    const style = {weight:.16,slant:.12,tracking:.15,width:1.08};
    c.strokeStyle=pearl;
    drawWordmark(c,header,width*.25,py(.069),fitHeight(header,144,21,style),style);
    drawWordmark(c,'VANTA',width*.25,py(-.047),17,{weight:.2,slant:.14,tracking:.06});
    const number = String(raceNumber).padStart(2,'0');
    const numberStyle = {width:1.04,slant:.14,tracking:.09};
    function raceMark(u: number,y:number,scale:number) {
      const x=width*u;
      c.strokeStyle=graphite;
      drawWordmark(c,number,x,py(y),scale,{...numberStyle,weight:.38});
      c.strokeStyle='#f3f1e1';
      drawWordmark(c,number,x,py(y),scale,{...numberStyle,weight:.19});
    }
    raceMark(.75,.019,61);
    for (const u of [.558,.942]) {
      raceMark(u,-.009,32);
      c.strokeStyle=pearl;
      drawWordmark(c,'AUREL',u*width,py(-.041),10,{weight:.19,tracking:.18});
    }
  });
}
