import { GP_FENDER_ISLAND } from './gp-appearance.ts';
import { gpAerofoil } from './gp-aerofoil.ts';
import { gpFairingOutlet } from './gp-fairing-outlet.ts';
import { installGpFairingWear } from './gp-fairing-wear.ts';
import * as T from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BikeMaterials } from './bike.ts';
import type { RiderDetail } from './rider.ts';
import { canvasTexture } from './geometry.ts';
import { liveryScheme } from './car-livery.ts';
import {
  BRAND_ART,
  drawMark,
  drawWordmark,
  fitHeight,
  type WordmarkStyle,
} from './studio/brand-atlas.ts';
import { tagWeatherSurface } from './weather-presentation.ts';
import { CARBON_FINISHES, carbonMaterial } from './materials.ts';
import carbonWeave from '../shaders/carbon.frag?raw';
import carbonNormal from '../shaders/carbon-normal.frag?raw';
import { bikeSurfaceMaps } from './bike-surface-detail.ts';
import { installSsrMask } from './ultra/ssr-mask.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';
import { GP_PANEL_RELIEF, installGpPanelRelief } from './gp-panel-relief.ts';
import {
  GP_LIVERY_FRAME,
  installShellInterior,
  hemShellEdges,
  liveryUv,
  shellPanelGeometry,
  type P3,
  type ShellPanel,
} from './gp-race-shell.ts';

/** GP race shell (R6). Replaces the inflated earlier GP fairings with the
 * long, low, sharp-nosed proportions of the supplied MotoGP 26 references
 * (REF 001, 003, 018, 028, 046, 056, 060): a pointed nose over the front
 * tyre, a tall bubble screen, box wings on the nose cheeks, flat creased
 * flanks with exit louvres, a low belly pan, a narrow seat and a high tail.
 * All geometry is original and procedural; liveries are original artwork.
 *
 * Frame: BikeModel's sprung CG frame (+Z forward, road at y = -0.62 for the
 * GP prototypes, front axle at z = +0.70, steering head top near y = 0.31). */
export type GpShellVariant = 'gpr1' | 'gpr2' | 'sport';

/** Original racing number shared by the machine and its rider's kit. */
export function gpRaceNumber(entrant: number) {
  return (entrant % 98) + 2;
}

/** Front tyre clearance: inside the fork (|x| < 0.16) the skin must clear
 * the fully compressed (125 mm) tyre and fender; outside it, the side
 * silhouette keeps a tight gap to the static tyre, as on the reference bikes. */
const AXLE_STATIC = new T.Vector2(0.7, -0.32);
const AXLE_COMPRESSED = new T.Vector2(0.7 - 0.125 * Math.sin(0.42), -0.32 + 0.125 * Math.cos(0.42));
export function gpFrontTyreExclusion(p: T.Vector3) {
  const dz0 = p.z - AXLE_STATIC.x,
    dy0 = p.y - AXLE_STATIC.y;
  if (dz0 * dz0 + dy0 * dy0 < 0.325 * 0.325) return true;
  if (Math.abs(p.x) >= 0.165) return false;
  const dz = p.z - AXLE_COMPRESSED.x,
    dy = p.y - AXLE_COMPRESSED.y;
  return dz * dz + dy * dy < 0.335 * 0.335;
}

interface Section {
  z: number;
  /** Half-section columns (x, y[, dz]) from the upper edge to the lower edge. */
  c: readonly (readonly [number, number] | readonly [number, number, number])[];
}
function net(sections: readonly Section[]): P3[][] {
  return [...sections]
    .sort((a, b) => a.z - b.z)
    .map((s) => s.c.map(([x, y, dz = 0]) => [x, y, s.z + dz] as P3));
}

/** Nose, upper fairing, flanks and belly pan, one continuous moulding per
 * side. Columns: 0 upper edge, 1 shoulder, 2 shoulder fold, 3-5 flank,
 * 6 belly fold, 7 belly side, 8 keel. */
function bodyNet(variant: GpShellVariant): P3[][] {
  const r2 = variant === 'gpr2';
  // GP-R2: a blunter, wider nose and a taller brow; the same chassis behind.
  const n = r2 ? 1.07 : 1;
  const nose = (y: number) => (r2 ? y * 1.04 : y);
  // Upper sections are arches: a narrow brow over the screen base widening
  // to the cheek fold, as in the tall front views of REF 028, 047 and 060.
  const sections: Section[] = [
    {
      // Rear edge, raked forward at the top like the reference side panels.
      z: -0.1,
      c: [
        [0.163, 0.03, 0.0],
        [0.186, 0.0, -0.01],
        [0.2, -0.045, -0.02],
        [0.212, -0.13, -0.04],
        [0.216, -0.24, -0.07],
        [0.204, -0.38, -0.1],
        [0.178, -0.475, -0.13],
        [0.1, -0.528, -0.15],
        [0, -0.54, -0.16],
      ],
    },
    {
      z: 0.0,
      c: [
        [0.168, 0.1],
        [0.192, 0.07],
        [0.208, 0.03],
        [0.226, -0.07],
        [0.234, -0.19],
        [0.224, -0.34],
        [0.2, -0.462],
        [0.112, -0.534],
        [0, -0.547],
      ],
    },
    {
      z: 0.13,
      c: [
        [0.171, 0.185],
        [0.198, 0.152],
        [0.218, 0.1],
        [0.24, -0.01],
        [0.25, -0.14],
        [0.236, -0.31],
        [0.21, -0.448],
        [0.118, -0.528],
        [0, -0.543],
      ],
    },
    {
      // Behind the screen the upper edge dives under the clip-ons: the bars,
      // levers and reservoirs sweep through an open pocket at racing lock.
      z: 0.27,
      c: [
        [0.17, 0.2],
        [0.198, 0.178],
        [0.222, 0.135],
        [0.246, 0.035],
        [0.258, -0.1],
        [0.243, -0.27],
        [0.216, -0.425],
        [0.12, -0.512],
        [0, -0.527],
      ],
    },
    {
      z: 0.4,
      c: [
        [0.176, 0.195],
        [0.204, 0.172],
        [0.228, 0.13],
        [0.249, 0.04],
        [0.259, -0.07],
        [0.243, -0.235],
        [0.215, -0.385],
        [0.118, -0.47],
        [0, -0.485],
      ],
    },
    {
      z: 0.46,
      c: [
        [0.17, 0.198],
        [0.196, 0.178],
        [0.222, 0.135],
        [0.245, 0.045],
        [0.255, -0.05],
        [0.24, -0.2],
        [0.211, -0.345],
        [0.114, -0.425],
        [0, -0.44],
      ],
    },
    {
      // Upper fairing rear edge and screen base.
      z: 0.52,
      c: [
        [0.142, 0.302],
        [0.162, 0.29],
        [0.186, 0.242],
        [0.224, 0.126],
        [0.246, 0.0],
        [0.232, -0.155],
        [0.205, -0.295],
        [0.108, -0.365],
        [0, -0.38],
      ],
    },
    {
      z: 0.57,
      c: [
        [0.125 * n, 0.298],
        [0.148 * n, 0.288],
        [0.172 * n, 0.245],
        [0.212 * n, 0.14],
        [0.236 * n, 0.02],
        [0.226 * n, -0.12],
        [0.2, -0.24],
        [0.105, -0.3],
        [0, -0.315],
      ],
    },
    {
      z: 0.67,
      c: [
        [0.085 * n, 0.287],
        [0.112 * n, 0.278],
        [0.14 * n, nose(0.242)],
        [0.183 * n, 0.15],
        [0.212 * n, 0.06],
        [0.208 * n, -0.02],
        [0.19 * n, -0.1],
        [0.1, -0.145],
        [0, -0.155],
      ],
    },
    {
      z: 0.79,
      c: [
        [0.004, nose(0.26)],
        [0.05 * n, nose(0.25)],
        [0.088 * n, nose(0.216)],
        [0.135 * n, 0.15],
        [0.168 * n, 0.08],
        [0.168 * n, 0.025],
        [0.15 * n, -0.02],
        [0.075, -0.042],
        [0, -0.048],
      ],
    },
    {
      z: 0.855,
      c: [
        [0, nose(0.215)],
        [0.035 * n, nose(0.208)],
        [0.065 * n, nose(0.184)],
        [0.098 * n, 0.135],
        [0.124 * n, 0.088],
        [0.122 * n, 0.052],
        [0.105 * n, 0.026],
        [0.052, 0.013],
        [0, 0.01],
      ],
    },
    {
      z: r2 ? 0.915 : 0.92,
      c: [
        [0, nose(0.15)],
        [0.02 * n, nose(0.146)],
        [0.038 * n, nose(0.132)],
        [0.06 * n, 0.105],
        [0.078 * n, 0.08],
        [0.076 * n, 0.06],
        [0.064 * n, 0.046],
        [0.032, 0.038],
        [0, 0.036],
      ],
    },
    {
      z: r2 ? 0.955 : 0.968,
      c: [
        [0, 0.094],
        [0.008, 0.093],
        [0.015, 0.09],
        [0.022, 0.083],
        [0.026, 0.075],
        [0.025, 0.067],
        [0.02, 0.062],
        [0.01, 0.059],
        [0, 0.058],
      ],
    },
  ];
  if (variant === 'sport') return net(sections);
  // Continue the flank into the inlet shoulder. The last station is the
  // actual mould parting line shared with the inner duct at every LOD.
  const exterior = net(sections.slice(0, -2));
  // Build a sloped brow above the intake. The number must occupy the area
  // visible to a forward camera as well as the area visible from above.
  for (const station of exterior) {
    const z = station[0][2];
    const lift = .025 * Math.max(0, 1 - Math.abs(z - .802) / .126);
    for (let i = 0; i < 3; i++) {
      const [x,y,forward] = station[i];
      station[i] = [x, y + lift * (1 - i * .32), forward];
    }
  }
  const rim = inletPerimeter(variant);
  const shoulder: P3[] = rim.map(([x, y, z]) => [
    x * 1.17, 0.123 + (y - 0.123) * 1.32, z - 0.043,
  ]);
  return [...exterior, shoulder, rim];
}

