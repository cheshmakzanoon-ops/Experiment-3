import { Vector3 } from 'three';
import { angleDifference, clamp } from '../../core/math.ts';
import { surfaceSample, trackPoint, type Track } from '../../simulation/track.ts';

/** Framing derived from references 056, 059, 072 and 086: the complete rider
 * occupies the lower centre, neighboring ruts remain visible, and a crest
 * does not rotate the camera into the sky. Values are metres and degrees. */
export const MOTOCROSS_CHASE = Object.freeze({
  // Set the boom against a standing rider's envelope, including the
  // rear tyre on a downslope. Reserve the larger pullback for flight.
  distance: 4.82,
  distancePerMS: 0.016,
  height: 1.46,
  lookAhead: 7,
  lookPerMS: 0.32,
  fov: 53,
  fovGain: 6,
  airDistance: 0.7,
  airHeight: 0.3,
  airFov: 1.5,
  terrainClearance: 1.05,
  sightlineClearance: 0.28,
  maximumRoll: 0.055,
  /** Isolate the lens from short whoops, retaining the height of a sustained climb. */
  heaveLag: 0.105,
  maxHeaveOffset: 0.32,
  /** Heading follow time constant (s). The chassis heading carries the
   * tyres' small yaw corrections tick to tick; at 7-24 m of lookahead those
   * become visible gaze shake. A short exponential follow removes the
   * shake and lets the rig swing a little wide through a turn. */
  headingLag: 0.11,
  /** Beyond this error (rad) the follow catches up at once: a spin, a
   * rejoin or a recovery must not leave the camera looking sideways. */
  headingSnap: 1.2,
});

type CameraTerrain = Pick<Track, 'at' | 'sample'>;
type Position = { x: number; y: number; z: number };

/** Exact first-order response to a measured target ramp. A change faster
 * than the existing framing range can traverse in one lag is unresolved;
 * retain the step response instead of inventing motion before that jump. */
function followMeasuredTarget(
  value: number, previous: number, target: number, dt: number, lag: number,
  range: number, continuous = true,
) {
  if (dt === 0) return value;
  const z = dt / lag, follow = -Math.expm1(-z), change = target - previous;
  if (!continuous || Math.abs(change) > range * z)
    return value + (target - value) * follow;
  const ramp = z < 0.001 ? z * (0.5 + z * (-1 / 6 + z / 24)) : 1 - follow / z;
  return value + (previous - value) * follow + change * ramp;
}

export interface MotocrossCameraFrame {
  anchor: Position;
  heading: number;
  /** Horizontal world velocity; airborne whips rotate the chassis without
   * rotating its flight path. Omit for a stationary showroom/legacy frame. */
  velocityX?: number;
  velocityZ?: number;
  s: number;
  speed: number;
  cgHeight: number;
  lean: number;
  airborne: boolean;
  airTime: number;
  /** Existing O.LANDING_SPEED and O.BOTTOM channels. */
  landingSpeed: number;
  bottom: number;
  /** Existing camera shake gain, 0..1. Zero disables roll/landing motion. */
  motion: number;
}

/** A heading-led motocross rig. The world's existing translation spring
 * handles lateral movement; this rig provides course lookahead, airborne
 * framing and a small analytically damped landing response. No randomness,
 * wall-clock time or allocations inside the terrain probes. */
export class MotocrossChaseCamera {
  readonly eye = new Vector3();
  readonly gaze = new Vector3();
  readonly up = new Vector3(0, 1, 0);
  fov: number = MOTOCROSS_CHASE.fov;
  private airBlend = 0;
  private heading = 0;
  private lastHeadingTarget = 0;
  private flightHeading = NaN;
  private lastAnchorY = 0;
  private filteredY = 0;
  private freeEyeY = 0;
  private terrainLift = 0;
  private roll = 0;
  private lastRollTarget = 0;
  private lastMotion = 0;
  private gazeHeight = 0;
  private lastGazeTarget = 0;
  private landingOffset = 0;
  private landingVelocity = 0;
  private wasAirborne = false;
  private flightTime = 0;
  private initialized = false;
  private readonly road = trackPoint();
  private readonly ahead = trackPoint();
  private readonly probe = surfaceSample();

