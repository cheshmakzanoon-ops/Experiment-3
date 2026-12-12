import { clamp, G, Vec3 } from '../core/math.ts';
import type { Track } from './track.ts';
import { surfaceSample } from './track.ts';

export interface Fragment {
  active: boolean;
  kind: number;
  age: number;
  mass: number;
  position: Vec3;
  velocity: Vec3;
  /** Unwrapped heading around world Y, +Z at zero. */
  rotation: number;
  spin: number;
}
/** Vertical offset of the debris contact datum in the snapshot. */
export const FRAGMENT_FOOT = 0.025;

/** A thin planform has much more drag moving across its leading edge
 * than spanwise. This is a projected CdA (square metres), including the
 * relatively tall endplates of the rear assembly. */
export function fragmentDrag(kind: number, yaw: number, velocity: Vec3) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const normal = Math.abs(velocity.x * s + velocity.z * c);
  const along = Math.abs(velocity.x * c - velocity.z * s);
  const broadside = kind === 2 ? 0.36 : 0.18;
  return 0.5 * 1.225 * (normal * broadside + along * 0.064 + Math.abs(velocity.y) * 0.7);
}

/** Off-centre contact imparts angular momentum about the car's vertical
 * axis. Only a small share of the collision energy goes into this release.
 * A centred strike gives no artificial spin. */
export function releaseSpin(
  mass: number,
  halfSpan: number,
  impactX: number,
  energy: number,
  rear: boolean,
) {
  const inertia = (mass * (halfSpan * halfSpan + 0.18 * 0.18)) / 3;
  const energyShare = Math.min(0.00035 * energy, 105);
  return (
    (rear ? -1 : 1) * clamp(impactX / halfSpan, -1, 1) * Math.sqrt((2 * energyShare) / inertia)
  );
}

/** Bounded per-car debris pool; fragments carry inherited contact velocity and
 * exchange impulses with the ground. Expired pieces do not allocate replacements. */
export class DebrisPool {
  readonly pieces: Fragment[] = Array.from({ length: 4 }, () => ({
    active: false,
    kind: 0,
    age: 0,
    mass: 0,
    position: new Vec3(),
    velocity: new Vec3(),
    rotation: 0,
    spin: 0,
  }));
  private surface = surfaceSample();
  emit(kind: number, position: Vec3, velocity: Vec3, mass: number, spin: number, heading = 0) {
    const piece = this.pieces.find((p) => !p.active);
    if (!piece) return;
    piece.active = true;
    piece.kind = kind;
    piece.age = 0;
    piece.mass = mass;
    piece.position.copy(position);
    piece.velocity.copy(velocity);
    piece.rotation = heading;
    piece.spin = spin;
  }
  step(dt: number, track: Track) {
    for (const p of this.pieces) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age > 20) {
        p.active = false;
        continue;
      }
      p.velocity.y -= G * dt;
      // Drag law relative to still air. Integrate a quadratic speed decay
      // exactly along this step's direction instead of reversing at high speed.
      const drag = fragmentDrag(p.kind, p.rotation, p.velocity);
      p.velocity.scale(1 / (1 + (drag * dt) / Math.max(1, p.mass)));
      p.position.addScaled(p.velocity, dt);
      p.rotation += p.spin * dt;
      p.spin *= Math.exp(-dt * (0.13 + 0.075 * drag));
      track.sample(p.position.x, p.position.z, this.surface, p.position.y);
      const floor = this.surface.height + FRAGMENT_FOOT;
      if (p.position.y > floor) continue;
      p.position.y = floor;

      // Resolve the impact and the slide separately in the contact plane.
      // A small bounce dies out into static friction, even on a bank.
      const normal = this.surface.normal;
      const approach = p.velocity.dot(normal);
      if (approach >= 0) continue;
      const rebound = approach < -1.1 ? -0.18 * approach : 0;
      p.velocity.addScaled(normal, -approach);
      const tangent = p.velocity.length();
      const impulse = rebound - approach;
      const friction = 0.53 * impulse;
      if (tangent <= friction) p.velocity.set(0, 0, 0);
      else p.velocity.scale((tangent - friction) / tangent);
      p.velocity.addScaled(normal, rebound);
      const lever = p.kind === 1 ? 0.64 : 0.42;
      p.spin = Math.sign(p.spin) * Math.max(0, Math.abs(p.spin) - (friction * 0.46) / lever);
    }
  }
}
