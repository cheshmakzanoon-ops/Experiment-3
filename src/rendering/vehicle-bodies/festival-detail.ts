import { deckInsertHeight } from './road-greenhouse.ts';
import { roadSplitterStation } from './road-underbody.ts';
import { windscreenBow } from './road-greenhouse.ts';
import { addFestivalFaceLamps, festivalFaceLamps } from './festival-face-lamps.ts';
import { FestivalWipers } from './festival-wipers.ts';
import { uprightSeat } from './deck-aero.ts';
import * as T from 'three';
import { addFestivalDoorHandles, addFestivalSills } from './festival-side.ts';
import type { VehicleDefinition } from '../../simulation/vehicles.ts';
import type { ClosedSheet, WingSheet } from './body-sheet.ts';
import type { ClosedBodyModel, Greenhouse } from './closed-body.ts';
import type { BuiltLod, CarMaterials } from './common.ts';
import { aerofoil, flipWinding, rodGeometry, roundedBox, tubeGeometry, type Pt } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';
import type { Detail } from './wheel.ts';
import {
  festivalBonnetPockets,
  festivalLampPockets,
  festivalLampReveal,
  festivalLampPane,
  type FestivalLampPocket,
} from './festival-nose.ts';
import {
  addFestivalSideDucts,
  addFestivalTailLights,
  addFlatReversingOptics,
  addFestivalRearBodywork,
  addReversingOptic,
  festivalRegistrationPocket,
  festivalTailPockets,
} from './festival-rear.ts';

/** Original festival body furniture, authored from the construction principles
 * in reference IDs 001–025 and 089–100. No screenshot, logo or licensed mesh is
 * shipped. The body frame, live wheels, cabin, lamps and component damage remain
 * the authoritative simulation-driven assemblies. Static pieces merge into the
 * existing material draws; the extra optical cover is one shared material. */
const CLASSES = new Set([
  'road',
  'street',
  'gt',
  'gt-sport',
  'club',
  'touring',
  'hypercar',
  'prototype',
]);
export function festivalDetailFor(def: VehicleDefinition | undefined, sheet: ClosedSheet) {
  return !!def && CLASSES.has(String(def.classId)) && sheet.style !== 'rally';
}

const opticalCover = new T.MeshPhysicalMaterial({
  name: 'Festival clear optical covers',
  color: 0xe9f2f6,
  roughness: 0.035,
  metalness: 0,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
});
opticalCover.userData.vehicleLampLens = true;
const amber = new T.MeshStandardMaterial({
  name: 'Festival amber reflectors',
  color: 0xe56c08,
  roughness: 0.21,
  metalness: 0.32,
});
const darkOptics = new T.MeshStandardMaterial({
  name: 'Festival dark optical cavities',
  color: 0x070a0d,
  roughness: 0.27,
  metalness: 0.25,
});

/** Reference 023 separates the reflective pane from its rubber reveal;
 * reference 074 shows bonded black borders without losing the rear interior.
 * These are authored construction dimensions, not measurements of the images. */
export const FESTIVAL_GLAZING = Object.freeze({
  recessM: 0.004,
  rubberWidthM: 0.006,
  fritWidthM: 0.012,
  fritInsetM: 0.0006,
  overlapM: 0.002,
  surfaceClearanceM: 0.0008,
});

/** Recess only the glazing buffer and construct continuous strips around its
 * actual material boundary. Triangle diagonals and the windscreen centreline
 * never become seams. The opaque greenhouse retains its original positions.
 * Both strips merge into existing trim/optics draws; no texture or shader is
 * added. All working maps are released after this one-time body construction. */
