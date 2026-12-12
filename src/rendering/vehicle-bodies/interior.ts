import * as T from 'three';
import type { VehicleDefinition } from '../../simulation/vehicles.ts';
import type { CabinLayout } from './cabin.ts';
import { addDashVents, addRaceSwitchBank, cabinLegend } from './cabin-fittings.ts';
import { addInstrumentHood, addScuttleTray, addSculptedDash } from './cabin-panel.ts';
import { CabinDisplay, type DisplayKind } from './cabin-display.ts';
import type { ClosedBodyModel, Greenhouse } from './closed-body.ts';
import { addDriver, type BuiltLod, type CarMaterials, type DriverArmAnchor } from './common.ts';
import { rearViewRotation } from './road-mirrors.ts';
import { roadSteeringWheel } from './road-steering.ts';
import { DriverArms } from './driver-arms.ts';
import { GpOpticalRain, installGpOpticalRain } from '../gp-optics-rain.ts';
import { rivalVisorMaterial } from '../studio/helmet-livery.ts';
import {
  insetProfile,
  pressing,
  rodGeometry,
  roundedBox,
  sampleProfile,
  tubeGeometry,
  type Pt,
} from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';

/** Procedural cabins per body family (cars loose ends 2). Each near (LOD0)
 * body gets two layers:
 *  - a shell merged into the body's own LOD0 draws per material: the cockpit
 *    cell (floor, door cards, bulkheads, footwell, headliner), dashboard,
 *    seats, the driver with legs and the steering column; the turning wheel
 *    is one more draw of its own;
 *  - a detail group drawn only for the followed car and cars close to the
 *    camera: instruments (the car's own display), switch panel, shifter,
 *    console, harness or belts, the roll cage of a roofed race car, the
 *    interior mirror and the two rear-view feed surfaces.
 * The driver's helmet and visor are a separate group the cockpit view hides.
 * LOD1 and LOD2 carry none of this (a dark lid under the glass instead). */
export interface BuiltCabin {
  layout: CabinLayout;
  /** Furniture for the followed / nearby car only. */
  detail: T.Group;
  /** Wheel-mounted detail (display, buttons): toggled with `detail`. */
  wheelDetail: T.Object3D[];
  /** Helmet and visor (hidden in the driver's own cockpit view). */
  head: T.Group;
  formulaShield?: { material: T.MeshPhysicalMaterial; film: GpOpticalRain };
  /** Steering pivot: rotation.z = -F.STEER * layout.wheel.ratio. */
  steering: T.Group;
  /** Glazing seen from the cockpit (renderOrder raised in cockpit view). */
  glass: T.Mesh[];
  /** Rear-view feed surfaces [right, left] (MirrorViews order), or none. */
  mirrors: T.Mesh[];
  /** Festival cab with a flat interior mirror in addition to the two wing mirrors. */
  cockpitMirrors?: readonly T.Mesh[];
  navigationPane?: T.Mesh;
  display: CabinDisplay | null;
  /** Driver arms posed from the steering rotation (null: none built). */
  arms: DriverArms | null;
}
/** Cockpit cell of a body: the open floor between `rear` and `front`, and
 * the inner wall at a station (x > 0 and the wall's top y). */
export interface CabinOpening {
  /** A closed door card meets the A-post before the footwell reaches the bulkhead. */
  doorFront?: number;
  rear: number;
  front: number;
  floor: number;
  edge(z: number): Pt;
}
/** Distance (m) within which a rival's cabin detail is drawn. */
export const CABIN_DETAIL_DISTANCE = 15;
/** The detail distance of a render detail tier: the low tier draws the
 * followed car's cabin detail only. */
export function cabinDetailDistance(quality: 'low' | 'medium' | 'high') {
  return quality === 'low' ? 0 : CABIN_DETAIL_DISTANCE;
}
/** Transparent sort group of the followed car's glazing in its cockpit view:
 * drawn after every world transparent (guides, ghost, marks, particles), as
 * the glass is the surface nearest the eye. */
export const CABIN_GLASS_ORDER = 10;

/** Every helmet, visor and strap turns about the base of the skull.
 * Preserve the authored eye point and leave the restrained shoulders fixed. */
function mountHelmet(parts: Parts, head: T.Group, layout: CabinLayout) {
  head.position.set(...layout.head);
  head.position.y -= 0.112 * layout.driverScale;
  head.position.z -= 0.017 * layout.driverScale;
  for (const part of parts.build(head, true)) part.position.sub(head.position);
}

/** A wall strip at |x| = edge(z) on `side`, from the floor to the edge top,
 * facing the cabin centreline. */
