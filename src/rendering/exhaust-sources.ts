import type { VehicleDefinition } from '../simulation/vehicles.ts';
import { bikeSheetFor } from './bike-sheet.ts';
import { GP_EXHAUST_MOUTHS, SHORT_CAN } from './gp-exhaust-datums.ts';
import { MX_SILENCER_MOUNT } from './offroad/mx-silencer.ts';
import { bodySheetFor } from './vehicle-bodies/body-sheet.ts';
import { bodyFrame } from './vehicle-bodies/frame.ts';
import { ClosedBodyModel } from './vehicle-bodies/closed-body.ts';
import { festivalDetailFor } from './vehicle-bodies/festival-detail.ts';

export interface ExhaustSource {
  position: readonly [number, number, number];
  direction: readonly [number, number, number];
  radius: number;
}

const mx = MX_SILENCER_MOUNT,
  sin = Math.sin(mx.pitch),
  cos = Math.cos(mx.pitch);
const offroad: ExhaustSource = {
  position: [mx.x, mx.y - sin * mx.outletZ, mx.z + cos * mx.outletZ],
  direction: [0, sin, -cos],
  radius: 0.0215,
};
const small: ExhaustSource = {
  position: [
    SHORT_CAN.centre[0],
    SHORT_CAN.centre[1] + Math.cos(SHORT_CAN.rotation) * SHORT_CAN.lip,
    SHORT_CAN.centre[2] + Math.sin(SHORT_CAN.rotation) * SHORT_CAN.lip,
  ],
  direction: [0, -Math.cos(SHORT_CAN.rotation), -Math.sin(SHORT_CAN.rotation)],
  radius: 0.028,
};
const cache = new WeakMap<VehicleDefinition, readonly (ExhaustSource | null)[]>();
/** One local jet per visible tailpipe. null is the central Formula outlet.
 * Use the same body stations as the near mesh. Sheet evaluation and the
 * arrays it produces are cached independently of camera, grid and replay. */
export function exhaustSources(def: VehicleDefinition) {
  let sources = cache.get(def);
  if (!sources) {
    sources = survey(def);
    cache.set(def, sources);
  }
  return sources;
}
function survey(def: VehicleDefinition): readonly (ExhaustSource | null)[] {
  if (def.powertrain === 'electric') return [];
  if (def.bike) {
    if (def.bike.offroad) return [offroad];
    const can = bikeSheetFor(def).exhaust;
    return [
      can === 'stubby'
        ? small
        : can === 'underbelly'
          ? GP_EXHAUST_MOUTHS.gpr2
          : GP_EXHAUST_MOUTHS.gpr1,
    ];
  }
  const s = bodySheetFor(def);
  if (s?.kind !== 'closed') return [null];
  const f = bodyFrame(def),
    model = new ClosedBodyModel(f, s, [s.wheels.width[0] / 2, s.wheels.width[1] / 2]);
  const detailed = festivalDetailFor(def, s);
  const mouths: ExhaustSource[] = [];
  for (const side of [-1, 1]) {
    if (s.extras.includes('exhaust-rear')) {
      mouths.push({
        position: [
          side * model.halfWidth(model.zRear) * 0.45,
          f.y(s.floor + 0.14),
          model.zRear - (detailed ? 0.095 : 0.04),
        ],
        direction: [0, 0, -1],
        radius: detailed && s.style === 'supercar' ? 0.042 : 0.037,
      });
    }
    if (s.extras.includes('exhaust-side')) {
      const z = f.frontAxle - f.radius - (detailed ? 0.31 : 0.36),
        y = f.y(s.floor + 0.1);
      mouths.push({
        position: [
          side * (detailed ? model.sideX(z, y) + 0.12 : model.halfWidth(f.z(s.cabin[0])) - 0.02),
          y,
          z,
        ],
        direction: detailed ? [side, 0, 0] : [0, 0, -1],
        radius: 0.035,
      });
    }
  }
  return mouths;
}
