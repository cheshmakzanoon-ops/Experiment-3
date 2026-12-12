/** A linear filter for narrow, regularly spaced joints. Integrate a periodic
 * stripe across the footprint, including full periods on grazing views. A
 * 10 mm joint stays 10 mm wide on the ground as it falls below one pixel.
 * Reduce the phase first to avoid subtracting kilometre-scale stations. */
export const PORT_JOINT_GLSL = /* glsl */ `
float portBand(float phase, float halfWidth, float footprint) {
  float w = max(footprint, .0001);
  vec2 ends = fract(phase) + halfWidth + vec2(-.5,.5)*w;
  vec2 primitive = floor(ends)*(2.*halfWidth) + min(fract(ends),vec2(2.*halfWidth));
  return clamp((primitive.y-primitive.x)/w,0.,1.);
}
`;