/** Fuel tank and airbox cover under the rider's chest, closing the opening
 * between the flank upper edges. Columns: crown to the hidden lower edge. */
function tankNet(variant: GpShellVariant): P3[][] {
  // Measured from the sprung origin. The prototype cover has a saddle
  // behind the filler to support the forearms and a lower sternum pocket.
  // The road mould keeps its deeper fuel cell and taller shoulders.
  const sport = variant === 'sport', h = variant === 'gpr2' ? .985 : 1;
  const station = (z: number, xs: number[], road: number[], race: number[]): Section => ({
    z,
    c: xs.map((x, j) => [x, sport ? road[j] : race[j] * h] as const),
  });
  return net([
    station(-.21, [0,.06,.098,.118,.12,.11],
      [.272,.270,.262,.228,.170,.120], [.268,.265,.258,.228,.170,.120]),
    station(-.10, [0,.075,.118,.142,.146,.14],
      [.318,.316,.304,.255,.170,.090], [.293,.291,.276,.241,.170,.090]),
    station(.03, [0,.085,.13,.157,.162,.158],
      [.370,.367,.352,.290,.200,.110], [.326,.322,.298,.257,.200,.110]),
    station(.15, [0,.085,.13,.157,.163,.16],
      [.392,.389,.372,.310,.240,.170], [.357,.353,.328,.276,.240,.170]),
    station(.25, [0,.072,.11,.134,.142,.14],
      [.386,.382,.362,.310,.250,.190], [.353,.350,.322,.280,.250,.190]),
    station(.31, [0,.05,.078,.096,.104,.10],
      [.352,.348,.332,.295,.250,.200], [.320,.316,.302,.269,.250,.200]),
  ]);
}

/** Seat base, tail hump and undertail in one moulding. Columns: crown,
 * shoulder, upper fold, side, lower fold, underside, keel. */
function tailNet(variant: GpShellVariant): P3[][] {
  const r2 = variant === 'gpr2';
  const hump = r2 ? 0.78 : 1;
  const top = (y: number) => 0.262 + (y - 0.262) * hump;
  const road: Section[] = [
    { z: -.955, c: [[0,.386,-.008],[.03,.384,-.006],[.049,.366,-.004],
      [.051,.344,-.003],[.045,.319,.005],[.029,.31,.011],[0,.304,.014]] },
    { z: -.905, c: [[0,.402],[.043,.396],[.062,.384],[.064,.347],[.056,.303],[.035,.284],[0,.273]] },
    { z: -.78, c: [[0,.416],[.049,.415],[.072,.402],[.076,.33],[.073,.244],[.046,.225],[0,.221]] },
    { z: -.63, c: [[0,.39],[.055,.388],[.084,.374],[.087,.305],[.084,.221],[.055,.196],[0,.192]] },
  ];
  // Across the aft edge the shoulders sweep behind the chin. The negative
  // space below this lip is visible from a following rider's eye height.
  const width = r2 ? 1.11 : 1;
  const sculpt = (z: number, points: ReadonlyArray<readonly [number, number, number]>): Section => ({
    z, c: points.map(([x, y, sweep]) => [x * width, top(y), sweep] as const),
  });
  const prototype: Section[] = [
    sculpt(-.958, [[0,.376,-.012],[.030,.374,-.016],[.048,.361,-.011],
      [.051,.348,-.002],[.043,.332,.003],[.026,.326,.005],[0,.324,.005]]),
    sculpt(-.895, [[0,.401,-.010],[.041,.395,-.014],[.061,.379,-.005],
      [.063,.356,.008],[.051,.321,.013],[.030,.301,.018],[0,.298,.020]]),
    sculpt(-.775, [[0,.419,0],[.052,.410,-.004],[.073,.386,-.009],
      [.076,.347,-.001],[.065,.298,.010],[.039,.267,.017],[0,.260,.020]]),
    sculpt(-.63, [[0,.389,0],[.057,.383,-.002],[.083,.368,-.007],
      [.087,.312,-.006],[.079,.261,0],[.049,.216,.006],[0,.203,.009]]),
  ];
  return net([
    ...(variant === 'sport' ? road : prototype),
    {
      z: -0.53,
      c: [
        [0, top(0.31)],
        [0.063, top(0.308)],
        [0.092, top(0.296)],
        [0.097, 0.25],
        [0.095, 0.188],
        [0.063, 0.164],
        [0, 0.159],
      ],
    },
    {
      z: -0.34,
      c: [
        [0, 0.262],
        [0.079, 0.26],
        [0.115, 0.252],
        [0.123, 0.212],
        [0.121, 0.155],
        [0.084, 0.128],
        [0, 0.122],
      ],
    },
    {
      z: -0.2,
      c: [
        [0, 0.262],
        [0.09, 0.258],
        [0.13, 0.247],
        [0.14, 0.2],
        [0.14, 0.13],
        [0.1, 0.1],
        [0, 0.095],
      ],
    },
  ]);
}

/** The rear wall carries the lamp. Its face is inside the fairing on both
 * machines; placing the lenses in world-aligned boxes on the lip hides the
 * depth of the opening at chase distance. */
export const GP_TAIL_LAMP_Z = -.928;
export function gpTailLampY(r2: boolean) {
  return r2 ? .262 + (.348 - .262) * .78 : .348;
}

function tailLampPocket(rim: P3[], r2: boolean, cols: number) {
  const lampY = gpTailLampY(r2);
  const back = rim.map(([x, y]): P3 => [x * .82, lampY + (y - lampY) * .73, GP_TAIL_LAMP_Z]);
  const roll = rim.map(([x, y, z]): P3 => [x * .96, lampY + (y - lampY) * .92, z + .0028]);
  // From the back wall toward the rim, so the visible normals face inward.
  return shellPanelGeometry({
    name: 'GP tail lamp recess', net: [back, roll, rim],
    creases: [2, 4], rows: 1, cols, caps: { start: true },
  });
}

/** Thin padded seat on the tail crown. */
function seatNet(): P3[][] {
  return net([
    {
      z: -0.53,
      c: [
        [0, 0.296],
        [0.06, 0.295],
        [0.095, 0.29],
        [0.108, 0.278],
      ],
    },
    {
      z: -0.44,
      c: [
        [0, 0.284],
        [0.07, 0.283],
        [0.108, 0.278],
        [0.122, 0.264],
      ],
    },
    {
      z: -0.3,
      c: [
        [0, 0.281],
        [0.075, 0.28],
        [0.115, 0.274],
        [0.13, 0.258],
      ],
    },
    {
      z: -0.2,
      c: [
        [0, 0.284],
        [0.07, 0.283],
        [0.108, 0.276],
        [0.122, 0.26],
      ],
    },
  ]);
}

/** Transmissive bubble from the nose's open upper edge to its free top
 * edge. Columns: base on the fairing edge, side, upper side, crown. */
function screenNet(variant: GpShellVariant, scale = 1): P3[][] {
  const tall = (variant === 'gpr2' ? 0.95 : 1) * scale;
  const crown = (y: number) => 0.3 + (y - 0.3) * tall;
  return net([
    {
      z: 0.52,
      c: [
        [0.142, 0.302],
        [0.137, 0.385],
        [0.102, crown(0.468)],
        [0, crown(0.505)],
      ],
    },
    {
      z: 0.575,
      c: [
        [0.125, 0.299],
        [0.12, 0.37],
        [0.09, crown(0.444)],
        [0, crown(0.478)],
      ],
    },
    {
      z: 0.63,
      c: [
        [0.11, 0.294],
        [0.105, 0.35],
        [0.078, crown(0.412)],
        [0, crown(0.44)],
      ],
    },
    {
      z: 0.7,
      c: [
        [0.076, 0.282],
        [0.073, 0.318],
        [0.054, crown(0.357)],
        [0, crown(0.377)],
      ],
    },
    {
      z: 0.755,
      c: [
        [0.032, 0.267],
        [0.031, 0.285],
        [0.023, crown(0.304)],
        [0, crown(0.314)],
      ],
    },
    {
      z: 0.788,
      c: [
        [0.005, 0.259],
        [0.005, 0.261],
        [0.004, 0.263],
        [0, 0.264],
      ],
    },
  ]);
}

