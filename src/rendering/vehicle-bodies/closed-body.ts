import { racingNumberFilm } from './gt-trim.ts';
import { addPickupRoofLamp } from './festival-face-lamps.ts';
import { addRoadsterScreen } from './roadster-screen.ts';
import * as T from 'three';
import { clamp } from '../../core/math.ts';
import type { ClosedSheet, WingSheet } from './body-sheet.ts';
import type { BodyFrame } from './frame.ts';
import {
  aerofoil,
  flipWinding,
  insetProfile,
  loftRings,
  rodGeometry,
  roundedBox,
  sampleProfile,
  Track,
  tubeGeometry,
  type Pt,
  type Ring,
} from './loft.ts';
import { sharedMaterials, type PanelGap } from './materials.ts';
import { Parts, placed } from './parts.ts';
import type { Detail } from './wheel.ts';
import { addFestivalRegistration } from './festival-registration.ts';
import { addPickupBed, pickupBedBounds } from './pickup-bed.ts';
import {
  fitRoadDeck,
  roadWindowMaterial,
  roadWindowRings,
  windscreenBow,
} from './road-greenhouse.ts';
import { addRoadMirrors } from './road-mirrors.ts';
import type { CarMaterials, BuiltLod } from './common.ts';
import type { CabinLayout } from './cabin.ts';
import { buildClosedCabin, type CabinOpening } from './interior.ts';
import type { VehicleDefinition } from '../../simulation/vehicles.ts';
import {
  addFestivalGlazing,
  addFestivalWingHardware,
  addUprightFestivalLamps,
  buildFestivalDetail,
  festivalDetailFor,
  festivalMarker,
} from './festival-detail.ts';
import { cutFestivalBodyPockets, warpFestivalNose } from './festival-nose.ts';
import { roadSplitter, addRoadUndertray, addHatchVisor } from './road-underbody.ts';
import { addFarReversingOptics, warpFestivalRear } from './festival-rear.ts';
import { cutFestivalDoorJoints, shapeFestivalSide } from './festival-side.ts';
import { deckSpoiler, gtFoil, uprightSeat, wingEndplate, wingUpright } from './deck-aero.ts';

/** Closed-wheel bodies (GT, prototype, saloon, roadster, rally, truck, road
 * supercar) generated from a ClosedSheet. The lower body is one loft of
 * mirrored sections whose profile carries a wheel tub and arch at every
 * section that crosses a wheel, so arches, lips and liners are exact; the
 * greenhouse is a second, open loft standing on the body with glass, pillars
 * and window frames assigned per face; lamps, intakes, mirrors, numbers,
 * aero furniture and extras are placed against the evaluated surface. */
