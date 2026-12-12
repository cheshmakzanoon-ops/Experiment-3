interface Point {
  x: number;
  y: number;
  z: number;
}
const axes = ['x', 'y', 'z'] as const;

/**
 * Solve x'' + 2ωx' + ω²(x - goal) = 0 for a linearly moving boom end.
 * Carry the camera and previous goal with the chassis first. At steady
 * speed even a fast car stays centred. Only changes in heading, load
 * and extension reach the damper. Festival omits Y travel to filter heave.
 *
 * Previous is the last requested eye, never the last *filtered* eye.
 * Without it the input is a step, useful when snapping to a fixed target.
 */
export function advanceChaseSpring(
  position: Point,
  velocity: Point,
  target: Point,
  omega: number,
  dt: number,
  travel?: { x: number; z: number; y?: number },
  previous?: Point,
) {
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(omega) || omega <= 0) return;
  const z = omega * dt;
  const decay = Math.exp(-z);
  // Integrated step response to a unit ramp, and its final velocity.
  // The normal expressions lose precision for tiny sub-frame replay steps.
  const ramp =
    z < 0.001 ? z * z * (1 / 6 - z / 12 + (z * z) / 40) : 1 + decay + (2 * Math.expm1(-z)) / z;
  const rate =
    z < 0.001 ? omega * z * (0.5 - z / 3 + (z * z) / 8) : (-Math.expm1(-z) - z * decay) / dt;
  for (const axis of axes) {
    const carry = travel?.[axis] ?? 0;
    const start = previous ? previous[axis] + carry : target[axis];
    const change = target[axis] - start;
    const error = position[axis] + carry - start;
    const j = velocity[axis] + omega * error;
    position[axis] = start + (error + j * dt) * decay + change * ramp;
    velocity[axis] = (velocity[axis] - j * z) * decay + change * rate;
  }
}