/** Inner upper fairing (REF 017, 074, 088): the carbon cockpit floor inside
 * the nose, between the screen's base edges, that frames the race TFT from
 * the rider's eye. Its rear lip stays ahead of everything the steering
 * sweeps at racing lock and full fork travel (fork tubes, clamp, hoses;
 * z >= 0.545, checked in tests/gp-race-shell.test.ts); it dips under the
 * dash so the display stands proud of it. Columns: centre line to the
 * screen-base edge (faces up). */
export function gpInnerFairingNet(): P3[][] {
  return net([
    {
      z: 0.545,
      c: [
        [0, 0.276],
        [0.048, 0.278],
        [0.091, 0.286],
        [0.128, 0.296],
      ],
    },
    {
      z: 0.575,
      c: [
        [0, 0.274],
        [0.045, 0.277],
        [0.085, 0.285],
        [0.12, 0.295],
      ],
    },
    {
      z: 0.63,
      c: [
        [0, 0.272],
        [0.04, 0.275],
        [0.075, 0.282],
        [0.105, 0.29],
      ],
    },
    {
      z: 0.7,
      c: [
        [0, 0.266],
        [0.025, 0.268],
        [0.05, 0.272],
        [0.072, 0.278],
      ],
    },
  ]);
}

/** Ram-air duct face under the cockpit floor's rear lip: the dark airbox
 * entry that, on the real machines, fills the view between the dash and the
 * steering head (REF 017). Without it the onboard lens saw the road through
 * the open nose. It stands just ahead of the steering sweep and above the
 * hoses' and fender's paths at racing lock and full fork travel. */
export const GP_DUCT_FACE = Object.freeze({
  z: 0.585,
  top: 0.275,
  bottom: 0.17,
  halfWidth: 0.118,
});

/** Cockpit floor plus duct face, one satin-carbon geometry. */
export function gpInnerFairingGeometry(rows: number, cols: number) {
  const floor = shellPanelGeometry({
    name: 'GP inner upper fairing',
    net: gpInnerFairingNet(),
    rows,
    cols,
  });
  // An exactly vertical quad facing the rider (-Z), authored from vertices
  // (a rotated plane carries ~1e-16 tilt that column rasters read as a lid).
  const d = GP_DUCT_FACE,
    face = new T.BufferGeometry();
  face.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        [-d.halfWidth, d.top],
        [d.halfWidth, d.top],
        [-d.halfWidth, d.bottom],
        [d.halfWidth, d.bottom],
      ].flatMap(([x, y]) => [x, y, d.z]),
      3,
    ),
  );
  face.setAttribute(
    'normal',
    new T.Float32BufferAttribute([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3),
  );
  face.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  face.setIndex([0, 1, 2, 1, 3, 2]);
  const merged = mergeGeometries([floor, face], false)!;
  floor.dispose();
  face.dispose();
  merged.name = 'GP inner upper fairing and duct face';
  return merged;
}

function mirrorGeometry(g: T.BufferGeometry) {
  const m = g.clone();
  m.scale(-1, 1, 1);
  const index = m.index!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  m.computeVertexNormals();
  return m;
}
function pair(g: T.BufferGeometry) {
  const opposite = mirrorGeometry(g);
  const merged = mergeGeometries([g, opposite], false)!;
  opposite.dispose();
  g.dispose();
  return merged;
}

/** The GP-R1 carries two swept upright tail strakes. The wider, lower GP-R2
 * uses a shallow outboard shelf on each tail shoulder. Roots enter the tail
 * mould behind the saddle; the tapered tips remain clear of the rider. */
function tailFoils(variant: 'gpr1' | 'gpr2', detail: RiderDetail) {
  const upright = variant === 'gpr1';
  const path: P3[] = upright
    ? [[.041,.389,-.754],[.063,.400,-.789],[.082,.433,-.849],[.085,.445,-.891]]
    : [[.052,.324,-.761],[.082,.340,-.787],[.116,.342,-.823],[.135,.332,-.862]];
  const segments = detail === 'high' ? 6 : detail === 'mid' ? 4 : 2;
  const sides = detail === 'high' ? 8 : detail === 'mid' ? 6 : 4;
  return pair(gpAerofoil(path, upright ? .153 : .147, .091, segments, sides, upright ? .031 : .046));
}

/** Nose box wings: an upper blade from the cheek out to an end plate that
 * turns down and returns as a lower blade, enclosing an open box. */
function boxWings(variant: GpShellVariant, detail: RiderDetail): T.BufferGeometry {
  const high = detail === 'high';
  const r2 = variant === 'gpr2';
  const z = r2 ? 0.72 : 0.755;
  const loop: P3[] = r2
    ? [
        [0.17, 0.105, z + 0.01],
        [0.25, 0.115, z],
        [0.292, 0.1, z - 0.01],
        [0.31, 0.06, z - 0.015],
        [0.3, 0.012, z - 0.02],
        [0.262, 0.001, z - 0.026],
        [0.188, 0.032, z - 0.05],
      ]
    : [
        [0.173, 0.094, z - 0.042],
        [0.238, 0.098, z + 0.01],
        [0.278, 0.084, z],
        [0.298, 0.05, z - 0.005],
        [0.29, 0.012, z - 0.01],
        [0.258, 0.001, z - 0.026],
        [0.179, 0.029, z - 0.058],
      ];
  const far = detail === 'far';
  const wing = gpAerofoil(
    loop,
    r2 ? 0.15 : 0.135,
    0.12,
    high ? 28 : far ? 7 : 12,
    high ? 10 : far ? 4 : 6,
  );
  // The enamel rolls over the leading nose and outer endplate. The downward
  // face exposes the moulded laminate. Bake the boundary in the unposed foil
  // so it follows the bike through full lean and on both mirrored cheeks.
  const normals = wing.getAttribute('normal');
  const underside = new Uint8Array(normals.count);
  for (let i = 0; i < underside.length; i++)
    underside[i] = Math.round(255 * T.MathUtils.smoothstep(-normals.getY(i), 0.22, 0.78));
  wing.setAttribute('gpFoilCarbon', new T.Uint8BufferAttribute(underside, 1, true));
  if (far) return pair(wing);
  // Inner slat: a short third element between the blades (REF 056, 060).
  const slat = gpAerofoil(
    r2
      ? [
          [0.182, 0.05, z - 0.012],
          [0.255, 0.052, z - 0.005],
          [0.288, 0.045, z - 0.01],
        ]
      : [
          [0.174, 0.045, z - 0.042],
          [0.24, 0.047, z + 0.005],
          [0.276, 0.042, z],
        ],
    0.085,
    0.1,
    high ? 8 : 4,
    high ? 8 : 6,
  );
  slat.setAttribute(
    'gpFoilCarbon',
    new T.Uint8BufferAttribute(
      new Uint8Array(slat.getAttribute('position').count).fill(255),
      1,
      true,
    ),
  );
  const both = mergeGeometries([wing, slat], false)!;
  wing.dispose();
  slat.dispose();
  return pair(both);
}

/** Ground-effect side scoops low on the fairing behind the front tyre. */
function lowerScoops(variant: GpShellVariant, detail: RiderDetail): T.BufferGeometry {
  const high = detail === 'high';
  const r2 = variant === 'gpr2';
  const g = gpAerofoil(
    [
      [0.238, -0.12, 0.395],
      [0.262, -0.175, 0.38],
      [0.268, -0.235, 0.36],
      [0.252, -0.285, 0.34],
    ],
    r2 ? 0.16 : 0.14,
    0.14,
    high ? 14 : 6,
    high ? 10 : 6,
  );
  return pair(g);
}

/** The perimeter runs clockwise from the brow to the chin on the right half.
 * The R1 has a narrow, arched mouth and the R2 a wide, dipped brow with a
 * central vane. Offsetting the cheek aft gives the inlet a real plan shape. */
function inletPerimeter(variant: 'gpr1' | 'gpr2'): P3[] {
  const wide = variant === 'gpr2';
  const outline = wide
    ? [[0, .88], [.48, 1], [.82, .94], [.98, .73], [1, .49], [.93, .26], [.73, .075], [.38, .009], [0, 0]]
    : [[0, 1], [.47, .985], [.82, .89], [.97, .71], [1, .46], [.92, .22], [.72, .07], [.39, .008], [0, 0]];
  return outline.map(([u, v]) => [
    u * (wide ? .108 : .085),
    (wide ? .081 : .078) + v * (wide ? .088 : .105),
    (wide ? .956 : .966) - (wide ? .032 : .022) * u * u - .009 * (1 - v),
  ]);
}

/** A rolled lip turning into a rising, tapering air passage. Keep the inner
 * floor over the swept front tyre. The dark back wall is recessed far enough
 * that one can see the opposite wall in a three-quarter view. */