function wallStrip(op: CabinOpening, side: 1 | -1, z0: number, z1: number, n = 8, inset = 0.004) {
  const positions: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n,
      [x, top] = op.edge(Math.min(z, op.front));
    positions.push(side * (x - inset), op.floor - 0.02, z, side * (x - inset), top, z);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2,
      b = a + 1,
      c = a + 2,
      d = a + 3;
    // Front faces toward the centre (-side * x).
    if (side > 0) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A single moulded carpet pan with upturned edges. Its opening follows the
 * door card on both sides; the toe board and the two front kick panels share
 * vertices so a forward cockpit ray cannot escape through a wheel housing. */
function carpetedFootwell(
  op: CabinOpening,
  dashBottom: number,
  model: ClosedBodyModel,
  lock: number,
) {
  const positions: number[] = [],
    indices: number[] = [];
  const hinge = op.doorFront!,
    f = model.f,
    tyreHalf = model.s.wheels.width[0] / 2;
  // An inclined front tyre sweeps much farther into the footwell than its
  // straight sidewall. Fit the liner around both steering locks and jounce.
  const r = Math.hypot(f.radius, tyreHalf) + 0.055;
  const stations = Array.from({ length: 29 }, (_, i) => op.rear + ((op.front - op.rear) * i) / 28);
  stations.push(hinge);
  stations.sort((a, b) => a - b);
  for (const z of stations) {
    const [edge, sill] = op.edge(Math.min(z, hinge)),
      low = op.floor;
    const dz = Math.abs(z - f.frontAxle),
      outer = edge - 0.009;
    const t = Math.max(0, Math.min(1, (r + 0.08 - dz) / 0.11)),
      blend = t * t * (3 - 2 * t);
    const inner =
      f.trackFront / 2 - tyreHalf / Math.cos(lock) - Math.min(dz, r) * Math.tan(lock) - 0.032;
    const w = outer - Math.max(0, outer - inner) * blend;
    const rise = Math.max(0, Math.min(1, (z - hinge + 0.16) / 0.16));
    const toe = low + 0.06 + (dashBottom + 0.03 - low - 0.06) * rise * rise * (3 - 2 * rise);
    const arch = f.hubFront + Math.sqrt(Math.max(0, r * r - dz * dz)) + 0.055;
    const top = Math.min(sill - 0.018, Math.max(toe, low + 0.06 + (arch - low - 0.06) * blend));
    for (const [x, y] of [
      [-outer, top],
      [-w, top - 0.006],
      [-w + 0.004, low + 0.035],
      [-w + 0.036, low],
      [w - 0.036, low],
      [w - 0.004, low + 0.035],
      [w, top - 0.006],
      [outer, top],
    ])
      positions.push(x, y, z);
  }
  const stride = 8;
  for (let j = 0; j < stations.length - 1; j++)
    for (let i = 0; i < stride - 1; i++) {
      const a = j * stride + i;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  const start = (stations.length - 1) * stride,
    last = positions.length / 3;
  const w = positions[(start + 7) * 3],
    top = positions[start * 3 + 1];
  positions.push(
    -w,
    top,
    op.front,
    w,
    top,
    op.front,
    w,
    op.floor - 0.016,
    op.front,
    -w,
    op.floor - 0.016,
    op.front,
  );
  indices.push(last, last + 1, last + 2, last, last + 2, last + 3);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
/** A box spanning x0..x1, y0..y1, z0..z1. */
function slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new T.BoxGeometry(
    Math.max(0.002, x1 - x0),
    Math.max(0.002, y1 - y0),
    Math.max(0.002, z1 - z0),
  );
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}
/** Integrated mid-engine touring seat. The shell wraps around the ribs and
 * shoulders and tapers into a narrower padded head restraint. Work from
 * the helmet datum so a low roof never has the seat rising through it. */
function addSportSeat(parts: Parts,layout:CabinLayout,x:number) {
  const [, y,z]=layout.seat, height=layout.head[1]-y;
  const leather=sharedMaterials.leather();
  const contours=[
    // Cushion-to-head fraction, half width, backset and bolster depth.
    [0,0.206,0.142,0.12], [0.13,0.232,0.158,0.144],
    [0.34,0.224,0.183,0.119], [0.53,0.209,0.198,0.086],
    [0.661,0.238,0.216,0.086], [0.735,0.222,0.222,0.068],
    [0.802,0.149,0.234,0.039], [0.876,0.105,0.238,0.019],
    [0.964,0.101,0.232,0.008], [1,0.088,0.231,0.006],
    [1.017,0.064,0.23,0.004],
  ];
  const shell = contours.map(([h,w,d,b])=>{
    const point=(u:number,v:number)=>new T.Vector3(x+u*w,y+height*h,z-d+v);
    return [
      point(-0.997,0.017),point(-0.995,b+0.006),point(-0.936,b+0.02),
      point(-0.832,b+0.016),point(-0.675,0.022),point(-0.31,0.012),point(0,0.01),
      point(0.31,0.012),point(0.675,0.022),point(0.832,b+0.016),
      point(0.936,b+0.02),point(0.995,b+0.006),point(0.997,0.017),
      point(0.85,-0.021),point(0.52,-0.038),point(0,-0.053),
      point(-0.52,-0.038),point(-0.85,-0.021),
    ];
  });
  parts.add(pressing(shell,[0,1,2,3,5,6,7,9,10,11,12,13,14,15,16,17]),sharedMaterials.interior());
  // Padded head restraint and two stitched bolsters on the seat face.
  parts.add(roundedBox(0.154,0.119,0.061,0.024,2),leather,placed(x,y+height*0.924,z-0.212,-0.07));
  for(const side of [-1,1]){
    const line=shell.slice(1,8).map(r=>r[side>0?10:2].toArray());
    parts.add(tubeGeometry(line,0.0022,10,4),leather);
    const sideRoll = [[-0.121,0.061],[-0.032,0.087],[0.14,0.07],[0.269,0.034]].map(([longitudinal,h])=>{
      const px=x+side*0.192;
      return [[-0.033,-0.036],[-0.029,h*0.48],[0,h],[0.023,h*0.81],[0.036,0],[0.032,-0.043]]
        .map(([u,v])=>new T.Vector3(px+side*u,y+v,z+longitudinal));
    });
    parts.add(pressing(sideRoll),leather);
  }
}

/** A seat at (x, cushion top y, driver z). */
function addSeat(parts: Parts, layout: CabinLayout, x: number, floor: number, sport:boolean) {
  const [, y, z] = layout.seat,
    race = layout.race,
    m = race ? sharedMaterials.interior() : sharedMaterials.leather();
  parts.add(roundedBox(0.44, 0.08, 0.46, 0.03, 2), m, placed(x, y - 0.04, z + 0.06));
  if (y - 0.08 - floor > 0.03)
    parts.add(
      slab(-0.18, 0.18, floor - 0.01, y - 0.07, -0.18, 0.18),
      sharedMaterials.plastic(),
      placed(x, 0, z + 0.04),
    );
  if (sport && !race) {
    addSportSeat(parts,layout,x);
    return;
  }
  parts.add(roundedBox(0.46, race?0.7:0.613, 0.07, 0.03, 2), m, placed(x, y + (race?0.36:0.317), z - 0.22, -0.2));
  if (race) {
    // Bucket: cushion and back bolsters, head wings either side of the helmet.
    for (const side of [-1, 1]) {
      parts.add(
        roundedBox(0.06, 0.16, 0.42, 0.025, 2),
        m,
        placed(x + side * 0.235, y + 0.05, z + 0.02),
      );
      parts.add(
        roundedBox(0.06, 0.5, 0.14, 0.025, 2),
        m,
        placed(x + side * 0.235, y + 0.38, z - 0.17, -0.2),
      );
      parts.add(
        roundedBox(0.05, 0.16, 0.16, 0.02, 2),
        m,
        placed(x + side * 0.16, y + 0.66, z - 0.15, -0.2),
      );
    }
  } else parts.add(roundedBox(0.21, 0.139, 0.096, 0.035, 2), m, placed(x, layout.head[1]-0.006, z - 0.25, -0.12));
}
/** Belts: a race harness (two shoulder straps, lap belts, crotch strap) from
 * `anchorZ` behind the shoulders, or a road three-point belt from a pillar. */
function addBelts(parts: Parts, layout: CabinLayout, x: number, anchor: T.Vector3 | null) {
  const s = layout.driverScale,
    [, seatY, z] = layout.seat,
    headY = layout.head[1],
    shoulderY = headY - 0.27 * s,
    hipY = seatY + 0.08 * s,
    front = z + 0.095,
    m = sharedMaterials.harness(),
    r = 0.011;
  const buckle = new T.Vector3(x, hipY + 0.1, front + 0.01);
  if (layout.race) {
    for (const side of [-1, 1]) {
      const ax = x + side * 0.075;
      parts.add(
        tubeGeometry(
          [
            [ax, anchor ? anchor.y : shoulderY + 0.03, anchor ? anchor.z : z - 0.24],
            [ax + side * 0.01, shoulderY + 0.08 * s, z - 0.08],
            [ax, shoulderY + 0.02, front - 0.01],
            [x + side * 0.045, hipY + 0.16, front],
            [buckle.x + side * 0.01, buckle.y + 0.02, buckle.z],
          ],
          r,
          16,
          5,
        ),
        m,
      );
      parts.add(
        tubeGeometry(
          [
            [x + side * 0.2, seatY + 0.03, z - 0.04],
            [x + side * 0.15, hipY + 0.06, front - 0.02],
            [buckle.x + side * 0.02, buckle.y - 0.01, buckle.z],
          ],
          r,
          10,
          5,
        ),
        m,
      );
    }
    parts.add(
      tubeGeometry(
        [
          [x, seatY + 0.005, z + 0.12],
          [x, hipY + 0.04, front],
          [buckle.x, buckle.y - 0.02, buckle.z],
        ],
        r,
        8,
        5,
      ),
      m,
    );
    parts.add(
      roundedBox(0.07, 0.07, 0.02, 0.008, 1),
      sharedMaterials.chrome(),
      placed(buckle.x, buckle.y, buckle.z + 0.012),
    );
    return;
  }
  // Road: diagonal from the pillar anchor over the outer shoulder to an
  // inboard buckle, and a lap belt (mirrored for a seat right of centre).
  const o = Math.sign(x) || 1;
  const top = anchor ?? new T.Vector3(x + o * 0.24, shoulderY + 0.12, z - 0.12);
  const lap = new T.Vector3(x - o * 0.18, hipY + 0.02, front - 0.02);
  parts.add(
    tubeGeometry(
      [
        [top.x, top.y, top.z],
        [x + o * 0.12, shoulderY + 0.05, front - 0.01],
        [x - o * 0.02, (shoulderY + hipY) / 2, front + 0.005],
        [lap.x, lap.y, lap.z],
      ],
      r,
      16,
      5,
    ),
    m,
  );
  parts.add(
    tubeGeometry(
      [
        [x + o * 0.22, seatY + 0.04, z - 0.02],
        [x + o * 0.05, hipY + 0.03, front],
        [lap.x, lap.y, lap.z],
      ],
      r,
      10,
      5,
    ),
    m,
  );
}
/** The turning steering wheel: a tilt pivot at the rim centre holding the
 * steer pivot; the rim lies in the pivot's XY plane facing the driver. */
function buildSteering(
  layout: CabinLayout,
  detail: T.Object3D[],
  display: CabinDisplay | null,
  road = false,
) {
  const w = layout.wheel,
    tilt = new T.Group(),
    steer = new T.Group();
  tilt.name = 'Steering column';
  steer.name = 'Steering wheel (turns with F.STEER)';
  tilt.position.set(...w.centre);
  tilt.rotation.x = w.tilt;
  tilt.add(steer);
  if (road || w.style === 'gt') {
    steer.add(roadSteeringWheel(layout));
    return tilt;
  }
  const parts = new Parts(),
    r = w.radius,
    grip = layout.race ? sharedMaterials.interior() : sharedMaterials.leather();
  if (w.style === 'formula') {
    // Rectangular single-seater wheel: centre body, two grips, paddles.
    parts.add(
      roundedBox(r * 1.7, r * 0.8, 0.045, 0.02, 2),
      sharedMaterials.carbon(),
      placed(0, 0, 0),
    );
    for (const side of [-1, 1])
      parts.add(roundedBox(0.045, r * 0.95, 0.05, 0.02, 2), grip, placed(side * r, -0.005, -0.004));
  } else {
    const tube = w.style === 'kart' ? 0.013 : 0.017;
    parts.add(new T.TorusGeometry(r, tube, 8, 32), grip);
    // Spokes: left, right and bottom (dished wheels sit forward of the rim),
    // and the hub; one material with the rim, so a rival's turning wheel is a
    // single draw.
    const dish = w.style === 'dished' ? 0.05 : 0.012;
    for (const a of [0, Math.PI, -Math.PI / 2]) {
      const end = new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
      parts.add(
        rodGeometry(new T.Vector3(0, 0, dish), end, w.style === 'kart' ? 0.008 : 0.012, 6),
        grip,
      );
    }
    parts.add(
      new T.CylinderGeometry(0.045, 0.05, 0.04, 16).rotateX(Math.PI / 2),
      grip,
      placed(0, 0, dish + 0.01),
    );
  }
  parts.build(steer, true);
  if (display && (w.style === 'formula' || w.style === 'kart')) {
    // Wheel display (single-seaters and karts).
    const size = w.style === 'formula' ? [0.12, 0.06] : [0.08, 0.04];
    const screen = new T.Mesh(
      new T.PlaneGeometry(size[0], size[1]).rotateY(Math.PI),
      display.material,
    );
    screen.name = 'Wheel display';
    screen.position.set(
      0,
      w.style === 'formula' ? 0.01 : 0.0,
      w.style === 'formula' ? -0.024 : -0.02,
    );
    steer.add(screen);
    detail.push(screen);
  }
  return tilt;
}
/** Two rear-view feed surfaces facing the driver (UVs run toward -x, the
 * feed texture is flipped by MirrorViews): [right, left]. */
function mirrorFaces(
  at: readonly (readonly [number, number, number])[],
  size: readonly [number, number],
) {
  return at.map(([x, y, z], i) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(size[0], size[1]).rotateY(Math.PI),
      sharedMaterials.chrome(),
    );
    m.position.set(x, y, z);
    m.name = i === 0 ? 'Mirror glass (right)' : 'Mirror glass (left)';
    return m;
  });
}
/** Instruments and dash furniture shared by the closed and buggy cabins. */
function addInstruments(
  detail: Parts,
  layout: CabinLayout,
  display: CabinDisplay | null,
  group: T.Group,
  dashRear: number,
  dashTop: number,
) {
  const [x] = layout.seat,
    eye = layout.eye,
    road = !layout.race;
  const w = road ? 0.3 : 0.2,
    h = road ? 0.15 : 0.1;
  // Binnacles sit inside the rim. Race modules straddle the coaming,
  // keeping the shift lights above the steering wheel's projected crown.
  const y = road
      ? Math.min(eye[1] - 0.224, dashTop - h / 2 - 0.015)
      : Math.min(eye[1] - 0.119, dashTop - 0.004),
    // The upholstered road cowl projects forward of the crash beam.
    // Leave its inner radius behind the screen even on narrow binnacles.
    zFace = dashRear - (road ? 0.021 : 0.006);
  const tilt = Math.atan2(eye[1] - y, zFace - eye[2]) * 0.8;
  const z = zFace - h * 0.5 * Math.sin(tilt) - 0.004;
  const mounting = placed(x, y, z, tilt);
  if (display) {
    const screen = new T.Mesh(new T.PlaneGeometry(w, h).rotateY(Math.PI), display.material);
    screen.name = road ? 'Instrument binnacle display' : 'Race dash display';
    screen.position.set(x, y, z);
    screen.rotation.x = tilt;
    group.add(screen);
  }
  // Seat the road binnacle in the same inclined frame as its instruments.
  // A horizontal lip can obscure the upper sweep of a pickup's steep cluster.
  if (road) {
    const surround = (
      width: number,
      height: number,
      depth: number,
      lx: number,
      ly: number,
      lz: number,
    ) => {
      detail.add(
        roundedBox(width, height, depth, 0.009, 2),
        sharedMaterials.plastic(),
        mounting.clone().multiply(placed(lx, ly, lz)),
      );
    };
    addInstrumentHood(detail, mounting, w, h, display?.kind === 'electric');
    if (display?.kind === 'electric') {
      // A single bonded instrument pack follows the sculpted leather hood.
      detail.add(roundedBox(w + 0.02, h + 0.014, 0.02, 0.007, 2), sharedMaterials.chrome(),
        mounting.clone().multiply(placed(0, 0, 0.012)));
      detail.add(roundedBox(w + 0.013, h + 0.008, 0.008, 0.004, 2), sharedMaterials.trim(),
        mounting.clone().multiply(placed(0, 0, 0.005)));
    } else for (const side of [-1, 1]) {
      // Rolled metal ferrules just beyond the calibrated outer tick marks.
      const ring = new T.TorusGeometry(0.067, 0.002, 5, 44);
      detail.add(
        ring,
        sharedMaterials.chrome(),
        mounting.clone().multiply(placed((side * w) / 4, 0, -0.002)),
      );
    }
    for (const side of [-1, 1]) surround(0.024, h + 0.01, 0.055, side * (w / 2 + 0.015), 0, 0.018);
  } else {
    // The front of the backing must stay behind the display even at
    // maximum rake. Place every fitting in the inclined module frame.
    detail.add(
      roundedBox(w + 0.034, h + 0.026, 0.028, 0.008, 2),
      sharedMaterials.carbon(),
      mounting.clone().multiply(placed(0, 0, 0.016)),
    );
    for (const side of [-1, 1]) {
      for (const corner of [-1, 1])
        detail.add(
          new T.CylinderGeometry(0.0038, 0.0042, 0.003, 8).rotateX(Math.PI / 2),
          sharedMaterials.chrome(),
          mounting.clone().multiply(placed(side * (w / 2 + 0.008), corner * h * 0.49, 0.001)),
        );
      detail.add(
        new T.BoxGeometry(0.017, 0.065, 0.042),
        sharedMaterials.trim(),
        mounting.clone().multiply(placed(side * w * 0.35, -h * 0.53, 0.037)),
      );
    }
  }
}
/** Closed bodies (roofed and open cockpits): the cell, dash, seats, driver,
 * wheel, instruments, harness or belts, cage, mirrors. */
