import { Quaternion, Vector3 } from 'three';
import { contactHubLength, sampleWheelContact, wheelContactPose } from './wheel-contact.ts';
import { smooth } from '../core/math.ts';
import {
  F,
  H,
  HEADER,
  CAR_STRIDE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
  carBase,
} from '../simulation/protocol.ts';

/** One eligibility rule for actual service actors and the broadcast subject.
 * Approaching cars never acquire mechanics, and a corrupt state never caches. */
export function pitServiceActive(phase: number, clock: number, speed: number) {
  if (![phase, clock, speed].every(Number.isFinite)) throw new Error('Invalid pit crew state');
  return phase >= 2 && phase <= 5 && Math.abs(speed) <= 0.5;
}

/** Car-local envelope for all fifteen actors, carried tyres, jacks and release
 * sign throughout service. Tested against the actual skinned/instanced vertices,
 * not only character roots. Includes the car without moving or hiding anything. */
export const PIT_CREW_MAX_DISTANCE = 160;

export const PIT_SERVICE_CENTER = Object.freeze(new Vector3(0.3, 0.3, 0));
export const PIT_SERVICE_HALF_EXTENTS = Object.freeze(new Vector3(4.05, 1.15, 4.45));
export const PIT_SERVICE_RADIUS = PIT_SERVICE_HALF_EXTENTS.length();

export class PitComposition {
  /** Centre plus these eight world-space envelope corners are tested against
   * real solid scenery. They are conservative sightline probes, not pixel proof. */
  readonly visibility = {
    points: Array.from({ length: 8 }, () => new Vector3()),
    anchor: new Vector3(),
    maxDistance: PIT_CREW_MAX_DISTANCE,
  };
  active = false;
  private readonly rotation = new Quaternion();
  private readonly offset = new Vector3();
  apply(frame: Float32Array, o: number, target: Vector3) {
    this.active = false;
    const phase = frame[o + F.PIT_PHASE],
      speed = frame[o + F.SPEED];
    pitServiceActive(phase, frame[o + F.PIT_CLOCK], speed);
    if (!frame[o + F.IN_PIT] || phase < 1 || phase > 6) return 3.1;
    // Widen before stopping, hold the entire service, then tighten as the car
    // leaves. This is a function of recorded speed, not a replay-history timer.
    const weight = 1 - smooth(0.5, 8, Math.abs(speed));
    if (weight === 0) return 3.1;
    this.rotation.set(frame[o + F.QX], frame[o + F.QY], frame[o + F.QZ], frame[o + F.QW]);
    if (!Number.isFinite(this.rotation.lengthSq()) || this.rotation.lengthSq() < 0.5)
      throw new Error('Invalid pit composition transform');
    this.rotation.normalize();
    this.offset.copy(PIT_SERVICE_CENTER).applyQuaternion(this.rotation);
    this.visibility.anchor.copy(target);
    target.addScaledVector(this.offset, weight);
    // Start subject-wide checks only when actors are actually eligible. Approach
    // zoom still follows the existing continuous speed function unchanged.
    this.active = pitServiceActive(phase, frame[o + F.PIT_CLOCK], speed);
    if (this.active) {
      for (let index = 0; index < 8; index++)
        this.visibility.points[index]
          .set(
            (index & 4 ? 1 : -1) * PIT_SERVICE_HALF_EXTENTS.x,
            (index & 2 ? 1 : -1) * PIT_SERVICE_HALF_EXTENTS.y,
            (index & 1 ? 1 : -1) * PIT_SERVICE_HALF_EXTENTS.z,
          )
          .applyQuaternion(this.rotation)
          .add(target);
    }
    return 3.1 + (PIT_SERVICE_RADIUS - 3.1) * weight;
  }
}

/** Keep the authored near cloth when a distant service is optically enlarged.
 * Physical culling still uses metres. The equivalent distance is normalized to
 * the existing 58-degree driving lens and never reduces traditional detail. */
export function pitCrewDetail(distance: number, fov = 58, aspect = 16 / 9): 0 | 1 {
  if (
    !Number.isFinite(distance) ||
    distance < 0 ||
    !Number.isFinite(fov) ||
    fov <= 0 ||
    fov >= 180 ||
    !Number.isFinite(aspect) ||
    aspect <= 0
  )
    throw new Error('Invalid pit crew lens');
  const magnificationScale = Math.min(
    1,
    (Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect)) / Math.tan((58 * Math.PI) / 360),
  );
  return distance * magnificationScale < 45 ? 0 : 1;
}

