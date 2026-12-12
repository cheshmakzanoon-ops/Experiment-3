import { clamp, G } from '../core/math.ts';
import { vehicleAt } from '../simulation/vehicles.ts';
import { MATERIAL } from '../simulation/surface-material.ts';
import {
  B,
  BIKE_BASE,
  F,
  K,
  O,
  OFFROAD_BASE,
  R,
  RACE_BASE,
  SKID_BASE,
  W,
  WHEEL_BASE,
  WHEEL_CONTACT_BASE,
  WHEEL_STRIDE,
  carBase,
} from '../simulation/protocol.ts';

/** Gamepad rumble with separately adjustable channels (D088, §21.2):
 * traction (wheelspin/lockup), impact (contacts and kerb/curb loads) and
 * engine texture. It is a cue, not force feedback, and never claims to be. */
export interface RumbleSettings {
  traction: number;
  impact: number;
  engine: number;
}
export const DEFAULT_RUMBLE: Readonly<RumbleSettings> = Object.freeze({
  traction: 0.5,
  impact: 0.5,
  engine: 0,
});
export function validateRumble(value: unknown): RumbleSettings {
  const p = value && typeof value === 'object' ? (value as Partial<RumbleSettings>) : {};
  const level = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
  return {
    traction: level(p.traction, DEFAULT_RUMBLE.traction),
    impact: level(p.impact, DEFAULT_RUMBLE.impact),
    engine: level(p.engine, DEFAULT_RUMBLE.engine),
  };
}
/** Use the same contacts as the visual tyre and suspension poses. A
 * spinning wheel in free flight cannot transmit surface chatter, and the
 * landing cue comes from current force rather than the last recorded jump. */
export function rumbleFrom(frame: Float32Array, settings: RumbleSettings, limiterRPM?: number) {
  const o = carBase(0);
  const vehicle = vehicleAt(frame[o + RACE_BASE + R.VEHICLE]);
  const bike = vehicle.dynamicsKind === 'bike';
  const airborne = frame[o + OFFROAD_BASE + O.AIRBORNE] > 0.5;
  const speed = Math.abs(frame[o + F.SPEED]);
  const moving = clamp(speed / 8, 0, 1);
  const contactData = frame[o + WHEEL_CONTACT_BASE] !== 0 || bike;
  let slip = 0,
    shoulder = 0,
    texture = 0;
  for (let i = 0; i < 4 && !airborne; i++) {
    const p = o + WHEEL_BASE + i * WHEEL_STRIDE;
    const load = frame[p + W.LOAD];
    if (contactData && load < 30) continue;
    slip = Math.max(slip, Math.abs(frame[p + W.SLIP]));
    // Crossing the lateral grip limit feels lighter than a locked wheel.
    // Require actual dissipation so steering angle alone is silent.
    const scrub = clamp((Math.abs(frame[p + W.ANGLE]) - 0.095) / 0.14, 0, 1);
    const work = clamp(frame[p + W.SLIP_POWER] / Math.max(1, load * speed * 0.09), 0, 1);
    shoulder = Math.max(shoulder, scrub * work);
    const surface = frame[p + W.SURFACE];
    const roughness =
      surface === MATERIAL.KERB
        ? 0.35
        : surface === MATERIAL.GRAVEL
          ? 0.2
          : surface === MATERIAL.GRASS || surface === MATERIAL.GRAVEL_ROAD
            ? 0.095
            : 0;
    texture = Math.max(texture, roughness);
  }
  const traction = Math.max(clamp((slip - 0.12) / 0.3, 0, 1), shoulder * 0.46);
  const suspension =
    bike && !airborne
      ? (frame[o + BIKE_BASE + B.FRONT_LOAD] + frame[o + BIKE_BASE + B.REAR_LOAD]) /
        Math.max(1, frame[o + F.MASS] * G)
      : 0;
  const landing = clamp((suspension - 1.65) / 2.9, 0, 1);
  const bottom = airborne ? 0 : frame[o + OFFROAD_BASE + O.BOTTOM];
  const plank = clamp(frame[o + SKID_BASE + K.SPARK_POWER] / 22000, 0, 1);
  const road = Math.max(texture * clamp(speed / 20, 0, 1), plank * 0.35, bottom, landing);
  const impact = clamp(frame[o + F.IMPACT] + road, 0, 1);
  const limit = limiterRPM ?? vehicle.spec.limiterRPM;
  const engine = limit > 0 ? clamp(frame[o + F.RPM] / limit, 0, 1) : 0;
  return {
    weak: clamp(traction * moving * settings.traction + engine * 0.25 * settings.engine, 0, 1),
    strong: clamp(impact * settings.impact, 0, 1),
  };
}
type RumblePad = Pick<Gamepad, 'vibrationActuator'>;
/** Rate-limits each actuator to 10 updates per second and stops its output when asked. */
export class Rumble {
  private sentAt = -Infinity;
  private peakAt = -Infinity;
  private peak = 0;
  private previousStrong = 0;
  private active = false;
  private actuator: GamepadHapticActuator | null = null;
  private generation = 0;
  private release() {
    const actuator = this.actuator;
    // The selected pad may already be gone or replaced. Revoke ownership
    // before asking the actuator that actually received output to stop.
    this.actuator = null;
    this.active = false;
    this.sentAt = this.peakAt = -Infinity;
    this.peak = this.previousStrong = 0;
    this.generation++;
    try {
      void actuator?.reset?.()?.catch(() => undefined);
    } catch {
      // Disconnected/unsupported hardware must not interrupt the game loop.
    }
  }
  update(pad: RumblePad | null, magnitudes: { weak: number; strong: number }, now: number) {
    const actuator = pad?.vibrationActuator ?? null;
    if (this.actuator && actuator !== this.actuator) this.release();
    if (!actuator?.playEffect || !Number.isFinite(now)) return;
    // A kerb strike or touchdown may be shorter than the device's 100 ms
    // command interval. Keep one rising peak for the next command, scoped
    // to the current actuator. Discard stale samples after a stall or seek.
    if (now >= this.sentAt && now - this.sentAt < 100) {
      if (magnitudes.strong > this.previousStrong + 0.05 && magnitudes.strong > this.peak) {
        this.peak = magnitudes.strong;
        this.peakAt = now;
      }
      return;
    }
    const age = now - this.peakAt;
    const strong =
      age >= 0 && age < 100 && now >= this.sentAt
        ? Math.max(magnitudes.strong, this.peak * (1 - age * 0.0025))
        : magnitudes.strong;
    this.peak = 0;
    this.peakAt = -Infinity;
    this.previousStrong = strong;
    const quiet = magnitudes.weak < 0.02 && strong < 0.02;
    if (quiet && !this.active) return;
    const generation = ++this.generation;
    this.actuator = actuator;
    this.sentAt = now;
    this.active = !quiet;
    const failed = () => {
      // A rejected older effect cannot stop a newer one, even on the same pad.
      if (this.generation === generation && this.actuator === actuator) this.release();
    };
    try {
      void actuator
        .playEffect('dual-rumble', {
          duration: 120,
          weakMagnitude: quiet ? 0 : magnitudes.weak,
          strongMagnitude: quiet ? 0 : strong,
        })
        .catch(failed);
    } catch {
      failed();
    }
  }
  /** Pause, focus loss, disconnect and menus: no stale vibration survives. */
  stop(_pad: RumblePad | null) {
    this.release();
  }
}
