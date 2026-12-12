import { Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.ts';
import { Track, trackPoint } from '../simulation/track.ts';

// The concrete apron extends 275 mm into the corridor. The extra space
// protects the near plane, posts, and interpolation between fence stations.
const EDGE = 0.68;
const EASE = 0.7;

/** Keep a chase lens inside the same physical corridor as its subject.
 * The spring is solved in free space. Only the displayed eye is constrained,
 * so sliding along a wall cannot wind up the spring or change its replay.
 * This is for paved ribbons. The dirt rig solves its own jump clearance. */
export class CircuitChaseClearance {
  private readonly section = trackPoint();
  private readonly axis = new Vector3();
  private readonly raw = new Vector3();
  private readonly to = new Vector3();
  private readonly aim = new Vector3();
  private readonly swing = new Quaternion();
  private active = false;

  restore(eye: Vector3) {
    if (this.active) eye.copy(this.raw);
    this.active = false;
  }

  constrain(
    track: Track,
    station: number,
    centre: Vector3,
    eye: Vector3,
    gaze: Vector3,
    up: Vector3,
  ) {
    this.active = false;
    const dx = eye.x - centre.x,
      dz = eye.z - centre.z;
    const reach = Math.hypot(dx, dz);
    if (reach < 0.1 || !Number.isFinite(station + reach)) return false;
    // Project locally at a crossing or hairpin. A nearest search over the
    // whole course could constrain the lens to the neighbouring straight.
    const p = this.section;
    track.at(station, p);
    const lateral = (centre.x - p.x) * p.nx + (centre.z - p.z) * p.nz;
    const side = lateral < 0 ? -1 : 1;
    // The boom is well inside the paved ribbon in normal running.
    if (Math.abs(lateral) + reach + EDGE + EASE < p.width) return false;
    if (Math.abs(lateral) > track.boundaryAt(p, side) + 0.7) return false;
    this.raw.copy(eye);
    // Tight corners change the local wall normal as the lens moves inward.
    // Recheck the projected sight line only if the first pass found a hit.
    let moved = false;
    for (let pass = 0; pass < 5; pass++) {
      const ex = eye.x - centre.x,
        ez = eye.z - centre.z;
      let shift = 0;
      for (let k = 1; k <= 6; k++) {
        const t = k / 6;
        const x = centre.x + t * ex,
          z = centre.z + t * ez;
        let along = 0;
        for (let i = 0; i < 3; i++) {
          track.at(station + along, p);
          along = clamp(along + (x - p.x) * p.tx + (z - p.z) * p.tz, -reach * 1.45, reach * 1.45);
        }
        let offset = (x - p.x) * p.nx + (z - p.z) * p.nz;
        // Resolve rail tapers against the same segment index as contact. At
        // junctions, reject a result on another layer or branch of the road.
        if (Math.abs(offset) > p.width - EDGE - EASE) {
          const nearest = track.nearest(x, z, p, centre.y + t * (eye.y - centre.y));
          const gap = Math.abs(p.s - station);
          if (Math.min(gap, track.length - gap) <= reach * 2) offset = nearest;
          else track.at(station + along, p);
        }
        const sign = offset >= 0 ? 1 : -1;
        const depth = (Math.abs(offset) - track.boundaryAt(p, sign) + 0.44) / t + (EDGE - 0.44);
        if (pass > 0 && depth <= 0.001) continue;
        if (depth <= -EASE) continue;
        // Smooth max(depth,0) from above. Position and velocity are continuous
        // at first contact and at the end of the cushioning band.
        const travel = pass > 0 || depth >= EASE ? depth : (depth + EASE) ** 2 / (4 * EASE);
        if (travel > shift) {
          this.axis.set(-sign * p.nx, 0, -sign * p.nz);
          shift = travel;
        }
      }
      if (shift <= 0) break;
      moved = true;
      eye.addScaledVector(this.axis, shift);
      // Blend with the already cushioned in-plane travel. Updating altitude
      // here lets the following pass resolve the actual road layer.
      const flat = (eye.x - centre.x) ** 2 + (eye.z - centre.z) ** 2;
      const loss = Math.max(0, reach * reach - flat);
      const h = this.raw.y - centre.y;
      eye.y =
        centre.y + h + (Math.sqrt(h * h + loss * 2) - h) * smooth(0, 0.15, loss / (reach * reach));
    }
    if (!moved) return false;
    this.active = true;
    this.to.subVectors(centre, this.raw).normalize();
    this.aim.subVectors(gaze, this.raw);
    const distance = this.aim.length();
    this.aim.normalize();

    // Convert compression into elevation; at a head-on blockage a direct
    // shortening would put the camera inside the car. Rotate the screen
    // basis with the boom so the view can pass overhead without a yaw flip.
    const flat = (eye.x - centre.x) ** 2 + (eye.z - centre.z) ** 2;
    const lost = Math.max(0, reach * reach - flat);
    this.aim.lerp(this.to, smooth(0, 0.15, lost / (reach * reach))).normalize();
    this.swing.setFromUnitVectors(this.to, this.axis.subVectors(centre, eye).normalize());
    up.applyQuaternion(this.swing);
    gaze.copy(eye).addScaledVector(this.aim.applyQuaternion(this.swing), distance);
    return true;
  }
}
