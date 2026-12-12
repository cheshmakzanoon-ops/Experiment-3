// Bind-space metric grain avoids glTF lettering UV islands and survives live
// carcass deformation. Derive angular footprint BEFORE wrapping the phase.
vec2 tireRadial = vTireBind.yz;
float tireRadius = max(length(tireRadial), .001);
float tireAngle = atan(tireRadial.y, tireRadial.x) / 6.28318530718;
vec2 tireDx = dFdx(tireRadial), tireDy = dFdy(tireRadial);
float tireAngularPixel = (abs(tireRadial.x * tireDx.y - tireRadial.y * tireDx.x) +
  abs(tireRadial.x * tireDy.y - tireRadial.y * tireDy.x)) /
  max(6.28318530718 * dot(tireRadial, tireRadial), .00001);
float tireAcross = vTireBind.x / max(treadSurface.z, .1);
float tireAcrossPixel = max(fwidth(tireAcross), .00001);
float tireWet = clamp(treadSurface.x, 0., 1.);
float tireStyle = clamp(treadSurface.y, 0., 2.);
float tireCrown = smoothstep(.314, .329, tireRadius) *
  (1. - smoothstep(.70, .90, abs(tireAcross)));
float tireGroove = 0.;
float tireInk = 0.;
// D12: slick tread #2a2a2a on the crown, sidewall #1f2022 off it.
diffuseColor.rgb = mix(treadSidewallColor, diffuseColor.rgb, tireCrown);
if (tireStyle > .5) {
  float wetStyle = step(1.5, tireStyle);
  float channels = mix(2., 3., wetStyle);
  float longitudinal = apexStripeCoverage((tireAcross + 1.) * channels,
    tireAcrossPixel * channels, mix(.028, .048, wetStyle));
  float crossPhase = tireAngle * 36. + abs(tireAcross) * mix(1.5, 2.5, wetStyle);
  float crossPixel = tireAngularPixel * 36. + tireAcrossPixel * mix(1.5, 2.5, wetStyle);
  float drainage = apexStripeCoverage(crossPhase, crossPixel, mix(.042, .068, wetStyle));
  tireGroove = (1. - (1. - longitudinal) * (1. - drainage)) * tireCrown;
}
vec2 grainUv = vec2(tireAcross * 45., tireAngle * 180.);
float grainHash = fract(sin(dot(vec2(floor(grainUv.x), mod(floor(grainUv.y), 180.)), vec2(12.9898, 78.233))) * 43758.5453);
float grainWidth = max(tireAcrossPixel * 45., tireAngularPixel * 180.);
float grainDetail = 1. - smoothstep(.5, 1.8, grainWidth);
float speck = 1. - smoothstep(.22, .46, length(fract(grainUv) - .5));
float dirt = clamp(treadCondition.x, 0., 1.);
float dirtMask = mix(dirt * .36, (1. - step(dirt, grainHash)) * speck, grainDetail);
speck = mix(.36, speck, grainDetail);
float wearDetail = 1. - smoothstep(.4, 2., tireAcrossPixel * 55.);
float wearLines = .5 + .5 * sin(tireAcross * 55.) * wearDetail;
// A hot blister tears out pockets; cold graining rolls rubber into diagonal
// ridges. Keep their shapes bound to the tyre and converge to coverage before
// either the fragment footprint or shutter exposure undersamples them.
float tireWearRelief = 0.;
float tireWearTone = 1.;
if (treadCondition.z + treadCondition.w + treadFlat > .0001) {
  float resolved = grainDetail * (1. - smoothstep(.18, .95, treadSide.x));
  float blister = clamp(treadCondition.z, 0., 1.) * mix(.22, speck * smoothstep(.54,.8,grainHash), resolved);
  float ridgePhase = tireAcross * 20. + sin(6.2831853 * tireAngle * 7.) * 1.3;
  float ridges = apexStripeCoverage(ridgePhase, tireAcrossPixel * 20. + tireAngularPixel * 58., .14);
  float grain = clamp(treadCondition.w, 0., 1.) * mix(.14, ridges * (.45 + .55 * speck), resolved);
  // Phase zero is the downward contact at which the carcass has maximum
  // flat-spot deflection. This lighter scrub flats off as it rotates away.
  float scar = (1. - smoothstep(.019, .083, abs(fract(tireAngle + 1.) - .5)))
             * (1. - smoothstep(.4, .9, abs(tireAcross)));
  float flatWear = clamp(treadFlat,0.,1.) * mix(.085, scar, 1.-treadSide.x);
  tireWearTone += tireCrown * (-.35 * blister + .24 * grain + .35 * flatWear);
  tireWearRelief = tireCrown * resolved * (-.0007 * blister + .00038 * grain);
}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .073, .042), dirtMask * .85);
diffuseColor.rgb *= tireWearTone * (1. - clamp(treadCondition.y, 0., 1.) * wearLines * .22);
diffuseColor.rgb *= (1. - tireGroove * .56) * (1. - tireWet * .12);

// Broken-in slicks show circumferential burnishing, cast nibs and traces of
// the mould joints even while fresh. The lateral structure survives spin.
// Angular scuffs integrate out before the shutter undersamples them.
float tireResolved = grainDetail * (1. - smoothstep(.06,.75,treadSide.x));
float tireScrub = (grainHash-.5) * (.62 + .38*speck) * tireResolved;
float tirePolish = sin(tireAcross * 36. + .6*sin(tireAcross * 9.)) * wearDetail;
float tireFine = sin(tireAcross * 189. + tirePolish*1.1)
    * (1.-smoothstep(.5,2.5,tireAcrossPixel*189.));
float moldLine = 1.-smoothstep(.002,.009+tireAcrossPixel,abs(abs(tireAcross)-.47));
moldLine *= (1.-smoothstep(.005,.09,tireAcrossPixel)) * (1.-smoothstep(0.,.14,treadCondition.y));
float tireFinish = tireCrown*(1.-tireGroove);
float tireRubber = tireFinish*(.075*tirePolish + .064*tireFine + .21*tireScrub - .10*moldLine);
diffuseColor.rgb *= 1.+tireRubber;
tireWearRelief += tireFinish * (.000075*tireFine + .000195*tireScrub + .00015*moldLine);
// Raised bead protector and a fine die seam under the lettering.
float tireRpx = max(fwidth(tireRadius),.00007);
float tireBead = smoothstep(.78,.93,abs(tireAcross)) * (1.-smoothstep(.001,.012,tireRpx))
    * (1.-smoothstep(.00075,.002+tireRpx,abs(tireRadius-.256)));
float tireRimLine = (1.-smoothstep(.001,.005,tireRpx)) *
    (1.-smoothstep(.0003,.0008+tireRpx,abs(tireRadius-.264)));
diffuseColor.rgb *= 1. + .27*tireBead - .26*tireRimLine;
tireWearRelief += .00048*tireBead - .00018*tireRimLine;
