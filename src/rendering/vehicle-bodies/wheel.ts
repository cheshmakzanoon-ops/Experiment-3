import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../../core/math.ts';
import { pressing, revolveX, roundedBox, type Pt } from './loft.ts';
import { discMaterial, sharedMaterials, tyreMaterial, type TreadPattern } from './materials.ts';
import { caliperTint, finishRoadRotor } from './road-brakes.ts';
import { wheelExposureTurns } from '../road-wheel-exposure.ts';
import { treadMaterial, type FormulaTreadState } from '../tire-finish.ts';
import { rotorGlowColour } from '../car-brake-glow.ts';
import type { WheelFinish } from './wheel-finish.ts';
import { RecordedTire } from '../recorded-tire.ts';
import type { WheelContactPose } from '../wheel-contact.ts';

/** Wheel assemblies for procedural bodies (WP30). Each corner is a pivot
 * (steer + camber, at the hub) carrying a non-spinning tyre whose loaded
 * contact patch and sidewall bulge stay at the road, a non-spinning brake
 * caliper, and a spinning group with the rim, spokes, centre lock, disc and
 * bell. Rims leave real openings so the disc and caliper read through the
 * spokes. Axle along X; `side` is +1 for a left (+X) wheel, -1 for right. */
export type SpokeStyle =
  | 'split'
  | 'straight'
  | 'mesh'
  | 'beadlock'
  | 'slotted'
  | 'kart'
  // Laced wire wheel: many thin crossed spokes (classic road and club cars).
  | 'wire';
export interface WheelSheet {
  /** Tyre section width (m) front and rear. */
  width: readonly [number, number];
  /** Rim bead-seat radius (m). */
  rimRadius: number;
  spokes: number;
  style: SpokeStyle;
  rimColor: number;
  caliperColor: number;
  tread: TreadPattern;
  centreLock: boolean;
  /** Brake disc radius relative to the rim radius (0 = no visible disc). */
  disc: number;
}
export type Detail = 0 | 1 | 2;
const SEGMENTS = [64, 30, 14] as const;
/** Tyre cross-section: bead, bulging sidewall, rounded shoulder, crown. */
function tyreProfile(R: number, rim: number, half: number, detail: Detail): Pt[] {
  const wall = R - rim,
    shoulder = Math.min(0.045, wall * 0.42, half * 0.35);
  const pts: Pt[] = [
    [rim - 0.004, -half * 0.86],
    [rim + wall * 0.18, -half * 0.99],
    [rim + wall * 0.5, -half * 1.03],
    [R - shoulder * 0.9, -half * 0.97],
    [R - shoulder * 0.25, -half + shoulder * 0.55],
    [R, -half + shoulder * 1.4],
    [R, half - shoulder * 1.4],
    [R - shoulder * 0.25, half - shoulder * 0.55],
    [R - shoulder * 0.9, half * 0.97],
    [rim + wall * 0.5, half * 1.03],
    [rim + wall * 0.18, half * 0.99],
    [rim - 0.004, half * 0.86],
  ];
  if (detail === 2) return [pts[0], pts[2], pts[4], pts[5], pts[6], pts[7], pts[9], pts[11]];
  if (detail === 1) return pts.filter((_, i) => i !== 1 && i !== 10);
  return pts;
}
function tyreGeometry(R: number, rim: number, half: number, detail: Detail) {
  const g = revolveX(tyreProfile(R, rim, half, detail), SEGMENTS[detail]);
  const p = g.getAttribute('position'),
    bind = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    bind[i * 3] = x / half;
    bind[i * 3 + 1] = Math.hypot(y, z) / R;
    bind[i * 3 + 2] = Math.atan2(z, -y);
  }
  g.setAttribute('tyreBind', new T.BufferAttribute(bind, 3));
  g.computeVertexNormals();
  return g;
}
/** One spoke: a tapered, slightly concave bar from the hub to the barrel. */
function spokeGeometry(inner: number, outer: number, width: number, depth: number, dish: number) {
  const g = new T.BoxGeometry(depth, outer - inner, 1, 1, 4, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + (outer - inner) / 2) / (outer - inner);
    const w = width * (1.25 - 0.45 * t);
    p.setZ(i, Math.sign(p.getZ(i)) * w * 0.5);
    // Concave face: the hub sits inboard of the lip.
    p.setX(i, p.getX(i) - dish * (1 - t) * (1 - t));
    p.setY(i, p.getY(i) + (outer + inner) / 2);
  }
  g.computeVertexNormals();
  return g;
}
/** Revolve a profile given in outboard-positive axial coordinates, mirrored
 * for a right wheel with its winding preserved (three's lathe normal is
 * (da, -dr) for the traversal direction). */
