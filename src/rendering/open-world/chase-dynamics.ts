import { clamp } from '../../core/math.ts';

export interface ChaseMotion {
  speed: number;
  forward: number;
  lateral: number;
  yawRate: number;
  longitudinalG: number;
  lateralG?: number;
  grounded?: boolean;
}
export interface ChaseCues {
  yaw: number;
  lookYaw: number;
  distance: number;
  height: number;
  fov: number;
  lookAhead: number;
  shoulder: number;
  roll: number;
}
const finite = (n: number) => (Number.isFinite(n) ? n : 0);
const neutral = (): ChaseCues => ({
  yaw: 0,
  lookYaw: 0,
  distance: 0,
  height: 0,
  fov: 0,
  lookAhead: 0,
  shoulder: 0,
  roll: 0,
});
const channels = Object.keys(neutral()) as (keyof ChaseCues)[];

/** Follow the path of the tyres rather than the steering wheel. This keeps
 * the exit visible when the driver applies opposite lock in a drift. */
export class FestivalChaseDynamics {
  readonly cues = neutral();
  private readonly target = neutral();
  private readonly previous = neutral();
  private lastSpeed = 0;
  private initialized = false;
  update(sample: ChaseMotion, dt: number, cut = false): Readonly<ChaseCues> {
    if (!Number.isFinite(dt) || dt < 0) return this.cues;
    const snap = cut || !this.initialized;
    if (!snap && dt === 0) return this.cues;
    const speed = clamp(Math.abs(finite(sample.speed)), 0, 140);
    const moving = clamp((speed - 4) / 24, 0, 1);
    const forward = finite(sample.forward),
      lateral = finite(sample.lateral);
    // Release velocity alignment smoothly near a spin. No rearward atan2
    // direction can rotate the camera around a stationary or reversing car.
    const fade = clamp((forward - 1) / 6, 0, 1);
    const slip =
      fade > 0 ? clamp(Math.atan2(lateral, forward), -0.9, 0.9) * fade * fade * (3 - 2 * fade) : 0;
    const load = sample.grounded === false ? 0 : moving;
    const acceleration = clamp(finite(sample.longitudinalG), -1.5, 1.5) * load;
    const rate = clamp(finite(sample.yawRate), -1.5, 1.5);
    const turn = Math.tanh(finite(sample.lateralG ?? 0) / 1.25) * load;
    const target = this.target;
    target.yaw = slip * 0.43 * moving;
    target.lookYaw = (rate * 0.12 * fade + slip * 0.15) * moving;
    target.distance = acceleration * 0.23;
    target.height = -acceleration * 0.075;
    target.fov = 11 * Math.pow(clamp(speed / 75, 0, 1), 0.8);
    target.lookAhead = Math.min(5, speed * 0.075);
    // Camera inertia puts the eye outside the arc, preserving the inside
    // shoulder of the road through the apex. Maximum roll is 1.25 degrees.
    target.shoulder = -0.24 * turn;
    target.roll = 0.022 * turn;

    // Integrate y' = rate * (target - y) over the measured ramp. Sampling just
    // the latest acceleration pushes the cornering cues ahead at low refresh
    // rates. Preserve step response for teleports and discontinuous velocities.
    const z = dt * 5.5;
    const response = -Math.expm1(-z);
    const ramp = z < 0.001 ? z * (0.5 - z / 6 + (z * z) / 24) : 1 - response / z;
    const jump = Math.abs(speed - this.lastSpeed) > 30 * dt;
    for (const key of channels) {
      const next = target[key];
      const from = jump ? next : this.previous[key];
      if (snap) this.cues[key] = next;
      else this.cues[key] += (from - this.cues[key]) * response + (next - from) * ramp;
      this.previous[key] = next;
    }
    this.lastSpeed = speed;
    this.initialized = true;
    return this.cues;
  }
  reset() {
    this.initialized = false;
    for (const key of channels) this.cues[key] = this.previous[key] = 0;
    this.lastSpeed = 0;
  }
}
export { advanceChaseSpring } from '../chase-spring.ts';
