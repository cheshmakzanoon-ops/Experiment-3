import { clamp, mod, smooth, TAU } from '../../core/math.ts';
import type { OffroadCourse } from '../../simulation/offroad/course.ts';

/** Metres of lateral drift for the prepared passes, evaluated once per
 * terrain row. A bike leans onto an existing cut as the bank rises and
 * straightens on exit. Both lines have their own entry, apex and exit.
 * The resulting map is monotone across the width so it cannot fold over
 * under the projection of the jump face, even at an SX hairpin. */
export class MxTrafficSweep {
  private centre = 0;
  private spread = 0;
  private sweep = 0;
  private turn = 0;
  private phase = 0;

  prepare(course: OffroadCourse, station: number, curvature: number) {
    const length = course.length;
    const phase = (TAU * mod(station, length)) / length;
    // Direction changes over the whole flight, much more gradually than
    // pressure. Steering the line off a one-metre launch-load ramp would
    // send the tracks sideways as soon as the wheel leaves the ground.
    let loaded = 0;
    for (const jump of course.jumps) {
      const dx = mod(station - jump.start + 0.5 * length, length) - 0.5 * length;
      const run = jump.end - jump.start;
      loaded = Math.max(loaded, smooth(-12, 2, dx) * (1 - smooth(run - 1, run + 10, dx)));
    }
    // A run up to a jump straightens out. Across flat ground the pack fans
    // out and regroups at different rates on the two sides of the course.
    this.centre = (0.85 * Math.sin(phase * Math.round(length / 48) + 0.46) +
      0.43 * Math.sin(phase * Math.round(length / 31) - 1.56)) * (1 - loaded * 0.8);
    this.spread = 0.105 * Math.sin(phase * Math.round(length / 57) + 0.49) + 0.09 * loaded;
    this.phase = phase * Math.round(length / 27);
    this.sweep = 0;
    this.turn = 0;
    for (const bank of course.spec.berms) {
      if (!bank.lines?.length) continue;
      const span = mod(bank.to - bank.from, length);
      const into = mod(station - bank.from + length * 0.5, length) - length * 0.5;
      if (span < 0.01 || into < -19 || into > span + 15) continue;
      const influence = smooth(-19, 1, into) * (1 - smooth(span - 1, span + 15, into));
      const t = clamp(into / span, 0, 1);
      const bend = 16 * t * t * (1 - t) * (1 - t);
      const progress = t * t * (3 - 2 * t);
      const side = bank.side ?? (curvature > 0 ? -1 : 1);
      // Follow the same quartic sweep as addBermLines, measured from
      // the chord joining the surveyed entry and exit of each groove.
      let centre = 0;
      for (const line of bank.lines)
        centre += line.entry + (line.exit - line.entry) * progress +
          (line.apex - (line.entry + line.exit) * 0.5) * bend;
      // On a short link the next entry can overlap the last exit.
      // A weighted handover avoids snapping to whichever wall is nearer.
      this.sweep += (side * centre * influence) / bank.lines.length;
      this.turn += influence;
    }
    if (this.turn > 0) this.sweep /= this.turn;
    this.turn = Math.min(this.turn, 1);
  }

  at(lateral: number) {
    const straight = this.centre + this.spread * lateral +
      0.38 * Math.sin(this.phase + lateral * 0.74 + 0.33 * this.centre);
    const curved = this.sweep + 0.20 * Math.sin(this.phase * 2 - 0.71 * lateral);
    return straight + (curved - straight) * this.turn;
  }
}
