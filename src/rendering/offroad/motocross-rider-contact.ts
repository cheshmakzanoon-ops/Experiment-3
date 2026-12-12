import * as T from 'three';

/** Landmarks in the existing MX equipment, measured in its bind frame.
 * The curled fingers hold a cylinder ahead of the wrist; the sole rests
 * below the ankle. Aiming the bone endpoint at the control collapses these
 * two distinct locations and lets the equipment rotate through the bike. */
export const MX_GLOVE_GRIP = Object.freeze([0, -0.014, 0.052] as const);
export const MX_GLOVE_WRIST = Object.freeze([0, 0, -0.024] as const);
export const MX_BOOT_ANKLE = Object.freeze([0, -0.074, -0.012] as const);
export const MX_BOOT_PEDAL = Object.freeze([0, 0.033, 0.137] as const);
export const MX_BOOT_PEG = Object.freeze([0, 0.031, 0.02] as const);
/** The peg anchor is 8.5 mm below the tips of the authored serrations. */
export const MX_PEG_TOP = 0.0085;

/** Grip centre and orientation in the separated rider's frame. */
export interface MxRecoveryGrip {
  point: T.Vector3;
  frame: T.Quaternion;
  engagement: number;
}

const bootEuler = new T.Euler();
const gripAxis = new T.Vector3(1, 0, 0);
const twist = new T.Quaternion();
const legAxis = new T.Vector3();
const legSide = new T.Vector3();
const legForward = new T.Vector3();

/** The equal-length thigh and shin place the knee on a circle halfway
 * between hip and ankle. Choose its outward component to fit a padded
 * knee against the radiator shroud. A fixed aim point loses that clearance
 * whenever the rider stands up and the circle shrinks. */
export function motocrossKneePole(
  hip: T.Vector3, ankle: T.Vector3, length: number, side: number, turn: number, dab: number,
  pole: T.Vector3, squeeze = 0,
) {
  legAxis.subVectors(ankle, hip);
  const radius = Math.sqrt(Math.max(0, length * length - 0.25 * legAxis.lengthSq()));
  legAxis.normalize();
  legSide.set(side, 0, 0).addScaledVector(legAxis, -side * legAxis.x).normalize();
  legForward.crossVectors(legAxis, legSide).multiplyScalar(side);
  // The outside knee presses the tank, the inside knee clears the fairing
  // and leads the boot forward in a dab. Keep bend reserve at full reach.
  const target = 0.278 + 0.014 * turn + 0.073 * dab - 0.016 * squeeze * (1 - dab);
  const distance = target - side * (hip.x + ankle.x) * 0.5;
  const sine = T.MathUtils.clamp(distance / Math.max(0.001, radius * Math.abs(legSide.x)), 0.04, 0.86);
  return pole.copy(hip).addScaledVector(legSide, sine)
    .addScaledVector(legForward, Math.sqrt(1 - sine * sine));
}

/** Opening the quick-turn throttle rolls the palm back toward the rider.
 * Same twist for rubber and hand, around the steered grip's own X axis. */
export function motocrossThrottleAngle(throttle = 0) {
  return (Number.isFinite(throttle) ? T.MathUtils.clamp(throttle, 0, 1) : 0) * -0.72;
}

export function twistMotocrossGlove(frame: T.Quaternion, angle: number) {
  return frame.multiply(twist.setFromAxisAngle(gripAxis, angle));
}

export function motocrossPedalAngle(input = 0) {
  return (Number.isFinite(input) ? T.MathUtils.clamp(input, 0, 1) : 0) * 0.16;
}

/** The forefoot points along the bike, with its sole down and a small heel
 * lift. The calf has its own skin transform; it follows the solved shin.
 * A dab smoothly extends the same boot, without inheriting a previous pose. */
export function motocrossBootFrame(
  target: T.Quaternion, dab = 0, rearBrake = 0, shiftAngle = 0, shiftCover = 0, shiftClear = 0,
) {
  const down = Number.isFinite(dab) ? T.MathUtils.clamp(dab, 0, 1) : 0;
  // Roll the forefoot over the selector about the serrations. Translating
  // the entire boot upward would leave the ankle unsupported during a shift.
  const pitch = motocrossPedalAngle(rearBrake) + shiftAngle - .57 * shiftCover;
  return target.setFromEuler(bootEuler.set(
    .06 + down * .12 + pitch * (1 - down), .48 * shiftClear * (1 - down), Math.PI, 'YXZ',
  ));
}

/** A sole contact moves ahead and out for a foot dab. The opposite boot
 * remains planted. This target is shared by riding and its visual checks. */
export function motocrossSoleContact(
  peg: T.Vector3, side: number, dab: number, target: T.Vector3, shiftClear = 0,
) {
  const down = Number.isFinite(dab) ? T.MathUtils.clamp(side * dab, 0, 1) : 0;
  target.copy(peg);
  target.x += side * 0.2 * down;
  target.y += MX_PEG_TOP - 0.015 * down;
  target.z += 0.32 * down;
  // Roll the boot around the folding end before the sole comes down on it.
  if (side > 0) target.x += .021 * shiftClear * (1 - down);
  return target;
}