function prototypeIntake(variant: 'gpr1' | 'gpr2', cols: number) {
  const rim = inletPerimeter(variant);
  const inset = (width: number, height: number, dy: number, dz: number): P3[] =>
    rim.map(([x, y, z]) => [x * width, .13 + (y - .13) * height + dy, z + dz]);
  const duct = shellPanelGeometry({
    name: 'GP moulded ram-air duct', rows: 1, cols, creases: [2, 4, 6], ridge: true,
    net: [rim, inset(.97, .90, 0, .0015), inset(.91, .80, .001, -.006),
      inset(.78, .66, .010, -.047), inset(.71, .55, .024, -.106)],
    caps: { end: true },
  });
  if (variant === 'gpr1') return duct;
  const vane = gpAerofoil([[0, .081, .916], [0, .120, .913], [0, .165, .910]],
    .074, .088, 2, cols > 1 ? 8 : 4);
  const joined = mergeGeometries([duct, liveryUv(vane)], false)!;
  duct.dispose();
  vane.dispose();
  return joined;
}

/** Ram-air mouth under the nose tip: a dark recessed lip. */
function intakeMouth(variant: GpShellVariant, detail: RiderDetail): T.BufferGeometry {
  const r2 = variant === 'gpr2';
  const panel: ShellPanel = {
    name: 'GP ram-air mouth',
    rows: detail === 'high' ? 3 : 1,
    cols: detail === 'high' ? 3 : 1,
    net: net([
      {
        z: 0.9,
        c: [
          [0, 0.07],
          [0.04, 0.066],
          [0.062, 0.05],
          [0.058, 0.03],
          [0, 0.02],
        ],
      },
      {
        z: r2 ? 0.938 : 0.95,
        c: [
          [0, 0.074],
          [0.03, 0.071],
          [0.047, 0.058],
          [0.044, 0.044],
          [0, 0.04],
        ],
      },
    ]),
  };
  return shellPanelGeometry(panel);
}

/** Swingarm "spoon": a cupped carbon deflector under the arm ahead of the
 * rear tyre (REF 018, 030, 046). Swingarm frame: pivot at the origin, the
 * rear axle at z = -arm; it follows the tyre at a constant radius. */
export function gpSwingarmSpoon(arm: number, detail: RiderDetail): T.BufferGeometry {
  const rows = detail === 'high' ? 4 : 2,
    cols = detail === 'high' ? 3 : 1;
  const section = (angle: number, r: number, w: number): P3[] => {
    // angle: from straight ahead of the axle, turning down under the tyre.
    const z = -arm + Math.cos(angle) * r,
      y = -Math.sin(angle) * r;
    const lip = 0.035;
    // Lip first, keel last: with stations ascending along +Z this winds the
    // visible underside outward (down), the lip outward (sideways).
    return [
      [w + 0.01, y + lip, z + 0.01],
      [w, y + 0.006, z],
      [w * 0.6, y - 0.004, z],
      [0, y, z],
    ];
  };
  return shellPanelGeometry({
    name: 'GP swingarm spoon',
    net: [
      section(0.95, 0.37, 0.07),
      section(0.78, 0.372, 0.095),
      section(0.58, 0.375, 0.11),
      section(0.4, 0.378, 0.1),
    ],
    rows,
    cols,
    creases: [1],
  });
}

// ---- Livery -------------------------------------------------------------

type ZY = readonly [number, number];
const ATLAS = { w: 2048, h: 1024 };
function atlasPoint(side: 1 | -1, [z, y]: ZY): [number, number] {
  const f = GP_LIVERY_FRAME;
  const u = (z - f.zMin) / (f.zMax - f.zMin),
    v = (f.yMax - y) / (f.yMax - f.yMin);
  return [side > 0 ? (1 - u) * 1024 : 1024 + u * 1024, v * ATLAS.h];
}
const PX_PER_M = 1024 / (GP_LIVERY_FRAME.zMax - GP_LIVERY_FRAME.zMin);

/** Clearcoat (R), roughness (G) and metallic-flake share (B) of each painted
 * zone: the livery is a colour atlas plus this finish atlas sharing the same
 * side-view UVs, so ducts, seams and satin keels read as different surfaces,
 * not one gloss. Only the gloss livery carries flake; satin and matte do not. */
const FINISH = Object.freeze({
  gloss: '#ff47ff',
  satin: '#80a000',
  matte: '#00f000',
  grip: '#0ab900',
});
/** Metallic-pearl basecoat under the clear coat on gloss zones: aluminium
 * flake gives the colour its own broad tinted highlight beneath the sharp
 * clear-coat reflection (the two-lobe look of race paint in sun) and a
 * darker flop at grazing angles, where solid paint read as moulded plastic.
 * Sub-pixel sparkle is left out: it only aliases at race distance. */
export const GP_PAINT_FLAKE = Object.freeze({ metalness: 0.42 });
type Finish = keyof typeof FINISH;

/** What one pass over the livery draws: the colour atlas, the finish atlas, or
 * the height atlas (only elements that pass a `relief` value are drawn there). */
type LiveryLayer = 'colour' | 'finish' | 'relief';
const RELIEF_VALUE = (v: number) => `rgb(${v}, ${v}, ${v})`;

interface LiveryPen {
  poly(points: readonly ZY[], colour: string, finish?: Finish, relief?: number): void;
  line(
    points: readonly ZY[],
    width: number,
    colour: string,
    finish?: Finish,
    relief?: number,
  ): void;
  dots(points: readonly ZY[], radius: number, colour: string, relief?: number): void;
  text(
    value: string,
    at: ZY,
    height: number,
    width: number,
    colour: string,
    style?: WordmarkStyle,
  ): void;
  mark(brand: string, at: ZY, w: number, h: number, colour: string): void;
}

function pen(
  c: CanvasRenderingContext2D,
  side: 1 | -1,
  layer: LiveryLayer,
  accent: string,
): LiveryPen {
  const finishOnly = layer === 'finish',
    heightOnly = layer === 'relief';
  const path = (points: readonly ZY[]) => {
    c.beginPath();
    points.forEach((p, i) => {
      const [x, y] = atlasPoint(side, p);
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    });
  };
  return {
    poly(points, colour, finish = 'gloss', relief) {
      if (heightOnly && relief === undefined) return;
      path(points);
      c.closePath();
      c.fillStyle = heightOnly ? RELIEF_VALUE(relief!) : finishOnly ? FINISH[finish] : colour;
      c.fill();
    },
    line(points, width, colour, finish = 'gloss', relief) {
      if (heightOnly && relief === undefined) return;
      path(points);
      c.lineWidth = Math.max(1, width * PX_PER_M);
      c.lineJoin = 'round';
      c.strokeStyle = heightOnly ? RELIEF_VALUE(relief!) : finishOnly ? FINISH[finish] : colour;
      c.stroke();
    },
    dots(points, radius, colour, relief) {
      if (finishOnly || (heightOnly && relief === undefined)) return;
      c.fillStyle = heightOnly ? RELIEF_VALUE(relief!) : colour;
      for (const p of points) {
        const [x, y] = atlasPoint(side, p);
        c.beginPath();
        c.arc(x, y, Math.max(1, radius * PX_PER_M), 0, Math.PI * 2);
        c.fill();
      }
    },
    text(value, at, height, width, colour, style = { weight: 0.2, slant: 0.12, tracking: 0.08 }) {
      if (finishOnly || heightOnly) return;
      const [x, y] = atlasPoint(side, at);
      c.strokeStyle = colour;
      drawWordmark(
        c,
        value,
        x,
        y,
        fitHeight(value, width * PX_PER_M, height * PX_PER_M, style),
        style,
      );
    },
    mark(brand, at, w, h, colour) {
      if (finishOnly || heightOnly || !(brand in BRAND_ART)) return;
      const [x, y] = atlasPoint(side, at),
        art = BRAND_ART[brand as keyof typeof BRAND_ART],
        tab = new T.Color(accent),
        light = 0.2126 * tab.r + 0.7152 * tab.g + 0.0722 * tab.b > 0.55;
      drawMark(
        c,
        // A boxed mark's second word is drawn in `fill` on an accent tab:
        // keep it legible against this entrant's accent, not in the ink.
        {
          ...art,
          ink: colour,
          accent,
          fill: art.kind === 'boxed' ? (light ? '#0c0e10' : '#f4f5f0') : art.fill,
        },
        x - (w * PX_PER_M) / 2,
        y - (h * PX_PER_M) / 2,
        w * PX_PER_M,
        h * PX_PER_M,
      );
    },
  };
}