const SEGMENTS: Record<Detail, readonly number[]> = {
  0: [3, 3, 3, 2, 5, 4, 4, 4],
  1: [2, 2, 2, 1, 3, 3, 2, 2],
  2: [1, 1, 1, 1, 2, 1, 1, 1],
};
// The final segment runs from the top of the fender to the body centre.
const PRESS_COUNTS: Record<Detail, readonly number[]> = {
  0: [...SEGMENTS[0].slice(0, 7), 8],
  1: [...SEGMENTS[1].slice(0, 7), 6],
  2: [...SEGMENTS[2].slice(0, 7), 4],
};
const SPACING: Record<Detail, number> = { 0: 0.03, 1: 0.075, 2: 0.2 };
/** Body material slots (loft groups). */
const M = { paint: 0, liner: 1, floor: 2, accent: 3, interior: 4 } as const;
export class ClosedBodyModel {
  readonly zFront: number;
  readonly zRear: number;
  readonly halfBase: number;
  private readonly top: Track;
  private readonly floor: Track;
  private readonly belt: Track;
  private readonly taper: Track;
  // Queries for lamps, panel lips and greenhouse fittings repeatedly evaluate
  // identical cross-sections. Keep exact station keys separate at each LOD.
  private readonly surfaceProfiles: Map<number, readonly Pt[]>[] = [
    new Map(),
    new Map(),
    new Map(),
  ];
  private readonly arches: { z: number; hub: number; r: number; tub: number; flare: number }[];
  /** The wheel arches (car frame): axle station, hub height, arch radius, flare. */
  archList() {
    return this.arches.map(({ z, hub, r, flare }) => ({ z, hub, r, flare }));
  }
  get forwardCanopy() {
    return this.s.windowForm === 'canopy' && this.s.style === 'supercar';
  }
  /** Cars with a wide, low deck between individual axle crowns. */
  get sportFenders() {
    return this.s.style === 'supercar' || this.s.style === 'gt';
  }
  constructor(
    readonly f: BodyFrame,
    readonly s: ClosedSheet,
    tyreHalf: readonly [number, number],
  ) {
    const z = f.z,
      y = f.y,
      [ws, , , rw] = s.cabin;
    this.zFront = f.frontAxle + s.overhang[0];
    this.zRear = f.rearAxle - s.overhang[1];
    this.halfBase = s.width / 2 - Math.max(s.flare[0], s.flare[1]);
    const zF = this.zFront,
      zR = this.zRear;
    // Forward-cab mid-engine cars place the wheel under the glass foot.
    // Carry the bonnet datum onto its overhang to avoid dropping the whole
    // cowl through sixteen centimetres immediately ahead of the windscreen.
    const bonnetZ = this.forwardCanopy
      ? f.frontAxle + s.overhang[0] * 0.32
      : f.frontAxle;
    const open = s.style === 'roadster' || !!s.open;
    const cockpit = open ? s.belt + 0.06 : s.cowl + (s.deck - s.cowl) * 0.3;
    this.top = new Track(
      [
        [zR, y(s.tail - 0.07)],
        ...(this.sportFenders ? [[zR + 0.009, y(s.tail - 0.034)]] : []),
        [zR + 0.05, y(s.tail - (this.sportFenders ? 0.008 : 0.018))],
        [zR + 0.16, y(s.tail)],
        [Math.min(z(rw), zR + 0.3), y(s.deck)],
        [z(rw) + 0.02, y(open ? cockpit : s.deck)],
        [(z(rw) + z(ws)) / 2, y(cockpit)],
        [z(ws) - 0.02, y(open ? cockpit : s.cowl)],
        [Math.max(z(ws) + 0.05, (z(ws) + bonnetZ) / 2), y((s.cowl + s.bonnet) / 2)],
        [bonnetZ, y(s.bonnet)],
        // A truck keeps its bonnet level almost to the face and then drops square: a blunt,
        // upright front (D11) instead of the sports-car droop, so the grille, the lamps and the
        // bumper have a face to sit on.
        ...(s.style === 'truck'
          ? ([
              [zF - 0.3, y(s.bonnet - (s.bonnet - s.nose) * 0.1)],
              [zF - 0.1, y(s.bonnet - (s.bonnet - s.nose) * 0.28)],
              [zF - 0.025, y(s.bonnet - (s.bonnet - s.nose) * 0.4)],
              [zF, y(s.bonnet - (s.bonnet - s.nose) * 0.52)],
            ] as [number, number][])
          : ([
              [zF - 0.32, y(s.nose + (s.bonnet - s.nose) * 0.62)],
              [zF - 0.08, y(s.nose + 0.02)],
              [zF - 0.02, y(s.nose - 0.02)],
              [zF, y(s.nose - 0.06)],
            ] as [number, number][])),
      ].filter((k, i, all) => i === 0 || k[0] > all[i - 1][0] + 1e-3) as [number, number][],
    );
    this.floor = new Track([
      [zR, y(s.floor + 0.12 + s.diffuser * 0.3)],
      [f.rearAxle - 0.15, y(s.floor + 0.02)],
      [f.rearAxle + 0.25, y(s.floor)],
      [f.frontAxle - 0.2, y(s.floor)],
      [zF - 0.18, y(s.floor + 0.02)],
      [zF, y(s.floor + 0.08)],
    ]);
    this.belt = new Track([
      [zR, y(Math.min(s.tail - 0.12, s.belt + 0.06))],
      [f.rearAxle, y(s.belt + (this.sportFenders ? 0.096 : 0.02))],
      [z(0.5), y(s.belt)],
      [f.frontAxle, y(s.belt - 0.02)],
      [zF, y(Math.min(s.nose - 0.06, s.belt - 0.08))],
    ]);
    const noseWidth = s.noseWidth ?? 0.7;
    this.taper = new Track([
      [zR, 0.8],
      ...(this.sportFenders
        ? ([[zR + 0.008, 0.845], [zR + 0.035, 0.898], [zR + 0.105, 0.945]] as const)
        : ([[zR + 0.05, 0.9]] as const)),
      [zR + 0.3, this.sportFenders ? 0.98 : 0.97],
      [f.rearAxle, 1],
      [f.frontAxle, 1],
      [zF - 0.4, 0.95],
      [zF - 0.1, Math.min(0.97, noseWidth + 0.14)],
      [zF - 0.03, Math.min(0.95, noseWidth + 0.08)],
      ...(this.sportFenders
        ? ([[zF - 0.006, Math.min(0.92, noseWidth + 0.036)]] as const)
        : []),
      [zF, noseWidth],
    ]);
    const clearance = s.style === 'truck' ? 0.1 : 0.045;
    this.arches = [
      {
        z: f.frontAxle,
        hub: f.hubFront,
        r: f.radius + clearance,
        tub: f.trackFront / 2 - tyreHalf[0] - 0.035,
        flare: s.flare[0],
      },
      {
        z: f.rearAxle,
        hub: f.hubRear,
        r: f.radius + clearance,
        tub: f.trackRear / 2 - tyreHalf[1] - 0.035,
        flare: s.flare[1],
      },
    ];
  }
  /** Half width at the beltline, with flares bulging over the wheels. */
  halfWidth(z: number) {
    let hw = this.halfBase * this.taper.at(z);
    // Door skins draw in between the axles. Meet each wheel opening at full
    // track with zero slope so the arch and its liner keep the tyre clearance.
    const form = this.s.mirrorForm;
    if (this.sportFenders || (form && form !== 'work')) {
      const front = this.arches[0],
        rear = this.arches[1];
      const u = clamp((z - rear.z - rear.r) / (front.z - front.r - rear.z - rear.r), 0, 1);
      const waist = this.sportFenders
        ? this.s.signature ? 0.063 : 0.055
        : form === 'bullet' ? 0.037 : 0.026;
      hw -= waist * Math.sin(Math.PI * u) ** 2;
    }
    for (const a of this.arches) {
      const u = (z - a.z) / (a.r * (this.sportFenders ? 2.18 : 1.55));
      if (Math.abs(u) < 1) hw += a.flare * Math.cos((u * Math.PI) / 2) ** 2;
    }
    return hw;
  }
  topY(z: number) {
    return this.top.at(z);
  }
  /** Arch at z: the ceiling height and tub wall, or null outside the wheels. */
  arch(z: number) {
    for (const a of this.arches) {
      const dz = z - a.z;
      if (Math.abs(dz) < a.r) return { y: a.hub + Math.sqrt(a.r * a.r - dz * dz), tub: a.tub };
    }
    return null;
  }
  /** Fender crown above the centreline over each axle (prototype fenders,
   * supercar haunches); the bonnet or deck between them stays low. */
  fenderRise(z: number) {
    const rise: Record<ClosedSheet['style'], readonly [number, number]> = {
      prototype: [0.15, 0.08],
      supercar: [0.097, 0.127],
      gt: [0.082, 0.096],
      roadster: [0.07, 0.05],
      truck: [0.03, 0.03],
      rally: [0.02, 0.02],
      saloon: [0.02, 0.02],
    };
    const [front, rear] = rise[this.s.style];
    let out = 0;
    this.arches.forEach((a, i) => {
      const span = this.sportFenders ? (i === 0 ? 1.98 : 2.38) : 1.7;
      const u = (z - a.z) / (a.r * span);
      if (Math.abs(u) < 1) out += (i === 0 ? front : rear) * Math.cos((u * Math.PI) / 2) ** 2;
    });
    return out;
  }
  /** Control points of the half section at z (fixed topology): floor, tub
   * (wheel well), arch lip, rocker, near-vertical side to a crisp shoulder,
   * fender crown, deck and centreline. */
  control(z: number): Pt[] {
    const floor = this.floor.at(z),
      top = this.top.at(z),
      hw = this.halfWidth(z),
      arch = this.arch(z),
      fender = Math.min(this.fenderRise(z), Math.max(0, (top - floor) * 0.25));
    let belt = clamp(this.belt.at(z), floor + 0.1, top - 0.05);
    const floorW = Math.min(hw * 0.86, hw - 0.08);
    const rockerY = floor + Math.min(0.08, (belt - floor) * 0.4);
    const deckW = hw * (this.s.style === 'truck' ? 0.92 : 0.8);
    const form = this.s.mirrorForm;
    const rocker =
      this.sportFenders ? 0.89 : form === 'touring' ? 0.935 : form === 'bullet' ? 0.945 : 0.97;
    const upper = (b: number): Pt[] => {
      const shoulder = Math.min(top + fender - 0.03, b + (top - b) * 0.68 + fender * 0.6);
      return [
        [hw, b],
        [hw * (this.sportFenders ? 0.956 : 0.985), Math.max(b + 0.01, shoulder)],
        [deckW, top - 0.012 + fender],
        [0, top],
      ];
    };
    if (arch) {
      const ya = Math.min(arch.y, top - 0.06);
      belt = Math.max(belt, ya + 0.05);
      const tub = Math.min(arch.tub, floorW);
      return [
        [0, floor],
        [tub, floor],
        [tub, ya],
        [hw - 0.012, ya],
        [hw, ya + 0.025],
        ...upper(belt),
      ];
    }
    // Carry the cylindrical face of the arch into the adjoining quarter
    // panel. A gradual return into the sill avoids a vertical knife edge at
    // the station where the inner liner and the bottom skin exchange places.
    const clearance = Math.min(...this.arches.map((a) => Math.abs(z - a.z) - a.r));
    const returnT = this.sportFenders ? clamp(clearance / 0.255, 0, 1) : 1;
    const lowerX = hw * (1 - (1 - rocker) * returnT ** 2 * (3 - 2 * returnT));
    return [
      [0, floor],
      [floorW * 0.9, floor],
      [floorW * 0.95, floor + 0.0002],
      [floorW, floor + 0.0004],
      [lowerX, rockerY],
      ...upper(belt),
    ];
  }
  /** Longitudinal position within the visible bonnet, zero at the cowl. */
  private bonnetFraction(z: number) {
    const rear = this.f.z(this.s.cabin[0]) + 0.045;
    return clamp((z - rear) / (this.zFront - 0.15 - rear), 0, 1);
  }

  /** Re-section the existing top surface at the moving shoulders of the
   * stamping. All LODs retain the two sides of the crease, centre height
   * and exact stripe edge. The rest of the body and wheel tubs are untouched. */
  private pressBonnet(half: Pt[], z: number, detail: Detail) {
    const press = this.s.bonnetPress!;
    const start = this.deckSample(detail);
    const deck = half[start];
    const centre = half[half.length - 1];
    const t = this.bonnetFraction(z),
      smooth = (u: number) => {
        const v = clamp(u, 0, 1);
        return v * v * (3 - 2 * v);
      };
    const ridge = press[1] + (press[2] - press[1]) * smooth(t);
    const profile =
      detail === 0
        ? [
            1,
            0.9,
            ridge + 0.09,
            ridge + 0.035,
            ridge - 0.03,
            ridge - 0.1,
            (ridge - 0.1 + 0.18) / 2,
            0.18,
            0,
          ]
        : detail === 1
          ? [1, ridge + 0.09, ridge + 0.035, ridge - 0.1, (ridge - 0.1 + 0.18) / 2, 0.18, 0]
          : [1, ridge + 0.035, ridge - 0.1, 0.18, 0];
    const entry = this.forwardCanopy ? 0.32 : 0.17;
    const strength = press[0] * smooth(t / entry) * smooth((1 - t) / 0.22);
    // A symmetric quadratic crown has a horizontal tangent at the centre
    // seam. Narrow radii at the shoulder catch a moving reflection in turns.
    const crown = deck[1] - centre[1];
    const spine = this.forwardCanopy
      ? smooth((z - this.zRear) / 0.24) * smooth((this.f.z(this.s.cabin[3]) + 0.19 - z) / 0.39)
      : 0;
    half.length = start;
    for (const u of profile) {
      const land = smooth((ridge + 0.035 - u) / 0.135);
      const valley = -0.036 * spine * Math.sin(Math.PI * u) ** 2;
      half.push([u * deck[0], centre[1] + crown * u * u + valley + strength * land * (1 - 0.17 * u * u)]);
    }
  }

  private readonly assembledRings = new Map<Detail, Ring[]>();
  bodyRings(detail: Detail) {
    let rings = this.assembledRings.get(detail);
    if (!rings) {
      rings = this.stations(detail).map((z) => fitRoadDeck(this, this.ring(z, detail), detail));
      this.assembledRings.set(detail, rings);
    }
    return rings;
  }