function revolveSided(profile: readonly Pt[], segments: number, side: number) {
  const mapped = profile.map(([r, a]) => [r, a * side] as const);
  return revolveX(side < 0 ? mapped.reverse() : mapped, segments);
}
/** A continuous forged Y, with a shared root and an open fork. Reference 099
 * makes the spoke's thin face, bevel and deep sidewall read separately. The
 * section and dish below are original authored dimensions, not photo measures.
 * Rotate instead of negatively scaling the right wheel, preserving its winding. */
function forgedSpoke(rim: number, hub: number, face: number, side: number, detail: Detail) {
  const inner = hub * 0.89,
    outer = rim - 0.011,
    fork = rim * 0.53,
    rootWidth = rim * 0.19,
    stemWidth = rim * 0.12,
    spread = rim * 0.19,
    tipWidth = rim * 0.062;
  const outline = [
    [-rootWidth / 2, inner],
    [rootWidth / 2, inner],
    [stemWidth / 2, fork - 0.016],
    [spread + tipWidth / 2, outer],
    [spread - tipWidth / 2, outer],
    [0, fork + 0.012],
    [-spread + tipWidth / 2, outer],
    [-spread - tipWidth / 2, outer],
    [-stemWidth / 2, fork - 0.016],
  ];
  const geometry = new T.ExtrudeGeometry(
    new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y))),
    {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: detail === 0 ? 2 : 1,
      steps: 1,
      curveSegments: 1,
    },
  );
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal'),
    dish = 0.04,
    n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const t = clamp((position.getY(i) - inner) / (outer - inner), 0, 1);
    position.setZ(i, position.getZ(i) - 0.011 + face - dish * (1 - t) ** 2);
    // Inverse-transpose of the curved dish deformation. Recomputing a flat
    // non-indexed normal would turn each broad spoke face into visible facets.
    const slope = (2 * dish * (1 - t)) / (outer - inner);
    n.set(normal.getX(i), normal.getY(i) - slope * normal.getZ(i), normal.getZ(i)).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return geometry.rotateY((side * Math.PI) / 2);
}

/** A forged fan has a deep shared root and an open, twisted pair of
 * branches. One narrow, diamond-cut face catches the light. Both passes
 * use the same stations so the thin polished land follows the dish under
 * rotation and remains attached even on the shallower front wheels. */
function turbineBlade(
  sheet:WheelSheet,
  face:number,
  side:number,
  branch:number,
  detail:Detail,
  polished:boolean,
) {
  const r=sheet.rimRadius,pitch=2*Math.PI/sheet.spokes;
  const samples=detail===0?[0,0.23,0.48,0.75,0.92,1]:[0,0.49,1];
  const sections=samples.map(t=>{
    const radius=r*(0.22+0.738*t);
    const a=pitch*(0.055*Math.sin(t*Math.PI)+0.095*t+branch*(0.091+0.157*t*t));
    const c=Math.cos(a),s=Math.sin(a);
    const w=r*(branch===1?0.051-0.016*t:0.044-0.018*t);
    const x=face+0.011-0.037*(1-t)**2+0.005*Math.sin(t*Math.PI);
    const point=(lateral:number,axial:number)=>{
      const u=lateral*w;
      const h=x+axial-0.24*u;
      return new T.Vector3(side*h,c*radius-s*u,s*radius+c*u);
    };
    return polished?[
      point(-0.74,0.0008),point(0.22-0.57*t,0.0008),
      point(0.22-0.57*t,-0.002),point(-0.74,-0.002),
    ]:[
      point(-1,-0.004),point(-0.73,0),point(0.58,0),point(1,-0.005),
      point(0.77,-0.022),point(-0.88,-0.023),
    ];
  });
  return pressing(sections);
}