  reset() {
    this.initialized = false;
    this.airBlend = this.roll = this.gazeHeight = this.heading = 0;
    this.landingOffset = this.landingVelocity = 0;
    this.flightHeading = NaN;
    this.terrainLift = 0;
    this.wasAirborne = false;
    this.flightTime = 0;
  }

  update(dt: number, track: CameraTerrain, frame: MotocrossCameraFrame) {
    const { anchor, cgHeight } = frame;
    const movingInAir =
      frame.airborne &&
      Number.isFinite(frame.velocityX) &&
      Number.isFinite(frame.velocityZ) &&
      frame.velocityX! ** 2 + frame.velocityZ! ** 2 > 4;
    if (
      dt < 0 ||
      ![
        dt,
        anchor.x,
        anchor.y,
        anchor.z,
        frame.heading,
        frame.s,
        frame.speed,
        cgHeight,
        frame.lean,
        frame.airTime,
        frame.landingSpeed,
        frame.bottom,
        frame.motion,
      ].every(Number.isFinite)
    )
      throw new Error('Invalid motocross camera state');

    const h = Math.min(dt, 2);
    const takeoff = this.initialized && !this.wasAirborne && frame.airborne;
    const touchdown = this.initialized && this.wasAirborne && !frame.airborne;
    // AIR_TIME is the current flight in the air and its final duration on the
    // ground. A missed redraw can span either edge. Only the part of that
    // interval after the edge should pull the lens back or absorb the impact.
    // A cleared touchdown timer falls back to the full grounded step.
    const beforeEdge = takeoff ? h - clamp(frame.airTime, 0, h) :
      touchdown ? clamp(frame.airTime - this.flightTime, 0, h) : 0;
    const afterEdge = h - beforeEdge;
    let headingSnapped = false;
    if (!this.initialized || h > 0) {
      if (movingInAir) this.flightHeading = Math.atan2(frame.velocityX!, frame.velocityZ!);
      if (!this.initialized) {
        this.airBlend = Number(frame.airborne);
        this.filteredY = anchor.y;
      } else {
        if (beforeEdge > 0)
          this.airBlend += (Number(this.wasAirborne) - this.airBlend) * -Math.expm1(-beforeEdge / 0.18);
        this.airBlend += (Number(frame.airborne) - this.airBlend) * -Math.expm1(-afterEdge / 0.18);
        // Exact first-order response to the line between the two measured heights.
        // Treating the latest height as a step puts the lens ahead at lower refresh rates.
        const z = h / MOTOCROSS_CHASE.heaveLag;
        const follow = -Math.expm1(-z);
        const ramp = z < 0.001 ? z * (0.5 - z / 6) : 1 - follow / z;
        this.filteredY += (this.lastAnchorY - this.filteredY) * follow +
          (anchor.y - this.lastAnchorY) * ramp;
      }
      this.lastAnchorY = anchor.y;
      if (!frame.airborne && this.airBlend < 0.005) this.flightHeading = NaN;
      // Keep the landing corridor as the wheels touch down sideways. Hand the
      // bearing back to the bike as its tyres settle, including across +/-pi.
      const targetHeading = Number.isFinite(this.flightHeading)
        ? this.flightHeading + angleDifference(frame.heading, this.flightHeading) * (1 - this.airBlend)
        : frame.heading;
      if (beforeEdge > 0)
        this.heading += angleDifference(this.lastHeadingTarget, this.heading) *
          -Math.expm1(-beforeEdge / MOTOCROSS_CHASE.headingLag);
      const error = angleDifference(targetHeading, this.heading);
      if (!this.initialized ||
        (!Number.isFinite(this.flightHeading) && Math.abs(error) > MOTOCROSS_CHASE.headingSnap)) {
        this.heading = targetHeading;
        headingSnapped = this.initialized;
      } else if (afterEdge > 0) {
        const z = afterEdge / MOTOCROSS_CHASE.headingLag;
        const follow = -Math.expm1(-z);
        const change = angleDifference(targetHeading, this.lastHeadingTarget);
        // Integrate the measured heading ramp, unwrapped across +/-pi. An
        // endpoint-only step response follows a continuous turn too closely
        // at low refresh rates. A jump faster than the existing catch-up
        // envelope is an unresolved turn/recovery: retain the step response
        // instead of inventing a sweep before that discontinuity.
        if (Math.abs(change) <= MOTOCROSS_CHASE.headingSnap * z) {
          const ramp = z < 0.001 ? z * (0.5 - z / 6) : 1 - follow / z;
          this.heading += angleDifference(this.lastHeadingTarget, this.heading) * follow +
            change * ramp;
        } else {
          this.heading += error * follow;
        }
      }
      this.lastHeadingTarget = targetHeading;
    }
    const heaveLimit = MOTOCROSS_CHASE.maxHeaveOffset;
    const followY = anchor.y + heaveLimit * Math.tanh((this.filteredY - anchor.y) / heaveLimit);
    const heading = this.heading,
      speed = clamp(frame.speed, 0, 60),
      motion = clamp(frame.motion, 0, 1),
      sh = Math.sin(heading),
      ch = Math.cos(heading),
      rollTarget =
        clamp(frame.lean * 0.12, -MOTOCROSS_CHASE.maximumRoll, MOTOCROSS_CHASE.maximumRoll) *
        motion;
    let landingImpulse = 0;
    if (!this.initialized) {
      this.roll = rollTarget;
      this.wasAirborne = frame.airborne;
      this.flightTime = frame.airborne ? frame.airTime : 0;
    } else if (h > 0) {
      this.roll = followMeasuredTarget(
        this.roll, this.lastRollTarget, rollTarget, h, 0.14,
        MOTOCROSS_CHASE.maximumRoll * motion, !headingSnapped && motion === this.lastMotion,
      );
      const landedFlight = this.flightTime + beforeEdge;
      if (touchdown && landedFlight > 0.16) {
        const strength = clamp(
          1.2 + Math.max(0, frame.landingSpeed) * 0.24 + clamp(frame.bottom, 0, 1) * 1.8,
          1.2,
          4.5,
        );
        landingImpulse = -strength * motion * Math.min(1, landedFlight * 2);
      }
      this.wasAirborne = frame.airborne;
      // A touchdown and relaunch can occur between two airborne samples.
      // The restarted recorded timer owns this new flight; retaining the
      // preceding maximum would give a tiny hop the old flight's impact.
      this.flightTime = frame.airborne ? frame.airTime : 0;
    }
    if (motion === 0) {
      this.roll = 0;
      this.landingOffset = this.landingVelocity = 0;
    } else if (h > 0) {
      // Closed-form critically damped spring: same response at 30 and 144 Hz.
      const omega = 14,
        coefficient = this.landingVelocity + omega * this.landingOffset,
        decay = Math.exp(-omega * h);
      this.landingOffset = (this.landingOffset + coefficient * h) * decay;
      this.landingVelocity = (this.landingVelocity - omega * coefficient * h) * decay;
      if (landingImpulse !== 0) {
        // Add just the new impulse at the recorded contact time. An earlier
        // landing can still be settling beneath it and evolves for the full h.
        const kick = landingImpulse * Math.exp(-omega * afterEdge);
        this.landingOffset += kick * afterEdge;
        this.landingVelocity += kick * (1 - omega * afterEdge);
      }
    }
    // A disabled motion setting clears its target too, even on a paused
    // redraw. Other held redraws never advance measured target history.
    if (!this.initialized || h > 0 || motion === 0) {
      this.lastRollTarget = rollTarget;
      this.lastMotion = motion;
    }

    const distance =
        MOTOCROSS_CHASE.distance +
        speed * MOTOCROSS_CHASE.distancePerMS +
        this.airBlend * MOTOCROSS_CHASE.airDistance,
      height = MOTOCROSS_CHASE.height + this.airBlend * MOTOCROSS_CHASE.airHeight,
      lookAhead = clamp(
        MOTOCROSS_CHASE.lookAhead + speed * MOTOCROSS_CHASE.lookPerMS + this.airBlend * 3,
        7,
        24,
      );
    this.eye.set(
      anchor.x - sh * distance,
      followY + height + this.landingOffset,
      anchor.z - ch * distance,
    );
    this.gaze.set(anchor.x + sh * lookAhead, anchor.y, anchor.z + ch * lookAhead);

    track.at(frame.s, this.road);
    track.at(frame.s + lookAhead, this.ahead);
    // Look partway into the bend only while riding with the course. After a
    // spin or rejoin the player's physical heading still owns the camera.
    const alignment = sh * this.road.tx + ch * this.road.tz,
      routeBlend = clamp((alignment - 0.4) / 0.5, 0, 1) * 0.34,
      across =
        clamp((this.ahead.x - this.gaze.x) * ch - (this.ahead.z - this.gaze.z) * sh, -5, 5) *
        routeBlend;
    this.gaze.x += ch * across;
    this.gaze.z -= sh * across;
    track.sample(this.gaze.x, this.gaze.z, this.probe, anchor.y - cgHeight);
    const groundAhead = this.probe.height,
      groundRiseLow = -1.3, groundRiseHigh = 2.3, groundRiseGain = 0.35,
      landingAimLow = -5, landingAimHigh = 1.5,
      airAimBlend = this.airBlend * 0.6,
      groundRise = clamp(groundAhead + cgHeight - followY, groundRiseLow, groundRiseHigh),
      // Keep a modest downward view angle as look distance increases. A
      // fixed gaze height would lift the horizon and hide the next rut at
      // speed, while placing the helmet in the centre of the screen.
      groundedAim = height - (distance + lookAhead) * 0.205 + groundRise * groundRiseGain,
      // In flight gaze descends toward the surface ahead, keeping the
      // downslope visible instead of following a nose-up chassis into the sky.
      landingAim = clamp(groundAhead + 0.85 - followY, landingAimLow, landingAimHigh),
      wantedHeight = groundedAim * (1 - airAimBlend) + landingAim * airAimBlend,
      gazeTargetRange = (groundRiseHigh - groundRiseLow) * groundRiseGain * (1 - airAimBlend) +
        (landingAimHigh - landingAimLow) * airAimBlend;
    if (!this.initialized) this.gazeHeight = wantedHeight;
    else if (h > 0) {
      if (beforeEdge > 0)
        this.gazeHeight += (this.lastGazeTarget - this.gazeHeight) * -Math.expm1(-beforeEdge / 0.16);
      this.gazeHeight = followMeasuredTarget(
        this.gazeHeight, this.lastGazeTarget, wantedHeight, afterEdge, 0.16,
        gazeTargetRange, !headingSnapped,
      );
    }
    if (!this.initialized || h > 0) this.lastGazeTarget = wantedHeight;
    this.gaze.y = followY + this.gazeHeight + this.landingOffset * 0.25;
    this.freeEyeY = this.eye.y;
    this.clearTerrain(this.eye, anchor, track, cgHeight);
    this.up.set(ch * Math.sin(this.roll), Math.cos(this.roll), -sh * Math.sin(this.roll));
    this.fov =
      MOTOCROSS_CHASE.fov +
      clamp(speed / 32, 0, 1) * MOTOCROSS_CHASE.fovGain +
      this.airBlend * MOTOCROSS_CHASE.airFov;
    this.initialized = true;
    return this;
  }