export function buildClosedCabin(input: {
  layout: CabinLayout;
  def: VehicleDefinition;
  mats: CarMaterials;
  shell: Parts;
  lod: BuiltLod;
  opening: CabinOpening;
  model: ClosedBodyModel;
  greenhouse: Greenhouse | null;
  mirrorFeeds?: T.Mesh[];
  mirrorAt: readonly (readonly [number, number, number])[];
}) {
  const { layout, mats, shell, opening: op, greenhouse: gh } = input;
  const cell = layout.cell!,
    dash = layout.dash!,
    [seatX] = layout.seat,
    detailParts = new Parts(),
    headParts = new Parts();
  const detail = new T.Group(),
    head = new T.Group(),
    wheelDetail: T.Object3D[] = [];
  detail.name = 'Cabin detail (followed / near car)';
  head.name = 'Driver head (hidden in own cockpit view)';
  const interior = sharedMaterials.interior(),
    plastic = sharedMaterials.plastic(),
    trim = sharedMaterials.trim();
  // Cell: floor, door cards, rear bulkhead, toe board.
  const xr = op.edge(op.rear)[0],
    xf = op.edge(Math.min(op.front, dash.rear))[0];
  const half = Math.min(xr, xf) - 0.006;
  const dashBottom = dash.top - 0.26;
  if (op.doorFront !== undefined)
    shell.add(carpetedFootwell(op, dashBottom, input.model, input.def.spec.maxSteer), interior);
  else shell.add(slab(-half, half, op.floor - 0.03, op.floor, op.rear, op.front), interior);
  for (const side of [-1, 1] as const)
    shell.add(
      wallStrip(op, side, op.rear - 0.01, op.doorFront ?? op.front, 10),
      layout.race ? interior : sharedMaterials.leather(),
    );
  const [, rearTop] = op.edge(op.rear + 0.01);
  shell.add(slab(-xr, xr, op.floor - 0.03, rearTop, op.rear - 0.025, op.rear), interior);
  if (op.doorFront === undefined)
    shell.add(
      slab(-xf, xf, op.floor - 0.02, dashBottom + 0.02, cell.front - 0.02, cell.front),
      plastic,
    );
  // Dashboard: a wedge from under the cowl to its rear face, its top rising to
  // the windscreen base so no slit opens under the glass.
  const base = gh ? gh.base(gh.zWs) : dash.top + 0.02;
  const zWs = gh ? gh.zWs : (dash.front + dash.rear) / 2;
  const dx = op.edge(Math.min(zWs - 0.05, dash.rear + 0.05))[0] - 0.006;
  addSculptedDash(shell, detailParts, layout, dx, base, zWs);
  if (gh) addScuttleTray(shell, gh, layout, dx);
  addDashVents(detailParts, dx, dash.top, dash.rear, seatX);
  // Seats, driver with legs, column.
  addSeat(shell, layout, seatX, op.floor,input.model.sportFenders);
  if (layout.passenger) addSeat(shell, layout, -seatX, op.floor,input.model.sportFenders);
  if (layout.rearBench) {
    const zb = Math.max(op.rear + 0.32, layout.seat[2] - 0.75),
      y = layout.seat[1] - 0.02;
    shell.add(
      roundedBox(half * 1.7, 0.12, 0.44, 0.04, 2),
      sharedMaterials.leather(),
      placed(0, y - 0.06, zb + 0.04),
    );
    shell.add(
      roundedBox(half * 1.7, 0.56, 0.12, 0.04, 2),
      sharedMaterials.leather(),
      placed(0, y + 0.28, zb - 0.2, -0.2),
    );
  }
  const pedals = cell.front - 0.06,
    anchors: DriverArmAnchor[] = [];
  addDriver(
    shell,
    mats,
    seatX,
    layout.seat[1],
    layout.seat[2],
    layout.driverScale,
    layout.wheel.centre[2] - 0.02,
    false,
    {
      head: headParts,
      wheel: false,
      legs: { floor: op.floor, pedals },
      handDrop: layout.wheel.handDrop,
      arms: anchors,
    },
  );
  const w = layout.wheel;
  const columnEnd = new T.Vector3(0, -0.02, 0.32)
    .applyAxisAngle(new T.Vector3(1, 0, 0), w.tilt)
    .add(new T.Vector3(...w.centre));
  shell.add(rodGeometry(new T.Vector3(...w.centre), columnEnd, 0.028, 10), trim);
  // Instruments and the display.
  const electric = input.def.powertrain === 'electric';
  const display = new CabinDisplay(layout.race ? 'race' : electric ? 'electric' : 'road', input.def.spec);
  addInstruments(
    detailParts,
    layout,
    display,
    detail,
    dash.rear,
    dash.top,
  );
  const steering = buildSteering(layout, wheelDetail, display, input.def.classId === 'road');
  input.lod.group.add(steering);
  const arms = new DriverArms(anchors, steering, mats, input.def.classId === 'road', layout.race ? 0.28 : 0.245);
  input.lod.group.add(arms.group);
  let navigationPane: T.Mesh | undefined;
  // Centre furniture.
  const consoleTop = layout.seat[1] + 0.05;
  if (layout.race) {
    // Switch panel on the centre dash, sequential shifter, extinguisher.
    addRaceSwitchBank(detailParts, dash.top, dash.rear);
    const sx = seatX - 0.24,
      sz = w.centre[2] - 0.12;
    detailParts.add(
      roundedBox(0.08, Math.max(0.05, consoleTop - op.floor), 0.12, 0.02, 1),
      plastic,
      placed(sx, (consoleTop + op.floor) / 2, sz),
    );
    detailParts.add(
      rodGeometry(
        new T.Vector3(sx, consoleTop, sz),
        new T.Vector3(sx, consoleTop + 0.2, sz - 0.04),
        0.009,
        8,
      ),
      sharedMaterials.chrome(),
    );
    detailParts.add(
      new T.SphereGeometry(0.022, 10, 8),
      trim,
      placed(sx, consoleTop + 0.21, sz - 0.04),
    );
    if (!layout.passenger)
      detailParts.add(
        new T.CylinderGeometry(0.055, 0.055, 0.4, 14).rotateX(Math.PI / 2),
        sharedMaterials.harness(),
        placed(-seatX + 0.05, op.floor + 0.06, layout.seat[2] + 0.12),
      );
  } else {
    // Centre console and gear lever sit below the angled centre stack.
    const cz0 = layout.seat[2] - 0.25,
      cz1 = dash.rear;
    detailParts.add(slab(-0.09, 0.09, op.floor, consoleTop, cz0, cz1), plastic);
    detailParts.add(
      rodGeometry(
        new T.Vector3(0, consoleTop, layout.seat[2] + 0.3),
        new T.Vector3(0, consoleTop + 0.13, layout.seat[2] + 0.28),
        0.01,
        8,
      ),
      sharedMaterials.chrome(),
    );
    detailParts.add(
      new T.SphereGeometry(0.026, 12, 8),
      sharedMaterials.leather(),
      placed(0, consoleTop + 0.14, layout.seat[2] + 0.28),
    );
    const stackY = dash.top - 0.112, stackZ = dash.rear - 0.015;
    const stack = placed(0, stackY, stackZ, 0.22);
    const fitting = (x: number, y: number, z: number) => new T.Matrix4().multiplyMatrices(
      stack, new T.Matrix4().makeTranslation(x, y, z),
    );
    detailParts.add(roundedBox(0.26, 0.155, 0.022, 0.012, 2), plastic, stack);
    detailParts.add(roundedBox(0.242, 0.134, 0.004, 0.008, 2), sharedMaterials.visor(), fitting(0, 0, -0.0125));
    if (input.def.classId === 'road') {
      // The navigation feed replaces this small die-stamped standby mark.
      const name = input.def.name.split(' ')[0];
      detailParts.add(cabinLegend(name, 0.018), sharedMaterials.chrome(), fitting(0, 0, -0.0149));
      navigationPane = new T.Mesh(new T.PlaneGeometry(0.226, 0.1271).rotateY(Math.PI), trim);
      navigationPane.name = 'In-dash navigation glass';
      navigationPane.applyMatrix4(fitting(0, 0, -0.0155));
      navigationPane.visible = false;
      detail.add(navigationPane);
    }
    // Recessed climate registers: black plenum, stepped slats, satin
    // adjusters and a thumbwheel at either side of the centre console.
    for (const side of [-1, 1]) {
      const x = 0.073 * side;
      detailParts.add(roundedBox(0.129, 0.029, 0.016, 0.005, 2), trim, fitting(x, -0.096, 0.001));
      for (let r = -1; r <= 1; r++) {
        detailParts.add(new T.BoxGeometry(0.114, 0.002, 0.008), plastic, fitting(x, -0.096 + r * 0.007, -0.009));
      }
      detailParts.add(new T.BoxGeometry(0.014, 0.003, 0.004), sharedMaterials.chrome(), fitting(x - side * 0.014, -0.096, -0.013));
      detailParts.add(new T.CylinderGeometry(0.017, 0.017, 0.012, 16).rotateX(Math.PI / 2),
        sharedMaterials.chrome(), fitting(x, -0.14, -0.003));
      detailParts.add(new T.CylinderGeometry(0.0145, 0.0145, 0.007, 16).rotateX(Math.PI / 2),
        trim, fitting(x, -0.14, -0.012));
      detailParts.add(new T.BoxGeometry(0.002, 0.006, 0.002), sharedMaterials.chrome(), fitting(x, -0.131, -0.016));
    }
    // Door armrests and pulls.
    for (const side of [-1, 1]) {
      const z = layout.seat[2] + 0.12,
        [ex] = op.edge(z);
      detailParts.add(
        roundedBox(0.07, 0.05, 0.42, 0.02, 2),
        sharedMaterials.leather(),
        placed(side * (ex - 0.04), consoleTop + 0.12, z),
      );
      detailParts.add(
        roundedBox(0.03, 0.03, 0.12, 0.01, 1),
        sharedMaterials.chrome(),
        placed(side * (ex - 0.02), consoleTop + 0.26, z + 0.3),
      );
    }
  }
  if (layout.style === 'rally' || layout.style === 'truck')
    // Hydraulic handbrake beside the shifter.
    detailParts.add(
      rodGeometry(
        new T.Vector3(seatX - 0.22, layout.seat[1], layout.seat[2] + 0.12),
        new T.Vector3(seatX - 0.24, layout.seat[1] + 0.32, layout.seat[2] + 0.08),
        0.012,
        8,
      ),
      sharedMaterials.harness(),
    );
  // Roll cage of a roofed race car, from the greenhouse sections.
  let anchor: T.Vector3 | null = null;
  if (layout.cage && gh && layout.hoop !== null) anchor = addCage(detailParts, layout, gh, op);
  else if (!layout.race && gh)
    anchor = new T.Vector3(seatX + 0.22, layout.head[1] - 0.1, (gh.zRF + gh.zRR) / 2 - 0.12);
  addBelts(detailParts, layout, seatX, anchor);
  if (layout.passenger) {
    const mirrored = {
      ...layout,
      seat: [-seatX, layout.seat[1], layout.seat[2]] as const,
    } as CabinLayout;
    addBelts(
      detailParts,
      mirrored,
      -seatX,
      anchor ? new T.Vector3(-anchor.x, anchor.y, anchor.z) : null,
    );
  }
  const mirrors = input.mirrorFeeds ??
    (input.mirrorAt.length === 2 ? mirrorFaces(input.mirrorAt, [0.1, 0.05]) : []);
  let cockpitMirrors: readonly T.Mesh[] | undefined;
  if (gh) {
    const y = (layout.roof ?? gh.roofY) - 0.09, z = gh.zRF - 0.03;
    const centre = new T.Vector3(0, y, z);
    const rotation = rearViewRotation(centre, layout.eye, 0);
    const mount = new T.Matrix4().compose(centre, rotation, new T.Vector3(1,1,1));
    detailParts.add(roundedBox(0.24, 0.065, 0.035, 0.015, 2), trim, mount);
    const glassWidth = 0.212, glassHeight = 0.047;
    const staticGlass = new T.PlaneGeometry(glassWidth, glassHeight).rotateY(Math.PI);
    const glassCentre = new T.Vector3(0, 0, -0.019).applyMatrix4(mount);
    const glassMount = new T.Matrix4().compose(glassCentre, rotation, new T.Vector3(1,1,1));
    if (input.def.classId === 'road' && mirrors.length === 2) {
      const pane = new T.Mesh(staticGlass.clone(), sharedMaterials.chrome());
      pane.position.copy(glassCentre).add(new T.Vector3(0,0,-0.0007).applyQuaternion(rotation));
      pane.quaternion.copy(rotation);
      pane.name = 'Mirror glass (windscreen)';
      pane.visible = false;
      pane.userData.planeSize = [glassWidth, glassHeight];
      pane.userData.opticalRearViewAspect = glassWidth / glassHeight;
      detail.add(pane);
      cockpitMirrors = [...mirrors, pane];
    }
    detailParts.add(staticGlass, sharedMaterials.chrome(), glassMount);
    detailParts.add(
      rodGeometry(
        new T.Vector3(0, 0.017, 0.01).applyMatrix4(mount),
        new T.Vector3(0, y + 0.085, z + 0.03), 0.008, 6,
      ), trim,
    );
  }
  for (const m of mirrors) detail.add(m);
  detailParts.build(detail, false);
  mountHelmet(headParts, head, layout);
  input.lod.group.add(detail, head);
  return {
    detail,
    head,
    wheelDetail,
    steering: steering.children[0] as T.Group,
    mirrors,
    cockpitMirrors,
    navigationPane,
    display,
    glass: [] as T.Mesh[],
    layout,
    arms,
  } satisfies BuiltCabin;
}
/** Roll cage inside a roofed race car: main hoop behind the seats, A-pillar
 * and roof-rail bars, front header and harness bars, door bars and a hoop
 * diagonal. Returns the harness bar anchor behind the driver's shoulders. */