function rimGeometry(
  sheet: WheelSheet,
  half: number,
  side: number,
  detail: Detail,
  festival = false,
) {
  const rim = sheet.rimRadius,
    face = half * 0.62,
    barrelInset = Math.min(0.02, rim * (1 - sheet.disc) * 0.28),
    parts: T.BufferGeometry[] = [];
  const seg = SEGMENTS[detail];
  // Barrel (facing the axle, seen through the spokes) and the polished lip.
  parts.push(
    revolveSided(
      festival
        ? [
            [rim - 0.012, half * 0.84],
            [rim - barrelInset * 0.65, half * 0.43],
            [rim - barrelInset * 0.8, half * 0.23],
            [rim - barrelInset, -half * 0.14],
            [rim - barrelInset * 0.8, -half * 0.58],
            [rim - 0.012, -half * 0.85],
          ]
        : [
            [rim - 0.012, half * 0.85],
            [rim - 0.012, -half * 0.85],
          ],
      seg,
      side,
    ),
  );
  if (!festival)
    parts.push(
      revolveSided(
        [
          [rim + 0.006, half * 0.8 - 0.004],
          [rim + 0.01, half * 0.8 + 0.01],
          [rim + 0.004, half * 0.8 + 0.018],
          [rim - 0.03, half * 0.8 + 0.016],
          [rim - 0.034, half * 0.8 + 0.004],
        ],
        seg,
        side,
      ),
    );
  const hubR = Math.max(0.035, rim * 0.24);
  if (sheet.style === 'beadlock' || sheet.style === 'kart' || detail === 2)
    // Dished centre (rim to hub, facing outboard).
    parts.push(
      revolveSided(
        [
          [rim - 0.012, face + 0.02],
          [rim * 0.55, face - 0.012],
          [hubR, face - 0.03],
        ],
        seg,
        side,
      ),
    );
  if (detail < 2) {
    const count = sheet.style === 'beadlock' ? 0 : sheet.spokes;
    const wire = sheet.style === 'wire';
    const pair = sheet.style === 'split' || sheet.style === 'mesh' || wire ? 2 : 1;
    const width =
      sheet.style === 'slotted'
        ? rim * 0.34
        : sheet.style === 'straight'
          ? rim * 0.16
          : sheet.style === 'kart'
            ? rim * 0.3
            : wire
              ? rim * 0.022
              : rim * 0.1;
    if(festival && sheet.style==='mesh'){
      for(let k=0;k<count;k++) for(const branch of [-1,1])
        parts.push(turbineBlade(sheet,face,side,branch,detail,false).rotateX(k*Math.PI*2/count));
    } else if (festival && sheet.style === 'split') {
      for (let k = 0; k < count; k++)
        parts.push(forgedSpoke(rim, hubR, face, side, detail).rotateX((k / count) * Math.PI * 2));
    } else
      for (let k = 0; k < count; k++)
        for (let q = 0; q < pair; q++) {
          // Wire spokes cross: each pair leans a full spoke pitch apart.
          const spread =
            pair === 2 ? (q - 0.5) * (sheet.style === 'mesh' ? 0.5 : wire ? 1.6 : 0.2) : 0;
          const s = spokeGeometry(
            hubR * 0.9,
            rim - 0.006,
            width,
            wire ? 0.008 : 0.026,
            side * (wire ? 0.06 : 0.035),
          );
          s.rotateX(((k + spread) / count) * Math.PI * 2);
          s.translate(side * face, 0, 0);
          parts.push(s);
        }
    if (sheet.style === 'beadlock')
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        parts.push(
          new T.CylinderGeometry(0.007, 0.007, 0.012, 6)
            .rotateZ(Math.PI / 2)
            .translate(
              side * (half * 0.8 + 0.018),
              Math.cos(a) * (rim - 0.012),
              Math.sin(a) * (rim - 0.012),
            ),
        );
      }
  }
  // Hub, and a centre-lock nut or a five-stud cap.
  parts.push(
    new T.CylinderGeometry(hubR, hubR * 1.05, 0.05, Math.max(8, seg / 3))
      .rotateZ(Math.PI / 2)
      .translate(side * (face - 0.012), 0, 0),
  );
  if (detail < 2) {
    parts.push(
      new T.CylinderGeometry(hubR * 0.52, hubR * 0.6, 0.04, sheet.centreLock ? 6 : 16)
        .rotateZ(Math.PI / 2)
        .translate(side * (face + 0.018), 0, 0),
    );
    if (!sheet.centreLock)
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        parts.push(
          new T.CylinderGeometry(0.008, 0.008, 0.03, 6)
            .rotateZ(Math.PI / 2)
            .translate(side * (face + 0.016), Math.cos(a) * hubR * 0.7, Math.sin(a) * hubR * 0.7),
        );
      }
  }
  return mergeParts(parts, festival);
}

