import type * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';

/** Fractions of the existing, area-integrated course cells. Turf, asphalt
 * and gravel remain the remainder; no second soil classifier is invented. */
export const MX_SOIL_MORPHOLOGY_KINDS = ['hardpack', 'loam', 'sand', 'mud'] as const;
export const MX_SOIL_MORPHOLOGY_HOOK = 'mx-soil-morphology-v2';

const DECLARATIONS = /* glsl */ `
#define MX_SOIL_HAS_WATER_FILM
varying vec4 vMxSoilMix;
float mxMorphRelief = 0.0;
float mxMorphCavity = 0.0;
float mxMorphFilm = 0.0;
float mxMorphReservoir = 0.0;
// A compacted fragment has a broad angular top and a rounded crumbly edge.
// Jittered centres and unequal axes avoid a cobblestone/checkerboard grid.
// The support ends inside its cell; adjacent cells never make a height seam.
vec2 mxSoilFragment( vec2 p, float frequency, float amount ) {
  // Use the unshifted footprint. The caller still evaluates all screen derivatives.
  float footprint = max( length( mxFp ) * frequency * 1.3, 0.001 );
  if ( amount == 0.0 || footprint >= 0.65 ) return vec2( 0.0 );
  vec2 q = p * frequency;
  // Untouched cell supports exposed a square lattice across broad shoulders.
  // Warp the distribution before choosing cells so coarse crumbs form an
  // uneven granular field. Footprint filtering below includes this warp.
  q += ( vec2( mxSoilNoise( q * 0.32 + 2.1 ),
               mxSoilNoise( q * 0.29 + 12.7 ) ) - 0.5 ) * 0.9;
  vec2 cell = floor( q );
  float seed = mxSoilHash( cell + 14.3 );
  vec2 centre = vec2( 0.5 ) + ( vec2( seed,
    mxSoilHash( cell + 37.1 ) ) - 0.5 ) * 0.32;
  vec2 local = fract( q ) - centre;
  float turn = seed * 6.2831853;
  local = mat2( cos( turn ), -sin( turn ), sin( turn ), cos( turn ) ) * local;
  local *= vec2( 1.05 + seed * 0.32, 0.95 + seed * 0.1 );
  float radius = 0.19 + seed * 0.095;
  float d = mix( length( local ),
    max( abs( local.x ) + abs( local.y ) * 0.28,
         abs( local.y ) + abs( local.x ) * 0.28 ), 0.7 );
  float edge = 0.035 + footprint * 0.65;
  float top = 1.0 - smoothstep( radius * 0.38, radius + edge, d );
  float skirt = 1.0 - smoothstep( edge, edge + 0.045, abs( d - radius ) );
  float resolved = 1.0 - smoothstep( 0.22, 0.65, footprint );
  // Windrows break up into isolated clusters. Vary occupancy as well
  // as diameter so each visible pebble need not have four neighbours.
  float occupancy = smoothstep( 0.07, 0.45, mxSoilHash( cell + 8.51 ) );
  return vec2( top, skirt ) * resolved * occupancy;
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
  vec2 p = mat2( 0.8, -0.6, 0.6, 0.8 ) * earth;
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
  vec2 clod = mxSoilFragment( p, 6.2, clodAmount );
  vec2 chips = mxSoilFragment( mat2( 0.954, 0.30, -0.30, 0.954 ) * earth, 14.0, chipAmount );
  float crumb = clod.x * clodAmount * loose;
  float chip = chips.x * chipAmount * ( 0.3 + loose * 0.7 );
  float pore = clod.y * clodAmount * loose + chips.y * chipAmount * 0.45;
  float grainFade = 1.0 - smoothstep( 0.018, 0.075, length( mxFp ) );
  float sandGrain = ( mxSoilNoise( p * 32.0 + 4.8 ) - 0.5 ) * grainFade * soil.z;
  mxMorphRelief = crumb * 0.011 + chip * 0.0035 + sandGrain * 0.002
    - pore * 0.0018;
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
  diffuseColor.rgb *= 1.0 - abrasion * clay * vec3( 0.14, 0.10, 0.06 );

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
    mxMorphRelief += 0.007 * torn + 0.0035 * crumbs +
      ( 0.003 + 0.004 * loose ) * grit * onSoil - 0.005 * cracks.x + 0.002 * cracks.y;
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
    smoothstep( 0.54, 0.77, broad ) * loose * 0.38, 0.0, 1.0 );
  mxMorphReservoir = holding * ( 0.06 + retention * hollows * 0.94 );
  float water = max( mxPreparedWet, clamp( apexSurfaceWetness * apexWetAmount, 0.0, 1.0 ) );
  mxMorphFilm = smoothstep( 0.58, 0.96, water ) * mxMorphReservoir;
  mxMorphRelief *= 1.0 - mxMorphFilm * 0.78;
}`;

const NORMAL = /* glsl */ `{
  vec3 dx = dFdx( -vViewPosition ), dy = dFdy( -vViewPosition );
  vec3 r1 = cross( dy, normal ), r2 = cross( normal, dx );
  float determinant = dot( dx, r1 );
  vec3 gradient = sign( determinant ) *
    ( dFdx( mxMorphRelief ) * r1 + dFdy( mxMorphRelief ) * r2 );
  normal = normalize( max( abs( determinant ), 1e-8 ) * normal - gradient );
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
