import type * as T from 'three';
import type { SoilKind } from '../../simulation/offroad/course.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { MX_LAUNCH_SOIL, mxStartLanes } from './mx-launch-soil.ts';

/** Prepared motocross soil: warm clay, mineral sand and cooler damp loam.
 * The existing scanned maps supply grain/roughness. These sRGB base colours
 * are decoded once by Three, preserving readable mineral tones in shade. */
export const MX_SOIL_COLOURS: Readonly<Record<SoilKind, number>> = Object.freeze({
  hardpack: 0x896849,
  loam: 0x715139,
  sand: 0xad9166,
  mud: 0x473728,
  gravel: 0x8d857a,
  asphalt: 0x4b4c4d,
  turf: 0x627044,
});

/** Supercross clay hauled into a stadium: darker and redder than the outdoor
 * loam, so the floodlit floor reads rich rather than pale under the lamps. */
export const MX_SX_SOIL_COLOURS: Readonly<Record<SoilKind, number>> = Object.freeze({
  ...MX_SOIL_COLOURS,
  hardpack: 0x6f4c34,
  loam: 0x5f412d,
  sand: 0x86684a,
});

export const MX_SOIL_DETAIL_HOOK = 'mx-groomed-soil-v8';

const DECLARATIONS = /* glsl */ `
varying vec4 vMxCourse;
varying float vMxCourseWidth;
varying vec4 vMxCourseWear;
uniform float mxCourseLength;
// 1 in a supercross stadium: the watered, tacky racing line runs darker and
// glossier while untouched clay stays lighter around the jump shoulders.
uniform float mxSoilIndoor;
// Screen footprint of the course coordinates (set per fragment, uniform flow).
// Every filter below reads this, never a derivative of a parallax-shifted
// coordinate, which would spike wherever the relief march changes its hit.
vec2 mxFp = vec2( 0.001 );
// High/Ultra relief march (mx-soil-parallax.ts): course-space shift of the
// shaded point, tangent-space slope of the groove height, self-shadow and
// cavity. All stay neutral where that hook is absent or gated off.
vec2 mxPomShift = vec2( 0.0 );
vec2 mxPomSlope = vec2( 0.0 );
vec3 mxPomT = vec3( 1.0, 0.0, 0.0 );
vec3 mxPomS = vec3( 0.0, 0.0, 1.0 );
float mxPomOn = 0.0;
float mxPomShadow = 1.0;
float mxPomCavity = 0.0;
float mxPreparedGroove = 0.0;
float mxPreparedRelief = 0.0;
float mxPreparedWet = 0.0;
float mxPreparedPacked = 0.0;
float mxPreparedAggregate = 0.0;
float mxPreparedCrest = 0.0;
varying float vMxSoilTopo;
varying float vMxFlow;
vec2 mxFlowGrade = vec2( 0.0 );
float mxSoilHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float mxSoilNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mxSoilHash( i ), mxSoilHash( i + vec2( 1.0, 0.0 ) ), f.x ),
              mix( mxSoilHash( i + vec2( 0.0, 1.0 ) ), mxSoilHash( i + 1.0 ), f.x ), f.y );
}
// A steep normal texel is not a geometric tangent plane. Recover the slope
// using the unperturbed surface and smoothly bound sub-pixel relief. Otherwise
// isolated grazing texels can invert the light on a whole derivative quad.
vec3 mxReliefNormal( vec3 n, vec3 base, vec3 dx, vec3 dy, vec2 rise, float limit ) {
  vec3 s = cross( dy, base ), t = cross( base, dx );
  float jac = dot( dx, s );
  vec3 gradient = sign( jac ) * ( rise.x * s + rise.y * t );
  float length2 = max( jac * jac + dot( gradient, gradient ) / ( limit * limit ), 1e-16 );
  return normalize( n - gradient * inversesqrt( length2 ) );
}
// Longitudinal traffic changes smoothly across the lap closure. Two hash
// taps suffice: unlike a stretched 2D noise lookup, neither end needs a seam.
float mxTrafficNoise( float station, float frequency, float seed ) {
  float sections = max( 2.0, floor( mxCourseLength * frequency + 0.5 ) );
  float phase = station * sections / mxCourseLength;
  float cell = floor( phase ), f = fract( phase );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mxSoilHash( vec2( mod( cell, sections ), seed ) ),
    mxSoilHash( vec2( mod( cell + 1.0, sections ), seed ) ), f );
}
// Tracks split when the front rolls on and the driven wheel slews out.
// Each lane describes both prints, a smeared contact patch and the side
// the knobs have pushed soil onto. Neighbours can come together and part.
struct MxLane {
  float centre; float width; float pressure; float spread;
  float variation; float lipBias; float scrub; float cutting;
};
MxLane mxLaneAt( float y, float lane, float spacing, float corner ) {
  float seed = lane * 9.73 + 41.0;
  float variation = mxSoilHash( vec2( lane, 18.7 ) );
  float loadedFace = max( vMxCourseWear.x, vMxCourseWear.y );
  float wander = mxTrafficNoise( y, 0.119, seed );
  float traffic = mxTrafficNoise( y, 0.057, seed + 8.0 );
  float drift = ( wander - 0.5 ) * spacing * ( 1.02 - loadedFace * 0.45 );
  MxLane l;
  l.centre = ( lane + ( variation - 0.5 ) * 0.26 ) * spacing + drift;
  float occupied = smoothstep( 0.13, 0.72, traffic * 0.79 + variation * 0.21 );
  float scuff = mxTrafficNoise( y, 0.26, seed + 3.0 );
  l.pressure = occupied * ( 0.29 + 0.71 * smoothstep( 0.14, 0.79, scuff ) );
  l.pressure = mix( l.pressure, occupied * ( 0.67 + 0.33 * scuff ), loadedFace * 0.80 );
  l.pressure *= 1.0 - vMxCourseWear.z * 0.69;
  float widthScale = 1.0;
  #ifdef MX_HIGH_DETAIL
    // A rolling wheel skips over the firm tops and cuts more deeply
    // into the softer pockets between them, especially after landing.
    float bite = mxTrafficNoise( y, 1.37, seed + 17.3 );
    float chatter = smoothstep( 0.13, 0.72, bite );
    l.pressure *= 1.0 - ( 0.66 - 0.31 * loadedFace ) * ( 1.0 - chatter );
    widthScale = 0.72 + 0.56 * bite;
  #endif
  l.width = ( 0.056 + 0.033 * variation + 0.016 * l.pressure ) * ( 1.0 + abs( corner ) * 0.31 );
  l.width *= widthScale;
  l.spread = 0.26 + 0.29 * traffic;
  l.lipBias = clamp( -corner * 1.25 + ( wander - 0.5 ) * 1.35, -0.9, 0.9 );
  l.variation = variation;
  // Slip direction changes as the rider corrects the rear in a turn.
  // The front runs inside the wider cut, and rolls almost in line on jumps.
  l.scrub = clamp( corner * 0.22 + ( scuff - 0.5 ) * 0.46, -0.28, 0.28 )
    * ( 1.0 - 0.71 * loadedFace );
  l.cutting = smoothstep( 0.15, 0.82, scuff * 0.55 + traffic * 0.45 );
  return l;
}
// A compact support keeps the three neighbouring profiles continuous
// at the lane-index change, even as the pixel filter widens in the distance.
vec2 mxWheelSection( MxLane lane, float x, float spacing, float edge ) {
  float width = lane.width;
  float u = x - lane.centre;
  float d = abs( u );
  if ( d >= spacing * 0.82 || lane.pressure == 0.0 ) return vec2( 0.0 );
  float resolved = 1.0 - smoothstep( width * 0.7, width * 3.5, edge );
  float core = 1.0 - smoothstep( width * 0.21, width + edge, d );
  float front = 1.0 - smoothstep( width * 0.12, width * 0.81 + edge, abs( u - lane.scrub ) );
  float lip = ( 1.0 - smoothstep( 0.012, 0.061 + edge, abs( d - width * 1.32 ) ) )
    * ( 0.61 + 0.4 * lane.lipBias * clamp( u / width, -1.0, 1.0 ) );
  float support = 1.0 - smoothstep( spacing * 0.65, spacing * 0.82, d );
  return vec2( max( core, front * 0.61 ), lip * ( 1.0 - front * 0.72 ) )
    * lane.pressure * resolved * support;
}
vec4 mxWheelPassL( MxLane lane, vec2 p, float spacing, vec2 fp ) {
  float d = abs( p.x - lane.centre );
  if ( d >= spacing * 0.82 ) return vec4( 0.0 );
  float edge = max( fp.x, 0.001 ) + 0.14 * fp.y;
  vec2 section = mxWheelSection( lane, p.x, spacing, edge );
  float pass = ( 1.0 - smoothstep( 0.055, lane.spread + edge, d ) )
    * ( 1.0 - smoothstep( 0.33, 0.86, edge ) )
    * ( 1.0 - smoothstep( spacing * 0.65, spacing * 0.82, d ) );
  // Match the staggered rows on the real tyre and the live replay trace.
  float across = ( p.x - lane.centre ) / lane.width;
  float acrossAbs = abs( across );
  float cleatRate = floor( mxCourseLength * ( 8.2 + lane.variation ) ) / mxCourseLength;
  float stagger = 0.48 * smoothstep( 0.18, 0.38, acrossAbs )
    - 0.31 * smoothstep( 0.54, 0.75, acrossAbs );
  float phase = p.y * cleatRate + 7.0 * lane.variation + stagger - across * lane.scrub;
  float cleatPixel = fp.y * cleatRate + 0.5 * min( 1.0, fp.x * 1.5 / lane.width );
  float cleat = ( 1.0 - smoothstep( 0.13, 0.26 + cleatPixel, abs( fract( phase ) - 0.5 ) ) )
    * section.x * ( 1.0 - smoothstep( 0.32, 0.86, cleatPixel ) );
  return vec4( section, pass * ( 0.09 + 0.91 * lane.pressure ),
    cleat * ( 1.0 - lane.cutting * 0.58 ) );
}
// The authored half-width carries traffic out to the broad MX/SX lines;
// a fixed five-pass pattern previously left the outer half almost blank.
// Cornering shifts and compresses the family toward its outside bank.
struct MxFrame { float spacing; float corner; float halfWidth; float berm; float wallSide; };
MxFrame mxFrameAt() {
  MxFrame f;
  f.halfWidth = max( vMxCourseWidth, 1.0 );
  f.berm = abs( vMxCourseWear.w );
  f.wallSide = sign( vMxCourseWear.w );
  f.corner = mix( vMxCourse.w, -f.wallSide, f.berm * 0.6 );
  f.spacing = mix( 0.91, 0.81, mxSoilIndoor );
  return f;
}
vec2 mxTrafficPos( vec2 p, vec2 fp, MxFrame f ) {
  // The sweep is baked at each terrain vertex from actual berm entry,
  // apex and exit points. The parallax hit follows its local gradient.
  float shift = vMxFlow + dot( mxFlowGrade, p - vMxCourse.xy );
  vec2 traffic = vec2( p.x - shift, p.y );
  float tearFade = 1.0 - smoothstep( 0.017, 0.087, fp.x + fp.y * 0.33 );
  if ( tearFade == 0.0 ) return traffic;
  float torn = mxTrafficNoise( p.y, 5.2, floor( p.x * 6.0 ) + 73.0 );
  float right = mxTrafficNoise( p.y, 5.2, floor( p.x * 6.0 ) + 74.0 );
  float tear = mix( torn, right, smoothstep( 0.0, 1.0, fract( p.x * 6.0 ) ) );
  traffic.x += ( tear - 0.5 ) * ( 0.062 + 0.021 * f.berm ) * tearFade;
  return traffic;
}
float mxShoulder( vec2 p, MxFrame f ) {
  float wallAcross = p.x * f.wallSide / f.halfWidth;
  float bermWidth = f.berm * smoothstep( 0.25, 0.75, wallAcross );
  return 1.0 - smoothstep( f.halfWidth * 0.76 + bermWidth * 0.45,
    f.halfWidth + 0.35 + bermWidth * 0.4, abs( p.x ) );
}
vec4 mxPassesTraffic( vec2 p, vec2 traffic, vec2 fp, MxFrame f, MxLane a, MxLane b, MxLane c ) {
  vec4 passes = mxWheelPassL( a, traffic, f.spacing, fp );
  passes = max( passes, mxWheelPassL( b, traffic, f.spacing, fp ) );
  passes = max( passes, mxWheelPassL( c, traffic, f.spacing, fp ) );
  return passes * mxShoulder( p, f );
}
vec4 mxPassesAt( vec2 p, vec2 fp ) {
  MxFrame f = mxFrameAt();
  // Grass beyond the course has no contribution from these three passages.
  if ( mxShoulder( p, f ) == 0.0 ) return vec4( 0.0 );
  vec2 traffic = mxTrafficPos( p, fp, f );
  float lane = floor( traffic.x / f.spacing + 0.5 );
  return mxPassesTraffic( p, traffic, fp, f,
    mxLaneAt( p.y, lane - 1.0, f.spacing, f.corner ),
    mxLaneAt( p.y, lane, f.spacing, f.corner ),
    mxLaneAt( p.y, lane + 1.0, f.spacing, f.corner ) );
}
${MX_LAUNCH_SOIL}
`;