/** One additional shared-metal batch per near/mid road wheel: the bead lip,
 * brake bell and floating fasteners. Keeping the bell out of the hot friction
 * material prevents the whole wheel centre glowing with disc temperature. */
function festivalWheelMetal(sheet: WheelSheet, half: number, side: number, detail: Detail) {
  const rim = sheet.rimRadius,
    face = half * 0.62,
    R = rim * sheet.disc,
    discX = face - 0.082,
    segments = SEGMENTS[detail],
    parts: T.BufferGeometry[] = [
      revolveSided(
        [
          [rim - 0.014, half * 0.8 - 0.006],
          [rim + 0.004, half * 0.8 - 0.004],
          [rim + 0.008, half * 0.8 + 0.006],
          [rim + 0.005, half * 0.8 + 0.014],
          [rim - 0.01, half * 0.8 + 0.014],
          [rim - 0.015, half * 0.8 + 0.005],
          [rim - 0.014, half * 0.8 - 0.006],
        ],
        segments,
        side,
      ),
    ];
  if(sheet.style==='mesh'){
    for(let k=0;k<sheet.spokes;k++)
      parts.push(turbineBlade(sheet,face,side,1,detail,true).rotateX(k*Math.PI*2/sheet.spokes));
    const hub=Math.max(0.035,rim*0.24);
    const h=face+0.038;
    parts.push(revolveSided([
      [hub*0.59,h-0.005],[hub*0.56,h+0.001],[hub*0.471,h+0.001],[hub*0.45,h-0.002]
    ],detail===0?28:12,side));
    if(detail===0){
      if(!sheet.centreLock) for(let k=0;k<5;k++){
        const a=2*Math.PI*k/5;
        parts.push(
          new T.CylinderGeometry(0.0062,0.0062,0.005,6).rotateZ(Math.PI/2)
            .translate(side*(face+0.031),Math.cos(a)*hub*0.7,Math.sin(a)*hub*0.7),
        );
      }
      for(let k=-1;k<=1;k++){
        parts.push(new T.BoxGeometry(0.0016,0.004,hub*(0.44-0.084*k))
          .translate(side*h,0.008*k,0.002*k));
      }
    }
  }
  if (sheet.disc > 0) {
    parts.push(
      revolveSided(
        [
          [R * 0.61, discX + 0.014],
          [R * 0.49, discX + 0.014],
          [R * 0.4, face - 0.042],
          [R * 0.26, face - 0.029],
          [R * 0.26, face - 0.035],
          [R * 0.38, face - 0.048],
          [R * 0.47, discX + 0.007],
          [R * 0.61, discX + 0.007],
          [R * 0.61, discX + 0.014],
        ],
        segments,
        side,
      ),
    );
    if (detail === 0)
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        parts.push(
          new T.CylinderGeometry(0.006, 0.007, 0.008, 8)
            .rotateZ(Math.PI / 2)
            .translate(side * (discX + 0.019), Math.cos(a) * R * 0.59, Math.sin(a) * R * 0.59),
        );
      }
  }
  return mergeParts(parts, true);
}
/** Merge non-indexed copies and release each temporary geometry once. Keep
 * the forged spoke's authored curved normals; legacy wheels retain theirs. */