function addCage(parts: Parts, layout: CabinLayout, gh: Greenhouse, op: CabinOpening) {
  const steel = sharedMaterials.steel(),
    r = 0.021,
    inset = 0.05,
    hoop = layout.hoop!,
    floor = op.floor + 0.01;
  const cantrail = gh.cantrail(0);
  const section = (z: number) => insetProfile(sampleProfile(gh.control(z), gh.counts(0)), inset);
  // Main hoop: floor, up the inside of the pillar, over the roof, down again.
  const hs = section(hoop),
    edgeX = op.edge(hoop)[0] - inset;
  const left: [number, number, number][] = [
    [edgeX, floor, hoop],
    ...hs
      .filter((_, k) => k % 2 === 0 || k === hs.length - 1)
      .map(([x, y]) => [x, y, hoop] as [number, number, number]),
  ];
  const path = [
    ...left,
    ...left
      .slice(0, -1)
      .reverse()
      .map(([x, y, z]) => [-x, y, z] as [number, number, number]),
  ];
  parts.add(tubeGeometry(path, r, 48, 8), steel);
  // A-pillar bar to the roof rail and back along it to the hoop.
  const zA = layout.dash!.rear + 0.04,
    stations: number[] = [];
  for (let k = 0; k <= 6; k++)
    stations.push(gh.zWs - 0.06 - ((gh.zWs - 0.06 - (gh.zRF - 0.02)) * k) / 6);
  for (let k = 1; k <= 4; k++) stations.push(gh.zRF - 0.02 - ((gh.zRF - 0.02 - hoop) * k) / 4);
  for (const side of [-1, 1]) {
    const pts: [number, number, number][] = [[side * (op.edge(zA)[0] - inset), floor, zA]];
    for (const z of stations) {
      const [x, y] = section(z)[cantrail];
      pts.push([side * x, y, z]);
    }
    const pillar = tubeGeometry(pts, r, 40, 8);
    parts.add(pillar, steel);
    // Intersect the actual A-pillar centreline with the two brace heights.
    // On a raked front screen the contact is far ahead of the rocker point.
    const pointAt = (height: number) => {
      let lo = 0, hi = 0.54;
      for (let i=0;i<12;i++) {
        const t=(lo+hi)*0.5;
        if (pillar.parameters.path.getPointAt(t).y < height) lo=t;
        else hi=t;
      }
      return pillar.parameters.path.getPointAt((lo+hi)*0.5);
    };
    const [, fTop] = op.edge(zA), [, bTop] = op.edge(hoop);
    const top = pointAt(fTop - 0.06), low = pointAt(floor + 0.12);
    parts.add(rodGeometry(new T.Vector3(side*edgeX,floor+0.08,hoop),top,r,10), steel);
    parts.add(rodGeometry(new T.Vector3(side*edgeX,bTop-0.05,hoop),low,r,10), steel);
    const pad = (height: number, half: number, material: T.Material, width: number) => {
      const a = pointAt(height-half), b = pointAt(height+half);
      if(a.distanceToSquared(b)<1e-7) return;
      const samples=Array.from({length:7},(_,i)=>pointAt(height+half*(i/3-1)).toArray());
      parts.add(tubeGeometry(samples,r+width,8,10),material);
    };
    // A reinforced socket captures the brace while the side-facing sleeve
    // above it receives two binding collars.
    pad(top.y,0.025,steel,0.004);
    pad(top.y+0.115,0.074,sharedMaterials.trim(),0.006);
    for (const h of [0.053,0.176]) pad(top.y+h,0.004,steel,0.007);
  }
  // Front header and hoop diagonal.
  const [hx, hy] = section(gh.zRF - 0.02)[cantrail];
  parts.add(
    rodGeometry(new T.Vector3(-hx, hy, gh.zRF - 0.02), new T.Vector3(hx, hy, gh.zRF - 0.02), r, 8),
    steel,
  );
  const [tx, ty] = hs[cantrail];
  parts.add(
    rodGeometry(new T.Vector3(tx, ty, hoop), new T.Vector3(-edgeX, floor, hoop), r, 8),
    steel,
  );
  // Harness bar at shoulder height across the hoop.
  const s = layout.driverScale,
    by = layout.head[1] - 0.27 * s + 0.04;
  const bx = Math.min(edgeX, widthAt(hs, by));
  parts.add(rodGeometry(new T.Vector3(-bx, by, hoop), new T.Vector3(bx, by, hoop), r, 8), steel);
  return new T.Vector3(layout.seat[0], by + 0.02, hoop + 0.02);
}
/** Inner half width of an inset section at height y (its outermost x there). */
function widthAt(section: readonly Pt[], y: number) {
  let best = section[0][0];
  for (let k = 0; k < section.length - 1; k++) {
    const [x0, y0] = section[k],
      [x1, y1] = section[k + 1];
    if ((y - y0) * (y - y1) <= 0 && y0 !== y1) best = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return best;
}
/** Single-seater cockpit (inside the tub's opening): cell walls, front and
 * rear bulkheads, the driver with legs, the formula wheel with its display,
 * the harness and the rear-view feed surfaces on the pods' mirrors. */
export function buildOpenWheelCabin(input: {
  layout: CabinLayout;
  def: VehicleDefinition;
  mats: CarMaterials;
  shell: Parts;
  lod: BuiltLod;
  opening: CabinOpening;
  openFace: boolean;
  mirrorAt: readonly (readonly [number, number, number])[];
  mirrorSize: readonly [number, number];
}) {
  const { layout, mats, shell, opening: op } = input;
  const formulaShield = input.def.drs ? { material: rivalVisorMaterial(), film: new GpOpticalRain() } : undefined;
  if (formulaShield) installGpOpticalRain(formulaShield.material, formulaShield.film, true);
  const detailParts = new Parts(),
    headParts = new Parts(),
    detail = new T.Group(),
    head = new T.Group(),
    wheelDetail: T.Object3D[] = [];
  detail.name = 'Cabin detail (followed / near car)';
  head.name = 'Driver head (hidden in own cockpit view)';
  const interior = sharedMaterials.interior(),
    carbon = sharedMaterials.carbonSatin();
  const xr = op.edge(op.rear)[0],
    xf = op.edge(op.front)[0];
  shell.add(
    slab(-Math.min(xr, xf), Math.min(xr, xf), op.floor - 0.03, op.floor, op.rear, op.front),
    interior,
  );
  for (const side of [-1, 1] as const)
    shell.add(wallStrip(op, side, op.rear - 0.01, op.front + 0.01, 10), carbon);
  shell.add(slab(-xr, xr, op.floor - 0.03, op.edge(op.rear)[1], op.rear - 0.03, op.rear), interior);
  shell.add(
    slab(-xf, xf, op.floor + 0.12, op.edge(op.front)[1], op.front, op.front + 0.03),
    carbon,
  );
  const [x, y, z] = layout.seat,
    anchors: DriverArmAnchor[] = [];
  addDriver(
    shell,
    mats,
    x,
    y,
    z,
    layout.driverScale,
    layout.wheel.centre[2] - 0.02,
    input.openFace,
    {
      head: headParts,
      formulaShield: formulaShield?.material,
      wheel: false,
      legs: { floor: op.floor, pedals: op.front + 0.55 },
      handDrop: layout.wheel.handDrop,
      arms: anchors,
    },
  );
  const w = layout.wheel;
  shell.add(
    rodGeometry(
      new T.Vector3(...w.centre),
      new T.Vector3(0, w.centre[1] - 0.04, op.front + 0.03),
      0.02,
      8,
    ),
    sharedMaterials.trim(),
  );
  const display = new CabinDisplay('wheel', input.def.spec);
  const steering = buildSteering(layout, wheelDetail, display);
  input.lod.group.add(steering);
  const arms = new DriverArms(anchors, steering, mats);
  input.lod.group.add(arms.group);
  addBelts(
    detailParts,
    layout,
    x,
    new T.Vector3(x, layout.head[1] - 0.27 * layout.driverScale + 0.02, op.rear - 0.02),
  );
  const mirrors = input.mirrorAt.length === 2 ? mirrorFaces(input.mirrorAt, input.mirrorSize) : [];
  for (const m of mirrors) detail.add(m);
  detailParts.build(detail, false);
  mountHelmet(headParts, head, layout);
  input.lod.group.add(detail, head);
  return {
    detail,
    head,
    formulaShield,
    wheelDetail,
    steering: steering.children[0] as T.Group,
    mirrors,
    display,
    glass: [] as T.Mesh[],
    layout,
    arms,
  } satisfies BuiltCabin;
}
/** Karts and buggies: the turning wheel (and a display), the helmet group and,
 * on the buggy, a dash panel and harnesses for both seats. The driver itself
 * is added by the body builder (`shell`). */
export function buildFrameCabin(input: {
  layout: CabinLayout;
  def: VehicleDefinition;
  mats: CarMaterials;
  shell: Parts;
  lod: BuiltLod;
  headParts: Parts;
  /** Rest arms collected by addDriver (`arms` option). */
  arms: readonly DriverArmAnchor[];
  dash?: { z: number; y: number; floor: number };
}) {
  const { layout, lod } = input;
  const detail = new T.Group(),
    head = new T.Group(),
    detailParts = new Parts(),
    wheelDetail: T.Object3D[] = [];
  detail.name = 'Cabin detail (followed / near car)';
  head.name = 'Driver head (hidden in own cockpit view)';
  const kind: DisplayKind = layout.family === 'kart' ? 'wheel' : 'race';
  const display = new CabinDisplay(kind, input.def.spec);
  const steering = buildSteering(layout, wheelDetail, display);
  lod.group.add(steering);
  const arms = new DriverArms(input.arms, steering, input.mats);
  lod.group.add(arms.group);
  const w = layout.wheel;
  if (input.dash) {
    const d = input.dash;
    input.shell.add(
      roundedBox(0.95, 0.2, 0.12, 0.02, 2),
      sharedMaterials.carbonSatin(),
      placed(0, d.y, d.z, 0.3),
    );
    input.shell.add(
      rodGeometry(
        new T.Vector3(...w.centre),
        new T.Vector3(w.centre[0], d.y - 0.02, d.z),
        0.022,
        8,
      ),
      sharedMaterials.trim(),
    );
    addInstruments(detailParts, layout, display, detail, d.z - 0.07, d.y + 0.1);
    for (const sx of [layout.seat[0], -layout.seat[0]]) {
      const l = { ...layout, seat: [sx, layout.seat[1], layout.seat[2]] as const } as CabinLayout;
      addBelts(detailParts, l, sx, new T.Vector3(sx, layout.head[1] - 0.2, layout.seat[2] - 0.3));
    }
  }
  detailParts.build(detail, false);
  mountHelmet(input.headParts, head, layout);
  lod.group.add(detail, head);
  return {
    detail,
    head,
    wheelDetail,
    steering: steering.children[0] as T.Group,
    mirrors: [] as T.Mesh[],
    display,
    glass: [] as T.Mesh[],
    layout,
    arms,
  } satisfies BuiltCabin;
}