/** One flank of an original race livery, in metres on the side view. */
function drawLivery(p: LiveryPen, entrant: number, variant: GpShellVariant) {
  const scheme = liveryScheme(entrant);
  const number = String(gpRaceNumber(entrant)).padStart(2, '0');
  const base = new T.Color(scheme.primary);
  const lum = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b;
  const ink = lum > 0.55 ? '#15191d' : '#f1f2ed';
  const keel = `#${new T.Color(scheme.secondary).getHexString()}`;
  const seam = `#${base.clone().multiplyScalar(0.42).getHexString()}`;
  const black = '#08090a';
  const accent = scheme.accent;
  const r2 = variant === 'gpr2';
  // Satin keel: lower flank and belly pan under a rising sweep.
  p.poly(
    [
      [1.0, -0.1],
      [0.5, -0.1],
      [0.3, -0.19],
      [0.0, -0.27],
      [-0.3, -0.3],
      [-0.3, -0.62],
      [1.0, -0.62],
    ],
    keel,
    'satin',
  );
  p.line(
    [
      [0.5, -0.1],
      [0.3, -0.19],
      [0.0, -0.27],
      [-0.3, -0.3],
    ],
    0.012,
    accent,
  );
  if (variant !== 'sport') {
    // Both works keep the entrant's colours and sponsors. The graphic cut is
    // particular to the chassis and is registered in metres across panels.
    const shade = '#' + base.clone().lerp(new T.Color(keel), 0.72).getHexString();
    const pearl = lum > 0.56 ? '#343e4a' : '#e1e6dc';
    if (r2) {
      // A swept light saddle runs forward under the tank and breaks into
      // parallel flashes across the wider R2 shoulder. Keep the number bay bare.
      p.poly(
        [
          [-0.21, 0.23],
          [0.13, 0.3],
          [0.45, 0.192],
          [0.63, 0.143],
          [0.56, 0.087],
          [0.34, 0.123],
          [0.075, 0.213],
          [-0.21, 0.169],
        ],
        pearl,
        'satin',
      );
      p.line(
        [
          [-0.18, 0.162],
          [0.077, 0.207],
          [0.333, 0.115],
          [0.558, 0.079],
        ],
        0.008,
        accent,
      );
      p.poly(
        [
          [-0.9, 0.337],
          [-0.64, 0.35],
          [-0.43, 0.293],
          [-0.235, 0.209],
          [-0.25, 0.185],
          [-0.5, 0.247],
          [-0.73, 0.3],
          [-0.9, 0.31],
        ],
        pearl,
        'satin',
      );
      p.poly(
        [
          [0.455, -0.18],
          [0.398, -0.214],
          [0.292, -0.384],
          [0.155, -0.484],
          [0.222, -0.467],
          [0.345, -0.392],
        ],
        shade,
      );
      p.line(
        [
          [0.475, -0.177],
          [0.418, -0.211],
          [0.31, -0.389],
          [0.211, -0.461],
        ],
        0.012,
        accent,
      );
    } else {
      // Slim foil on the nose and a darker sweep continuous through the
      // mid-fairing. A fine highlight at the leading edge reveals its rake.
      p.poly(
        [
          [0.604, 0.149],
          [0.533, 0.125],
          [0.352, -0.024],
          [0.182, -0.112],
          [-0.115, -0.192],
          [-0.184, -0.265],
          [0.166, -0.164],
          [0.41, -0.044],
        ],
        shade,
      );
      p.line(
        [
          [0.582, 0.144],
          [0.528, 0.121],
          [0.346, -0.032],
          [0.185, -0.119],
          [-0.13, -0.204],
        ],
        0.0095,
        pearl,
      );
      p.poly(
        [
          [-0.91, 0.33],
          [-0.698, 0.318],
          [-0.369, 0.195],
          [-0.18, 0.15],
          [-0.323, 0.142],
          [-0.685, 0.254],
          [-0.912, 0.293],
        ],
        shade,
      );
      p.line(
        [
          [-0.858, 0.328],
          [-0.697, 0.319],
          [-0.369, 0.199],
        ],
        0.0065,
        accent,
      );
    }
  }
  // Nose duct: the matte recess under the cheek fold that carries the wings.
  p.poly(
    r2
      ? [
          [0.96, 0.07],
          [0.8, 0.088],
          [0.6, 0.065],
          [0.47, 0.0],
          [0.46, -0.07],
          [0.6, -0.04],
          [0.8, 0.0],
          [0.96, 0.05],
        ]
      : [
          [0.96, 0.066],
          [0.8, 0.078],
          [0.62, 0.052],
          [0.49, -0.005],
          [0.48, -0.075],
          [0.62, -0.045],
          [0.8, -0.005],
          [0.96, 0.046],
        ],
    black,
    'matte',
    GP_PANEL_RELIEF.recess,
  );
  // Exit gills behind the radiator, raked like the reference flanks; the
  // carbon louvre blades sit in front of them.
  p.poly(
    [
      [0.44, 0.13],
      [0.27, 0.115],
      [0.21, -0.075],
      [0.36, -0.06],
    ],
    black,
    'matte',
    GP_PANEL_RELIEF.recess,
  );
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    p.line(
      [
        [0.27 - 0.06 * t + 0.012, 0.115 - 0.19 * t],
        [0.44 - 0.08 * t - 0.012, 0.13 - 0.19 * t],
      ],
      0.009,
      '#2b2f33',
      'satin',
      GP_PANEL_RELIEF.dome,
    );
  }
  const knee: ZY[] = [
      [0.1, 0.33],
      [-0.06, 0.315],
      [-0.17, 0.268],
      [-0.17, 0.205],
      [0.0, 0.205],
      [0.12, 0.25],
    ];
  p.poly(knee, '#16181a', 'matte', variant === 'sport' ? undefined : GP_PANEL_RELIEF.gripBacking);
  if (variant !== 'sport') {
    // Moulded traction pads. Ribs stop inside the perimeter and the gripped
    // tips have a wider specular lobe than the damp paint beside them.
    p.line([...knee, knee[0]], .0032, '#242729', 'matte', GP_PANEL_RELIEF.groove);
    for (let row = 0; row < 10; row++) {
      const y = .214 + .0115 * row;
      const edges: number[] = [];
      for (let i = 0; i < knee.length; i++) {
        const a = knee[i], b = knee[(i + 1) % knee.length];
        if ((a[1] > y) !== (b[1] > y)) edges.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
      }
      if (edges.length !== 2) continue;
      const min = Math.min(...edges) + .009, max = Math.max(...edges) - .009;
      for (let z = -.158 + (row % 2) * .011; z + .012 < max; z += .023) {
        if (z < min) continue;
        p.line([[z, y - .001], [z + .007, y + .0018], [z + .012, y + .001]],
          .0038, '#292d2e', 'grip', GP_PANEL_RELIEF.gripRib);
      }
    }
  }
  // Shoulder stripe along the brow fold, into the tank.
  p.line(
    [
      [0.94, 0.135],
      [0.79, 0.2],
      [0.6, 0.238],
      [0.42, 0.238],
      [0.25, 0.205],
    ],
    0.016,
    '#eceee8',
  );
  p.line(
    [
      [0.93, 0.118],
      [0.78, 0.18],
      [0.6, 0.215],
      [0.42, 0.214],
      [0.26, 0.186],
    ],
    0.006,
    accent,
  );
  // Panel seams and quick-release fasteners: upper/lower fairing joint,
  // nose cone joint and the side panel's rear return.
  const joint: ZY[] = [
    [0.47, -0.065],
    [0.3, -0.115],
    [0.12, -0.15],
    [-0.08, -0.17],
  ];
  p.line(joint, 0.004, seam, 'matte', GP_PANEL_RELIEF.groove);
  p.line(
    [
      [0.66, 0.28],
      [0.62, 0.15],
      [0.6, 0.02],
    ],
    0.003,
    seam,
    'matte',
    GP_PANEL_RELIEF.groove,
  );
  p.line(
    [
      [-0.07, 0.03],
      [-0.1, -0.2],
      [-0.15, -0.45],
    ],
    0.004,
    seam,
    'matte',
    GP_PANEL_RELIEF.groove,
  );
  p.dots(
    [
      [0.42, -0.08],
      [0.2, -0.137],
      [0.0, -0.162],
      [0.64, 0.24],
      [0.615, 0.08],
      [-0.085, -0.08],
      [-0.12, -0.32],
      [0.15, -0.5],
      [-0.05, -0.51],
    ],
    0.0045,
    '#9aa0a6',
    GP_PANEL_RELIEF.dome,
  );
  // Belly cooling slots.
  for (let i = 0; i < 4; i++) {
    const z = 0.2 - i * 0.07;
    p.poly(
      [
        [z, -0.49],
        [z - 0.045, -0.495],
        [z - 0.05, -0.515],
        [z - 0.005, -0.51],
      ],
      black,
      'matte',
      GP_PANEL_RELIEF.recess,
    );
  }
  // Sponsor hierarchy of a factory machine (REF 001/006/018/056): one huge
  // race number on the nose cheek, the title partner on a dark panel across
  // the side panel, mid-size partner badges on keel, tail and lower fairing,
  // then legible small tags (>= 17 mm caps, ~9 atlas pixels). All marks are
  // the repo's original fictional brands.
  const luminance = (hex: string) => {
    const c = new T.Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  const keelInk = luminance(keel) > 0.55 ? '#15191d' : '#f1f2ed';
  const reserved = new Set<string>([scheme.title, ...scheme.partners, 'MOTOBOUND', 'SLICK 18']);
  const extras = Object.keys(BRAND_ART).filter((b) => !reserved.has(b));
  const extra = (k: number) => extras[(entrant * 3 + k) % extras.length];
  // Race number: dark keyline under the ink, heavy italic.
  const numberStyle = { weight: 0.27, slant: 0.17, tracking: 0.1, width: 1 };
  const outline = luminance(scheme.primary) > 0.55 ? '#f1f2ed' : '#0c0e10';
  if (variant === 'sport') {
    p.text(number, [0.725, 0.168], 0.112, 0.21, outline, { ...numberStyle, weight: 0.38 });
    p.text(
      number,
      [0.725, 0.168],
      0.112,
      0.21,
      ink === '#15191d' ? '#15191d' : '#f4f5f0',
      numberStyle,
    );
  } else {
    // The race number occupies one front-facing bay. A small upright team
    // mark fits each cheek without wrapping a second number round the brow.
    p.text(scheme.title, [.687, .163], .029, .122, ink);
  }
  // Title partner on a raked dark panel with an accent top edge.
  p.poly(
    [
      [0.31, -0.042],
      [-0.09, -0.062],
      [-0.1, -0.168],
      [0.27, -0.142],
    ],
    '#0c0e10',
  );
  p.line(
    [
      [0.31, -0.042],
      [-0.09, -0.062],
    ],
    0.006,
    accent,
  );
  p.mark(scheme.title, [0.105, -0.104], 0.36, 0.086, '#f4f5f0');
  // Mid-size partners.
  p.mark(scheme.partners[0], [0.1, -0.35], 0.3, 0.066, keelInk);
  p.mark(scheme.partners[1], [-0.6, 0.29], 0.2, 0.05, ink);
  p.mark(extra(0), [0.38, -0.27], 0.15, 0.042, keelInk);
  p.mark(extra(1), [0.5, 0.198], 0.14, 0.034, ink);
  p.mark(extra(2), [-0.7, 0.356], 0.12, 0.028, ink);
  // Tyre partner beside the front wheel, constructor on the belly.
  p.mark('MOTOBOUND', [0.385, -0.128], 0.12, 0.028, ink);
  p.text('MOTOBOUND', [0.0, -0.44], 0.032, 0.3, keelInk, {
    weight: 0.22,
    slant: 0.16,
    tracking: 0.12,
  });
  p.text(r2 ? 'GP-R2  PROTOTYPE' : 'GP-R1  PROTOTYPE', [0.33, 0.2], 0.017, 0.2, ink, {
    weight: 0.16,
    tracking: 0.18,
  });
  // Small technical-partner tags.
  const tags: [string, ZY, number, string][] = [
    ['TITAN-X', [0.875, 0.062], 0.07, '#f1f2ed'],
    ['KESTREL', [0.575, 0.118], 0.08, ink],
    ['VOLTEX', [0.03, 0.1], 0.09, ink],
    ['SILVERLINE', [0.04, 0.03], 0.12, ink],
    ['GRIPLINE', [0.2, -0.29], 0.1, keelInk],
    ['ORBITEL', [0.22, -0.47], 0.09, keelInk],
    ['AXON', [0.47, -0.03], 0.05, ink],
    ['NORTHLINE', [-0.4, 0.2], 0.12, ink],
    ['VANTA', [-0.9, 0.25], 0.06, ink],
  ];
  for (const [value, at, width, colour] of tags)
    p.text(value, at, 0.017, width, colour, { weight: 0.17, tracking: 0.08 });
  if (variant === 'sport') {
    p.poly([[-.82,.39],[-.952,.396],[-.955,.29],[-.825,.285]], '#eceee8');
    p.line([[-.82,.39],[-.825,.285]], .007, accent);
    p.text(number, [-.888,.34], .064, .11, '#16191d', numberStyle);
  } else {
    // The number sits on the unbroken outer flank; a tapered flash follows
    // the mould's shoulder and stays clear of the lamp opening.
    const level = (y: number) => r2 ? .262 + (y - .262) * .78 : y;
    p.poly([[-.67,level(.362)],[-.82,level(.390)],[-.932,level(.374)],
      [-.848,level(.375)]], accent);
    const spot: ZY = [-.838, level(.348)];
    p.text(number, spot, r2 ? .035 : .043, .082, '#191923', { ...numberStyle, weight: .40 });
    p.text(number, spot, r2 ? .035 : .043, .082, '#eeeee6', numberStyle);
  }
  p.line(
    [
      [-0.2, 0.13],
      [-0.6, 0.19],
      [-0.98, 0.268],
    ],
    0.012,
    keel,
    'satin',
  );
  // Tank: accent pinstripe and a small model badge.
  p.line(
    [
      [0.34, 0.296],
      [0.1, 0.276],
      [-0.2, 0.244],
    ],
    0.005,
    accent,
  );
}

