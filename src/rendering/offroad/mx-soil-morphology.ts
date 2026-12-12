import type * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';

/** Fractions of the existing, area-integrated course cells. Turf, asphalt
 * and gravel remain the remainder; no second soil classifier is invented. */
export const MX_SOIL_MORPHOLOGY_KINDS = ['hardpack', 'loam', 'sand', 'mud'] as const;
export const MX_SOIL_MORPHOLOGY_HOOK = 'mx-soil-morphology-v3';

const DECLARATIONS = /* glsl */ `
#define MX_SOIL_HAS_WATER_FILM
varying vec4 vMxSoilMix;
float mxMorphRelief = 0.0;
float mxMorphCavity = 0.0;
float mxMorphFilm = 0.0;
float mxMorphReservoir = 0.0;
// Evaluate value and the two analytic slopes together from the four
// existing corner samples. Differencing thresholded clods in screen space
// produced blocky 2x2 shadows, particularly in a low view of a wet berm.
vec3 mxValueSlope( vec2 f, vec4 heights ) {
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  vec2 a = mix( heights.xz, heights.yw, u.x );
  vec2 b = mix( heights.xy, heights.zw, u.y );
  return vec3( mix( a.x, a.y, u.y ), 6.0 * f * ( 1.0 - f ) * vec2( b.y - b.x, a.y - a.x ) );
}
vec3 mxNoiseSlope( vec2 p ) {
  vec2 i = floor( p );
  return mxValueSlope( fract( p ), vec4( mxSoilHash( i ), mxSoilHash( i + vec2( 1.0, 0.0 ) ),
    mxSoilHash( i + vec2( 0.0, 1.0 ) ), mxSoilHash( i + 1.0 ) ) );
}
float mxSmoothSlope( float start, float end, float x ) {
  float u = clamp( ( x - start ) / ( end - start ), 0.0, 1.0 );
  return 6.0 * u * ( 1.0 - u ) / ( end - start );
}
vec2 mxClodSlope = vec2( 0.0 );
vec2 mxRakeSlope = vec2( 0.0 );
// A ripped clod has an angular top and a displaced heel. Pick pieces out
// of connected ridges, folding a second layer across the first so the
// aggregate tears into groups and fractured edges at many scales.
vec2 mxSoilFragment( vec2 p, float frequency, float amount, out vec2 slope ) {
  float footprint = max( length( mxFp ) * frequency, 0.001 );
  slope = vec2( 0.0 );
  if ( amount == 0.0 || footprint >= 0.97 ) return vec2( 0.0 );
  vec2 q = p * frequency;
  mat2 layer = mat2( 0.87, 1.17, -1.2, 0.73 );
  mat2 fracture = mat2( -1.53, 1.94, -2.08, -1.69 );
  vec3 pocket = mxNoiseSlope( q * 0.63 + 4.7 );
  pocket.yz *= 0.63;
  vec3 grain = mxNoiseSlope( layer * q + pocket.x * 0.57 );
  grain.yz = grain.yz * layer + ( grain.y + grain.z ) * 0.57 * pocket.yz;
  vec3 broken = mxNoiseSlope( fracture * q + grain.x * 0.30 );
  broken.yz = broken.yz * fracture + ( broken.y + broken.z ) * 0.30 * grain.yz;
  float fine = 0.21 * ( 1.0 - smoothstep( 0.11, 0.54, footprint ) );
  vec3 stone = ( 0.38 * pocket + 0.41 * grain + fine * broken ) / ( 0.79 + fine );
  float blur = footprint * 0.15;
  float top = smoothstep( 0.55 - blur, 0.71 + blur, stone.x );
  float heel = smoothstep( 0.49 - blur, 0.571 + blur, stone.x ) - top;
  float visible = 1.0 - smoothstep( 0.24, 0.97, footprint );
  slope = stone.yz * frequency * visible * mxSmoothSlope( 0.55 - blur, 0.71 + blur, stone.x );
  return vec2( top, heel ) * visible;
}
// The lateral footprint resolves long scrape marks further into the
// distance than near-circular pieces. The longitudinal lattice closes at
// the lap seam and has matching derivatives on both sides.
vec3 mxScrape( vec2 p, float lateral, float along ) {
  float sections = max( 2.0, floor( mxCourseLength * along + 0.5 ) );
  vec2 rate = vec2( lateral, sections / mxCourseLength );
  vec2 q = p * rate;
  vec2 s = mod( floor( q.y ) + vec2( 0.0, 1.0 ), sections );
  float seed = floor( q.x ) + 163.71;
  vec3 h = mxValueSlope( fract( q ), vec4(
    mxSoilHash( vec2( s.x, seed ) ), mxSoilHash( vec2( s.x, seed + 1.0 ) ),
    mxSoilHash( vec2( s.y, seed ) ), mxSoilHash( vec2( s.y, seed + 1.0 ) ) ) );
  h.yz *= rate;
  return h;
}
#ifdef MX_HIGH_DETAIL
// Exposed hardpack shrinks in the sun. Use the gap between the closest
// two clay flakes to cut a narrow fissure with a lighter curled edge.
// Only evaluate the cells near the camera, on unbroken, drying clay.
vec2 mxClaySkin( vec2 metres, float amount, float footprint ) {
  if ( amount < 0.01 || footprint > 0.042 ) return vec2( 0.0 );
  vec2 p = metres * 4.8;
  p += 0.42 * vec2( mxSoilNoise( p * 1.4 ), mxSoilNoise( p * 1.8 + 6.4 ) );
  vec2 base = floor( p ), local = fract( p );
  float a = 8.0, b = 8.0;
  for ( int y = -1; y <= 1; y++ ) {
    for ( int x = -1; x <= 1; x++ ) {
      vec2 tile = vec2( float( x ), float( y ) );
      float h = mxSoilHash( base + tile );
      vec2 d = tile - local + 0.16 + 0.68 * vec2( h, fract( h * 23.27 ) );
      float r = dot( d, d );
      b = min( b, max( a, r ) );
      a = min( a, r );
    }
  }
  float gap = sqrt( b ) - sqrt( a );
  float aa = max( 0.008, footprint * 4.8 );
  float fissure = 1.0 - smoothstep( 0.0, 0.036 + aa, gap );
  float edge = 1.0 - smoothstep( 0.0, 0.140 + aa, gap );
  return vec2( fissure, edge - fissure ) * amount *
    ( 1.0 - smoothstep( 0.004, 0.042, footprint ) );
}
#endif
`;

