/**
 * Titanium fragments stay above the recorded strike plane. Solve the impact
 * time inside each step. Simply reflecting at the end of a step would push
 * fragments through banking and make a 30 Hz replay bounce late.
 * Only an active skid slot uses this state. Heights are measured relative to
 * the road so the contact calculation is stable far from the world origin.
 */
export class SkidFragments {
  private readonly planes: Float32Array;
  constructor(capacity: number) {
    this.planes = new Float32Array(capacity * 4);
  }
  start(i: number, x: number, y: number, z: number) {
    const o = i * 4;
    const norm = Math.hypot(x, y, z);
    const valid = Number.isFinite(norm) && norm > 0.0001 && y / norm > 0.25;
    this.planes[o] = valid ? x / norm : 0;
    this.planes[o + 1] = valid ? y / norm : 1;
    this.planes[o + 2] = valid ? z / norm : 0;
    this.planes[o + 3] = 0.005;
  }
  step(i: number, p: Float32Array, v: Float32Array, g: number, dt: number) {
    const k = i * 3,
      o = i * 4;
    const nx = this.planes[o],
      ny = this.planes[o + 1],
      nz = this.planes[o + 2];
    const gravity = -g * ny;
    // A second fast rebound can still land before a long frame ends.
    for (let n = 0; n < 4; n++) {
      const height = this.planes[o + 3];
      const vn = nx * v[k] + ny * v[k + 1] + nz * v[k + 2];
      const end = height + dt * (vn - 0.5 * gravity * dt);
      const impact = end < 0;
      const t = impact
        ? Math.min(dt, (vn + Math.sqrt(vn * vn + 2 * gravity * height)) / gravity)
        : dt;
      p[k] += v[k] * t;
      p[k + 1] += (v[k + 1] + 0.5 * g * t) * t;
      p[k + 2] += v[k + 2] * t;
      v[k + 1] += g * t;
      this.planes[o + 3] = Math.max(0, end);
      if (!impact) return true;
      const speed = gravity * t - vn;
      if (speed < 0.32) return false;
      // Retain more tangential than normal speed on a glancing hit.
      const friction = 0.76,
        restitution = 0.38,
        impulse = (friction + restitution) * speed;
      v[k] = v[k] * friction + nx * impulse;
      v[k + 1] = v[k + 1] * friction + ny * impulse;
      v[k + 2] = v[k + 2] * friction + nz * impulse;
      dt -= t;
    }
    return false;
  }
}