/** One longitudinal UV island in the clearance above the fairing side view.
 * Paint and raw composite receive their own clearcoat/roughness in the same
 * draw. The graphics follow the curved fork moulding through its full travel. */
function drawFender(c: CanvasRenderingContext2D, entrant: number, variant: GpShellVariant, layer: LiveryLayer) {
  if (variant === 'sport') return;
  const { x, y, length, width } = GP_FENDER_ISLAND, scheme = liveryScheme(entrant);
  const colour = layer === 'colour', finish = layer === 'finish';
  c.save();
  c.translate(x, y);
  c.fillStyle = colour ? '#232729' : finish ? FINISH.satin : RELIEF_VALUE(GP_PANEL_RELIEF.flat);
  c.fillRect(-5, -5, length + 10, width + 21);
  // Dye and pinstripes sit below the common clear coat. The real moulding
  // supplies curvature; its reinforcement mask carries no normal-map ridge.
  if (layer === 'relief') {
    c.restore();
    return;
  }
  // Author both shoulders in a single half-width coordinate frame.
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(0, width * 0.5);
    c.scale(length, sign * width * 0.5);
    c.fillStyle = colour ? scheme.primary : FINISH.gloss;
    c.beginPath();
    c.moveTo(-0.015, -0.04); c.lineTo(1.01, -0.04); c.lineTo(1.01, 0.22);
    if (variant === 'gpr2') {
      c.bezierCurveTo(0.81, 0.34, 0.78, 0.76, 0.67, 0.79);
      c.lineTo(0.33, 0.58); c.lineTo(0.13, 0.9);
    } else {
      c.bezierCurveTo(0.71, 0.34, 0.57, 0.99, 0.39, 0.93);
      c.lineTo(0.10, 0.79);
    }
    c.lineTo(-0.015, 0.67); c.closePath(); c.fill();
    c.beginPath();
    if (variant === 'gpr2') {
      c.moveTo(-0.01, 0.39); c.lineTo(0.22, 0.40); c.lineTo(0.39, 0.55);
      c.lineTo(0.68, 0.73); c.lineTo(0.34, 0.57); c.lineTo(0.16, 0.47); c.lineTo(-0.01, 0.49);
    } else {
      c.moveTo(-0.01, 0.48); c.bezierCurveTo(0.23, 0.51, 0.40, 0.85, 0.80, 0.35);
      c.bezierCurveTo(0.42, 0.97, 0.23, 0.62, -0.01, 0.59);
    }
    c.closePath();
    c.fillStyle = colour ? scheme.accent : FINISH.gloss;
    c.fill();
    c.restore();
  }
  c.restore();
}

/** The old side projection collapsed to a line over the crown. Unwrap the
 * strip between its two existing creases into the free space below the
 * tail in all three atlases. The following camera looks along +Z, with +X
 * to its left. Canvas down is rearward, toward the lamp. */
const TAIL_DECK = { x: 768, y: 866, scale: 640, start: .18 };

function tailDeck(net: P3[][], rows: number, cols: number) {
  const deck = shellPanelGeometry({
    name: 'GP tail crown',
    net: net.map(row => row.slice(0, 3)),
    rows, cols,
  });
  const p = deck.getAttribute('position'), uv = deck.getAttribute('uv');
  const t = TAIL_DECK;
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, (t.x + (-p.getZ(i) - t.start) * t.scale) / ATLAS.w,
      1 - (t.y + p.getX(i) * t.scale) / ATLAS.h);
  return deck;
}

/** The access cover, seam and quarter-turn studs are registered in metres.
 * Lacquer, satin laminate and the recesses use the existing finish and
 * height channels, so every rival keeps a unique number without a decal. */