export function recessFestivalGlazing(glass: T.BufferGeometry) {
  const source = glass.getAttribute('position'),
    normal = glass.getAttribute('normal'),
    index = glass.getIndex();
  if (!index) throw new Error('Festival glazing requires an indexed pane surface');
  const position = source.clone();
  const triangles: [number, number, number][] = [];
  const edges = new Map<string, readonly [number, number]>();
  for (const group of glass.groups)
    for (let k = group.start; k < group.start + group.count; k += 3) {
      const triangle = [index.getX(k), index.getX(k + 1), index.getX(k + 2)] as const;
      triangles.push([...triangle]);
      for (let side = 0; side < 3; side++) {
        const a = triangle[side],
          b = triangle[(side + 1) % 3],
          key = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (edges.has(key)) edges.delete(key);
        else edges.set(key, [a, b]);
      }
    }
  for (let i = 0; i < position.count; i++)
    position.setXYZ(
      i,
      source.getX(i) - normal.getX(i) * FESTIVAL_GLAZING.recessM,
      source.getY(i) - normal.getY(i) * FESTIVAL_GLAZING.recessM,
      source.getZ(i) - normal.getZ(i) * FESTIVAL_GLAZING.recessM,
    );
  glass.setAttribute('position', position);
  glass.computeBoundingSphere();

  const boundary = new Map<
    number,
    { slot: number; inward: T.Vector3[]; faces: (readonly [number, number, number])[] }
  >();
  for (const [a, b] of edges.values()) {
    const tangent = new T.Vector3()
      .fromBufferAttribute(source, b)
      .sub(new T.Vector3().fromBufferAttribute(source, a))
      .normalize();
    for (const vertex of [a, b]) {
      let record = boundary.get(vertex);
      if (!record) {
        record = { slot: boundary.size, inward: [], faces: [] };
        boundary.set(vertex, record);
      }
      record.inward.push(
        new T.Vector3().fromBufferAttribute(normal, vertex).cross(tangent).normalize(),
      );
    }
  }
  for (const face of triangles) for (const vertex of face) boundary.get(vertex)?.faces.push(face);

  const outer: T.Vector3[] = [],
    rubberEdge: T.Vector3[] = [],
    bondEdge: T.Vector3[] = [],
    fritEdge: T.Vector3[] = [];
  const triangle = new T.Triangle(),
    candidate = new T.Vector3(),
    closest = new T.Vector3(),
    barycentric = new T.Vector3(),
    surfaceNormal = new T.Vector3(),
    temp = new T.Vector3();
  for (const [vertex, record] of boundary) {
    const p = new T.Vector3().fromBufferAttribute(source, vertex),
      n = new T.Vector3().fromBufferAttribute(normal, vertex),
      inward = new T.Vector3();
    for (const direction of record.inward) inward.add(direction);
    inward.normalize();
    // A bounded mitre joins adjacent segments without cracks or long spikes
    // at the small triangular corners of a swept windscreen.
    inward.multiplyScalar(1 / Math.max(0.5, inward.dot(record.inward[0])));
    outer.push(
      p
        .clone()
        .addScaledVector(inward, -FESTIVAL_GLAZING.overlapM)
        .addScaledVector(n, FESTIVAL_GLAZING.surfaceClearanceM),
    );
    const onPane = (width: number, offset: number) => {
      const target = p
        .clone()
        .addScaledVector(n, -FESTIVAL_GLAZING.recessM)
        .addScaledVector(inward, width);
      let distance = Infinity;
      for (const face of record.faces) {
        triangle.setFromAttributeAndIndices(position, ...face);
        triangle.closestPointToPoint(target, candidate);
        const d = candidate.distanceToSquared(target);
        if (d >= distance) continue;
        distance = d;
        closest.copy(candidate);
        triangle.getBarycoord(candidate, barycentric);
        surfaceNormal.set(0, 0, 0);
        for (let k = 0; k < 3; k++)
          surfaceNormal.addScaledVector(
            temp.fromBufferAttribute(normal, face[k]),
            barycentric.getComponent(k),
          );
      }
      // Projecting into the actual pane triangles keeps the border attached
      // through canopy curvature and prevents it crossing a tapered corner.
      return closest.clone().addScaledVector(surfaceNormal.normalize(), offset);
    };
    rubberEdge.push(onPane(FESTIVAL_GLAZING.rubberWidthM, FESTIVAL_GLAZING.surfaceClearanceM));
    // Ceramic is bonded underneath the pane, so the existing glass shader
    // still supplies sky reflections over its dark perimeter.
    bondEdge.push(onPane(FESTIVAL_GLAZING.rubberWidthM, -FESTIVAL_GLAZING.fritInsetM));
    fritEdge.push(
      onPane(
        FESTIVAL_GLAZING.rubberWidthM + FESTIVAL_GLAZING.fritWidthM,
        -FESTIVAL_GLAZING.fritInsetM,
      ),
    );
  }
  const band = (a: readonly T.Vector3[], b: readonly T.Vector3[]) => {
    const vertices: number[] = [],
      indices: number[] = [];
    for (let i = 0; i < a.length; i++) vertices.push(...a[i].toArray(), ...b[i].toArray());
    for (const [a, b] of edges.values()) {
      const i = boundary.get(a)!.slot * 2,
        j = boundary.get(b)!.slot * 2;
      indices.push(i, j, i + 1, j, j + 1, i + 1);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  };
  glass.userData.festivalGlazing = {
    revision: 1,
    recessM: FESTIVAL_GLAZING.recessM,
    boundaryEdges: edges.size,
    addedTriangles: edges.size * 4,
  };
  return { rubber: band(outer, rubberEdge), frit: band(bondEdge, fritEdge) };
}

export function addFestivalGlazing(parts: Parts, glass: T.BufferGeometry) {
  const { rubber, frit } = recessFestivalGlazing(glass);
  parts.add(rubber, sharedMaterials.trim());
  parts.add(frit, darkOptics);
}

export interface FasciaOpening {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  depth: number;
  form?: 'touring' | 'sport' | 'classic' | 'curtain';
}
/** Openings are bounded by the real end section, not invented car dimensions.
 * Keeping the same aperture outline in LOD0/1 prevents a grille pop at 35 m. */
export function festivalFasciaOpenings(model: ClosedBodyModel, rear = false): FasciaOpening[] {
  const { f, s } = model;
  if (rear && !(s.sideIntake || s.style === 'prototype' || s.numbers === 'door')) return [];
  if (!rear && s.grille <= 0) return [];
  const z = rear ? model.zRear : model.zFront;
  const profile = model.ring(z, 0).half;
  const bottom = Math.min(...profile.map((p) => p[1]));
  const top = Math.max(...profile.map((p) => p[1]));
  const height = rear
    ? Math.min(0.14, Math.max(0.075, (top - bottom) * 0.21))
    : Math.min(s.style === 'truck' ? 0.27 : 0.2, (top - bottom) * 0.5);
  const y = rear ? Math.min(f.y(s.tail) - 0.3, top - height * 0.8) : bottom + (top - bottom) * 0.49;
  const available = Math.min(model.sideX(z, y - height * 0.5), model.sideX(z, y + height * 0.5));
  const lamps = rear ? [] : festivalFaceLamps(model);
  const width = Math.min(
    available * (rear ? 1.62 : 1.55),
    ...lamps.map((p) => 2 * (Math.abs(p.x) - p.width / 2 - 0.035)),
  );
  if (!(width > 0.14 && height > 0.025)) return [];
  const depth = rear ? 0.09 : s.style === 'truck' ? 0.15 : 0.11;
  const split = !rear && (s.style === 'supercar' || s.style === 'prototype');
  const form =
    !rear && s.mirrorForm && s.mirrorForm !== 'work'
      ? s.mirrorForm === 'bullet'
        ? 'classic'
        : s.mirrorForm === 'sport'
          ? 'sport'
          : 'touring'
      : undefined;
  const main: FasciaOpening[] = split
    ? [-1, 1].map((side) => ({
        x: side * width * 0.26,
        y,
        width: width * 0.44,
        height,
        radius: Math.min(height * 0.22, 0.025),
        depth,
        form,
      }))
    : [{ x: 0, y, width, height, radius: Math.min(height * 0.22, 0.035), depth, form }];
  // Inboard of the bumper cheek, tucked beneath the upper lamp assembly.
  // Upright lamp stacks and the classic treatment keep their own end panels.
  if (!rear && !lamps.length && (form === 'sport' || form === 'touring')) {
    const inner = width * 0.5 + 0.042;
    const curtainHeight = height * 0.78;
    const curtainY = y - height * 0.075;
    const outer =
      Math.min(
        model.sideX(z, curtainY - curtainHeight * 0.5),
        model.sideX(z, curtainY + curtainHeight * 0.5),
      ) - 0.033;
    const curtainWidth = Math.min(outer - inner, 0.142);
    if (curtainWidth > 0.063)
      for (const side of [-1, 1])
        main.push({
          x: side * (outer - curtainWidth * 0.5),
          y: curtainY,
          width: curtainWidth,
          height: curtainHeight,
          radius: Math.min(curtainWidth * 0.17, 0.02),
          depth: 0.086,
          form: 'curtain',
        });
  }
  return main;
}

function roundedOutline(w: number, h: number, r: number, segments: number): Pt[] {
  r = Math.min(r, w * 0.48, h * 0.48);
  const out: Pt[] = [];
  for (const [x, y, angle] of [
    [w / 2 - r, -h / 2 + r, -Math.PI / 2],
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
  ])
    for (let k = 0; k <= segments; k++) {
      const a = angle + ((k / segments) * Math.PI) / 2;
      out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
  return out;
}
/** Local contour shared by the hole, rolled lip and liner. Both LODs
 * retain the exact width and arc stations that define each mouth. */
export function festivalMouthContour(mouth: FasciaOpening, detail: Detail): Pt[] {
  const w = mouth.width,
    h = mouth.height;
  if (mouth.form === 'classic') {
    const n = detail === 0 ? 32 : 20;
    return Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n,
        c = Math.cos(a),
        s = Math.sin(a);
      return [
        0.5 * w * Math.sign(c) * Math.abs(c) ** 0.73,
        0.5 * h * Math.sign(s) * Math.abs(s) ** 0.76,
      ];
    });
  }
  const base = roundedOutline(w, h, mouth.radius, detail === 0 ? 4 : 2);
  if (!mouth.form) return base;
  const hand = Math.sign(mouth.x);
  return base.map(([x, y]) => {
    const t = y / h + 0.5,
      u = x / w;
    switch (mouth.form) {
      case 'curtain':
        return [x * (0.72 + 0.27 * t) + w * 0.115 * (t - 0.5) * hand, y];
      case 'sport':
        return [x * (0.74 + 0.25 * t) + hand * w * (t - 0.5) * 0.095, y + hand * u * h * 0.065];
      default:
        return [x * (0.79 + 0.2 * t), y];
    }
  });
}

