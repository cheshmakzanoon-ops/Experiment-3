import { clamp } from '../core/math.ts';

/** Time to unwind one unit of lock, in seconds. A deliberate reversal
 * releases faster than letting go, before the next turn starts. */
const RELEASE = 1 / 5.1,
  CROSS = 1 / 7;
const CENTRE_RATE = 1.95,
  PROGRESSION = 3.05;

/**
 * Digital steering is a pair of independent motions. Unwind the previous
 * turn and spend only the remaining input time on opposite lock. Integrate
 * d|s|/dt = centreRate + progression * |s| exactly so a tap is precise
 * near the centre but a held key can reach a hairpin or catch a slide.
 * Returned values are unit input, never road-wheel angles or lean angles.
 */
export function digitalSteering(current: number, request: number, dt: number) {
  if (!Number.isFinite(current + request + dt)) return 0;
  let time = clamp(dt, 0, 0.25);
  const sign = Math.sign(request);
  let lock = Math.min(1, Math.abs(current));
  if (sign === 0 || current * sign < 0) {
    const duration = sign === 0 ? RELEASE : CROSS;
    const centre = lock * duration;
    if (time <= centre) return Math.sign(current) * Math.max(0, lock - time / duration);
    if (sign === 0) return 0;
    time -= centre;
    lock = 0;
  }
  return (
    sign * Math.min(1, lock + (lock + CENTRE_RATE / PROGRESSION) * Math.expm1(PROGRESSION * time))
  );
}

/** A calibrated thumbstick already has a progressive response. Remove
 * quantisation with one short physical-time filter. Mechanical wheels
 * bypass this altogether and retain their one-to-one calibration. */
export function stickSteering(current: number, request: number, dt: number) {
  if (!Number.isFinite(current + request + dt)) return 0;
  const wanted = clamp(request, -1, 1);
  const next = current + (wanted - current) * -Math.expm1(-clamp(dt, 0, 0.25) / 0.032);
  return Math.abs(next - wanted) < 0.0005 ? wanted : next;
}