  /** The world spring slews around the bike in XZ. Resolve vertical clearance
   * at that final position, lifting immediately and easing down off the crest. */
  settleEye(eye: Vector3, anchor: Position, track: CameraTerrain, cgHeight: number, dt: number) {
    eye.y = this.freeEyeY;
    this.clearTerrain(eye, anchor, track, cgHeight);
    const required = eye.y - this.freeEyeY;
    this.terrainLift = required + Math.max(0, this.terrainLift - required) * Math.exp(-dt / 0.14);
    eye.y = this.freeEyeY + this.terrainLift;
  }

  /** Apply to the final spring-filtered eye as well as the desired eye: a
   * freshly rising jump behind the bike cannot engulf a lagging camera. The
   * probes use the same terrain sampler as tyre contact, including berms. */
  clearTerrain(eye: Vector3, anchor: Position, track: CameraTerrain, cgHeight: number) {
    const hint = anchor.y - cgHeight;
    track.sample(eye.x, eye.z, this.probe, hint);
    eye.y = Math.max(eye.y, this.probe.height + MOTOCROSS_CHASE.terrainClearance);
    for (let i = 1; i <= 3; i++) {
      const t = i * 0.25;
      const x = eye.x + (anchor.x - eye.x) * t,
        z = eye.z + (anchor.z - eye.z) * t,
        lineY = eye.y + (anchor.y + 0.38 - eye.y) * t;
      track.sample(x, z, this.probe, hint);
      const missing = this.probe.height + MOTOCROSS_CHASE.sightlineClearance - lineY;
      if (missing > 0) eye.y += missing / (1 - t);
    }
  }
}