  /** Sampled ring at z for a detail level. */
  ring(z: number, detail: Detail): Ring {
    const counts = SEGMENTS[detail],
      half = sampleProfile(this.control(z), counts);
    if (this.sportFenders) {
      // Resolve the same surface at the short side of a wheel well and
      // along a full door height. A spline through the inner arch controls
      // otherwise creates a second shoulder just outside each wheel.
      const start = counts[0] + counts[1] + counts[2] + counts[3];
      const [x0, y0] = half[start], [x1, y1] = half[start + counts[4]];
      for (let j = 1; j < counts[4]; j++) {
        const y = half[start + j][1];
        const t = clamp((y - y0) / (y1 - y0), 0, 1);
        const x = x0 + (x1 - x0) * (1 - (1 - t) ** 1.5);
        half[start + j] = [x, y];
      }
    }
    shapeFestivalSide(this, z, half, counts);
    if (this.s.bonnetPress) this.pressBonnet(half, z, detail);
    return { z, half };
  }
  private surfaceProfile(z: number, detail: Detail) {
    const cache = this.surfaceProfiles[detail],
      hit = cache.get(z);
    if (hit) return hit;
    const half = this.ring(z, detail).half;
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    cache.set(z, half);
    return half;
  }
  /** First sample of the deck-to-centreline segment (the top under the glass). */
  deckSample(detail: Detail) {
    return SEGMENTS[detail].slice(0, 7).reduce((a, b) => a + b, 0);
  }
  /** Inner edge of the near cockpit opening at z: the outermost deck sample
   * inside the greenhouse sill (x, y). The near loft omits the deck faces
   * inside it; the cabin's door cards stand on it. */
  cabinEdge(z: number): Pt {
    const half = this.surfaceProfile(z, 0),
      sill = this.halfWidth(z) * 0.8 - 0.01 + 0.02;
    for (let j = this.deckSample(0); j < half.length - 1; j++)
      if (half[j][0] <= sill) return half[j];
    return half[half.length - 2];
  }
  /** Stations along the car: uniform, plus both sides of every arch edge. */
  stations(detail: Detail) {
    const out: number[] = [];
    const n = Math.max(6, Math.ceil((this.zFront - this.zRear) / SPACING[detail]));
    for (let i = 0; i <= n; i++) out.push(this.zRear + ((this.zFront - this.zRear) * i) / n);
    for (const a of this.arches)
      for (const e of [a.z - a.r, a.z + a.r]) out.push(e - 0.0015, e + 0.0015);
    const fixed: number[] = [];
    if (this.sportFenders && detail < 2) {
      // Tight edge radii at the bumper returns need short chords, not an
      // increased station count along the entire length of every panel.
      for (const d of detail === 0 ? [0.006, 0.016, 0.041, 0.083] : [0.012, 0.04])
        fixed.push(this.zRear + d, this.zFront - d);
    }
    if (this.s.windowForm) {
      const front = this.f.z(this.s.cabin[0]);
      fixed.push(
        front,
        front - windscreenBow(this.s.windowForm) - 0.065,
        this.f.z(this.s.cabin[3]),
      );
    }
    if (this.s.loadFloor !== undefined) {
      const { rear, front } = pickupBedBounds(this);
      fixed.push(rear, front);
    }
    if (fixed.length) {
      // Preserve exact shared cut lines even when a uniform station falls
      // within the ordinary duplicate tolerance.
      return [
        ...out.filter((z) => fixed.every((station) => Math.abs(z - station) > 0.001)),
        ...fixed,
      ]
        .sort((p, q) => p - q)
        .filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0008);
    }
    return out.sort((p, q) => p - q).filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0008);
  }
  /** Outer side x of the body at (z, height y) — for placing side furniture. */
  sideX(z: number, y: number, detail: Detail = 0) {
    const half = this.surfaceProfile(z, detail);
    let best = 0;
    for (let i = 0; i < half.length - 1; i++) {
      const [x0, y0] = half[i],
        [x1, y1] = half[i + 1];
      if ((y - y0) * (y - y1) <= 0 && y0 !== y1)
        best = Math.max(best, x0 + ((x1 - x0) * (y - y0)) / (y1 - y0));
    }
    return best;
  }
  /** Upper surface y at (z, |x|). */
  surfaceY(z: number, x: number) {
    const half = this.surfaceProfile(z, 0);
    let best = -Infinity;
    for (let i = 4; i < half.length - 1; i++) {
      const [x0, y0] = half[i],
        [x1, y1] = half[i + 1];
      if ((x - x0) * (x - x1) <= 0 && x0 !== x1)
        best = Math.max(best, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    }
    return Number.isFinite(best) ? best : this.top.at(z);
  }
  /** Material slot of a lower-body face: liners in the wheel wells, floor
   * underneath, interior in an open cockpit, accent stripes. */
  slot(zMid: number, j: number, detail: Detail) {
    const counts = this.s.bonnetPress ? PRESS_COUNTS[detail] : SEGMENTS[detail];
    let seg = 0,
      acc = 0;
    while (seg < counts.length - 1 && j >= acc + counts[seg]) acc += counts[seg++];
    if (seg === 0) return M.floor;
    if ((seg === 1 || seg === 2) && this.arch(zMid)) return M.liner;
    if (seg <= 2) return M.floor;
    const [ws, , , rw] = this.s.cabin;
    if (
      (this.s.style === 'roadster' || this.s.open) &&
      seg === 7 &&
      zMid < this.f.z(ws) &&
      zMid > this.f.z(rw)
    )
      return M.interior;
    if (this.s.stripe === 'centre' && seg === 7 && j >= acc + counts[7] - 1) return M.accent;
    if (this.s.stripe === 'side' && seg === 4 && j === acc + counts[4] - 2) return M.accent;
    return M.paint;
  }
  /** Panel gaps: doors, bonnet and boot/engine cover shut lines. */
  gaps(): PanelGap[] {
    const f = this.f,
      s = this.s,
      [ws, rf, rr] = s.cabin,
      hw = this.halfBase,
      big = 3;
    const door = (zc: number): PanelGap => ({
      n: [0, 0, 1],
      d: zc,
      min: [hw * 0.55, f.y(s.floor + 0.09), zc - 0.02],
      max: [big, f.y(s.belt + 0.3), zc + 0.02],
    });
    const out: PanelGap[] = [];
    if (s.sideSculpt) {
      // These doors have clipped, recessed joints in the actual painted loft.
    } else if (s.style !== 'truck' && s.style !== 'roadster') {
      out.push(door(f.z(ws) - 0.04), door(f.z((rf + rr) / 2 + 0.12)));
      if (s.style === 'saloon' || s.style === 'rally') out.push(door(f.z(rr) + 0.02));
    } else out.push(door(f.z(ws) - 0.06), door(f.z(rr) + 0.04));
    const cowl = f.z(ws) + 0.1;
    const nose = this.zFront - (s.style === 'truck' ? 0.18 : 0.25);
    const cowlX = this.halfWidth(cowl) * (s.style === 'truck' ? 0.88 : 0.77);
    const noseX = this.halfWidth(nose) * (s.style === 'truck' ? 0.84 : 0.66);
    out.push({
      n: [0, 0, 1],
      d: cowl,
      min: [0, f.y(s.belt), cowl - 0.02],
      max: [s.bonnetPress ? cowlX : hw * 0.8, big, cowl + 0.02],
    });
    if (s.bonnetPress) {
      const slope = (noseX - cowlX) / (nose - cowl);
      const length = Math.hypot(1, slope);
      const minY = Math.min(this.surfaceY(cowl, cowlX), this.surfaceY(nose, noseX)) - 0.025;
      out.push(
        {
          n: [1 / length, 0, -slope / length],
          d: (cowlX - slope * cowl) / length,
          min: [Math.min(noseX, cowlX) - 0.01, minY, cowl],
          max: [Math.max(noseX, cowlX) + 0.01, big, nose],
        },
        {
          n: [0, 0, 1],
          d: nose,
          min: [0, minY, nose - 0.01],
          max: [noseX, big, nose + 0.01],
        },
      );
    }
    if (this.forwardCanopy) return out;
    const lid = f.z(s.cabin[3]) - 0.1;
    out.push({
      n: [0, 0, 1],
      d: lid,
      min: [0, f.y(s.belt), lid - 0.02],
      max: [hw * 0.8, big, lid + 0.02],
    });
    return out;
  }
}
/** Greenhouse (glass, pillars, roof) standing on the body: its sections and
 * per-face materials (0 paint, 1 glass, 2 trim). The cabin interior reads the
 * same sections for the headliner, pillar trims and roll cage. */
