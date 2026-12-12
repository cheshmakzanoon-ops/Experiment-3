import * as T from 'three';

/** Style.w is ordinarily a cap/phone lottery in [0,1]. A capped flag bearer
 * uses the spare code 2. This leaves the fully occupied sculpt vertex layout
 * alone, including instance and shadow streams. */
export const FLAG_BEARER = 2;

/** Shoulder from SPECTATOR_RIG and the palm centre of the right resting arm
 * (arm coordinate > .915). Both baked poses and builds agree within 6 mm.
 * Apply the same body proportions and rest lean as crowdShape in crowd.ts.
 * The flag instance starts at the shoulder. Its only extra attribute is the
 * vector to the grip and the phase of this particular spectator. */
export function flagGrip(
  seat: T.Matrix4,
  style: T.BufferAttribute | T.InterleavedBufferAttribute,
  i: number,
  phase: number,
) {
  const standing = style.getZ(i);
  const point = (x: number, y: number, z: number) => {
    y = 0.1 + (y - 0.1) * style.getY(i);
    const lean = (((phase * 1.93) % 1) - 0.5) * 0.09;
    return new T.Vector3(x + (y - 0.12) * lean, y, z * style.getX(i));
  };
  const shoulder = point(0.09 - 0.44 * standing, 0.5 + 0.5 * standing, 0.165);
  const arm = point(-0.251 - 0.418 * standing, 0.193 + 0.477 * standing, 0.116).sub(shoulder);
  return {
    matrix: seat.clone().multiply(new T.Matrix4().makeTranslation(shoulder)),
    grip: [arm.x, arm.y, arm.z, phase],
  };
}

/** Shoulder swing in the seated frame (facing -X), shared in colour, shadow
 * and cloth. Integer harmonics of the wrapped clock survive a replay seek. */
export const FLAG_ARM_GLSL = /* glsl */ `
mat3 supporterArm(float clock, float phase) {
  float swing = -1.04 + .15*sin(clock*3. + phase) + .045*sin(clock*5. + phase*2.31);
  float c = cos(swing), s = sin(swing);
  return mat3(c,s,0., -s,c,0., 0.,0.,1.);
}`;