function drawTailDeck(
  c: CanvasRenderingContext2D,
  entrant: number,
  variant: GpShellVariant,
  layer: LiveryLayer,
) {
  if (variant === 'sport') return;
  const scheme = liveryScheme(entrant), t = TAIL_DECK;
  const paint = (colour: string, finish: Finish, height: number = GP_PANEL_RELIEF.flat) =>
    layer === 'colour' ? colour : layer === 'finish' ? FINISH[finish] : RELIEF_VALUE(height);
  c.save();
  c.translate(t.x, t.y);
  c.rotate(-Math.PI / 2);
  c.scale(t.scale, t.scale);
  c.translate(0, -t.start);
  c.fillStyle = paint(scheme.primary, 'gloss');
  c.fillRect(-.15, .18, .3, .82);
  if (variant === 'gpr2') c.scale(1.11, 1);
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-.061, .508);
  c.lineTo(-.046, .708);
  c.bezierCurveTo(-.037, .792, -.054, .861, -.032, .941);
  c.quadraticCurveTo(0, .959, .032, .941);
  c.bezierCurveTo(.054, .861, .037, .792, .046, .708);
  c.lineTo(.061, .508);
  c.closePath();
  c.fillStyle = paint('#21242a', 'satin');
  c.fill();
  c.lineWidth = .004;
  c.strokeStyle = paint('#101419', 'matte', GP_PANEL_RELIEF.groove);
  c.stroke();
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.beginPath();
    c.moveTo(.045, .559);
    c.lineTo(.008, .727);
    c.lineTo(.032, .692);
    c.lineTo(.041, .758);
    c.lineTo(.026, .73);
    c.lineTo(.012, .782);
    c.lineTo(.053, .721);
    c.closePath();
    c.fillStyle = paint(scheme.accent, 'gloss');
    c.fill();
    // The stud sits in an unpainted annulus with a recessed slot.
    for (const [radius, colour, height] of [
      [.010, '#11151c', GP_PANEL_RELIEF.recess],
      [.0065, '#acafb2', GP_PANEL_RELIEF.dome],
    ] as const) {
      c.fillStyle = paint(colour, 'satin', height);
      c.beginPath();
      c.arc(.032, .801, radius, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = paint('#2c3039', 'matte', GP_PANEL_RELIEF.flat);
    c.fillRect(.027, .799, .01, .003);
    c.restore();
  }
  if (layer !== 'relief') {
    const digits = String(gpRaceNumber(entrant)).padStart(2, '0');
    const style = { weight: .19, width: .98, slant: .10, tracking: .13 };
    c.strokeStyle = paint('#f0f0e9', 'matte');
    c.translate(0, .874);
    c.scale(1, 1.73);
    drawWordmark(c, digits, 0, 0, fitHeight(digits, .076, .068, style), style);
  }
  c.restore();
}

/** Colour and finish atlases for one entrant. */
export function gpLiveryTextures(entrant: number, variant: GpShellVariant) {
  const scheme = liveryScheme(entrant);
  const draw = (layer: LiveryLayer) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = layer === 'finish' ? FINISH.gloss : scheme.primary;
    c.fillRect(0, 0, ATLAS.w, ATLAS.h);
    for (const side of [1, -1] as const)
      drawLivery(pen(c, side, layer, scheme.accent), entrant, variant);
    drawFender(c, entrant, variant, layer);
    drawTailDeck(c, entrant, variant, layer);
  };
  const map = canvasTexture(ATLAS.w, ATLAS.h, draw('colour'));
  const finish = canvasTexture(ATLAS.w / 2, ATLAS.h / 2, (c) => {
    c.scale(0.5, 0.5);
    draw('finish')(c);
  });
  finish.colorSpace = T.NoColorSpace;
  return { map, finish };
}

/** Height atlas of the livery's seams, fasteners and gills: one per shell
 * variant (the relief does not depend on the entrant's colours or sponsors),
 * shared by every entrant on it and freed with the last of their paints. */
const reliefAtlases = new Map<GpShellVariant, { texture: T.Texture; users: number }>();
function acquireRelief(variant: GpShellVariant) {
  let entry = reliefAtlases.get(variant);
  if (!entry) {
    const texture = canvasTexture(ATLAS.w, ATLAS.h, (c) => {
      c.fillStyle = RELIEF_VALUE(GP_PANEL_RELIEF.flat);
      c.fillRect(0, 0, ATLAS.w, ATLAS.h);
      for (const side of [1, -1] as const)
        drawLivery(pen(c, side, 'relief', '#000000'), 0, variant);
      drawFender(c, 0, variant, 'relief');
      drawTailDeck(c, 0, variant, 'relief');
    });
    texture.name = 'GP livery panel relief (height)';
    texture.colorSpace = T.NoColorSpace;
    entry = { texture, users: 0 };
    reliefAtlases.set(variant, entry);
  }
  entry.users++;
  return entry.texture;
}
function releaseRelief(variant: GpShellVariant) {
  const entry = reliefAtlases.get(variant);
  if (!entry || --entry.users > 0) return;
  entry.texture.dispose();
  reliefAtlases.delete(variant);
}
/** Live relief atlases (resource accounting in tests). */
export function gpReliefAtlasCount() {
  return reliefAtlases.size;
}

/** Front number decal art: number on a light oval bay. */
function noseNumberTexture(entrant: number, prototype: boolean) {
  const scheme = liveryScheme(entrant);
  const number = String(gpRaceNumber(entrant)).padStart(2, '0');
  return canvasTexture(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    if (prototype) {
      const base = new T.Color(scheme.primary);
      const lightPaint = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722 > 0.48;
      const style = { weight: 0.23, slant: 0.16, tracking: 0.12, width: 1 };
      const height = fitHeight(number, 211, 158, style);
      c.strokeStyle = lightPaint ? '#f0ede3' : '#171b22';
      drawWordmark(c, number, 128, 128, height, { ...style, weight: 0.37 });
      c.strokeStyle = lightPaint ? '#202730' : '#eeeede';
      drawWordmark(c, number, 128, 128, height, style);
      return;
    }
    c.fillStyle = '#eceee8';
    c.beginPath();
    c.ellipse(128, 128, 118, 92, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = scheme.accent;
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = '#15181c';
    const style = { weight: 0.27, slant: 0.14, tracking: 0.12, width: 1 };
    drawWordmark(c, number, 128, 132, fitHeight(number, 190, 120, style), style);
  });
}

// ---- Assembly -----------------------------------------------------------

const liveryMaterials = new WeakMap<BikeMaterials, Map<GpShellVariant, T.MeshPhysicalMaterial>>();
const satinCarbon = new WeakMap<BikeMaterials, T.MeshPhysicalMaterial>();

const wingPaints = new WeakMap<BikeMaterials, T.MeshPhysicalMaterial>();
/** Box wings in the entrant's clear-coated body colour (REF 001/056): they
 * sit over the matte nose duct in the side-view atlas, which painted them
 * black and read as goggles on the nose. */
export function gpWingPaint(materials: BikeMaterials, entrant: number) {
  let material = wingPaints.get(materials);
  if (material) return material;
  material = new T.MeshPhysicalMaterial({
    color: liveryScheme(entrant).primary,
    // Same metallic-pearl basecoat as the gloss livery they are painted with.
    metalness: GP_PAINT_FLAKE.metalness,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    name: 'GP box wing paint (clear-coated)',
  });
  installShellInterior(material);
  chainShaderHook(material, 'gp-foil-laminate-v2', (shader) => {
    injectDeclarations(
      shader, 'common',
      'attribute float gpFoilCarbon; varying float vGpFoilCarbon; varying vec2 vCarbonUv;',
      'vertex',
    );
    injectAfter(shader, 'begin_vertex', `
      vGpFoilCarbon = gpFoilCarbon;
      vCarbonUv = (position.xy + position.z * 0.7071) * 333.0;`, 'vertex');
    injectDeclarations(shader, 'common', `
      varying float vGpFoilCarbon;
      varying vec2 vCarbonUv;
      #define CARBON_WEAVE ${CARBON_FINISHES.satin.weave.toFixed(3)}`, 'fragment');
    injectAfter(
      shader, 'color_fragment',
      'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.019, 0.022), vGpFoilCarbon);',
      'fragment',
    );
    injectAfter(
      shader, 'roughnessmap_fragment',
      `roughnessFactor = mix(roughnessFactor, 0.45, vGpFoilCarbon);
      // The laminate uses the same three-millimetre twill as the cockpit.
      // Blend it under the rolled paint edge and leave the crown lacquer smooth.
      vec3 gpFoilBase = diffuseColor.rgb;
      float gpFoilRoughness = roughnessFactor;
      ${carbonWeave}
      diffuseColor.rgb = mix(gpFoilBase, diffuseColor.rgb, vGpFoilCarbon);
      roughnessFactor = mix(gpFoilRoughness, roughnessFactor, vGpFoilCarbon);
      carbonResolved *= vGpFoilCarbon;`, 'fragment',
    );
    injectAfter(shader, 'normal_fragment_maps', carbonNormal, 'fragment');
    injectAfter(
      shader, 'metalnessmap_fragment', 'metalnessFactor *= 1.0 - vGpFoilCarbon;', 'fragment',
    );
    injectAfter(shader, 'lights_physical_fragment', `
      #ifdef USE_CLEARCOAT
      material.clearcoat *= 1.0 - 0.50 * vGpFoilCarbon;
      material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.23, vGpFoilCarbon);
      #endif`, 'fragment');
  });
  installGpFairingWear(material, materials.fairingWear);
  installSsrMask(material);
  tagWeatherSurface(material, 'paint');
  materials.list.push(material);
  wingPaints.set(materials, material);
  return material;
}

/** Raw satin carbon for the inner upper fairing: matte so the cockpit floor
 * throws no sky glare into the rider's sightline (REF 017/088). */
export function gpSatinCarbon(materials: BikeMaterials) {
  let material = satinCarbon.get(materials);
  if (material) return material;
  material = carbonMaterial('satin');
  material.name = 'GP satin carbon (inner fairing)';
  tagWeatherSurface(material, 'paint', 0.8);
  materials.list.push(material);
  satinCarbon.set(materials, material);
  return material;
}

/** Orange peel in the clear coat only (REF 018/028/056): a filtered
 * polyurethane height field at about 1.5 mm cells, sampled in the livery's
 * side-view UVs (one U unit spans 4.08 m, one V unit 1.24 m). The paint
 * colour and decals below stay flat; the coat's reflections ripple. */