export class Greenhouse {
  readonly zWs: number;
  readonly zRF: number;
  readonly zRR: number;
  readonly zRW: number;
  readonly roofY: number;
  private readonly roof: Track;
  constructor(readonly model: ClosedBodyModel) {
    const { f, s } = model;
    const [ws, rf, rr, rw] = s.cabin;
    const zWs = (this.zWs = f.z(ws)),
      zRF = (this.zRF = f.z(rf)),
      zRR = (this.zRR = f.z(rr)),
      zRW = (this.zRW = f.z(rw));
    const roofY = (this.roofY = f.y(s.roof));
    const base = (z: number) => this.base(z);
    this.roof = new Track([
      [zRW, base(zRW) + 0.004],
      [zRW + (zRR - zRW) * 0.45, base(zRW) + (roofY - base(zRW)) * 0.62],
      [zRR, roofY - 0.012],
      [(zRR + zRF) / 2, roofY + 0.008],
      [zRF, roofY - 0.008],
      [zWs - (zWs - zRF) * 0.35, base(zWs) + (roofY - base(zWs)) * 0.55],
      [zWs, base(zWs) + 0.004],
    ]);
  }
  /** Height the greenhouse stands on at z. */
  base(z: number) {
    return this.model.topY(z) - 0.012;
  }
  /** Control points of the half section at z: sill, side, cantrail, roof centre. */
  control(z: number): Pt[] {
    const { model } = this,
      s = model.s;
    const b = this.base(z),
      top = Math.max(b + 0.004, this.roof.at(z)),
      sill = model.halfWidth(z) * 0.8 - 0.01,
      hr = Math.min(
        sill - 0.02,
        (model.halfBase * s.roofWidth * model.halfWidth(z)) / model.halfBase,
      ),
      h = top - b,
      crown = Math.min(0.03, h * 0.1);
    return [
      [sill, b],
      [sill - (sill - hr) * 0.4, b + h * 0.45],
      [hr + 0.02, top - Math.min(0.035, h * 0.15)],
      [hr * 0.55, top + crown * 0.7],
      [0, top + crown],
    ];
  }
  counts(detail: Detail) {
    return detail === 0 ? [4, 4, 3, 3] : detail === 1 ? [2, 2, 2, 2] : [1, 1, 1, 1];
  }
  rings(detail: Detail, inset = 0): Ring[] {
    if (this.model.s.windowForm)
      return roadWindowRings(this, this.model.s.windowForm, detail, inset);
    const { zWs, zRW } = this,
      counts = this.counts(detail);
    const n = Math.max(
      6,
      Math.ceil((zWs - zRW) / (detail === 0 ? 0.035 : detail === 1 ? 0.08 : 0.2)),
    );
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const z = zRW + ((zWs - zRW) * i) / n,
        half: readonly Pt[] = sampleProfile(this.control(z), counts);
      rings.push({ z, half: inset ? insetProfile(half, inset) : half });
    }
    return rings;
  }
  /** Face material of the loft between samples j, j+1 at station zMid. */
  material(detail: Detail) {
    if (this.model.s.windowForm) return roadWindowMaterial(this, this.model.s.windowForm, detail);
    const { zWs, zRF, zRR, zRW } = this,
      s = this.model.s,
      counts = this.counts(detail);
    const pillarB = (zRF + zRR) / 2 - 0.08;
    const sideEnd = counts[0] + counts[1];
    return (zMid: number, j: number) => {
      // 0 paint, 1 glass, 2 trim.
      const upper = j >= sideEnd;
      if (zMid > zRF - 0.01) {
        if (zMid > zWs - 0.035) return 2;
        // A-pillar; a prototype's narrow bubble wraps its screen round instead
        // (the cantrail line would otherwise cross the driver's view).
        if ((j === sideEnd - 1 || j === sideEnd) && s.style !== 'prototype') return 0;
        return 1;
      }
      if (zMid < zRR + 0.01) {
        if (s.style === 'supercar' || s.style === 'prototype' || s.style === 'gt')
          return upper ? 1 : 0; // fastback: sail panels, small rear screen
        if (zMid < zRW + 0.035) return 2;
        if (j === sideEnd - 1 || j === sideEnd) return 0; // C-pillar
        return upper ? 1 : 1;
      }
      if (upper) return 0; // roof
      if (Math.abs(zMid - pillarB) < 0.045) return 0; // B-pillar
      if (j === 0 || j === sideEnd - 1) return 2; // window frame
      return 1;
    };
  }
  /** Sample index where the side glass meets the roof (the cantrail). */
  cantrail(detail: Detail) {
    const counts = this.counts(detail);
    return counts[0] + counts[1];
  }
}
/** Greenhouse geometry: opaque frames and roof, and separately sorted glazing.
 * Festival near/mid panes detach their positions for a real bonded recess. */
function greenhouse(gh: Greenhouse, detail: Detail, festivalParts?: Parts) {
  const geometry = loftRings(gh.rings(detail), { closed: false, material: gh.material(detail) });
  const opaque = new T.BufferGeometry(),
    glass = new T.BufferGeometry();
  for (const g of [opaque, glass]) {
    g.setIndex(geometry.getIndex());
    for (const name of Object.keys(geometry.attributes))
      g.setAttribute(name, geometry.getAttribute(name));
    g.boundingSphere = geometry.boundingSphere?.clone() ?? null;
  }
  for (const group of geometry.groups)
    (group.materialIndex === 1 ? glass : opaque).addGroup(
      group.start,
      group.count,
      group.materialIndex,
    );
  // Unmarked bodywork reads the WebGL default generic attribute value of zero.
  opaque.setAttribute(
    'bodyRoof',
    new T.Uint8BufferAttribute(new Uint8Array(opaque.getAttribute('position').count).fill(1), 1),
  );
  if (festivalParts) addFestivalGlazing(festivalParts, glass);
  return { opaque, glass };
}
/** Inner headliner and pillar trims: the greenhouse surface 2 mm in, wound to
 * face the cabin (opposite facings never draw together), glass faces open. */
function greenhouseLining(gh: Greenhouse) {
  const material = gh.material(0);
  const lining = loftRings(gh.rings(0, 0.002), {
    closed: false,
    material: (zMid, j) => (material(zMid, j) === 1 ? -1 : 0),
  });
  return flipWinding(lining);
}
function wing(
  parts: Parts,
  model: ClosedBodyModel,
  w: WingSheet,
  mats: CarMaterials,
  detail: Detail,
  festivalDetail = false,
) {
  const { f, s } = model;
  const carbon = sharedMaterials.carbon();
  const span = s.width * w.span,
    z = f.z(w.at),
    y = f.y(w.height);
  const group = new Parts();
  if (w.kind === 'ducktail' || w.kind === 'lip') {
    // The Festival can load the EH-3's authored active wing later. Keep its
    // fixed body-colour fallback independently hideable at every distance.
    if (s.signature) {
      group.add(deckSpoiler(model, w, detail), mats.paint);
      return group;
    }
    parts.add(deckSpoiler(model, w, detail), mats.paint);
    return;
  }
  const steps = detail === 0 ? 14 : detail === 1 ? 8 : 4;
  const race=!!s.gtModel;
  group.add(race?gtFoil(w.chord,span,detail):aerofoil(w.chord, 0.12, 0.05, span, steps), carbon, placed(0, y, z, 0.1));
  if (w.flap && detail < 2)
    group.add(
      race?gtFoil(w.chord*0.42,span,detail,true):aerofoil(w.chord * 0.42, 0.1, 0.04, span * 0.98, steps),
      carbon,
      placed(0, y + 0.045, z - w.chord * 0.92, 0.42),
    );
  // Endplates.
  for (const side of [-1, 1]) {
    group.add(wingEndplate(w, detail, race), carbon, placed(side * (span / 2 + 0.006), y, z));
  }
  const deckAt = (zz: number, x: number) => model.surfaceY(zz, x);
  if (w.kind === 'pedestal' || w.kind === 'swan-neck') {
    const seat = uprightSeat(model, w);
    for (const side of [-1, 1]) {
      group.add(
        wingUpright(w, z - seat.z, Math.max(0.03, y - seat.y + 0.014), detail),
        carbon,
        placed(side * seat.x, y, z),
      );
      if (detail < 2)
        group.add(
          roundedBox(0.057, 0.018, 0.143, 0.005, 1),
          carbon,
          placed(side * seat.x, seat.y, seat.z),
        );
    }
  } else if (w.kind === 'full-width')
    for (const side of [-1, 1]) {
      // Endplates run down to the rear bodywork.
      const x = side * (span / 2 + 0.006),
        y0 = deckAt(z - w.chord * 0.5, Math.min(Math.abs(x), model.halfWidth(z) * 0.9));
      group.add(
        roundedBox(0.01, Math.max(0.05, y - y0 + 0.06), w.chord * 1.6, 0.004, 1),
        carbon,
        placed(x, (y + y0) / 2, z - w.chord * 0.65),
      );
    }
  else if (w.kind === 'roof')
    for (const side of [-1, 1]) {
      const x = side * (span / 2 - 0.02);
      group.add(
        roundedBox(0.012, 0.16, w.chord * 0.9, 0.004, 1),
        mats.paint,
        placed(x, y - 0.06, z - w.chord * 0.2, 0.35),
      );
    }
  if (festivalDetail) addFestivalWingHardware(group, model, w, detail);
  return group;
}
/** Build one LOD of a closed body into `lod.group`. With a cabin layout the
 * near LOD (0) opens the deck inside the greenhouse or cockpit and carries the
 * interior (interior.ts); the other LODs show a dark lid under the glass. */
