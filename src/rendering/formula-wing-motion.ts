import * as T from 'three';
import { WING_DETACH_HEALTH } from '../simulation/config.ts';
import { F, W, WHEEL_BASE, WHEEL_STRIDE } from '../simulation/protocol.ts';
import { sampleValue, snapshotSource } from './snapshot-interpolation.ts';

/** Pylon roots, in the car's frame. +Z is the nose. Positive X rotation
 * pushes the front leading edge down. Rear stays lean aft under load. */
const FRONT = new T.Vector3(0, -0.216, 2.34);
const REAR = new T.Vector3(0, -0.28, -1.913);

/** One presentation sample reused by the car and both mirror levels. Partial
 * damage gives the mounting a permanent set. Wheel damage selects the side
 * when known. A centre hit has no arbitrary left/right preference. */
export class FormulaWingMotion {
  private readonly front = new T.Quaternion();
  private readonly rear = new T.Quaternion();
  private readonly angle = new T.Euler();
  private frontAttached = true;
  private rearAttached = true;
  sample(a: Float32Array, b: Float32Array, o: number, t: number) {
    const source = snapshotSource(a, b, t);
    const f = source[o + F.FRONT_HEALTH],
      r = source[o + F.REAR_HEALTH];
    this.frontAttached = f > WING_DETACH_HEALTH;
    this.rearAttached = r > WING_DETACH_HEALTH;
    const frontBend = T.MathUtils.clamp(1 - f, 0, 1),
      rearBend = T.MathUtils.clamp(1 - r, 0, 1);
    const frontLoad = T.MathUtils.clamp(sampleValue(a, b, o + F.AERO_FRONT, t) / 14000, 0, 1);
    const rearLoad = T.MathUtils.clamp(sampleValue(a, b, o + F.AERO_REAR, t) / 17000, 0, 1);
    const wheel = o + WHEEL_BASE + W.SUSPENSION_DAMAGE;
    const leftFront = Math.tanh(8 * (source[wheel + WHEEL_STRIDE] - source[wheel]));
    const leftRear = Math.tanh(
      8 * (source[wheel + 3 * WHEEL_STRIDE] - source[wheel + 2 * WHEEL_STRIDE]),
    );
    // Bound the deflection at each mounting while preserving blade span
    // and section. Front and rear load include their share of floor force.
    this.front.setFromEuler(
      this.angle.set(
        0.018 * frontLoad + 0.135 * frontBend,
        0.046 * frontBend * leftFront,
        -0.063 * frontBend * leftFront,
      ),
    );
    this.rear.setFromEuler(
      this.angle.set(
        -0.018 * rearLoad - 0.119 * rearBend,
        -0.04 * rearBend * leftRear,
        -0.062 * rearBend * leftRear,
      ),
    );
  }
  pose(front: T.Group, rear: T.Group) {
    front.visible = this.frontAttached;
    front.quaternion.copy(this.front);
    front.position.copy(FRONT).applyQuaternion(this.front).negate().add(FRONT);
    rear.visible = this.rearAttached;
    rear.quaternion.copy(this.rear);
    rear.position.copy(REAR).applyQuaternion(this.rear).negate().add(REAR);
  }
}