function asVectors(points: readonly Pt[]) {
  return points.map(([x, y]) => new T.Vector2(x, y));
}
/** An actual front/rear body cap with triangulated holes. This replaces the
 * filled triangle fan only at the near/mid LOD; it is not a black decal. */
export function festivalFasciaCap(model: ClosedBodyModel, detail: Detail, rear = false) {
  const z = rear ? model.zRear : model.zFront;
  const half = model.ring(z, detail).half;
  const outline = [
    ...half,
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y] as const),
  ];
  const shape = new T.Shape(asVectors(outline));
  for (const mouth of festivalFasciaOpenings(model, rear)) {
    const contour = festivalMouthContour(mouth, detail);
    shape.holes.push(new T.Path(contour.map(([x, y]) => new T.Vector2(x + mouth.x, y + mouth.y))));
  }
  if (!rear)
    for (const lamp of festivalFaceLamps(model))
      shape.holes.push(new T.Path(asVectors(lamp.outline)));
  if (rear) {
    for (const pocket of festivalTailPockets(model))
      shape.holes.push(new T.Path(asVectors(pocket.outline)));
    const registration = festivalRegistrationPocket(model);
    if (registration) shape.holes.push(new T.Path(asVectors(registration.outline)));
  }
  const geometry = new T.ShapeGeometry(shape).translate(0, 0, z);
  // An array material needs an explicit draw group in Three.js.
  geometry.addGroup(0, geometry.index?.count ?? geometry.getAttribute('position').count, 0);
  return rear ? flipWinding(geometry) : geometry;
}
function tunnel(contour: readonly Pt[], depth: number, inset: number, direction: number) {
  const vertices: number[] = [],
    indices: number[] = [];
  for (const [x, y] of contour) vertices.push(x, y, 0, x * inset, y * inset, -direction * depth);
  for (let i = 0; i < contour.length; i++) {
    const a = i * 2,
      b = ((i + 1) % contour.length) * 2;
    if (direction > 0) indices.push(a, b, a + 1, b, b + 1, a + 1);
    else indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function surround(contour: readonly Pt[], width: number) {
  const xs = contour.map((p) => Math.abs(p[0])),
    ys = contour.map((p) => Math.abs(p[1]));
  const sx = 1 + width / Math.max(...xs),
    sy = 1 + width / Math.max(...ys);
  const shape = new T.Shape(contour.map(([x, y]) => new T.Vector2(x * sx, y * sy)));
  shape.holes.push(new T.Path(asVectors(contour)));
  return new T.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
    steps: 1,
  });
}

function addFascia(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
  rear: boolean,
) {
  const sign = rear ? -1 : 1;
  const z = rear ? model.zRear : model.zFront;
  parts.addGrouped(
    festivalFasciaCap(model, detail, rear),
    [mats.paint],
    rear ? 'Sculpted rear fascia' : 'Sculpted front fascia',
  );
  for (const mouth of festivalFasciaOpenings(model, rear)) {
    const contour = festivalMouthContour(mouth, detail);
    const at = placed(mouth.x, mouth.y, z);
    // Cooling cavities need a rough, dark liner. Satin carbon on an up-facing
    // duct floor mirrors the bright sky at a low camera as a solid white strip:
    // first seen in the rear chase view, then in the front mouths and side
    // scoops of every festival body in the menu showroom (EH-3 "white holes").
    // Front and rear ducts therefore share the satin plastic liner.
    parts.add(tunnel(contour, mouth.depth, 0.89, sign), sharedMaterials.plastic(), at);
    const lip = surround(contour, 0.01);
    if (rear) lip.rotateY(Math.PI);
    parts.add(lip, rear ? sharedMaterials.trim() : mats.paint, at);
    const coreZ = z - sign * (mouth.depth - 0.012);
    // Overlap all four walls of the 0.89-inset tunnel. The former 0.86-high
    // core left an edge seam that could reveal the body interior obliquely.
    parts.add(
      roundedBox(mouth.width * 0.94, mouth.height * 0.94, 0.014, 0.003, 1),
      rear ? sharedMaterials.plastic() : darkOptics,
      placed(mouth.x, mouth.y, coreZ - sign * 0.01),
    );
    // On road cars the fins are pressed sheet, with a small inclined face.
    // A subpixel rounded-box bevel on every radiator fin wastes thousands
    // of triangles through a grille and produces pinprick highlights.
    const pressed = !!mouth.form;
    const curtain = mouth.form === 'curtain';
    const rows = curtain ? 3 : detail === 0 ? Math.max(4, Math.round(mouth.height / 0.012)) : 4;
    for (let k = 0; k < rows; k++) {
      const y = mouth.y + ((k + 0.5) / rows - 0.5) * mouth.height * 0.8;
      parts.add(
        pressed
          ? new T.BoxGeometry(
              mouth.width * 0.86,
              curtain ? 0.009 : 0.004,
              curtain ? 0.021 : 0.009,
            ).rotateX(curtain ? -0.3 : -0.17)
          : roundedBox(mouth.width * 0.85, rear ? 0.006 : 0.0035, 0.009, 0.0015, 1),
        rear || curtain ? sharedMaterials.trim() : sharedMaterials.steel(),
        placed(mouth.x, y, coreZ + (curtain ? 0.04 : 0)),
      );
    }
    if (curtain) continue;
    // Real slats ahead of the radiator are separated by daylight-visible gaps.
    const bars = rear
      ? 7
      : model.s.style === 'truck'
        ? 9
        : model.s.lamps.front === 'round'
          ? 11
          : 7;
    for (let k = 1; k < bars; k++) {
      const x = mouth.x + (k / bars - 0.5) * mouth.width * 0.92;
      parts.add(
        roundedBox(rear ? 0.011 : 0.009, mouth.height * 0.78, 0.025, 0.002, 1),
        model.s.lamps.front === 'round' && !rear
          ? sharedMaterials.chrome()
          : sharedMaterials.trim(),
        placed(x, mouth.y, z - sign * 0.026),
      );
    }
    if (model.s.style === 'truck' && !rear)
      parts.add(
        roundedBox(mouth.width * 0.92, 0.025, 0.03, 0.005, 1),
        sharedMaterials.steel(),
        placed(mouth.x, mouth.y, z + 0.002),
      );
  }
}