const COLOUR = /* glsl */ `{
  vec4 soil = clamp( vMxSoilMix, 0.0, 1.0 );
  float onSoil = clamp( vMxCourse.z, 0.0, 1.0 );
  float gravel = max( 0.0, onSoil - dot( soil, vec4( 1.0 ) ) );
  // In world metres the same clay flakes meet across the lap seam.
  // Follow the scanned soil's relief march inside a tyre passage.
  vec2 earth = vApexWorld.xz;
  #ifdef APEX_SCAN
    earth += apexSoilShift;
  #endif
  // Rotate the strata separately so the chip and binder fields never
  // resolve to a common grid, even on a long, straight start lane.
  mat2 faceAxes = mat2( 0.8, -0.6, 0.6, 0.8 );
  mat2 chipAxes = mat2( 0.954, 0.30, -0.30, 0.954 );
  vec2 p = faceAxes * earth;
  float broad = mxSoilNoise( p * vec2( 0.7, 0.37 ) + 17.0 );
  float dry = 1.0 - smoothstep( 0.42, 0.85, mxPreparedWet );
  float loose = 1.0 - mxPreparedPacked * 0.8;
  // The same wheel pattern presses shallow marks in firm clay, deeper cuts
  // in loam and softer ridges in sand/mud. Only shading relief changes.
  mxPreparedRelief *= 1.0 - onSoil +
    dot( soil, vec4( 0.48, 1.0, 0.74, 0.8 ) ) + gravel * 0.52;

  // 044/054/058: worked loam breaks into angular crumbs; the swept hardpack
  // between passages exposes smaller chips. Sand has granular softness,
  // while wet mud carries rounded clod shoulders, not dry rake ridges.
  float clodAmount = soil.y * ( 0.48 + broad * 0.52 ) + soil.w * 0.72;
  float chipAmount = soil.x * dry * 0.75 + gravel * 0.9;
  vec2 dc, ds;
  vec2 clod = mxSoilFragment( p, 5.7, clodAmount, dc );
  vec2 chips = mxSoilFragment( chipAxes * earth, 14.0, chipAmount, ds );
  float crumb = clod.x * clodAmount * loose;
  float chip = chips.x * chipAmount * ( 0.3 + loose * 0.7 );
  float pore = clod.y * clodAmount * loose + chips.y * chipAmount * 0.45;
  float grainFade = 1.0 - smoothstep( 0.018, 0.075, length( mxFp ) );
  float sandGrain = ( mxSoilNoise( p * 32.0 + 4.8 ) - 0.5 ) * grainFade * soil.z;
  mxClodSlope = ( dc * faceAxes ) * ( 0.010 * clodAmount * loose )
    + ( ds * chipAxes ) * ( 0.0039 * chipAmount * ( 0.30 + loose * 0.70 ) );
  mxMorphRelief = sandGrain * 0.0011;
  mxMorphCavity = clamp( pore * 0.7 + crumb * 0.18, 0.0, 1.0 );
  diffuseColor.rgb *= 1.0 + crumb * 0.055 + chip * 0.07 + sandGrain * 0.08;

  // Clay binder, loose fines and darker bruised aggregate break up the
  // graded lane at metre scale, large enough to survive a moving camera.
  float matrixTone = 0.66 * mxSoilNoise( earth * 0.46 + 7.14 ) + 0.34 * broad;
  float abrasion = clamp( mxPreparedPacked * 0.58 + mxPreparedGroove * 0.69, 0.0, 1.0 );
  float clay = soil.x + soil.y * 0.87 + soil.w * 0.46;
  float dark = clay * ( 1.0 - smoothstep( 0.14, 0.76, matrixTone ) );
  float powder = ( soil.x + soil.y + soil.z ) * dry * ( 1.0 - abrasion )
    * smoothstep( 0.42, 0.94, matrixTone );
  diffuseColor.rgb *= 1.0 - vec3( 0.24, 0.29, 0.26 ) * dark
    + vec3( 0.12, 0.14, 0.17 ) * powder;
  diffuseColor.rgb *= 1.0 - abrasion * clay * vec3( 0.078, 0.052, 0.042 );

  // The blade and the wheels leave overlapping sweeps at the scale of
  // a boot, a tyre and the width of the grader. Small islands of retained
  // topsoil separate fresh gouges. Read this through the same parallax
  // offset as the surveyed cut, so a clump on a rut wall stays attached.
  vec2 lap = vMxCourse.xy + mxPomShift;
  vec2 line = lap - vec2( vMxFlow, 0.0 );
  float fp = mxFp.x + 0.38 * mxFp.y;
  vec3 blade = mxScrape( line, 1.52, 0.49 );
  float sweep = blade.x;
  line.x += ( sweep - 0.5 ) * 0.24 + ( broad - 0.5 ) * 0.11;
  float fine = 1.0 - smoothstep( 0.023, 0.11, fp );
  float scatter = 1.0 - smoothstep( 0.049, 0.26, fp );
  vec3 crown = scatter > 0.0 ? mxScrape( line, 5.21, 2.1 ) : vec3( 0.5, 0.0, 0.0 );
  vec3 chipsFine = fine > 0.0 ? mxScrape( line, 12.8, 6.41 ) : vec3( 0.5, 0.0, 0.0 );
  float clumps = crown.x - 0.5;
  float splinters = chipsFine.x - 0.5;
  crown.yz += 0.24 * blade.yz * crown.y;
  chipsFine.yz += 0.24 * blade.yz * chipsFine.y;
  float rake = 0.47 * ( sweep - 0.5 ) + 0.68 * clumps * scatter
    + 0.44 * splinters * fine + 0.15 * ( crumb - pore );
  float ripped = ( 0.74 + 0.26 * loose ) * ( soil.x * 0.78 + soil.y + soil.w + soil.z * 0.79 );
  float trough = 1.0 - smoothstep( -0.31, -0.01, rake );
  float ridge = smoothstep( 0.045, 0.32, rake );
  // Pale dust on the exposed tips gives way to damp, darker earth at
  // the base. The soft mud retains much less of the dry mineral crust.
  diffuseColor.rgb *= 1.0 + ripped * (
    vec3( 0.38, 0.41, 0.46 ) * ridge * ( 0.24 + 0.76 * dry )
    - vec3( 0.36, 0.40, 0.42 ) * trough );
  vec2 rakeGrade = 0.47 * blade.yz + 0.68 * crown.yz * scatter + 0.44 * chipsFine.yz * fine;
  float crestSlope = 0.014 * mxSmoothSlope( 0.045, 0.32, rake );
  float troughSlope = 0.011 * mxSmoothSlope( -0.31, -0.01, rake );
  mxRakeSlope = ( rakeGrade * ( crestSlope + troughSlope ) + 0.005 * chipsFine.yz * fine )
    * ripped * scatter;
  mxMorphCavity += ripped * 0.48 * trough;

  // A rough windrow follows the outside of the blade. On the Valley
  // start straight the surveyed hardpack extends to the barrier. Restore
  // broken sod over its unused outer edge before meeting the infield.
  float across = abs( lap.x ) - vMxCourseWidth;
  float edge = across + ( broad - 0.5 ) * 0.69 + ( sweep - 0.5 ) * 0.41 + clumps * scatter * 0.17;
  float windrow = ( 1.0 - smoothstep( 0.042, 0.61, abs( edge + 0.12 ) ) )
    * onSoil * ( 0.49 + 0.51 * ridge ) * ( 1.0 - abs( vMxCourseWear.w ) * 0.8 );
  float verge = smoothstep( -1.29, 0.43, edge ) * onSoil * ( 1.0 - mxSoilIndoor );
  float grass = smoothstep( 0.31, 0.85, 0.46 * matrixTone + 0.54 * sweep + 0.46 * rake );
  float turf = ( 1.0 - mxSoilIndoor ) * smoothstep( 0.33, 2.75, edge ) * soil.x
    * ( 0.27 + 0.73 * grass );
  diffuseColor.rgb *= 1.0 + 0.29 * windrow - verge * ( 0.27 + 0.17 * trough );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.51, 1.26, 0.58 ), turf );
  mxMorphRelief += ( 0.035 * windrow + 0.007 * rake * ( verge + turf ) ) * scatter;
  #ifdef MX_HIGH_DETAIL
    float scale = length( mxFp );
    float fresh = mxSoilNoise( p * 2.23 - 9.1 );
    float grit = ( 0.61 * mxSoilNoise( earth * 10.7 + 32.14 ) +
      0.39 * mxSoilNoise( p * 19.3 + 2.34 ) - 0.5 )
      * ( 1.0 - smoothstep( 0.03, 0.12, scale ) );
    // Expose a cooler, moist core on freshly torn shoulders. Fine
    // fragmentation catches the light on the raised side of the cut.
    float torn = smoothstep( 0.47, 0.84, 0.62 * fresh + 0.38 * matrixTone + 0.43 * grit )
      * ( 0.18 + 0.82 * loose ) * ( soil.y + soil.w + soil.x * 0.59 );
    float unbroken = soil.x * dry * ( 1.0 - abrasion ) * ( 1.0 - 0.7 * mxSoilIndoor ) *
      smoothstep( 0.31, 0.75, matrixTone * 0.64 + fresh * 0.36 + 0.17 * grit );
    vec2 cracks = mxClaySkin( earth, unbroken, scale );
    float crumbs = crumb + chip;
    diffuseColor.rgb *= 1.0 - vec3( 0.29, 0.28, 0.22 ) * torn
      + vec3( 0.14, 0.155, 0.175 ) * crumbs - 0.24 * pore
      + grit * onSoil * ( 0.28 + 0.18 * loose ) - 0.57 * cracks.x + 0.23 * cracks.y;
    mxMorphRelief += 0.004 * torn + ( 0.0008 + 0.0012 * loose ) * grit * onSoil
      - 0.0012 * cracks.x + 0.0007 * cracks.y;
    mxMorphCavity = min( 1.0, mxMorphCavity + cracks.x + 0.32 * torn );
  #endif

  // 043/059: water collects between fragments and in compacted ruts on
  // flatter earth. A steep launch face drains instead of becoming a mirror.
  // This normal comes from the actual, possibly deformed receiver triangle.
  vec3 face = cross( dFdx( vApexWorld ), dFdy( vApexWorld ) );
  float up = abs( face.y ) / max( length( face ), 1e-8 );
  float retention = smoothstep( 0.82, 0.985, up );
  float holding = dot( soil, vec4( 0.55, 0.82, 0.12, 1.0 ) ) + gravel * 0.16;
  float hollows = clamp( mxPreparedGroove * 0.72 +
    smoothstep( 0.022, 0.095, vApexSoil.z ) * 0.45 +
    smoothstep( 0.54, 0.77, broad ) * loose * 0.38
    + trough * 0.36 - ridge * 0.22, 0.0, 1.0 );
  mxMorphReservoir = holding * ( 0.06 + retention * hollows * 0.94 );
  float water = max( mxPreparedWet, clamp( apexSurfaceWetness * apexWetAmount, 0.0, 1.0 ) );
  mxMorphFilm = smoothstep( 0.58, 0.96, water ) * mxMorphReservoir;
  mxMorphRelief *= 1.0 - mxMorphFilm * 0.78;
}`;

