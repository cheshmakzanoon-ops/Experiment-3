import * as T from 'three';
import { vehicleAt } from '../simulation/vehicles.ts';
import { A33_TYRE_RADIUS, a33HalfWidth } from './a33-spare-wheel-set.ts';
import { hasFeederService } from './formula-service.ts';
import { bodySheetFor } from './vehicle-bodies/body-sheet.ts';
import { bodyFrame } from './vehicle-bodies/frame.ts';
import { formulaLiftPoints } from './vehicle-bodies/formula-service.ts';
import { WHEEL_GUN } from './wheel-gun.ts';

export interface FeederStation {
  hub: readonly [number, number, number];
  fit: { axial: number; socketScale: number };
  scale: T.Vector3;
  widthDelta: number;
}
interface FeederService {
  wheels: FeederStation[];
  ground: number;
  pads: ReturnType<typeof formulaLiftPoints>;
}
const layouts = new Map<number, FeederService>();

/** A catalogue single-seater has its own axle spacing, tyre section,
 * centre-lock face and lift points. A spare uses the same A33 mesh family
 * at the actual width and radius on each axle. Retain the imported APX
 * measurements for every APX slot, even when seeking backwards. */
export function feederService(index: number) {
  if (!hasFeederService(index)) return;
  let layout = layouts.get(index);
  if (layout) return layout;
  const def = vehicleAt(index);
  const sheet = bodySheetFor(def);
  if (sheet?.kind !== 'open-wheel') throw new Error('Missing Formula pit geometry');
  const frame = bodyFrame(def);
  const k = frame.radius / A33_TYRE_RADIUS;
  const hubRadius = Math.max(0.035, sheet.wheels.rimRadius * 0.24);
  const apothem = WHEEL_GUN.socketInnerCircumradius * Math.cos(Math.PI / 6);
  layout = {
    ground: frame.ground,
    pads: formulaLiftPoints(frame, sheet),
    wheels: def.wheelPositions.map((hub, i) => {
      const half = sheet.wheels.width[i < 2 ? 0 : 1] * 0.5;
      return {
        hub,
        fit: {
          axial: half * 0.62 + 0.038,
          socketScale: Math.max(1, (hubRadius * 0.6 + 0.001) / apothem),
        },
        scale: new T.Vector3(half / a33HalfWidth(i), k, k),
        widthDelta: half - a33HalfWidth(i),
      };
    }),
  };
  layouts.set(index, layout);
  return layout;
}