const COLOUR = /* glsl */ `{
  // The authored half-width carries traffic out to the broad MX/SX lines;
  // a fixed five-pass pattern previously left the outer half almost blank.
  // Cornering shifts and compresses the family toward its outside bank.
  // These are prepared traffic marks, never an ideal-line or grip override.
  // The footprint comes from the unshifted coordinates; the shaded point may
  // carry the High/Ultra relief-march parallax (zero otherwise).
  vec2 fp = fwidth( vMxCourse.xy );
  mxFp = fp;
  vec2 p = vMxCourse.xy + mxPomShift;
  float onSoil = clamp( vMxCourse.z, 0.0, 1.0 );
  float halfWidth = max( vMxCourseWidth, 1.0 );
  float berm = abs( vMxCourseWear.w );
  float wallSide = sign( vMxCourseWear.w );
  float wallAcross = p.x * wallSide / halfWidth;
  vec4 passes = mxPassesAt( p, fp );
  vec4 launch = mxGateSoil( p, fp ) * onSoil;
  // The big colour and loading patches stay together at the lap seam.
  // Only the rake teeth are in course space, with a periodic phase.
  vec2 ground = vApexWorld.xz;
  float broad = mxSoilNoise( ground * 0.24 );
  float broken = mxSoilNoise( ground * 1.83 );
  float wander = 0.14 * vMxFlow + ( 0.21 * broad + 0.072 * broken - 0.14 );
  float rakePhase = ( p.x + wander ) * 5.6;
  float rakeWidth = ( fp.x + 0.1 * fp.y ) * 5.6;
  float rake = ( 1.0 - smoothstep( 0.045, 0.16 + rakeWidth,
    abs( fract( rakePhase ) - 0.5 ) ) )
    * ( 1.0 - smoothstep( 0.32, 0.9, rakeWidth ) );
  float tread = max( passes.w, launch.w );
  float aggregateFade = 1.0 - smoothstep( 0.035, 0.12, length( fp ) );
  float aggregate = smoothstep( 0.63, 0.84, mxSoilNoise( ground * 19.0 ) ) * aggregateFade;
  // A bank's lower ridden shelf is pressed, while the upper lip retains
  // pale loose crumbs. The side and span come from the physical wall,
  // rather than every corner receiving an imaginary banked groove.
  float bermShelf = berm * smoothstep( 0.2, 0.56, wallAcross )
    * ( 1.0 - smoothstep( 0.78, 1.03, wallAcross ) );
  float bermLip = berm * smoothstep( 0.78, 0.98, wallAcross )
    * ( 1.0 - smoothstep( 1.1, 1.28, wallAcross ) );
  mxPreparedPacked = onSoil * clamp( passes.z * ( 0.70 + broad * 0.30 )
    + bermShelf * 0.22 + vApexSoil.y * 0.60, 0.0, 1.0 );
  mxPreparedPacked *= 1.0 - bermLip * 0.32 * ( 1.0 - vApexSoil.y );
  mxPreparedPacked = max( mxPreparedPacked, launch.z * 0.84 );
  mxPreparedAggregate = onSoil * aggregate * ( 1.0 - mxPreparedPacked * 0.65 );
  mxPreparedAggregate *= 1.0 + bermLip * 0.8;
  mxPreparedGroove = onSoil * clamp( passes.x + vApexSoil.z * 5.0, 0.0, 1.0 );
  mxPreparedGroove = max( mxPreparedGroove, launch.x * 0.94 );
  float rakeUnridden = rake * ( 1.0 - passes.z * 0.88 ) * smoothstep( 0.29, 0.84, broken );
  // Short longitudinal landing scuffs sit inside the existing tyre width.
  // Use the loaded passages so airborne/grass surfaces cannot acquire them.
  float touchdown = vMxCourseWear.y * passes.x *
    ( 0.35 + 0.65 * mxTrafficNoise( p.y, 0.48, 91.0 ) );
  // Centimetre-scale skin only. The existing deformed CourseTerrain mesh
  // continues to own every jump, braking bump, wheel contact and shadow.
  // Where the relief march owns the groove and lip profile (mxPomOn), its
  // analytic slope replaces their bump; the rest stays a shading skin.
  float grooveBump = 1.0 - mxPomOn;
  mxPreparedRelief = onSoil * ( 0.0045 * rakeUnridden
    - 0.032 * passes.x * grooveBump - 0.006 * passes.z + 0.013 * passes.y * grooveBump
    - 0.0035 * tread - 0.005 * touchdown )
    + 0.003 * mxPreparedAggregate - 0.024 * launch.x + 0.015 * launch.y - 0.003 * launch.w;
  mxPreparedWet = clamp( vApexSoil.x + apexSoilWetness, 0.0, 1.0 );
  // Drained, sun-dried crests and lips keep a pale skin of loose fines.
  mxPreparedCrest = onSoil * max( -vMxSoilTopo, 0.0 ) *
    ( 1.0 - smoothstep( 0.22, 0.62, mxPreparedWet ) ) * ( 1.0 - mxPreparedPacked * 0.5 );
  float grainTone = 0.92 + 0.15 * broad + 0.045 * broken;
  diffuseColor.rgb *= mix( 1.0, grainTone, onSoil )
    * ( 1.0 - mxPreparedPacked * 0.089 - mxPreparedGroove * 0.072
      + onSoil * passes.y * 0.14 + mxPreparedAggregate * 0.17 - tread * 0.15
      - onSoil * touchdown * 0.065 + onSoil * bermLip * 0.055 + mxPreparedCrest * 0.07
      + launch.y * 0.13 - launch.x * 0.072 );
  // Unridden margins: the loose, fluffier soil the graders push to the
  // edge holds its moisture and reads darker and browner than the packed
  // lines, with an irregular inner boundary. Reads at chase distance.
  float edgeAcross = abs( p.x ) / halfWidth;
  float edgeBand = onSoil * smoothstep( 0.68 + 0.1 * broken, 0.97, edgeAcross )
    * ( 1.0 - passes.z * 0.8 ) * ( 1.0 - smoothstep( 1.12, 1.3, edgeAcross ) );
  float edgeTone = mix( 1.0 - edgeBand * ( 0.2 + 0.1 * broad ),
    1.0 + edgeBand * ( 0.16 + 0.08 * broad ), mxSoilIndoor );
  diffuseColor.rgb *= edgeTone;
  diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.95, 0.88, 0.8 ), edgeBand * ( 1.0 - mxSoilIndoor ) );
  // On the outdoor shoulder, broken sod and dry blades meet the pushed
  // loam in patches. The broad clumps read from the chase camera; the
  // smaller flecks disappear as soon as their screen footprint is too big.
  float verge = (1.0 - mxSoilIndoor) * (1.0 - onSoil)
    * smoothstep(0.78, 1.06, edgeAcross);
  float sod = smoothstep(0.30, 0.77, broad * 0.72 + broken * 0.28);
  vec3 vergeTint = mix(vec3(0.76, 0.87, 0.79), vec3(1.17, 1.03, 0.85), sod);
  diffuseColor.rgb *= mix(vec3(1.0), vergeTint, verge * 0.85);
  // The watered stadium line darkens where tyres pack it. The crew's lime
  // survives at surveyed jump shoulders, in the high parts of the grains.
  float tacky = mxSoilIndoor * onSoil * clamp( passes.z * 1.2 + mxPreparedGroove * 0.6, 0.0, 1.0 );
  diffuseColor.rgb *= 1.0 - tacky * 0.14;
  float workedShoulder = smoothstep(0.38,0.88,max(vMxCourseWear.x,vMxCourseWear.y*0.78));
  float markWidth = 0.055 + 0.075*broken;
  float edgeMark = abs(abs(vMxCourse.x) - (halfWidth-0.30 + 0.21*(broad-0.5)));
  float coverage = 1.0 - smoothstep(markWidth*0.40,markWidth+min(fp.x,0.2),edgeMark);
  float chalk = mxSoilIndoor*onSoil*workedShoulder*coverage
    * smoothstep(0.27,0.74,0.62*broken + 0.38*broad)
    * (1.0-0.65*mxPreparedWet) * (1.0-smoothstep(0.04,0.23,fp.x));
  vec3 limedClay = diffuseColor.rgb*0.62 + vec3(0.33,0.30,0.25);
  diffuseColor.rgb = mix(diffuseColor.rgb,limedClay,chalk*0.68);
  mxPreparedWet = max( mxPreparedWet, tacky * 0.55 );
  // 043/059/092: wet loam reflects chiefly along its depressions. Dry raised
  // aggregate remains rough; the complete course never becomes one mirror.
  float dampPatch = smoothstep( 0.38, 0.86, mxPreparedWet )
    * ( 0.62 + 0.38 * smoothstep( 0.25, 0.8, broad ) );
  diffuseColor.rgb *= 1.0 - mxPreparedGroove * dampPatch * 0.18;
}`;