function surfacePlacement(model: ClosedBodyModel, x: number, z: number) {
  const ax = Math.abs(x),
    side = Math.sign(x) || 1;
  const dz = (model.surfaceY(z + 0.015, ax) - model.surfaceY(z - 0.015, ax)) / 0.03;
  const dx = (model.surfaceY(z, ax + 0.015) - model.surfaceY(z, Math.max(0, ax - 0.015))) / 0.03;
  return placed(x, model.surfaceY(z, ax), z, -Math.atan(dz), 0, side * Math.atan(dx));
}
function inLocal(base: T.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  return base.clone().multiply(placed(x, y, z, rx, ry, rz));
}
function addProjector(
  parts: Parts,
  base: T.Matrix4,
  mats: CarMaterials,
  radius: number,
  detail: Detail,
) {
  const segments = detail === 0 ? 24 : 12;
  const bowl = new T.LatheGeometry(
    [
      new T.Vector2(radius * 0.52, 0.006),
      new T.Vector2(radius * 0.7, 0.008),
      new T.Vector2(radius * 0.94, 0.016),
      new T.Vector2(radius, 0.025),
      new T.Vector2(radius * 0.95, 0.03),
    ],
    segments,
  );
  parts.add(bowl, sharedMaterials.chrome(), base);
  parts.add(
    new T.TorusGeometry(radius * 0.87, radius * 0.06, 6, segments).rotateX(Math.PI / 2),
    sharedMaterials.chrome(),
    inLocal(base, 0, 0.031, 0),
  );
  parts.add(
    new T.SphereGeometry(radius * 0.64, segments, 10).scale(1, 0.38, 1),
    mats.head,
    inLocal(base, 0, 0.026, 0),
  );
}
/** A swept optical pocket with bevelled edges, following the fender surface. */
function opticalPanel(width: number, depth: number, height: number, side: number) {
  const outline = [
    [-0.5, -0.33],
    [-0.43, 0.35],
    [0.29, 0.47],
    [0.5, 0.08],
    [0.4, -0.46],
  ];
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x * width * side, -z * depth)));
  return new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.005,
    bevelSegments: 2,
    steps: 1,
  }).rotateX(-Math.PI / 2);
}
export function addUprightFestivalLamps(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
) {
  const lamps = festivalFaceLamps(model);
  if (!lamps.length) return false;
  addFestivalFaceLamps(parts, model, mats, detail, lamps, {
    dark: darkOptics,
    clear: opticalCover,
    amber,
  });
  return true;
}
function addHeadlamps(parts: Parts, model: ClosedBodyModel, mats: CarMaterials, detail: Detail) {
  if (addUprightFestivalLamps(parts, model, mats, detail)) return;
  const { s } = model;
  if (s.bondedHeadlamps && s.frontSweep) {
    for (const pocket of festivalLampPockets(model)) {
      parts.add(festivalLampReveal(model, pocket), sharedMaterials.trim());
      parts.add(festivalLampReveal(model, pocket, true), darkOptics);
      parts.add(
        opticalPanel(pocket.width * 0.9, pocket.depth * 0.9, 0.005, pocket.side),
        darkOptics,
        inLocal(pocket.base, 0, -0.049, 0),
      );
      for (let k = 0; k < 3; k++) {
        const px = ((k + 0.5) / 3 - 0.5) * pocket.width * 0.65;
        addProjector(parts, inLocal(pocket.base, px, -0.037, -0.005), mats, 0.027, detail);
      }
      parts.add(
        tubeGeometry(
          [
            [-pocket.side * pocket.width * 0.43, -0.009, -pocket.depth * 0.2],
            [-pocket.side * pocket.width * 0.36, -0.009, pocket.depth * 0.27],
            [pocket.side * pocket.width * 0.25, -0.009, pocket.depth * 0.34],
            [pocket.side * pocket.width * 0.42, -0.009, pocket.depth * 0.07],
          ],
          0.0035,
          detail === 0 ? 20 : 10,
          5,
        ),
        mats.head,
        pocket.base,
      );
      parts.add(
        roundedBox(0.014, 0.012, pocket.depth * 0.55, 0.003, 1),
        amber,
        inLocal(pocket.base, pocket.side * pocket.width * 0.41, -0.015, 0),
      );
      parts.add(festivalLampPane(model, pocket), opticalCover);
    }
    return;
  }
  const z = model.zFront - (s.style === 'truck' ? 0.14 : s.lamps.front === 'pod' ? 0.3 : 0.16);
  for (const side of [-1, 1]) {
    const half = model.halfWidth(z);
    const x = side * half * (s.lamps.front === 'bar' ? 0.49 : 0.68);
    const base = surfacePlacement(model, x, z);
    const round = s.lamps.front === 'round' || s.lamps.front === 'twin';
    if (round) {
      const count = s.lamps.front === 'twin' ? 2 : 1;
      const radius = count === 2 ? 0.064 : 0.085;
      for (let k = 0; k < count; k++) {
        const at = inLocal(base, (k - (count - 1) / 2) * radius * 2.22, 0, 0);
        parts.add(
          new T.CylinderGeometry(radius * 1.16, radius * 1.22, 0.028, detail === 0 ? 28 : 12),
          darkOptics,
          inLocal(at, 0, 0.008, 0),
        );
        addProjector(parts, at, mats, radius, detail);
        parts.add(
          new T.TorusGeometry(radius * 1.07, 0.005, 6, detail === 0 ? 28 : 12).rotateX(Math.PI / 2),
          sharedMaterials.chrome(),
          inLocal(at, 0, 0.03, 0),
        );
        parts.add(
          new T.SphereGeometry(radius * 0.99, detail === 0 ? 24 : 12, 10).scale(1, 0.24, 1),
          opticalCover,
          inLocal(at, 0, 0.044, 0),
        );
      }
      continue;
    }
    const width = s.lamps.front === 'bar' ? half * 0.56 : s.lamps.front === 'pod' ? 0.17 : 0.31;
    const depth = s.lamps.front === 'pod' ? 0.2 : 0.12;
    parts.add(
      opticalPanel(width + 0.028, depth + 0.024, 0.026, side),
      darkOptics,
      inLocal(base, 0, -0.008, 0),
    );
    const count = s.style === 'truck' ? 4 : 3;
    for (let k = 0; k < count; k++) {
      const px = ((k + 0.5) / count - 0.5) * width * 0.65;
      addProjector(
        parts,
        inLocal(base, px, 0.003, -0.005),
        mats,
        Math.min(0.028, width / (count * 2.7)),
        detail,
      );
    }
    // A thin continuous guide surrounds distinct emitters, not one white block.
    parts.add(
      tubeGeometry(
        [
          [-side * width * 0.46, 0.033, -depth * 0.22],
          [-side * width * 0.4, 0.033, depth * 0.3],
          [side * width * 0.27, 0.033, depth * 0.4],
          [side * width * 0.43, 0.033, depth * 0.08],
        ],
        0.0038,
        detail === 0 ? 20 : 10,
        5,
      ),
      mats.head,
      base,
    );
    parts.add(
      roundedBox(0.018, 0.02, depth * 0.7, 0.005, 2),
      amber,
      inLocal(base, side * width * 0.42, 0.022, 0),
    );
    parts.add(opticalPanel(width, depth, 0.006, side), opticalCover, inLocal(base, 0, 0.047, 0));
  }
}