export function buildClosedBody(
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
  lod: BuiltLod,
  cabin?: { layout: CabinLayout; def: VehicleDefinition },
) {
  const { f, s } = model;
  const detailedFestival = detail < 2 && festivalDetailFor(cabin?.def, s);
  const parts = new Parts();
  const rings = model.bodyRings(detail);
  const openCockpit = s.style === 'roadster' || !!s.open;
  const deck = model.deckSample(detail),
    zLidFront = f.z(s.cabin[0]),
    zLidRear = f.z(s.cabin[3]);
  const cell = detail === 0 ? cabin?.layout.cell : null;
  const loadBox = s.loadFloor === undefined ? null : pickupBedBounds(model);
  const lower = loftRings(rings, {
    capStart: !detailedFestival,
    capEnd: !detailedFestival,
    capMaterial: M.paint,
    material: (zMid, j, i) => {
      if (loadBox && j >= deck && zMid > loadBox.rear && zMid < loadBox.front) return -1;
      if (cabin && j >= deck && zMid < zLidFront && zMid > zLidRear) {
        // The near cabin's opening (inside the greenhouse sill); elsewhere
        // under the glass a dark lid (parcel shelf, engine cover, tonneau).
        // The dark scuttle closes the foot of the swept screen over the
        // dashboard. Its front edge is the same curve as the painted bonnet.
        if (s.windowForm && zMid >= zLidFront - windscreenBow(s.windowForm) - 0.065)
          return M.interior;
        if (cell && zMid > cell.rear) {
          const sill = model.halfWidth(zMid) * 0.8 - 0.01 + 0.02;
          if (Math.max(rings[i].half[j][0], rings[i + 1].half[j][0]) <= sill) return -1;
        }
        if (!openCockpit) return M.interior;
      }
      return model.slot(zMid, j, detail);
    },
  });
  if (model.sportFenders) {
    // The nose and tail caps are cut separately from the shoulders. Share
    // their boundary normal before both pieces receive the same sweep so
    // a specular lobe crosses the joint without a hairline break.
    const position = lower.getAttribute('position'), normal = lower.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      if (Math.abs(z - model.zRear) < 1e-5) normal.setXYZ(i, 0, 0, -1);
      if (Math.abs(z - model.zFront) < 1e-5) normal.setXYZ(i, 0, 0, 1);
    }
  }
  if (detailedFestival) {
    cutFestivalBodyPockets(lower, model);
    cutFestivalDoorJoints(lower, model, detail);
  }
  parts.addGrouped(
    lower,
    [
      mats.paint,
      sharedMaterials.plastic(),
      sharedMaterials.carbonSatin(),
      mats.accent,
      // M.interior: the lid under the glass / an open cockpit's deck.
      sharedMaterials.cabinLid(),
    ],
    'Body (lofted)',
  );
  if (loadBox) addPickupBed(parts, model, rings, detail, mats);
  const glassMaterial =
    cabin && !cabin.layout.race ? sharedMaterials.roadGlass() : sharedMaterials.glass();
  const gh = openCockpit ? null : new Greenhouse(model);
  let glazing: T.BufferGeometry | null = null;
  if (gh) {
    const house = greenhouse(gh, detail, detailedFestival ? parts : undefined),
      materials = [mats.paint, glassMaterial, sharedMaterials.trim()];
    glazing = house.glass;
    parts.addGrouped(house.opaque, materials, 'Greenhouse');
    parts.addGrouped(house.glass, materials, 'Cabin glass');
    if (detail === 0 && cabin) parts.add(greenhouseLining(gh), sharedMaterials.interior());
  }
  const [ws, rf, rr, rw] = s.cabin,
    zWs = f.z(ws),
    zRF = f.z(rf),
    zRR = f.z(rr),
    zRW = f.z(rw);
  const trim = sharedMaterials.trim(),
    grille = sharedMaterials.grille(),
    carbon = sharedMaterials.carbon();
  // Lamps: recessed housings with lenses, oriented to the local surface.
  const hw = (z: number) => model.halfWidth(z);
  const surface = (z: number, x: number) => {
    const y0 = model.surfaceY(z, x),
      dz = (model.surfaceY(z + 0.02, x) - model.surfaceY(z - 0.02, x)) / 0.04,
      dx = (model.surfaceY(z, x + 0.02) - model.surfaceY(z, Math.max(0, x - 0.02))) / 0.04;
    return { y: y0, pitch: -Math.atan(dz), roll: Math.atan(dx) };
  };
  const seg = detail === 0 ? 3 : 1;
  if (!detailedFestival) {
    const upright = addUprightFestivalLamps(parts, model, mats, detail);
    if (!upright && s.style === 'truck') {
      // D11: a truck's headlamps sit IN its upright face, two round units in a trim ring at the
      // upper corners with a smaller driving lamp under each, not on the bonnet's top edge.
      const faceTop = model.topY(model.zFront - 0.001),
        xFace = hw(model.zFront - 0.06) * 0.66,
        z = model.zFront + 0.004;
      for (const side of [-1, 1]) {
        for (const [r, dy, rim] of [
          [0.085, -0.15, 0.108],
          [0.045, -0.33, 0.062],
        ] as const) {
          const ring = new T.CylinderGeometry(rim, rim, 0.03, detail === 0 ? 24 : 10).rotateX(
            Math.PI / 2,
          );
          parts.add(ring, trim, placed(side * xFace, faceTop + dy, z));
          const lens = new T.CylinderGeometry(r, r, 0.03, detail === 0 ? 24 : 10).rotateX(
            Math.PI / 2,
          );
          parts.add(lens, mats.head, placed(side * xFace, faceTop + dy, z + 0.012));
        }
      }
    } else if (!upright) {
      const zHead = model.zFront - (s.lamps.front === 'pod' ? 0.3 : 0.22);
      for (const side of [-1, 1]) {
        const ax = hw(zHead) * (s.lamps.front === 'bar' ? 0.45 : 0.66),
          at = surface(zHead, ax),
          x = side * ax,
          roll = side * at.roll;
        const lamp = (w: number, d: number, dx = 0, round = false) => {
          parts.add(
            roundedBox(w + 0.03, 0.03, d + 0.03, 0.012, seg),
            trim,
            placed(x + side * dx, at.y - 0.01, zHead, at.pitch, 0, roll),
          );
          const lens = round
            ? new T.CylinderGeometry(w / 2, w / 2, 0.026, detail === 0 ? 24 : 10)
            : roundedBox(w, 0.026, d, 0.01, seg);
          parts.add(lens, mats.head, placed(x + side * dx, at.y - 0.002, zHead, at.pitch, 0, roll));
        };
        if (s.lamps.front === 'round') lamp(0.15, 0.15, 0, true);
        else if (s.lamps.front === 'twin') {
          lamp(0.12, 0.12, 0.08, true);
          lamp(0.12, 0.12, -0.08, true);
        } else if (s.lamps.front === 'pod') {
          parts.add(
            roundedBox(0.16, 0.08, 0.22, 0.035, seg),
            mats.paint,
            placed(x, at.y + 0.02, zHead, at.pitch),
          );
          parts.add(
            roundedBox(0.12, 0.05, 0.02, 0.012, seg),
            mats.head,
            placed(x, at.y + 0.025, zHead + 0.11),
          );
        } else if (s.lamps.front === 'bar') lamp(hw(zHead) * 0.5, 0.06);
        else lamp(0.3, 0.07);
      }
    }
    // Tail lamps on the rear face.
    {
      const zTail = model.zRear - 0.004,
        half = hw(model.zRear) * 0.8,
        ty = Math.min(f.y(s.tail) - 0.13, model.topY(model.zRear) - 0.06);
      const unit = (x: number, w: number, h: number, round = false) => {
        parts.add(
          roundedBox(w + 0.03, h + 0.03, 0.02, 0.01, seg),
          trim,
          placed(x, ty, zTail + 0.006),
        );
        parts.add(
          round
            ? new T.CylinderGeometry(w / 2, w / 2, 0.02, detail === 0 ? 20 : 8).rotateX(Math.PI / 2)
            : roundedBox(w, h, 0.02, Math.min(0.01, h / 3), seg),
          mats.tail,
          placed(x, ty, zTail),
        );
      };
      if (s.lamps.rear === 'bar') unit(0, half * 1.7, 0.06);
      else if (s.lamps.rear === 'strip') unit(0, half * 1.8, 0.022);
      for (const side of [-1, 1]) {
        const x = side * half * 0.74;
        if (s.lamps.rear === 'round') {
          unit(x, 0.11, 0.11, true);
          unit(x - side * 0.15, 0.09, 0.09, true);
        } else if (s.lamps.rear === 'twin') unit(x, 0.24, 0.09);
      }
    }
  }
  // Grille and intakes. Festival near/mid caps have physical apertures.
  if (s.grille > 0 && !detailedFestival) {
    const gw = hw(model.zFront) * 1.1 * s.grille;
    parts.add(
      roundedBox(gw, 0.12 * Math.max(0.6, s.grille), 0.08, 0.02, 2),
      grille,
      placed(0, f.y(s.nose * 0.55 + s.floor * 0.45), model.zFront - 0.035),
    );
  }
  if (s.frontSweep || s.gtModel) {
    if (s.splitter > 0 && (detail < 2 || s.splitter >= 0.07)) {
      lod.front.push(...addDetachable(lod, roadSplitter(model, detail), carbon, new T.Matrix4()));
    }
    if (detail < 2) addRoadUndertray(parts, model, detail);
  } else {
    if (s.splitter > 0 && detail < 2) {
      const sp = roundedBox(hw(model.zFront - 0.25) * 2 * 0.94, 0.014, 0.5, 0.006, 1);
      lod.front.push(
        ...addDetachable(
          lod,
          sp,
          carbon,
          placed(0, f.y(s.floor + 0.02), model.zFront + s.splitter * 0.5 - 0.25),
        ),
      );
    }
    if (detail < 2) {
      // Lower rear valance across the tail, and the diffuser ramp behind it.
      const zv = model.zRear - 0.004,
        half = hw(model.zRear) * 0.8;
      parts.add(
        roundedBox(half * 1.9, 0.1, 0.03, 0.012, 1),
        sharedMaterials.plastic(),
        placed(0, f.y(s.floor) + 0.17, zv + 0.01),
      );
      if (s.diffuser > 0) {
        const ramp = roundedBox(half * 1.6, 0.012, 0.6, 0.004, 1);
        parts.add(
          ramp,
          sharedMaterials.carbonSatin(),
          placed(0, f.y(s.floor) + 0.07, model.zRear + 0.3, 0.2),
        );
      }
    }
    if (s.diffuser > 0 && detail < 2) {
      const h = 0.04 + s.diffuser * 0.45;
      for (let k = -2; k <= 2; k++)
        parts.add(
          roundedBox(0.012, h, 0.42, 0.004, 1),
          carbon,
          placed(k * hw(model.zRear) * 0.3, f.y(s.floor) + h * 0.5 + 0.03, model.zRear + 0.2, 0.25),
        );
    }
  }
  if (s.sideIntake && detail < 2 && !detailedFestival)
    for (const side of [-1, 1]) {
      const zi = f.rearAxle + f.radius + 0.36;
      const yi = f.y(s.belt) - 0.04;
      parts.add(
        roundedBox(0.06, 0.18, 0.42, 0.03, 2),
        grille,
        placed(side * (model.sideX(zi, yi) - 0.02), yi, zi),
      );
    }
  if (s.bonnetVents && detail < 2 && !detailedFestival)
    for (const side of [-1, 1]) {
      const zv = (f.frontAxle + zWs) / 2 + 0.05;
      const xv = hw(zv) * 0.45,
        at = surface(zv, xv);
      parts.add(
        roundedBox(0.22, 0.02, 0.26, 0.008, 1),
        grille,
        placed(side * xv, at.y - 0.004, zv, at.pitch, 0, side * at.roll),
      );
    }
  if (s.roofScoop && !openCockpit) {
    const zs = zRF - 0.12;
    parts.add(
      roundedBox(0.26, 0.09, 0.4, 0.035, seg),
      mats.paint,
      placed(0, f.y(s.roof) + 0.035, zs),
    );
    parts.add(
      roundedBox(0.2, 0.05, 0.02, 0.01, 1),
      grille,
      placed(0, f.y(s.roof) + 0.045, zs + 0.2),
    );
  }
  // Mirrors on short stalks at the A-pillar base.
  let mirrorFeeds: T.Mesh[] | undefined;
  if (s.mirrors && s.mirrorForm)
    mirrorFeeds = addRoadMirrors(parts, model, mats, detail, cabin?.layout.eye,detailedFestival&&detail===0?festivalMarker:undefined);
  else if (s.mirrors && detail < 2)
    for (const side of [-1, 1]) {
      const zm = zWs - 0.14,
        ym = model.topY(zm) + 0.08,
        xm = side * (hw(zm) * 0.8 + 0.08);
      parts.add(roundedBox(0.12, 0.065, 0.085, 0.028, seg), mats.paint, placed(xm, ym, zm));
      parts.add(
        roundedBox(0.1, 0.05, 0.006, 0.008, 1),
        sharedMaterials.chrome(),
        placed(xm, ym, zm - 0.044),
      );
      parts.add(
        rodGeometry(
          new T.Vector3(xm - side * 0.04, ym - 0.02, zm),
          new T.Vector3(side * (hw(zm) * 0.8 - 0.01), ym - 0.06, zm + 0.02),
          0.009,
          6,
        ),
        trim,
      );
    }
  // Number boards on the doors (texture-mapped planes facing outward).
  if (s.numbers === 'door' && detail < 2)
    for (const side of [-1, 1]) {
      const zn = (zRF + zRR) / 2 + 0.05,
        yn = f.y(s.belt) - 0.16;
      parts.add(racingNumberFilm(model,side,yn,zn,detail),mats.board);
    }
  // Exhausts.
  if (s.extras.includes('exhaust-rear') && !detailedFestival)
    for (const side of [-1, 1])
      parts.add(
        new T.CylinderGeometry(0.045, 0.05, 0.12, 14).rotateX(Math.PI / 2),
        sharedMaterials.exhaust(),
        placed(side * hw(model.zRear) * 0.45, f.y(s.floor + 0.14), model.zRear + 0.02),
      );
  if (s.extras.includes('exhaust-side') && !detailedFestival)
    for (const side of [-1, 1])
      parts.add(
        new T.CylinderGeometry(0.04, 0.04, 0.14, 12).rotateX(Math.PI / 2),
        sharedMaterials.exhaust(),
        placed(side * (hw(f.z(ws)) - 0.02), f.y(s.floor + 0.1), f.frontAxle - f.radius - 0.3),
      );
  if (s.extras.includes('fin') && detail < 2) {
    const z0 = zRR,
      z1 = model.zRear + 0.4;
    const fin = new T.Shape();
    fin.moveTo(0, 0);
    fin.lineTo(z0 - z1, 0);
    fin.lineTo(z0 - z1, f.y(s.roof) - model.topY(z1) - 0.05);
    fin.lineTo(0, 0.05);
    const g = new T.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false });
    g.rotateY(-Math.PI / 2).translate(0.006, model.topY(z1) - 0.01, z1);
    parts.add(g, mats.paint);
  }
  if (s.extras.includes('mudflaps') && detail < 2)
    for (const a of [f.frontAxle, f.rearAxle])
      for (const side of [-1, 1])
        parts.add(
          roundedBox(0.2, 0.22, 0.008, 0.003, 1),
          sharedMaterials.plastic(),
          placed(side * (hw(a) - 0.12), f.y(s.floor + 0.14), a - f.radius - 0.08),
        );
  if (s.extras.includes('lightbar') && s.loadFloor !== undefined && gh)
    addPickupRoofLamp(parts, gh, mats, detail);
  else if (s.extras.includes('lightbar'))
    parts.add(
      roundedBox(s.width * 0.6, 0.07, 0.08, 0.02, 2),
      mats.head,
      placed(0, f.y(s.roof) + 0.06, zRF - 0.05),
    );
  if (s.extras.includes('bullbar') && detail < 2) {
    const zb = model.zFront + 0.04,
      yb = f.y(s.nose);
    parts.add(
      tubeGeometry(
        [
          [-hw(zb) * 0.9, yb - 0.25, zb - 0.1],
          [-hw(zb) * 0.7, yb + 0.12, zb],
          [hw(zb) * 0.7, yb + 0.12, zb],
          [hw(zb) * 0.9, yb - 0.25, zb - 0.1],
        ],
        0.025,
        20,
        8,
      ),
      sharedMaterials.steel(),
    );
  }
  if (s.style === 'truck' && s.extras.includes('bullbar') && detail < 2) {
    // Trophy-truck front end (D11): the bullbar carries a row of driving lamps,
    // the grille sits in an accent-colour frame above a steel bumper beam with
    // tow hooks, so the nose reads as structure instead of one black block.
    const zb = model.zFront + 0.04,
      half = hw(model.zFront) * 0.9;
    const y0 = f.y(s.nose) + 0.1;
    for (const x of [-0.34, -0.11, 0.11, 0.34]) {
      parts.add(
        new T.CylinderGeometry(0.058, 0.058, 0.05, detail === 0 ? 20 : 10).rotateX(Math.PI / 2),
        sharedMaterials.trim(),
        placed(x * half * 1.6, y0 + 0.035, zb + 0.02),
      );
      parts.add(
        new T.CylinderGeometry(0.046, 0.046, 0.02, detail === 0 ? 20 : 10).rotateX(Math.PI / 2),
        mats.head,
        placed(x * half * 1.6, y0 + 0.035, zb + 0.052),
      );
    }
    const frame = hw(model.zFront) * 1.1 * s.grille;
    const yg = f.y(s.nose * 0.55 + s.floor * 0.45),
      hg = 0.12;
    for (const [w, h, x, y] of [
      [frame + 0.08, 0.03, 0, yg + hg / 2],
      [frame + 0.08, 0.03, 0, yg - hg / 2],
      [0.03, hg, -(frame / 2 + 0.015), yg],
      [0.03, hg, frame / 2 + 0.015, yg],
    ] as const)
      parts.add(roundedBox(w, h, 0.05, 0.01, 1), mats.accent, placed(x, y, model.zFront + 0.005));
    parts.add(
      roundedBox(half * 2.1, 0.1, 0.12, 0.03, 2),
      sharedMaterials.steel(),
      placed(0, f.y(s.floor + 0.14), model.zFront + 0.03),
    );
    for (const side of [-1, 1])
      parts.add(
        new T.TorusGeometry(0.035, 0.009, 6, 14),
        sharedMaterials.harness(),
        placed(side * half * 0.5, f.y(s.floor + 0.14), model.zFront + 0.1, Math.PI / 2),
      );
  }
  if (s.style === 'truck' && detail < 2) {
    // D11: a truck's fender flares end in a moulded lip round each arch (a half ring of black
    // rubber standing off the paint), and a pickup without a bullbar gets a plated bumper with
    // two fog lamps and tow hooks, so the lower front is hardware, not one dark slab.
    const rubber = sharedMaterials.plastic();
    for (const a of model.archList())
      for (const side of [-1, 1])
        parts.add(
          new T.TorusGeometry(a.r + 0.012, 0.014, 6, detail === 0 ? 28 : 12, Math.PI).rotateY(
            Math.PI / 2,
          ),
          rubber,
          placed(side * (hw(a.z) + 0.004), a.hub, a.z),
        );
    if (!s.extras.includes('bullbar')) {
      const half = hw(model.zFront) * 0.92,
        yb = f.y(s.floor + 0.17);
      parts.add(
        roundedBox(half * 2, 0.11, 0.1, 0.04, 2),
        sharedMaterials.steel(),
        placed(0, yb, model.zFront + 0.04),
      );
      for (const side of [-1, 1]) {
        parts.add(
          new T.CylinderGeometry(0.05, 0.05, 0.03, detail === 0 ? 20 : 10).rotateX(Math.PI / 2),
          trim,
          placed(side * half * 0.62, yb + 0.005, model.zFront + 0.095),
        );
        parts.add(
          new T.CylinderGeometry(0.038, 0.038, 0.02, detail === 0 ? 20 : 10).rotateX(Math.PI / 2),
          mats.head,
          placed(side * half * 0.62, yb + 0.005, model.zFront + 0.108),
        );
        parts.add(
          new T.TorusGeometry(0.03, 0.008, 6, 14),
          sharedMaterials.harness(),
          placed(side * half * 0.25, yb - 0.075, model.zFront + 0.07, Math.PI / 2),
        );
      }
    }
  }
  if (s.extras.includes('snorkel') && detail < 2) {
    const zs = zWs - 0.04;
    const x = -(hw(zs) * 0.8 + 0.02);
    parts.add(
      tubeGeometry(
        [
          [x, f.y(s.belt), zs + 0.1],
          [x - 0.02, f.y(s.cowl + 0.1), zs + 0.05],
          [x + 0.06, f.y(s.roof + 0.04), zs - 0.15],
        ],
        0.045,
        14,
        10,
      ),
      sharedMaterials.plastic(),
    );
  }
  if (s.extras.includes('spare') && detail < 2) {
    // Spare wheel strapped flat in the bed: tyre, rim and hub.
    const zs = model.zRear + 0.62,
      ys = model.topY(zs) + f.radius * 0.26;
    const tyre = new T.TorusGeometry(f.radius * 0.76, f.radius * 0.25, 14, detail === 0 ? 40 : 16);
    parts.add(tyre.rotateX(Math.PI / 2), sharedMaterials.plastic(), placed(0, ys, zs));
    const rim = new T.CylinderGeometry(f.radius * 0.56, f.radius * 0.56, f.radius * 0.36, 24);
    parts.add(rim, sharedMaterials.rim(0x1a1b1d), placed(0, ys, zs));
    for (const side of [-1, 1])
      parts.add(
        roundedBox(0.04, 0.012, f.radius * 2.1, 0.004, 1),
        sharedMaterials.plastic(),
        placed(side * 0.12, ys + f.radius * 0.26, zs),
      );
  }
  if (s.extras.includes('cage') && s.style === 'truck' && detail < 2) {
    // Exposed bed cage: tubes from the cab roof to the tail, shock towers.
    const steel = sharedMaterials.steel(),
      y1 = f.y(s.roof) - 0.04,
      zt = model.zRear + 0.12,
      yt = model.topY(zt) + 0.32;
    for (const side of [-1, 1]) {
      const x1 = side * hw(zRR) * s.roofWidth * 0.85,
        xt = side * hw(zt) * 0.72;
      parts.add(
        tubeGeometry(
          [
            [x1, y1, zRR + 0.06],
            [x1 * 1.05, y1 - 0.08, zRR - 0.4],
            [xt, yt, zt],
          ],
          0.026,
          20,
          8,
        ),
        steel,
      );
      parts.add(
        rodGeometry(
          new T.Vector3(xt, yt, zt),
          new T.Vector3(xt, model.topY(zt) - 0.02, zt - 0.05),
          0.024,
          8,
        ),
        steel,
      );
      const zr = f.rearAxle;
      parts.add(
        rodGeometry(
          new T.Vector3(side * hw(zr) * 0.55, model.topY(zr) - 0.05, zr + 0.08),
          new T.Vector3(side * hw(zr) * 0.68, model.topY(zr) + 0.42, zr + 0.18),
          0.045,
          12,
        ),
        sharedMaterials.chrome(),
      );
    }
    parts.add(
      rodGeometry(
        new T.Vector3(-hw(zt) * 0.72, yt, zt),
        new T.Vector3(hw(zt) * 0.72, yt, zt),
        0.026,
        8,
      ),
      steel,
    );
    for (const x of [-0.35, 0, 0.35])
      parts.add(
        roundedBox(0.09, 0.07, 0.05, 0.015, 2),
        mats.tail,
        placed(x * hw(zt), yt + 0.02, zt - 0.03),
      );
  }
  if (s.extras.includes('cage') && detail === 0 && !openCockpit && s.style !== 'truck' && !cabin) {
    // Roll cage visible through the glass (a cabin builds the full cage).
    const y0 = model.topY(zRR) - 0.05,
      y1 = f.y(s.roof) - 0.07;
    for (const side of [-1, 1]) {
      const x0 = side * hw(zRR) * 0.62,
        x1 = side * hw(zRR) * s.roofWidth * 0.85;
      parts.add(
        rodGeometry(new T.Vector3(x0, y0, zRR + 0.05), new T.Vector3(x1, y1, zRR + 0.05), 0.02, 8),
        sharedMaterials.steel(),
      );
      parts.add(
        rodGeometry(
          new T.Vector3(x1, y1, zRR + 0.05),
          new T.Vector3(x1 * 0.95, y1 - 0.02, zRF - 0.05),
          0.02,
          8,
        ),
        sharedMaterials.steel(),
      );
    }
  }
  if (s.style === 'roadster' && s.bonnetPress) {
    addRoadsterScreen(parts, model, mats, glassMaterial, lod, detail);
  } else if (openCockpit && detail < 2) {
    // Low screen and roll hoop (racing); a road roadster without a cage has
    // a taller framed screen and no hoop.
    const racing = s.style !== 'roadster' || s.extras.includes('cage');
    const zw = zWs + 0.02,
      yw = model.topY(zw);
    const screen = roundedBox(hw(zw) * 1.5, racing ? 0.22 : 0.36, 0.008, 0.004, 1);
    parts.add(
      screen,
      glassMaterial,
      placed(0, yw + (racing ? 0.1 : 0.16), zw, racing ? -0.45 : -0.62),
    );
    if (!racing)
      parts.add(
        roundedBox(hw(zw) * 1.52, 0.03, 0.03, 0.01, 1),
        sharedMaterials.trim(),
        placed(0, yw + 0.33, zw - 0.1),
      );
    const zh = zRW + 0.12,
      yh = model.topY(zh);
    if (racing)
      parts.add(
        tubeGeometry(
          [
            [-0.32, yh - 0.02, zh],
            [-0.3, yh + 0.38, zh - 0.04],
            [0.3, yh + 0.38, zh - 0.04],
            [0.32, yh - 0.02, zh],
          ],
          0.022,
          20,
          8,
        ),
        sharedMaterials.steel(),
      );
  }
  extraFurniture(parts, model, mats, detail, lod);
  if (detailedFestival) buildFestivalDetail(parts, model, mats, detail, lod, gh, glazing);
  if (detail === 2 && mats.reverse) addFarReversingOptics(parts, model, mats.reverse);
  if (cabin) addFestivalRegistration(parts, model, cabin.def.id, detail);
  // Interior (near LOD): the cabin shell merges into this LOD's draws; its
  // detail, helmet and turning wheel are groups of their own (interior.ts).
  if (detail === 0 && cabin && cell) {
    const opening: CabinOpening = {
      rear: cell.rear,
      front: cell.front,
      doorFront: s.bonnetPress ? zWs - 0.018 : undefined,
      floor: cell.floor,
      edge: (z) => model.cabinEdge(Math.min(z, zWs - 0.005)),
    };
    const zm = zWs - 0.14,
      ym = model.topY(zm) + 0.08;
    lod.cabin = buildClosedCabin({
      layout: cabin.layout,
      def: cabin.def,
      mats,
      shell: parts,
      lod,
      opening,
      model,
      greenhouse: gh,
      mirrorFeeds,
      mirrorAt: s.mirrors && !mirrorFeeds
        ? [-1, 1].map((side) => [side * (hw(zm) * 0.8 + 0.08), ym, zm - 0.049] as const)
        : [],
    });
  }
  void rr;
  const bondedVisor = s.wing?.kind === 'roof' && s.windowForm === 'hatch' && gh;
  if (bondedVisor && s.wing) addHatchVisor(parts, bondedVisor, s.wing, mats, detail);
  for (const mesh of parts.build(lod.group, detail === 0))
    if (!Array.isArray(mesh.material) && mesh.material.userData.vehicleLampLens)
      mesh.castShadow = false;
  if (lod.cabin)
    lod.group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const m = o.material;
      if (o.name === 'Cabin glass' || (!Array.isArray(m) && m.userData.vehicleGlass)) {
        o.castShadow = false;
        lod.cabin!.glass.push(o);
      }
    });
  if (s.wing && !bondedVisor) {
    const built = wing(parts, model, s.wing, mats, detail, detailedFestival);
    if (built) {
      const g = new T.Group();
      g.name = 'Rear wing (detachable)';
      built.build(g, detail === 0);
      lod.group.add(g);
      lod.rear.push(g);
    }
    parts.build(lod.group, detail === 0);
  }
  if (s.frontSweep || s.rearSweep) {
    const transformed = new Set<T.BufferGeometry>();
    lod.group.traverse((node) => {
      // The articulated driver stores normalized limb coordinates. Only
      // geometry authored in car space can enter an exterior body warp.
      // GT wing saddles are projected onto the deck at assembly. Keep the
      // transverse foil rigid when the surrounding quarter panels wrap.
      if (!(node instanceof T.Mesh) || node.userData.driverLimb ||
          (s.gtModel && node.parent?.name==='Rear wing (detachable)') ||
          node === lod.wipers?.mesh || transformed.has(node.geometry))
        return;
      transformed.add(node.geometry);
      warpFestivalNose(node.geometry, model, detail);
      warpFestivalRear(node.geometry, model, detail);
    });
  }
}
/** Catalogue-growth furniture: extractor fans, dive planes, a rally lamp
 * pod, a bonnet scoop and fender louvres (each only when the sheet asks). */