const PAINT_PEEL = Object.freeze({ repeat: [200, 60] as const, scale: 0.16 });
const noseMaterials = new WeakMap<BikeMaterials, T.MeshPhysicalMaterial>();

/** Entrant paint shared by all LODs of one machine. */
export function gpLiveryMaterial(
  materials: BikeMaterials,
  entrant: number,
  variant: GpShellVariant,
) {
  let byVariant = liveryMaterials.get(materials);
  if (!byVariant) liveryMaterials.set(materials, (byVariant = new Map()));
  let material = byVariant.get(variant);
  if (material) return material;
  const { map, finish } = gpLiveryTextures(entrant, variant);
  const peel = bikeSurfaceMaps('paint');
  peel.roughnessMap.dispose();
  peel.normalMap.repeat.set(...PAINT_PEEL.repeat);
  peel.normalMap.name = 'GP clear-coat orange peel';
  material = new T.MeshPhysicalMaterial({
    map,
    roughness: 1,
    roughnessMap: finish,
    metalness: GP_PAINT_FLAKE.metalness,
    metalnessMap: finish,
    clearcoat: 1,
    clearcoatMap: finish,
    clearcoatRoughness: 0.035,
    clearcoatNormalMap: peel.normalMap,
    clearcoatNormalScale: new T.Vector2(PAINT_PEEL.scale, PAINT_PEEL.scale),
    name: 'GP race shell livery (clear-coated)',
  });
  installShellInterior(material);
  if (variant !== 'sport') installGpFairingWear(material, materials.fairingWear);
  // ULTRA screen-space reflections: the lacquer mirrors the road, kerbs and
  // neighbouring bikes (inert unless the SSR stage is running).
  installSsrMask(material);
  // Seams, fasteners and gills bend the lacquer's normals (High/ULTRA only).
  material.userData.gpRelief = installGpPanelRelief(material, acquireRelief(variant));
  let held = true;
  material.addEventListener('dispose', () => {
    if (held) releaseRelief(variant);
    held = false;
  });
  tagWeatherSurface(material, 'paint');
  materials.list.push(material);
  byVariant.set(variant, material);
  return material;
}

const prototypeNumbers = new WeakMap<BikeMaterials, T.MeshPhysicalMaterial>();
function noseNumberMaterial(materials: BikeMaterials, entrant: number, prototype: boolean) {
  const cache = prototype ? prototypeNumbers : noseMaterials;
  let material = cache.get(materials);
  if (material) return material;
  material = new T.MeshPhysicalMaterial({
    map: noseNumberTexture(entrant, prototype),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    name: 'GP nose number',
  });
  tagWeatherSurface(material, 'paint');
  materials.list.push(material);
  cache.set(materials, material);
  return material;
}

export interface GpRaceBodywork {
  root: T.Group;
  body: T.Mesh;
  tank: T.Mesh;
  tail: T.Mesh;
}

/** Build the complete race shell for one LOD. Geometry is owned per model;
 * materials are owned by the entrant's BikeMaterials. */
export function gpRaceBodywork(
  materials: BikeMaterials,
  detail: RiderDetail,
  variant: GpShellVariant,
  entrant: number,
  transmissive = detail === 'high',
  options: { screen?: number } = {},
): GpRaceBodywork {
  const root = new T.Group();
  root.name = `GP race shell R6 ${variant} (${detail})`;
  const high = detail === 'high',
    far = detail === 'far';
  const paint = gpLiveryMaterial(materials, entrant, variant);
  const mesh = (geometry: T.BufferGeometry, material: T.Material, name: string, shadow = true) => {
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const m = new T.Mesh(geometry, material);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const rows = high ? 4 : far ? 1 : 2,
    cols = high ? 3 : far ? 1 : 2;
  const painted = (geometries: T.BufferGeometry[], deck?: T.BufferGeometry) => {
    for (const geometry of geometries) liveryUv(geometry);
    if (deck) geometries.push(deck);
    const merged = mergeGeometries(geometries, false)!;
    geometries.forEach((g) => g.dispose());
    return merged;
  };
  // Free edges of the moulded skins get a rolled 2.8 mm lip at the High tier
  // (the panels were single paper-thin surfaces); lower LODs keep one sheet.
  // The flat end caps' closing diagonals are not free edges (facing along Z).
  const hemmed = (g: T.BufferGeometry, joinedInlet = false) =>
    high ? hemShellEdges(g, undefined, (face, a, b) =>
      Math.abs(face.z) > 0.92 || (joinedInlet && a.z > .91 && b.z > .91),
    ) : g;
  const bodyGeometry = liveryUv(
    hemmed(
      shellPanelGeometry({
        name: 'GP flank and nose',
        net: bodyNet(variant),
        creases: [2, 4, 6],
        ridge: true,
        caps: { end: variant === 'sport' },
        rows,
        cols,
        exclude: gpFrontTyreExclusion,
      }),
      variant !== 'sport',
    ),
  );
  const tankGeometry = liveryUv(
    hemmed(
      shellPanelGeometry({
        name: 'GP tank cover',
        net: tankNet(variant),
        creases: [2],
        rows,
        cols,
      }),
    ),
  );
  const tailSections = tailNet(variant);
  const tailSurface = shellPanelGeometry({
    name: 'GP tail',
    net: variant === 'sport'
      ? far ? tailSections : tailSections.map(row => row.slice(0, 5))
      : tailSections.map(row => row.slice(2, 5)),
    creases: variant === 'sport' ? [2, 4] : [2],
    rows, cols,
    caps: { start: variant === 'sport' && far },
  });
  // The GP tail has a continuous liner sewn onto its rear ring. Only the
  // base meets the seat mould. Neither edge is a free, rolled sheet edge.
  const tailGeometry = variant === 'sport' ? liveryUv(tailSurface)
    : painted([tailSurface, tailFoils(variant, detail)], tailDeck(tailSections, rows, cols));
  const outlet =
    variant !== 'sport' && !far
      ? gpFairingOutlet(bodyGeometry, variant === 'gpr2', high)
      : undefined;
  const body = mesh(outlet?.skin ?? bodyGeometry, paint, 'GP race shell / flank and nose');
  const tank = mesh(tankGeometry, paint, 'GP race shell / tank');
  const tail = mesh(tailGeometry, paint, 'GP race shell / tail');
  if (variant !== 'sport') {
    mesh(
      painted([boxWings(variant, detail)]),
      gpWingPaint(materials, entrant),
      'GP race shell / box wings',
    );
  }
  const mouth = variant === 'sport' ? (!far && intakeMouth(variant, detail)) : prototypeIntake(variant, cols);
  if (mouth) {
    // Fold the raw lower skin into the dark liner batch. Sharing the side
    // paint atlas here reflected a white stripe underneath the rear lamp.
    const liners = painted([
      mouth,
      tailLampPocket(tailSections[0], variant === 'gpr2', cols),
      shellPanelGeometry({
        name: 'GP tail lower return', net: tailSections.map(row => row.slice(4)), rows, cols,
      }),
      ...(outlet ? [outlet.liner] : []),
    ]);
    mesh(liners, materials.dark,
      'GP race shell / ram-air mouth', false);
  }
  if (!far) {
    if (variant !== 'sport') {
      mesh(
        painted([lowerScoops(variant, detail), ...(outlet ? [outlet.blades] : [])]),
        materials.carbon,
        'GP race shell / ground-effect scoops',
      );
    }
    mesh(
      shellPanelGeometry({ name: 'GP seat', net: seatNet(), rows, cols }),
      materials.seat,
      'GP race shell / seat pad',
    );
    mesh(
      gpInnerFairingGeometry(rows, cols),
      gpSatinCarbon(materials),
      'GP race shell / inner upper fairing',
    );
  }
  const screen = mesh(
    shellPanelGeometry({
      name: 'GP screen',
      net: screenNet(variant, options.screen ?? 1),
      rows: high ? 4 : 2,
      // Finer around the arch at high LOD: its free rim is the onboard view's
      // horizon line and must read as a curve, not a polygon.
      cols: high ? 7 : 2,
    }),
    transmissive ? materials.screen : materials.screenLight,
    'GP race shell / screen',
    false,
  );
  screen.renderOrder = 2;
  if (!far) {
    // Front number, projected onto the actual nose skin.
    body.updateMatrixWorld(true);
    const decal = new DecalGeometry(
      body,
      variant === 'sport' ? new T.Vector3(0, .162, .873) : new T.Vector3(0, variant === 'gpr2' ? .235 : .230, .850),
      new T.Euler(variant === 'sport' ? -.78 : -.69, 0, 0),
      variant === 'sport' ? new T.Vector3(.15, .11, .2) : new T.Vector3(.178, .125, .145),
    );
    if (decal.getAttribute('position').count) {
      // Clipped decal vertices carry interpolated, slightly short normals.
      decal.normalizeNormals();
      mesh(decal, noseNumberMaterial(materials, entrant, variant !== 'sport'), 'GP race shell / nose number', false);
    } else decal.dispose();
  }
  root.userData.gpRaceShell = 'r6';
  return { root, body, tank, tail };
}
