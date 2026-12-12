import { F, R, RACE_BASE } from '../simulation/protocol.ts';
import { vehicleIndex } from '../simulation/vehicles.ts';
import { sampleValue, snapshotSource } from './snapshot-interpolation.ts';

const feeders = new Set(['fx26', 'fr3', 'jf2', 'fe4'].map(vehicleIndex));
export const hasFeederService = (index: number) => feeders.has(index);

/** The Formula crew, jack and mounted wheels must agree between two snapshots.
 * Only interpolate a forward-running clock *within* one service phase. At
 * the tyre handoff the next phase and replacement stay discrete together. */
export function formulaServiceValue(
  a: Float32Array,
  b: Float32Array,
  car: number,
  alpha: number,
  field: typeof F.PIT_CLOCK | typeof F.JACK_HEIGHT,
) {
  const source = snapshotSource(a, b, alpha);
  const phase = source[car + F.PIT_PHASE];
  if (
    phase < 2 ||
    phase > 5 ||
    (source[car + RACE_BASE + R.VEHICLE] !== 0 &&
      !hasFeederService(source[car + RACE_BASE + R.VEHICLE])) ||
    a[car + F.PIT_PHASE] !== b[car + F.PIT_PHASE] ||
    b[car + F.PIT_CLOCK] < a[car + F.PIT_CLOCK]
  )
    return source[car + field];
  // PresentedFrame stores floats; use the same rounding on the car side.
  return Math.fround(sampleValue(a, b, car + field, alpha));
}