function addTailLamps(parts: Parts, model: ClosedBodyModel, mats: CarMaterials, detail: Detail) {
  if (model.s.rearSweep) {
    addFestivalTailLights(parts, model, mats, detail, opticalCover, darkOptics);
    return;
  }
  const { f, s } = model;
  const z = model.zRear - 0.006;
  const half = model.halfWidth(model.zRear) * 0.8;
  const y = Math.min(f.y(s.tail) - 0.13, model.topY(model.zRear) - 0.06);
  if (s.lamps.rear === 'round') {
    for (const side of [-1, 1])
      for (const [offset, radius] of [
        [0, 0.058],
        [-0.15, 0.047],
      ]) {
        const x = side * (half * 0.74 + offset);
        parts.add(
          new T.CylinderGeometry(radius * 1.2, radius * 1.2, 0.025, 20).rotateX(Math.PI / 2),
          darkOptics,
          placed(x, y, z + 0.01),
        );
        parts.add(
          new T.TorusGeometry(radius, 0.006, 6, detail === 0 ? 28 : 14),
          sharedMaterials.chrome(),
          placed(x, y, z - 0.013),
        );
        parts.add(
          new T.TorusGeometry(radius * 0.76, 0.009, 7, detail === 0 ? 28 : 14),
          mats.tail,
          placed(x, y, z - 0.017),
        );
        parts.add(
          new T.SphereGeometry(radius * 0.63, 18, 10).scale(1, 1, 0.24),
          offset !== 0 && mats.reverse ? mats.reverse : mats.tail,
          placed(x, y, z - 0.012),
        );
        parts.add(
          new T.SphereGeometry(radius * 0.94, 18, 10).scale(1, 1, 0.2),
          opticalCover,
          placed(x, y, z - 0.025),
        );
      }
    return;
  }
  if (s.loadFloor !== undefined) {
    // The outboard stacks frame the tailgate. Clear fluted reversing cells
    // sit between the upper and lower red stop/tail elements.
    const height = 0.31,
      width = half * 0.175;
    const centreY = f.y(s.tail - 0.255);
    for (const side of [-1, 1]) {
      const x = side * model.sideX(z, centreY) * 0.85;
      parts.add(
        roundedBox(width + 0.02, height + 0.02, 0.027, 0.018, 2),
        darkOptics,
        placed(x, centreY, z + 0.004),
      );
      for (const row of [-1, 1]) {
        const cy = centreY + row * 0.096;
        parts.add(
          roundedBox(width * 0.82, 0.024, 0.012, 0.009, 2),
          mats.tail,
          placed(x, cy, z - 0.017),
        );
        parts.add(
          roundedBox(0.02, 0.057, 0.012, 0.006, 2),
          mats.tail,
          placed(x + side * width * 0.35, cy - row * 0.027, z - 0.017),
        );
      }
      addReversingOptic(
        parts,
        mats.reverse ?? sharedMaterials.steel(),
        x,
        centreY,
        z - 0.02,
        width * 0.61,
        0.028,
        detail,
      );
      parts.add(
        roundedBox(width, height, 0.009, 0.016, 2),
        opticalCover,
        placed(x, centreY, z - 0.027),
      );
    }
    return;
  }
  const pairs = s.lamps.rear === 'twin';
  const width = pairs ? 0.24 : half * (s.lamps.rear === 'strip' ? 1.8 : 1.7);
  const height = pairs ? 0.085 : s.lamps.rear === 'strip' ? 0.036 : 0.06;
  for (const x of pairs ? [-half * 0.74, half * 0.74] : [0]) {
    parts.add(
      roundedBox(width + 0.035, height + 0.025, 0.028, 0.01, 2),
      darkOptics,
      placed(x, y, z + 0.009),
    );
    const count = pairs ? 4 : detail === 0 ? 22 : 12;
    for (let k = 0; k < count; k++) {
      const px = x + ((k + 0.5) / count - 0.5) * width;
      parts.add(
        roundedBox((width / count) * 0.87, height * 0.62, 0.011, 0.003, 1),
        mats.tail,
        placed(px, y + height * 0.07, z - 0.011),
      );
    }
    if (!mats.reverse)
      parts.add(
        roundedBox(width * 0.18, 0.008, 0.014, 0.002, 1),
        sharedMaterials.chrome(),
        placed(x + width * 0.27, y - height * 0.29, z - 0.014),
      );
    parts.add(roundedBox(width, height, 0.006, 0.007, 2), opticalCover, placed(x, y, z - 0.024));
  }
  if (mats.reverse) addFlatReversingOptics(parts, model, mats.reverse, detail);
}

/** Electric signature lighting for a sheet with `signature`: a continuous light
 * blade across the nose, a thin lit line along each wheel-arch ceiling and a
 * continuous tail bar bridging the two tapered lamps. Everything is authored on
 * the un-swept body at the end faces; the shared nose/rear warp then carries it
 * over the swept surface with the skin. The bars are emissive and always on
 * (the tail bar is the brake-driven tail material); no light source is added. */
export function addSignatureLighting(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
) {
  const { f, s } = model;
  if (s.signature === undefined) return;
  const bar = sharedMaterials.lightBar(s.signature);
  const profile = model.ring(model.zFront, 0).half;
  const top = Math.max(...profile.map((p) => p[1])),
    bottom = Math.min(...profile.map((p) => p[1]));
  // Front: the blade sits in a dark channel above the intake mouths.
  const yFront = top - Math.max(0.03, (top - bottom) * 0.14);
  const halfFront = Math.max(0.2, model.sideX(model.zFront, yFront) - 0.035);
  const steps = detail === 0 ? 24 : 12;
  parts.add(
    roundedBox(halfFront * 2 + 0.03, 0.024, 0.008, 0.003, 1),
    darkOptics,
    placed(0, yFront, model.zFront + 0.001),
  );
  parts.add(
    tubeGeometry(
      Array.from({ length: steps + 1 }, (_, k) => {
        const u = (k / steps) * 2 - 1;
        // The blade thins into a tapered tip at each corner.
        return [u * halfFront, yFront + 0.002 * (1 - u * u), model.zFront + 0.006] as [
          number,
          number,
          number,
        ];
      }),
      0.0065,
      steps * 2,
      6,
    ),
    bar,
  );
  // Lit arches: a line along the arch ceiling, between the tub wall and the lip.
  for (const axle of [f.frontAxle, f.rearAxle]) {
    const radius = f.radius + 0.045;
    const points: [number, number, number][] = [];
    const n = detail === 0 ? 14 : 8;
    for (let k = 0; k <= n; k++) {
      const z = axle + ((k / n) * 2 - 1) * radius * 0.96,
        arch = model.arch(z);
      if (!arch) continue;
      const half = model.halfWidth(z),
        x = arch.tub + (half - arch.tub) * 0.55;
      points.push([x, arch.y - 0.006, z]);
    }
    if (points.length < 3) continue;
    for (const side of [-1, 1])
      parts.add(
        tubeGeometry(
          points.map(([x, y, z]) => [side * x, y, z] as [number, number, number]),
          0.0045,
          n * 2,
          5,
        ),
        bar,
      );
  }
  // Rear: one continuous bar through the painted bridge between the lamps.
  const tail = festivalTailPockets(model);
  if (tail.length === 2) {
    const inner = Math.min(...tail.map((p) => Math.abs(p.x) - p.width * 0.4));
    parts.add(
      roundedBox(inner * 2 + 0.04, 0.02, 0.008, 0.003, 1),
      darkOptics,
      placed(0, tail[0].y + 0.004, model.zRear - 0.002),
    );
    parts.add(
      roundedBox(inner * 2, 0.011, 0.01, 0.003, 1),
      mats.tail,
      placed(0, tail[0].y + 0.004, model.zRear - 0.008),
    );
  }
}