function extraFurniture(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
  lod: BuiltLod,
) {
  const { f, s } = model;
  const has = (e: ClosedSheet['extras'][number]) => s.extras.includes(e);
  const hw = (z: number) => model.halfWidth(z);
  const grille = sharedMaterials.grille(),
    carbon = sharedMaterials.carbon(),
    sides = detail === 0 ? 28 : detail === 1 ? 14 : 8;
  if (has('fan')) {
    // Two extractor fans in a shroud across the tail, blades behind a grille.
    const zf = model.zRear + 0.02,
      yf = f.y(s.floor) + Math.min(0.3, (s.tail - s.floor) * 0.45),
      r = Math.min(0.24, hw(model.zRear) * 0.42);
    for (const side of [-1, 1]) {
      const x = side * r * 1.08;
      parts.add(
        new T.CylinderGeometry(r + 0.025, r + 0.025, 0.08, sides, 1, true).rotateX(Math.PI / 2),
        sharedMaterials.plastic(),
        placed(x, yf, zf),
      );
      parts.add(new T.CircleGeometry(r, sides).rotateY(Math.PI), grille, placed(x, yf, zf - 0.035));
      if (detail < 2)
        for (let k = 0; k < 6; k++)
          // Hub, then the blade's angular slot, its radial offset and pitch.
          parts.add(
            roundedBox(0.05, r * 0.9, 0.012, 0.004, 1),
            sharedMaterials.steel(),
            placed(x, yf, zf - 0.02, 0, 0, (k / 6) * Math.PI * 2).multiply(
              placed(0, r * 0.45, 0, 0, 0.35),
            ),
          );
    }
  }
  if (has('canards') && detail < 2)
    for (const side of [-1, 1])
      for (const [dz, dy] of [
        [0.18, 0.04],
        [0.32, 0.12],
      ] as const) {
        const z = model.zFront - dz,
          plane = aerofoil(0.16, 0.08, 0.02, 0.2, detail === 0 ? 8 : 4);
        const front = new T.Mesh(
          plane.applyMatrix4(placed(side * (hw(z) + 0.06), f.y(s.nose * 0.7) + dy, z, 0.18)),
          carbon,
        );
        front.castShadow = detail === 0;
        front.name = 'Dive plane (detachable)';
        lod.group.add(front);
        lod.front.push(front);
      }
  if (has('lamp-pod')) {
    // Four round driving lamps on a bar ahead of the grille.
    const zl = model.zFront + 0.03,
      yl = f.y(s.nose) + 0.05;
    parts.add(
      roundedBox(hw(zl) * 1.3, 0.03, 0.03, 0.01, 1),
      sharedMaterials.steel(),
      placed(0, yl - 0.09, zl - 0.02),
    );
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * hw(zl) * 0.34;
      parts.add(
        new T.CylinderGeometry(0.085, 0.085, 0.07, sides).rotateX(Math.PI / 2),
        sharedMaterials.trim(),
        placed(x, yl, zl),
      );
      parts.add(new T.CircleGeometry(0.075, sides), mats.head, placed(x, yl, zl + 0.036));
    }
  }
  if (has('bonnet-scoop')) {
    const zs = f.frontAxle - 0.25,
      ys = model.surfaceY(zs, 0);
    parts.add(roundedBox(0.5, 0.08, 0.62, 0.03, 2), mats.paint, placed(0, ys + 0.02, zs));
    parts.add(roundedBox(0.42, 0.05, 0.02, 0.01, 1), grille, placed(0, ys + 0.03, zs + 0.31));
  }
  if (has('louvres') && detail < 2)
    for (const side of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const zl = f.frontAxle - 0.08 + k * 0.07,
          xl = hw(zl) * 0.78;
        parts.add(
          roundedBox(0.22, 0.012, 0.025, 0.004, 1),
          grille,
          placed(side * xl, model.surfaceY(zl, xl) + 0.004, zl),
        );
      }
}
function addDetachable(
  lod: BuiltLod,
  geometry: T.BufferGeometry,
  material: T.Material,
  matrix: T.Matrix4,
) {
  geometry.applyMatrix4(matrix);
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'Front element (detachable)';
  lod.group.add(mesh);
  return [mesh];
}