function mergeParts(parts: T.BufferGeometry[], preserveNormals = false, keepColor = false) {
  const flat = parts.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(f.attributes))
      if (name !== 'position' && name !== 'normal' && !(keepColor && name === 'color'))
        f.deleteAttribute(name);
    return f;
  });
  const merged = mergeGeometries(flat, false);
  for (const g of new Set([...parts, ...flat])) g.dispose();
  if (!preserveNormals) merged.computeVertexNormals();
  return merged;
}
function discGeometry(
  sheet: WheelSheet,
  half: number,
  side: number,
  detail: Detail,
  festival = false,
) {
  const R = sheet.rimRadius * sheet.disc,
    x = side * half * 0.18;
  const seg = SEGMENTS[detail];
  if (festival) {
    const discX = side * (half * 0.62 - 0.082),
      parts: T.BufferGeometry[] = [];
    // Two friction plates leave a real 20 mm axial cooling gap. The radial
    // channels open at both edges: neither edge is capped by a solid cylinder.
    for (const axial of [-0.013, 0.013])
      parts.push(
        revolveX(
          [
            [R * 0.58, axial - 0.003],
            [R, axial - 0.003],
            [R, axial + 0.003],
            [R * 0.58, axial + 0.003],
            [R * 0.58, axial - 0.003],
          ],
          seg,
        ).translate(discX, 0, 0),
      );
    const vanes = detail === 0 ? 32 : 20;
    for (let k = 0; k < vanes; k++)
      parts.push(
        new T.BoxGeometry(0.02, R * 0.42, 0.006)
          .translate(0, R * 0.79, 0)
          .rotateX((k / vanes) * Math.PI * 2)
          .translate(discX, 0, 0),
      );
    const geometry = mergeParts(parts);
    geometry.userData.ventilatedRotor = {
      coolingGapM: 0.02,
      vanes,
      innerRadius: R * 0.58,
      outerRadius: R,
    };
    return geometry;
  }
  // The legacy wheel uses a closed annulus and a bell rising to the hub.
  return mergeParts([
    revolveX(
      [
        [R * 0.58, -0.016],
        [R, -0.016],
        [R, 0.016],
        [R * 0.58, 0.016],
        [R * 0.58, -0.016],
      ],
      seg,
    ).translate(x, 0, 0),
    revolveSided(
      [
        [R * 0.58, 0.012],
        [R * 0.36, 0.06],
      ],
      Math.max(10, seg / 2),
      side,
    ).translate(x, 0, 0),
  ]);
}
/** Mid-distance road brake castings. The eight-sided radial/tangential
 * profile keeps the pad throat and bridges, with one bevel on the axial faces. */
