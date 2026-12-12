/**
 * Longitudinal paver joints on racing circuits. A joint is a narrow strip
 * of cooler, coarser mix, with patches of shiny bitumen in the recess.
 * Both scales follow the lap rather than the world axes. Existing material
 * coordinates and noise provide all variation, with no new samplers.
 */
export const PAVING = Object.freeze({
  pass: 3.85,
  offset: 1.56,
  shoulder: 0.19,
  seal: 0.027,
  relief: 0.0018,
});
const g = (x: number) => x.toFixed(6);

/** Footprint-filtered coverage of a strip. Preserve its area once it
 * becomes narrower than one pixel; retire before the spacing aliases. */
export function stripCoverage(distance: number, half: number, footprint: number) {
  const w = Math.max(footprint, 1e-5);
  return Math.max(0, Math.min(1, (half * 2) / w, (half - Math.abs(distance)) / w + 0.5));
}

export function pavingFinish(lapLength: number) {
  const runs = Math.max(1, Math.round(lapLength / 32));
  const courses = Math.max(1, Math.round(lapLength / 6.4));
  return /* glsl */ `
#ifdef APEX_SCAN_HEX
  {
    float station = vRoadMetres.y / ${g(lapLength)};
    float lane = (vRoadMetres.x - ${g(PAVING.offset)}) / ${g(PAVING.pass)};
    float passId = floor(lane + 0.5);
    float drift = apexLapNoise(vec2(4.73, station * ${g(runs)}), ${g(runs)});
    float binder = apexLapNoise(vec2(passId * 5.8 + 0.13, station * ${g(courses)}), ${g(courses)});
    float seam = (lane - passId) * ${g(PAVING.pass)} - (drift - .5) * .38;
    // Resolve the lateral derivative before wrapping the paver coordinate.
    float width = max(.00001, fwidth(vRoadMetres.x - drift * .38));
    float nearField = 1. - smoothstep(.14, .65, width);
    float band = 1. - smoothstep(.0, ${g(PAVING.shoulder)} + width, abs(seam));
    float broken = mix(.20, 1., smoothstep(.21,.76,binder));
    float halfSeal = ${g(PAVING.seal)} * (.6 + .8 * binder);
    float joint = clamp((halfSeal - abs(seam)) / width + .5, 0., min(1., 2. * halfSeal / width));
    joint *= broken * nearField;
    float shoulder = band * nearField * (1. - joint);
    // Sparse reclaimed mix beside the seam, then a much narrower dark seal.
    // Rubber and recent repairs obscure the older construction underneath.
    float bare = (1. - snowCover) * (1. - apexRepair) * (1. - min(1., apexLineMask) * .75);
    float matTone = (binder - .5) * .16 * (1. - smoothstep(.45,1.6,abs(seam)));
    diffuseColor.rgb *= 1. + bare * (nearField * matTone + shoulder * .105 - joint * .48);
    apexPavingRough = bare * (.06 * shoulder - .16 * joint);
    // Analytic slope, since differentiating a filtered height would
    // require undefined second derivatives of the pixel footprint.
    float lip = (abs(seam) - halfSeal) / .018;
    apexPavingSlope = ${g(PAVING.relief/0.036)} * bare * broken * sign(seam)
      * max(0., 1. - abs(lip)) * (1. - smoothstep(.012,.055,width));
  }
#endif`;
}

/** Surface-gradient bump in view space. Use the metric derivative basis
 * of the actual banked road instead of assuming a horizontal plane. */
export const PAVING_NORMAL = /* glsl */ `
#ifdef APEX_SCAN_HEX
  vec3 pavingDx = -dFdx(vViewPosition);
  vec3 pavingDy = -dFdy(vViewPosition);
  vec3 pavingU = cross(pavingDy, normal);
  vec3 pavingV = cross(normal, pavingDx);
  float pavingDet = dot(pavingDx, pavingU);
  vec3 pavingGrad = apexPavingSlope * (dFdx(vRoadMetres.x) * pavingU + dFdy(vRoadMetres.x) * pavingV);
  normal = normalize(normal - pavingGrad * sign(pavingDet) / max(abs(pavingDet), 1.e-8));
#endif`;
