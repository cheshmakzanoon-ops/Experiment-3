import type { Vector3 } from 'three';
import { clamp, smooth } from '../../core/math.ts';

/**
 * Dry fines entrained in the two rolls of air behind a bike. The contact
 * plane supplies the side and lift directions, so a berm rolls the plume
 * around the heading of the tyre, not the world's up axis. The displacement
 * is sampled at particle age, separate from the exact wind/drag trajectory.
 * Keeping only its last value makes fractional births and replay agree.
 */
export class MxTyreWake {
  private readonly rolls: Float32Array;

  constructor(capacity: number) {
    this.rolls = new Float32Array(capacity * 6);
  }

  release(slot: number) {
    this.rolls[slot * 6 + 3] = 0;
  }

  entrain(
    slot: number, side: Vector3, rear: boolean, speed: number, drive: number,
    sweep: number, wet: number, seed: number,
  ) {
    // A driven rear sheds much more air than a freely rolling front. A
    // sliding tyre preferentially feeds the roll on the departing side.
    const sign = sweep < 0 ? -1 : 1;
    const energy = smooth(2, 27, speed + drive * 0.4);
    const reach = energy * (rear ? 0.45 : 0.24) * (1 - 0.58 * wet) *
      (0.56 + 0.57 * seed) * (1 + 0.19 * clamp(Math.abs(sweep), 0, 2));
    const k = slot * 6;
    this.rolls[k] = sign * side.x;
    this.rolls[k + 1] = sign * side.y;
    this.rolls[k + 2] = sign * side.z;
    this.rolls[k + 3] = reach;
    this.rolls[k + 4] = this.rolls[k + 5] = 0;
  }

  move(slot: number, age: number, position: Float32Array, normal: Float32Array) {
    const k = slot * 6, roll = this.rolls, reach = roll[k + 3];
    if (!reach) return;
    // Dissipation slows the roll through a little over half a turn. A
    // loose central column first rises, fans out, then curls back inward.
    const t = age * (1.3 + 1.4 * reach);
    const ageFactor = t / (1 + t);
    const radius = reach * (1 - 1 / (1 + 2.2 * t) ** 2);
    const angle = 5.5 * ageFactor;
    const span = radius * (1 - Math.cos(angle));
    const lift = radius * (0.94 + 0.72 * Math.sin(angle));
    const ds = span - roll[k + 4], dh = lift - roll[k + 5];
    const p = slot * 3;
    position[p] += ds * roll[k] + dh * normal[p];
    position[p + 1] += ds * roll[k + 1] + dh * normal[p + 1];
    position[p + 2] += ds * roll[k + 2] + dh * normal[p + 2];
    roll[k + 4] = span;
    roll[k + 5] = lift;
  }
}