function castBrakeBlock(width: number, height: number, depth: number, radius: number) {
  const edge = Math.min(0.0024, width * 0.17, height * 0.14, depth * 0.14);
  const z = depth / 2 - edge, y = height / 2 - edge;
  const corner = Math.min(radius, z * 0.7, y * 0.7);
  const outline = new T.Shape([
    new T.Vector2(-z + corner, -y), new T.Vector2(z - corner, -y),
    new T.Vector2(z, -y + corner), new T.Vector2(z, y - corner),
    new T.Vector2(z - corner, y), new T.Vector2(-z + corner, y),
    new T.Vector2(-z, y - corner), new T.Vector2(-z, -y + corner),
  ]);
  return new T.ExtrudeGeometry(outline, { depth: width - 2 * edge, steps: 1,
    bevelEnabled: true, bevelSegments: 1, bevelThickness: edge, bevelSize: edge })
    .translate(0, 0, edge - width / 2).rotateY(Math.PI / 2);
}
function caliperGeometry(
  sheet: WheelSheet,
  half: number,
  side: number,
  festival = false,
  detail: Detail = 0,
  roadHardware = false,
) {
  const R = sheet.rimRadius * sheet.disc;
  if (festival) {
    const x = side * (half * 0.62 - 0.082),
      parts: T.BufferGeometry[] = [],
      bridgeHeight = Math.min(R * 0.11, (sheet.rimRadius - R) * 0.5),
      angle = -0.55;
    const casting = roadHardware && detail === 1 ? castBrakeBlock : roundedBox;
    // Opposed piston housings and two bridges straddle the rotor. The centre
    // stays open for the rotating disc; the caliper remains on the upright.
    for (const axial of [-1, 1]) {
      for (const offset of [-0.16, 0.16]) {
        const a = angle + offset;
        parts.push(
          casting(0.019, R * 0.3, R * 0.36, 0.009, detail === 0 ? 2 : 1)
            .translate(x + axial * 0.027, R * 0.86, 0)
            .rotateX(a),
        );
      }
    }
    for (const offset of [-0.29, 0.29])
      parts.push(
        casting(0.071, bridgeHeight, R * 0.11, Math.min(0.005, bridgeHeight * 0.3), 1)
          .translate(x, R + bridgeHeight * 0.55, 0)
          .rotateX(angle + offset),
      );
    if (roadHardware) {
      for (const piece of parts) caliperTint(piece, sheet.caliperColor);
      // A painted yoke joins the opposed housings. The pad back is visible
      // inside it, with two keeper pins and a captive leaf spring.
      const part = (
        g: T.BufferGeometry,
        axial: number,
        radial: number,
        tangential: number,
        hex: number,
      ) =>
        parts.push(
          caliperTint(g.translate(x + side * axial, radial, tangential).rotateX(angle), hex),
        );
      part(casting(0.012, 0.033, R * 0.63, 0.005, 1), 0.038, R * 0.86, 0, sheet.caliperColor);
      part(new T.BoxGeometry(0.003, R * 0.16, R * 0.56), 0.018, R * 0.82, 0, 0x484c4c);
      if (detail === 0) {
        for (const offset of [-0.2, 0.2]) {
          part(
            new T.CylinderGeometry(0.006, 0.007, 0.007, 6).rotateZ(Math.PI / 2),
            0.047,
            R * 0.86,
            R * offset,
            0x979b97,
          );
          part(
            new T.CylinderGeometry(0.0024, 0.0024, 0.002, 6).rotateZ(Math.PI / 2),
            0.051,
            R * 0.86,
            R * offset,
            0x393d3a,
          );
        }
        for (const hand of [-1, 1])
          part(
            new T.BoxGeometry(0.003, 0.004, R * 0.21).rotateX(hand * 0.26),
            0.047,
            R * 0.88,
            hand * R * 0.1,
            0x858984,
          );
      }
      return mergeParts(parts, true, true);
    }
    return mergeParts(parts);
  }
  // Axial x radial x tangential; straddles the disc edge at the rear-upper
  // quadrant with its outboard face proud of the disc.
  const body = roundedBox(0.075, 0.1, R * 0.62, 0.014, 2);
  body.rotateX(-0.55);
  body.translate(
    side * (half * 0.18 + 0.012),
    Math.cos(0.55) * R * 0.86,
    -Math.sin(0.55) * R * 0.86,
  );
  return body;
}
export class WheelAssembly {
  /** Steer/camber pivot at the hub (car frame). */
  readonly pivot = new T.Group();
  /** Rolling parts (rim, spokes, disc, bell). */
  readonly spin = new T.Group();
  readonly tyre: T.Mesh;
  readonly pose: { value: T.Vector4 };
  readonly disc: T.MeshStandardMaterial | null;
  readonly mould?: { value: T.Vector2 };
  readonly radius: number;
  readonly halfWidth: number;
  readonly contact: RecordedTire;
  constructor(
    radius: number,
    side: number,
    front: boolean,
    sheet: WheelSheet,
    detail: Detail,
    festivalDetail = false,
    // Scoped to this body, wheel sheet and LOD. Live material uniforms stay
    // independent at every corner, even when two rims have the same shape.
    geometryCache?: Map<string, T.BufferGeometry>,
    roadRubber = false,
    formulaRubber?: FormulaTreadState,
    readonly finish?: WheelFinish,
  ) {
    this.radius = radius;
    const half = sheet.width[front ? 0 : 1] / 2;
    this.halfWidth = half;
    // Preserve specialist wire/beadlock/kart and all non-Festival wheel paths.
    const festival =
      festivalDetail &&
      detail < 2 &&
      ['split', 'straight', 'mesh', 'slotted'].includes(sheet.style);
    const geometry = (part: string, sideKey: number, build: () => T.BufferGeometry) => {
      if (!geometryCache) return build();
      const key = `${part}/${half}/${sideKey}`;
      const existing = geometryCache.get(key);
      if (existing) return existing;
      const created = build();
      geometryCache.set(key, created);
      return created;
    };
    const detailed = roadRubber || !!finish;
    const rubber = tyreMaterial(
      sheet.tread,
      detailed ? { radius, rim: sheet.rimRadius, width: half * 2 } : undefined,
      !!formulaRubber,
      finish,
    );
    if (formulaRubber)
      treadMaterial(half, { material: rubber.material, radius, state: formulaRubber });
    if (detailed) this.mould = rubber.mould;
    this.pose = rubber.pose;
    this.pose.value.set(0, 0, radius, 0);
    this.tyre = new T.Mesh(
      geometry('rubber', 0, () => tyreGeometry(radius, sheet.rimRadius, half, detail)),
      rubber.material,
    );
    this.tyre.name = 'Tyre (non-spinning, loaded)';
    this.contact = new RecordedTire(radius, sheet.rimRadius);
    this.contact.bind(this.tyre);
    this.pivot.add(this.tyre, this.spin);
    const receiver = (source: T.MeshStandardMaterial, target: 'rim' | 'caliper') =>
      finish && sheet.disc > 0 && detail < 2
        ? finish.receiver(
            source,
            target,
            sheet.rimRadius * sheet.disc,
            side * (festival ? half * 0.62 - 0.082 : half * 0.18),
          )
        : source;
    const rim = new T.Mesh(
      geometry('rim', side, () => rimGeometry(sheet, half, side, detail, festival)),
      receiver(sharedMaterials.rim(sheet.rimColor), 'rim'),
    );
    rim.name = 'Rim';
    this.spin.add(rim);
    if (festival) {
      const metal = new T.Mesh(
        geometry('lip', side, () => festivalWheelMetal(sheet, half, side, detail)),
        sharedMaterials.rim(0x9ba1a7),
      );
      metal.name = 'Machined rim lip and brake bell';
      this.spin.add(metal);
      this.pivot.userData.festivalWheel = {
        forgedForks: sheet.style === 'split',
        openCoolingChannels: sheet.disc > 0,
      };
    }
    if (sheet.disc > 0 && detail < 2) {
      this.disc = discMaterial();
      if (detailed)
        finishRoadRotor(
          this.disc,
          sheet.rimRadius * sheet.disc,
          sheet.style === 'split' || sheet.style === 'mesh',
          rubber.mould,
        );
      const disc = new T.Mesh(
        geometry('disc', side, () => discGeometry(sheet, half, side, detail, festival)),
        this.disc,
      );
      disc.name = 'Brake disc';
      this.spin.add(disc);
      const caliper = new T.Mesh(
        geometry('caliper', side, () =>
          caliperGeometry(sheet, half, side, festival, detail, detailed),
        ),
        receiver(sharedMaterials.caliper(sheet.caliperColor, detailed && festival), 'caliper'),
      );
      caliper.name = 'Brake caliper';
      this.pivot.add(caliper);
    } else this.disc = null;
    this.pivot.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = detail === 0;
        o.receiveShadow = true;
      }
    });
  }
  /** Pose from interpolated snapshot fields (wheel-pose.ts conventions). */
  update(
    hubY: number,
    steer: number,
    camber: number,
    phase: number,
    load: number,
    pressure: number,
    discTemp: number,
    contact?: WheelContactPose,
    recordedRadius = this.radius,
    omega = 0,
  ) {
    this.pivot.position.y = hubY;
    this.pivot.rotation.set(0, steer, -camber);
    this.spin.rotation.x = phase;
    if (this.mould) this.mould.value.y = wheelExposureTurns(omega);
    // Presentation-only deflection from the recorded load (bounded).
    const stiffness = 260000 * clamp((pressure || 155) / 155, 0.3, 2) * (this.radius / 0.335);
    const deflection = clamp(Math.max(0, load) / stiffness, 0, this.radius * 0.06);
    this.pose.value.set(phase, deflection, this.radius, deflection * 0.6);
    // The rubber mesh stays in the non-spinning axle frame; only its tread
    // artwork uses phase. Its physical strain comes directly from the snapshot.
    this.contact.update(0, recordedRadius, 0, contact);
    if (this.disc) {
      this.disc.emissiveIntensity = Number.isFinite(discTemp) ? clamp((discTemp - 500) / 450, 0, 2) : 0;
      rotorGlowColour(discTemp, this.disc.emissive);
      this.finish?.bounce.sample(this.disc, 0);
    }
  }
}
