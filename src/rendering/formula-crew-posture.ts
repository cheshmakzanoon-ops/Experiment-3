import * as T from 'three';
import { CREW_REST } from './people-asset.ts';
import { CREW_FOREARM, CREW_UPPER_ARM, type CrewPoseStyle } from './crew-pose.ts';
import type { PitRole } from './pit-role-performance.ts';

/** Blend into a hard reach limit without exceeding it, with unit slope
 * away from the transition. A small elbow bend survives full extension. */
function settleBelow(value: number, limit: number, ease: number) {
  const blend = Math.max(0, ease - Math.abs(value - limit));
  return Math.min(value, limit) - (blend * blend) / (4 * ease);
}

/** One stateless, two-arm fit to the live jack, hub or tyre. The authored
 * actor frame owns its heading, supporting feet, torso and preferred squat.
 * Vertically translating the pelvis moves both shoulders by exactly the
 * same amount, so intersect each arm's reach interval with the leg limit.
 * This avoids snapping down another 20 mm whenever a grip moves a fraction
 * beyond reach. Scratch vectors are shared across all actors and stops. */
export class FormulaCrewPosture {
  private readonly target = new T.Vector3();
  private readonly grip = new T.Vector3();
  private readonly offset = new T.Vector3();
  private readonly inverse = new T.Quaternion();
  private readonly euler = new T.Euler(0, 0, 0, 'YXZ');
  private readonly turn = new T.Quaternion();

  fit(
    role: PitRole,
    clock: number,
    desired: number,
    legCeiling: number,
    actorInverse: T.Matrix4,
    wrists: readonly T.Vector3[],
    style: CrewPoseStyle,
  ) {
    let min = -Infinity,
      max = legCeiling;
    const { pelvis, torso } = style;
    const reach = CREW_UPPER_ARM + CREW_FOREARM - 0.001;
    this.target.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      this.target.addScaledVector(wrists[i], 0.5);
      const joint = i === 0 ? 3 : 6;
      const d = this.offset.copy(CREW_REST[joint]).sub(CREW_REST[0]).applyQuaternion(torso);
      d.x += pelvis.x;
      d.z += pelvis.z;
      // The shoulder-to-grip separation is expressed in the actor frame.
      // The Y component is the required hip height when the upper limb is horizontal.
      const { x: dx, y, z: dz } = this.grip.copy(wrists[i]).applyMatrix4(actorInverse).sub(d);
      const rise = Math.sqrt(Math.max(0, reach * reach - dx * dx - dz * dz));
      min = Math.max(min, y - rise);
      max = Math.min(max, y + rise);
    }
    // Where two limits coincide there is no room for easing. Use their
    // common endpoint, preserving the grounded feet even at full reach.
    const hip = Math.min(max, Math.max(min, settleBelow(desired, max, 0.028)));

    // Look toward the working hands during engagement. The signal operator
    // keeps the authored line of sight to the driver. Sample the correction
    // directly from service time so replay, skips and mirror passes agree.
    if (role !== 'release') {
      const head = this.offset.copy(CREW_REST[2]).sub(CREW_REST[0]).applyQuaternion(torso);
      head.x += pelvis.x;
      head.y += hip;
      head.z += pelvis.z;
      const aim = this.target
        .applyMatrix4(actorInverse)
        .sub(head)
        .applyQuaternion(this.inverse.copy(style.head).invert());
      const weight =
        T.MathUtils.smootherstep(clock, 0.16, 0.89) *
        (1 - T.MathUtils.smootherstep(clock, 3.68, 4.98));
      const follow =
        weight *
        (role === 'gun' ? 0.84 : role === 'front-jack' || role === 'rear-jack' ? 0.49 : 0.68);
      const pitch = T.MathUtils.clamp(Math.atan2(-aim.y, Math.hypot(aim.x, aim.z)), -0.32, 0.43);
      const yaw = T.MathUtils.clamp(Math.atan2(aim.x, Math.max(0.09, aim.z)), -0.39, 0.39);
      this.euler.set(follow * pitch, follow * yaw, 0, 'YXZ');
      style.head.multiply(this.turn.setFromEuler(this.euler)).normalize();
    }
    return hip;
  }
}