/** Open-ended, double-wall exhaust: the dark inner bore remains visible at a
 * low rear angle. No filled cylinder cap sits across the mouth. */
export function festivalExhaustGeometry(radius: number, length: number, segments = 24) {
  const profile = [
    new T.Vector2(radius * 0.9, 0),
    new T.Vector2(radius * 0.91, length * 0.83),
    new T.Vector2(radius, length * 0.96),
    new T.Vector2(radius, length),
    new T.Vector2(radius * 0.82, length),
    new T.Vector2(radius * 0.79, length * 0.86),
    new T.Vector2(radius * 0.77, 0),
  ];
  return new T.LatheGeometry(profile, segments).rotateX(-Math.PI / 2);
}
function addExhausts(parts: Parts, model: ClosedBodyModel, detail: Detail) {
  const { f, s } = model;
  if (s.extras.includes('exhaust-rear'))
    for (const side of [-1, 1]) {
      const x = side * model.halfWidth(model.zRear) * 0.45;
      const y = f.y(s.floor + 0.14);
      parts.add(
        festivalExhaustGeometry(
          s.style === 'supercar' ? 0.052 : 0.046,
          0.14,
          detail === 0 ? 24 : 12,
        ),
        sharedMaterials.exhaust(),
        placed(x, y, model.zRear + 0.045),
      );
      parts.add(
        new T.CircleGeometry(0.035, 14).rotateY(Math.PI),
        darkOptics,
        placed(x, y, model.zRear + 0.025),
      );
    }
  if (s.extras.includes('exhaust-side'))
    for (const side of [-1, 1]) {
      const z = f.frontAxle - f.radius - 0.31,
        y = f.y(s.floor + 0.1);
      const x = side * (model.sideX(z, y) - 0.04);
      parts.add(
        festivalExhaustGeometry(0.043, 0.16, detail === 0 ? 24 : 12),
        sharedMaterials.exhaust(),
        placed(x, y, z, 0, (-side * Math.PI) / 2),
      );
    }
}

/** Conform the complete vent, including blade normals, to the actual bonnet.
 * The offset remains local height; the nose map later carries every part and
 * the body together if the forward edge reaches its deformation region. */
function bonnetSurface(
  geometry: T.BufferGeometry,
  height: (x: number, z: number) => number,
  pocket: FestivalLampPocket,
) {
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal'),
    x0 = pocket.base.elements[12],
    z0 = pocket.base.elements[14],
    n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = x0 + position.getX(i),
      z = z0 + position.getZ(i),
      dx = (height(x + 0.001, z) - height(x - 0.001, z)) / 0.002,
      dz = (height(x, z + 0.001) - height(x, z - 0.001)) / 0.002;
    position.setXYZ(i, x, height(x, z) + position.getY(i), z);
    n.set(
      normal.getX(i) - dx * normal.getY(i),
      normal.getY(i),
      normal.getZ(i) - dz * normal.getY(i),
    ).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return geometry;
}

/** Share the surface-conforming edge samples between the painted lip, wall
 * and floor. A long straight chord can cut through a stamped crease. */