const NORMAL = /* glsl */ `{
  // Driven-over bands expose smoother compact mineral soil. Leave the loose
  // shoulder scan intact; retain the directional cut over the packed band.
  normal = normalize( mix( normal, nonPerturbedNormal, mxPreparedPacked * 0.36 ) );
  vec3 dpdx = dFdx( -vViewPosition );
  vec3 dpdy = dFdy( -vViewPosition );
  normal = mxReliefNormal( normal, nonPerturbedNormal, dpdx, dpdy,
    vec2( dFdx( mxPreparedRelief ), dFdy( mxPreparedRelief ) ), 0.47 );
}`;

/** Adds directional rake and tread marks without geometry displacement or
 * textures/draw calls. The course mesh supplies (lateral m, station m,
 * dirt mask, corner hand) and actual half-width. The two-tap longitudinal
 * noise closes at the lap seam. Scanned soil and replay deformation stay intact. */
export function installMxSoilDetail(
  material: T.MeshPhysicalMaterial,
  courseLength: number,
  indoor = false,
  gateStation = 0,
  startLanes = mxStartLanes(),
) {
  return chainShaderHook(material, MX_SOIL_DETAIL_HOOK, (shader) => {
    shader.uniforms.mxCourseLength = { value: Math.max(1, courseLength) };
    shader.uniforms.mxGateStation = { value: gateStation };
    shader.uniforms.mxStartLanes = startLanes;
    shader.uniforms.mxSoilIndoor = { value: indoor ? 1 : 0 };
    injectDeclarations(
      shader,
      'common',
      'attribute vec4 mxCourse;\nattribute float mxCourseWidth;\nattribute vec4 mxCourseWear;\nattribute vec4 mxSoilTopo;\nvarying float vMxFlow;\nvarying vec4 vMxCourse;\nvarying float vMxCourseWidth;\nvarying vec4 vMxCourseWear;\nvarying float vMxSoilTopo;',
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `vMxCourse = mxCourse;
vMxCourseWidth = mxCourseWidth;
vMxCourseWear = mxCourseWear;
vMxSoilTopo = mxSoilTopo.x;
vMxFlow = mxSoilTopo.y;
// Presentation drainage: water runs off crests and lips and lingers in
// hollows and at berm feet. Every wetness consumer clamps the sum.
vApexSoil.x += ( max( mxSoilTopo.x, 0.0 ) * 0.16 - max( -mxSoilTopo.x, 0.0 ) * 0.22 )
  * clamp( mxCourse.z, 0.0, 1.0 );`,
      'vertex',
    );
    injectAfter(shader, 'common', DECLARATIONS, 'fragment');
    injectAfter(shader, 'color_fragment', COLOUR, 'fragment');
    injectAfter(shader, 'normal_fragment_maps', NORMAL, 'fragment');
    injectAfter(
      shader,
      'roughnessmap_fragment',
      `roughnessFactor = mix( roughnessFactor,
        clamp( roughnessFactor * 0.78, 0.58, 0.9 ), mxPreparedPacked * 0.45 );
      roughnessFactor = mix( roughnessFactor, max( 0.29, roughnessFactor * 0.52 ),
        mxPreparedGroove * smoothstep( 0.42, 0.94, mxPreparedWet ) );
      roughnessFactor = mix( roughnessFactor, max( 0.86, roughnessFactor ),
        mxPreparedAggregate * 0.45 );
      roughnessFactor = mix( roughnessFactor, max( 0.9, roughnessFactor ), mxPreparedCrest * 0.6 );`,
      'fragment',
    );
  });
}