const NORMAL = /* glsl */ `{
  vec3 dx = dFdx( -vViewPosition ), dy = dFdy( -vViewPosition );
  vec2 cut = vMxCourse.xy - vec2( vMxFlow, 0.0 );
  vec2 earth = vApexWorld.xz;
  vec2 rise = vec2(
    dot( mxClodSlope, dFdx( earth ) ) + dot( mxRakeSlope, dFdx( cut ) ),
    dot( mxClodSlope, dFdy( earth ) ) + dot( mxRakeSlope, dFdy( cut ) ) );
  rise = rise * ( 1.0 - 0.78 * mxMorphFilm ) +
    vec2( dFdx( mxMorphRelief ), dFdy( mxMorphRelief ) );
  normal = mxReliefNormal( normal, nonPerturbedNormal, dx, dy, rise, 0.48 );
  // Filling pores smooths the underlying scanned/groomed relief too.
  normal = normalize( mix( normal, nonPerturbedNormal, mxMorphFilm * 0.62 ) );
}`;

/** Material morphology follows the same source fractions as the terrain's
 * color, moisture and photographed layers. The already installed groomed
 * soil supplies wheel passages and hash/noise. No samplers, geometry, draws
 * or time state are added; centimetre relief is derivative-filtered shading. */
export function installMxSoilMorphology(material: T.MeshPhysicalMaterial) {
  return chainShaderHook(material, MX_SOIL_MORPHOLOGY_HOOK, (shader) => {
    injectDeclarations(
      shader,
      'common',
      'attribute vec4 mxSoilMix;\nvarying vec4 vMxSoilMix;',
      'vertex',
    );
    injectAfter(shader, 'begin_vertex', 'vMxSoilMix = mxSoilMix;', 'vertex');
    injectAfter(shader, 'common', DECLARATIONS, 'fragment');
    injectAfter(shader, 'color_fragment', COLOUR, 'fragment');
    injectAfter(shader, 'normal_fragment_maps', NORMAL, 'fragment');
    injectAfter(
      shader,
      'roughnessmap_fragment',
      `roughnessFactor = mix( roughnessFactor, max( 0.88, roughnessFactor ),
        vMxSoilMix.z * ( 1.0 - mxMorphFilm ) * 0.65 );
      roughnessFactor = mix( roughnessFactor, max( 0.23, roughnessFactor * 0.6 ), mxMorphFilm );`,
      'fragment',
    );
    injectAfter(
      shader,
      'lights_physical_fragment',
      `#ifdef USE_CLEARCOAT
      material.clearcoat = mix( material.clearcoat,
        max( material.clearcoat * mxMorphReservoir, mxMorphFilm ), clamp( vMxCourse.z, 0.0, 1.0 ) );
      material.clearcoatRoughness = mix( material.clearcoatRoughness,
        min( 1.0, 0.09 + geometryRoughness ), mxMorphFilm );
      #endif`,
      'fragment',
    );
    injectAfter(
      shader,
      'aomap_fragment',
      `reflectedLight.indirectDiffuse *= 1.0 - mxMorphCavity * 0.22;
      reflectedLight.indirectSpecular *= 1.0 - mxMorphCavity * 0.16;`,
      'fragment',
    );
  });
}