function bonnetRim(pocket: FestivalLampPocket, detail: Detail): Pt[] {
  const rim: Pt[] = [];
  for (let i = 0; i < pocket.outline.length; i++) {
    const [x, z] = pocket.outline[i],
      [bx, bz] = pocket.outline[(i + 1) % pocket.outline.length];
    const steps = Math.ceil(Math.hypot(bx - x, bz - z) / (detail === 0 ? 0.032 : 0.045));
    for (let j = 0; j < steps; j++)
      rim.push([x + ((bx - x) * j) / steps, z + ((bz - z) * j) / steps]);
  }
  return rim;
}
function bonnetPocketBand(outline: readonly Pt[], wall: boolean) {
  const positions: number[] = [],
    indices: number[] = [];
  for (const [x, z] of outline)
    positions.push(
      x * (wall ? 1 : 1.04),
      wall ? -0.001 : 0.0008,
      z * (wall ? 1 : 1.04),
      x * (wall ? 0.96 : 1),
      wall ? -0.036 : -0.001,
      z * (wall ? 0.96 : 1),
    );
  for (let i = 0; i < outline.length; i++) {
    const a = i * 2,
      b = ((i + 1) % outline.length) * 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addBonnetPocket(
  parts: Parts,
  model: ClosedBodyModel,
  pocket: FestivalLampPocket,
  mats: CarMaterials,
  detail: Detail,
) {
  const height = deckInsertHeight(
    model,
    detail,
    pocket.base.elements[12],
    pocket.base.elements[14],
    pocket.width * 0.56 + 0.006,
    pocket.depth * 0.56 + 0.006,
  );
  const rim = bonnetRim(pocket, detail);
  parts.add(bonnetSurface(bonnetPocketBand(rim, false), height, pocket), mats.paint);
  parts.add(bonnetSurface(bonnetPocketBand(rim, true), height, pocket), darkOptics);
  const positions = [0, -0.036, 0],
    indices: number[] = [];
  const rows = detail === 0 ? 4 : 3;
  for (let row = 1; row <= rows; row++) {
    const scale = (0.96 * row) / rows,
      first = positions.length / 3;
    for (const [x, z] of rim) positions.push(x * scale, -0.036, z * scale);
    for (let i = 0; i < rim.length; i++) {
      const a = first + i,
        b = first + ((i + 1) % rim.length);
      if (row === 1) indices.push(0, b, a);
      else indices.push(a - rim.length, b, a, a - rim.length, b - rim.length, b);
    }
  }
  const floor = new T.BufferGeometry();
  floor.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  floor.setIndex(indices);
  floor.computeVertexNormals();
  parts.add(bonnetSurface(floor, height, pocket), darkOptics);
  const count = detail === 0 ? 6 : 4;
  for (let k = 0; k < count; k++) {
    const z = ((k + 0.5) / count - 0.5) * pocket.depth * 0.77;
    const blade = aerofoil(0.025, 0.18, 0.0006, pocket.width * 0.75, 4, detail === 0 ? 7 : 5)
      .rotateX(-0.25)
      .translate(0, -0.012, z + 0.012);
    parts.add(bonnetSurface(blade, height, pocket), sharedMaterials.carbonSatin());
  }
}

function addVents(parts: Parts, model: ClosedBodyModel, mats: CarMaterials, detail: Detail) {
  const { f, s } = model;
  const pockets = festivalBonnetPockets(model);
  if (pockets.length)
    for (const pocket of pockets) addBonnetPocket(parts, model, pocket, mats, detail);
  else if (s.bonnetVents)
    for (const side of [-1, 1]) {
      const z = (f.frontAxle + f.z(s.cabin[0])) / 2 + 0.05;
      const x = side * model.halfWidth(z) * 0.45;
      const at = surfacePlacement(model, x, z);
      parts.add(roundedBox(0.235, 0.018, 0.28, 0.018, 2), darkOptics, inLocal(at, 0, 0.006, 0));
      const count = detail === 0 ? 7 : 4;
      for (let k = 0; k < count; k++) {
        const zz = ((k + 0.5) / count - 0.5) * 0.235;
        parts.add(
          roundedBox(0.213, 0.01, 0.029, 0.004, 1),
          sharedMaterials.carbonSatin(),
          inLocal(at, 0, 0.024, zz, -0.28),
        );
      }
      // A fine rolled painted rim anchors the vent to the body surface.
      const edge = surround(roundedOutline(0.231, 0.275, 0.018, 3), 0.005).rotateX(-Math.PI / 2);
      parts.add(edge, mats.paint, inLocal(at, 0, 0.008, 0));
    }
  if (s.rearSweep && s.sideIntake) addFestivalSideDucts(parts, model, detail, darkOptics);
  else if (s.sideIntake)
    for (const side of [-1, 1]) {
      const z = f.rearAxle + f.radius + 0.36,
        y = f.y(s.belt) - 0.04;
      const x = side * (model.sideX(z, y) + 0.004);
      const at = placed(x, y, z, 0, (side * Math.PI) / 2);
      const contour = roundedOutline(0.44, 0.2, 0.028, 4);
      // The raised scoop projects just outside the lower-body skin; its inner
      // dark back is continuous with the body, so no bright plate closes it.
      // The throat is rough dark plastic: a satin-carbon floor reflected the
      // sky as a white band along the bottom of the opening.
      parts.add(
        tunnel(contour, 0.045, 0.79, 1),
        sharedMaterials.plastic(),
        inLocal(at, 0, 0, 0.05),
      );
      parts.add(surround(contour, 0.014), mats.paint, inLocal(at, 0, 0, 0.05));
      parts.add(roundedBox(0.36, 0.158, 0.008, 0.02, 2), darkOptics, inLocal(at, 0, 0, 0.004));
      for (let k = -2; k <= 2; k++)
        parts.add(
          roundedBox(0.008, 0.142, 0.024, 0.002, 1),
          sharedMaterials.trim(),
          inLocal(at, k * 0.06, 0, 0.016),
        );
    }
}

function addHardware(
  parts: Parts,
  lod: BuiltLod,
  model: ClosedBodyModel,
  mats: CarMaterials,
  greenhouse: Greenhouse | null,
  glazing: T.BufferGeometry | null,
) {
  const { f, s } = model;
  const classic = s.lamps.front === 'round' && s.numbers === 'none';
  const trim = classic ? sharedMaterials.chrome() : sharedMaterials.trim();
  const [ws, rf, rr, rw] = s.cabin;
  for (const side of [-1, 1]) {
    addFestivalDoorHandles(parts, model, mats, side);
    const seal: [number, number, number][] = [];
    for (let k = 0; k <= 18; k++) {
      const z = f.z(ws + ((rw - ws) * k) / 18);
      seal.push([side * (model.halfWidth(z) * 0.8 - 0.01), model.topY(z) + 0.006, z]);
    }
    parts.add(tubeGeometry(seal, classic ? 0.004 : 0.003, 22, 5), trim);
    if (s.mirrors) {
      const z = f.z(ws) - 0.14,
        y = model.topY(z) + 0.08;
      const x = side * (model.halfWidth(z) * 0.8 + 0.08);
      parts.add(roundedBox(0.095, 0.009, 0.008, 0.003, 1), amber, placed(x, y - 0.015, z + 0.04));
    }
    if (s.numbers === 'door') {
      // Arch fasteners stay above the wheel cutout; no trim bridges an aperture.
      for (const axle of [f.frontAxle, f.rearAxle])
        for (const angle of [0.28, 0.65, 1.0, 1.45, 1.9, 2.4, 2.85]) {
          const z = axle + Math.cos(angle) * (f.radius + 0.08);
          const y =
            (axle === f.frontAxle ? f.hubFront : f.hubRear) + Math.sin(angle) * (f.radius + 0.075);
          if (y > model.topY(z) - 0.025) continue;
          const x = model.sideX(z, y);
          parts.add(
            new T.CylinderGeometry(0.005, 0.005, 0.003, 6).rotateZ(Math.PI / 2),
            sharedMaterials.steel(),
            placed(side * (x + 0.003), y, z),
          );
        }
      const z = f.frontAxle + 0.12;
      const x = side * model.halfWidth(z) * 0.48;
      const at = surfacePlacement(model, x, z);
      parts.add(
        new T.CylinderGeometry(0.016, 0.016, 0.003, 16),
        sharedMaterials.steel(),
        inLocal(at, 0, 0.007, 0),
      );
      parts.add(
        new T.TorusGeometry(0.009, 0.0018, 4, 12).rotateX(Math.PI / 2),
        sharedMaterials.chrome(),
        inLocal(at, 0, 0.011, 0),
      );
    }
  }
  // Sample the built, recessed pane, so wipers and heater traces remain
  // attached to its curvature instead of floating on an approximate parabola.
  if (greenhouse && glazing) {
    const surface = new T.Mesh(glazing, [darkOptics, darkOptics]);
    const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
    const glassPoint = (x: number, z: number, offset: number) => {
      ray.ray.origin.set(x, greenhouse.roofY + 1, z);
      const hit = ray.intersectObject(surface, false)[0];
      if (!hit) return null;
      return hit.point.addScaledVector(hit.normal ?? hit.face!.normal, offset);
    };
    const z = f.z(ws) - Math.max(0.055, (f.z(ws) - f.z(rf)) * 0.12);
    // The sweep lies between the centre and shoulder of a wrapped screen.
    // Flat race screens use the same projection with zero bow.
    const bow = windscreenBow(s.windowForm) * 0.65;
    lod.wipers = FestivalWipers.fit(glazing, {
      baseZ: greenhouse.zWs + bow,
      topZ: greenhouse.zRF + bow,
      rise: greenhouse.roofY - greenhouse.base(greenhouse.zWs),
      halfWidth: model.halfWidth(z) * 0.8,
    }, parts);
    if (lod.wipers) lod.group.add(lod.wipers.mesh);
    if (!lod.wipers)
      for (const side of [-1, 1]) {
        const start = glassPoint(side * 0.09, z, 0.006),
          end = glassPoint(side * 0.48, z - 0.012, 0.006);
        if (start && end) parts.add(rodGeometry(start, end, 0.0035, 5), sharedMaterials.trim());
      }
    // Rear-screen demister wires follow the glass crown. Their submillimetre
    // thickness keeps the cabin transparent and avoids a heavy painted grid.
    for (let row = 1; row <= 9; row++) {
      const zz = f.z(rr + ((rw - rr) * row) / 10);
      const profile = greenhouse.control(zz);
      const w = profile[2][0] * 0.87;
      const wire: [number, number, number][] = [];
      for (let k = -4; k <= 4; k++) {
        const xx = (w * k) / 4;
        const point = glassPoint(xx, zz, -0.0003);
        if (point) wire.push(point.toArray());
      }
      if (wire.length > 1) parts.add(tubeGeometry(wire, 0.00055, 12, 4), sharedMaterials.steel());
    }
  }
  if (s.numbers === 'door') {
    const x = -model.halfWidth(model.zFront) * 0.5,
      y = f.y(s.floor + 0.15),
      z = model.zFront + 0.03;
    parts.add(
      new T.TorusGeometry(0.024, 0.006, 7, 20),
      sharedMaterials.caliper(0xb62d28),
      placed(x, y, z, 0, -0.15),
    );
    parts.add(
      rodGeometry(
        new T.Vector3(x, y + 0.019, z - 0.008),
        new T.Vector3(x, y + 0.019, z - 0.046),
        0.008,
        6,
      ),
      sharedMaterials.steel(),
    );
  }
  if (classic) {
    for (const rear of [false, true]) {
      const z = rear ? model.zRear - 0.04 : model.zFront + 0.024;
      const y = f.y(s.floor + 0.2),
        w = model.halfWidth(rear ? model.zRear : model.zFront) * 0.9;
      parts.add(
        tubeGeometry(
          [
            [-w, y + 0.025, z + (rear ? 0.03 : -0.03)],
            [-w * 0.8, y, z],
            [w * 0.8, y, z],
            [w, y + 0.025, z + (rear ? 0.03 : -0.03)],
          ],
          0.018,
          18,
          8,
        ),
        sharedMaterials.chrome(),
      );
    }
  }
  if (s.style === 'truck') {
    const z = model.zFront + 0.023,
      y = f.y(s.floor + 0.08);
    parts.add(
      roundedBox(s.width * 0.58, 0.11, 0.1, 0.02, 2),
      sharedMaterials.steel(),
      placed(0, y, z, -0.28),
    );
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4])
      parts.add(
        roundedBox(0.023, 0.1, 0.022, 0.004, 1),
        sharedMaterials.trim(),
        placed(x, y, z + 0.055, -0.28),
      );
  }
}