const TRANSFORM = [F.X, F.Y, F.Z, F.QX, F.QY, F.QZ, F.QW, F.JACK_HEIGHT] as const;
const CAPACITY = 12;
/** Exact, bounded comparison of the values consumed by crew poses. Inactive
 * cars have no pose; camera motion matters only when visibility or detail changes.
 * No hash collisions, clock-only shortcuts, new geometry or simulation writes. */
export class PitPoseCache {
  private readonly contact = wheelContactPose();
  readonly levels = new Int8Array(CAPACITY).fill(-1);
  private readonly previous = new Float64Array(512);
  private readonly next = new Float64Array(512);
  private length = -1;
  private nextLength = 0;
  private pending = false;
  private readonly position = new Vector3();
  builds = 0;
  reuses = 0;
  prepare(frame: Float32Array, camera: Vector3, visible: boolean, fov = 58, aspect = 16 / 9) {
    pitCrewDetail(0, fov, aspect); // Reject invalid optics even with no active crew.
    const count = frame[H.CARS];
    if (
      !Number.isInteger(count) ||
      count < 0 ||
      count > CAPACITY ||
      frame.length < HEADER + count * CAR_STRIDE ||
      !Number.isFinite(camera.x + camera.y + camera.z)
    )
      throw new Error('Invalid pit crew frame');
    // A previous build which threw cannot reuse stale counts or transforms.
    if (this.pending) this.length = -1;
    this.pending = false;
    this.levels.fill(-1);
    let n = 0;
    for (let id = 0; id < count && visible; id++) {
      const o = carBase(id),
        phase = frame[o + F.PIT_PHASE],
        clock = frame[o + F.PIT_CLOCK],
        speed = frame[o + F.SPEED];
      if (!pitServiceActive(phase, clock, speed)) continue;
      this.position.set(frame[o + F.X], frame[o + F.Y], frame[o + F.Z]);
      const distance = this.position.distanceTo(camera);
      if (distance > PIT_CREW_MAX_DISTANCE) continue;
      const level = pitCrewDetail(distance, fov, aspect);
      this.levels[id] = level;
      this.next[n++] = id;
      this.next[n++] = level;
      this.next[n++] = phase;
      this.next[n++] = clock;
      for (const field of TRANSFORM) {
        const value = frame[o + field];
        if (!Number.isFinite(value)) throw new Error('Invalid pit crew transform');
        this.next[n++] = value;
      }
      const q2 =
        frame[o + F.QX] ** 2 + frame[o + F.QY] ** 2 + frame[o + F.QZ] ** 2 + frame[o + F.QW] ** 2;
      if (q2 < 0.5) throw new Error('Invalid pit crew transform');
      for (let wheel = 0; wheel < 4; wheel++) {
        const p = o + WHEEL_BASE + wheel * WHEEL_STRIDE;
        const length = frame[p + W.LENGTH],
          load = frame[p + W.LOAD];
        if (!Number.isFinite(length) || length < 0 || !Number.isFinite(load))
          throw new Error('Invalid crew wheel contact');
        // The measured length may change at fixed geometric travel.
        const contact = sampleWheelContact(frame, frame, o, wheel, 1, this.contact);
        this.next[n++] = contactHubLength(contact, frame, frame, p, 1);
        this.next[n++] = load;
        for (const field of [W.STEER, W.CAMBER]) {
          const value = frame[p + field];
          if (!Number.isFinite(value)) throw new Error('Invalid crew wheel orientation');
          this.next[n++] = value;
        }
      }
    }
    let same = n === this.length;
    for (let i = 0; same && i < n; i++) same = this.next[i] === this.previous[i];
    if (same) {
      this.reuses++;
      return false;
    }
    this.nextLength = n;
    this.pending = true;
    return true;
  }
  /** Publish cache identity only after every actor/prop pose succeeded. */
  commit() {
    if (!this.pending) throw new Error('No completed pit pose to cache');
    this.previous.set(this.next.subarray(0, this.nextLength));
    this.length = this.nextLength;
    this.pending = false;
    this.builds++;
  }
}