function addAeroEdges(model: ClosedBodyModel, detail: Detail, lod: BuiltLod) {
  const { s } = model;
  if (s.splitter < 0.07 || detail > 0) return;
  const parts = new Parts();
  for (const side of [-1, 1]) {
    const station = roadSplitterStation(model, side * 0.96);
    const x = station.x,
      z = station.lip - 0.16,
      y = station.y + 0.012;
    const shape = new T.Shape([
      new T.Vector2(-0.147, 0),
      new T.Vector2(0.17, 0),
      new T.Vector2(0.13, 0.072),
      new T.Vector2(-0.133, 0.055),
    ]);
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelSize: 0.002,
      bevelThickness: 0.002,
      bevelSegments: 1,
    }).rotateY(Math.PI / 2);
    parts.add(g, sharedMaterials.carbonSatin(), placed(x, y, z));
    parts.add(
      rodGeometry(
        new T.Vector3(x * 0.91, y + 0.003, z + 0.125),
        new T.Vector3(x * 0.83, y + 0.16, z - 0.06),
        0.0038,
        5,
      ),
      sharedMaterials.steel(),
    );
  }
  const group = new T.Group();
  group.name = 'Festival front aero detail (detachable)';
  parts.build(group, true);
  lod.group.add(group);
  lod.front.push(group);
}

export function addFestivalWingHardware(
  parts: Parts,
  model: ClosedBodyModel,
  w: WingSheet,
  detail: Detail,
) {
  if (
    detail !== 0 ||
    model.s.numbers !== 'door' ||
    w.kind === 'lip' ||
    w.kind === 'ducktail' ||
    w.kind === 'roof'
  )
    return;
  const span = model.s.width * w.span,
    z = model.f.z(w.at),
    y = model.f.y(w.height);
  for (const side of [-1, 1]) {
    if (w.kind === 'swan-neck' || w.kind === 'pedestal') {
      const seat = uprightSeat(model, w),
        x = side * seat.x;
      for (const direction of [-1, 1]) {
        parts.add(
          new T.CylinderGeometry(0.005, 0.005, 0.004, 6),
          sharedMaterials.steel(),
          placed(x + side * 0.019, seat.y + 0.01, seat.z + direction * 0.046),
        );
      }
      const start = new T.Vector3(x + side * 0.017, seat.y + 0.005, seat.z - 0.048),
        end = new T.Vector3(x + side * 0.026, y + 0.041, z - w.chord * 0.774);
      parts.add(rodGeometry(start, end, 0.003, 6), sharedMaterials.steel());
      parts.add(
        rodGeometry(start.clone().lerp(end, 0.34), start.clone().lerp(end, 0.49), 0.006, 6),
        sharedMaterials.steel(),
      );
    }
    for (const zz of [z - w.chord * 0.28, z - w.chord * 0.93])
      parts.add(
        new T.CylinderGeometry(0.007, 0.007, 0.006, 6).rotateZ(Math.PI / 2),
        sharedMaterials.steel(),
        placed(side * (span / 2 + 0.014), y + 0.024, zz),
      );
  }
}

/** Called only for LOD0/1 of festival road/GT/prototype bodies. */
export function buildFestivalDetail(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
  lod: BuiltLod,
  greenhouse: Greenhouse | null,
  glazing: T.BufferGeometry | null,
) {
  if (detail > 1) return;
  addFascia(parts, model, mats, detail, false);
  addFascia(parts, model, mats, detail, true);
  addHeadlamps(parts, model, mats, detail);
  addTailLamps(parts, model, mats, detail);
  addSignatureLighting(parts, model, mats, detail);
  addFestivalRearBodywork(parts, model, mats, detail);
  addFestivalSills(parts, model, mats, detail);
  addExhausts(parts, model, detail);
  addVents(parts, model, mats, detail);
  if (detail === 0) addHardware(parts, lod, model, mats, greenhouse, glazing);
  addAeroEdges(model, detail, lod);
  lod.group.userData.festivalBodyDetail = {
    revision: 1,
    frontApertures: festivalFasciaOpenings(model).length,
    rearApertures: festivalFasciaOpenings(model, true).length,
  };
}
