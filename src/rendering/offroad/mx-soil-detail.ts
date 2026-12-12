import type * as T from 'three';
import type { SoilKind } from '../../simulation/offroad/course.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { MX_LAUNCH_SOIL, mxStartLanes } from './mx-launch-soil.ts';

/** Prepared motocross soil: warm clay, mineral sand and cooler damp loam.
 * The existing scanned maps supply grain/roughness. These sRGB base colours
 * are decoded once by Three, preserving readable mineral tones in shade. */
export const MX_SOIL_COLOURS: Readonly<Record<SoilKind, number>> = Object.freeze({
  hardpack: 0x9b7652,
  loam: 0x826247,
  sand: 0xb29a70,
  mud: 0x594432,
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

export const MX_SOIL_DETAIL_HOOK = 'mx-groomed-soil-v7';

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
// References 035/047/050/056/058: compacted ridden passages cover
// the broad corridor. Evaluate only the three neighbouring lanes; each
// compact support ends before a lane can leave that neighbourhood.
// The narrow cut, displaced lip, broad packed swathe and cleats are separate
// scales. Real widths prevent both railway stripes and enlarged tire prints.
struct MxLane { float centre; float width; float pressure; float spread; float variation; float lipBias; };
// One passage's lateral centre, width and pressure at a station. Separate
// from the profile so the relief march can evaluate the three neighbouring
// passages once per fragment and then only their cheap cross-section.
MxLane mxLaneAt( float y, float lane, float spacing, float corner ) {
  float seed = lane * 9.73 + 41.0;
  float variation = mxSoilHash( vec2( lane, 18.7 ) );
  float loadedFace = max( vMxCourseWear.x, vMxCourseWear.y );
  // Riders arrive and leave a jump in straighter passages than a corner.
  // Drift returns continuously as the landing fans back into the lap.
  float wander = mxTrafficNoise( y, 0.093, seed );
  float traffic = mxTrafficNoise( y, 0.046, seed + 8.0 );
  float drift = ( wander - 0.5 ) * spacing * ( 1.08 - loadedFace * 0.43 );
  MxLane l;
  l.centre = ( lane + ( variation - 0.5 ) * 0.34 ) * spacing + drift;
  // Traffic persists for a few bike lengths. A regularly ridden line cuts
  // into the face while a neighbouring route can die out completely. Heavy
  // landing load deepens existing routes instead of carving every lane.
  float occupied = smoothstep( 0.22, 0.72, traffic * 0.79 + variation * 0.21 );
  float scuff = smoothstep( 0.20, 0.79, mxTrafficNoise( y, 0.20, seed + 3.0 ) );
  l.pressure = occupied * ( 0.16 + 0.84 * scuff );
  l.pressure = mix( l.pressure, occupied * ( 0.62 + 0.38 * scuff ), loadedFace * 0.82 );
  l.pressure *= 1.0 - vMxCourseWear.z * 0.66;
  float widthScale = 1.0;
  #ifdef MX_HIGH_DETAIL
    // Patchy loading along the pass: a tyre can roll across a sun-baked
    // patch without cutting a line, then bite again over the next metre.
    // Keep the same longitudinal phase for POM, colour and shadow draws.
    float bite = mxTrafficNoise( y, 0.71, seed + 17.3 );
    float chatter = smoothstep( 0.17, 0.72, bite );
    l.pressure *= 1.0 - ( 0.46 - 0.22 * loadedFace ) * ( 1.0 - chatter );
    widthScale = 0.78 + 0.36 * bite;
  #endif
  l.width = ( 0.059 + 0.046 * variation + 0.027 * l.pressure ) * ( 1.0 + abs( corner ) * 0.46 );
  l.width *= widthScale;
  l.spread = 0.22 + 0.32 * traffic;
  // A tyre scrubbing across the bank pushes loose soil toward the outside.
  // On a straight the broken shoulder changes sides with the passage.
  l.lipBias = clamp( -corner * 1.25 + ( wander - 0.5 ) * 1.35, -0.9, 0.9 );
  l.variation = variation;
  return l;
}
vec4 mxWheelPassL( MxLane lane, vec2 p, float spacing, vec2 fp ) {
  float width = lane.width;
  float d = abs( p.x - lane.centre );
  // Beyond the outer smoothstep edge every component has zero support.
  if ( d >= spacing * 0.82 ) return vec4( 0.0 );
  float edge = max( fp.x, 0.001 ) + 0.1 * fp.y;
  float resolved = 1.0 - smoothstep( width * 0.7, width * 3.5, edge );
  float core = ( 1.0 - smoothstep( width * 0.20, width + edge, d ) ) * resolved;
  float lip = ( 1.0 - smoothstep( 0.025, 0.075 + edge,
    abs( d - width * 1.48 ) ) ) * resolved;
  lip *= 0.72 + 0.31 * lane.lipBias * clamp( ( p.x - lane.centre ) / width, -1.0, 1.0 );
  float pass = ( 1.0 - smoothstep( 0.09, lane.spread + edge, d ) )
    * ( 1.0 - smoothstep( 0.36, 1.1, edge ) );
  // Cleats belong to this curved passage and each pass has its own phase.
  // Three staggered lug rows leave a pressed impression, not a painted line.
  float across = ( p.x - lane.centre ) / width;
  float column = floor( across * 1.5 );
  float cleatRate = floor( mxCourseLength * 8.2 ) / mxCourseLength;
  float phase = p.y * cleatRate + lane.variation * 7.0 + mod( column, 2.0 ) * 0.5;
  float cleatPixel = fp.y * cleatRate + 0.5 * min( 1.0, fp.x * 1.5 / width );
  float cleat = ( 1.0 - smoothstep( 0.12, 0.27 + cleatPixel,
    abs( fract( phase ) - 0.5 ) ) ) * core
    * ( 1.0 - smoothstep( 0.3, 0.85, cleatPixel ) );
  // Independent centres can merge/cross by a tyre width. A compact support
  // keeps the three-neighbour evaluation continuous when its index changes,
  // even if the pixel filter broadens a distant passage.
  float support = 1.0 - smoothstep( spacing * 0.70, spacing * 0.82, d );
  return vec4( core * lane.pressure, lip * lane.pressure,
    pass * ( 0.10 + 0.90 * lane.pressure ), cleat * lane.pressure ) * support;
}
vec4 mxWheelPass( vec2 p, float lane, float spacing, float corner, vec2 fp ) {
  return mxWheelPassL( mxLaneAt( p.y, lane, spacing, corner ), p, spacing, fp );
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
  f.spacing = clamp( f.halfWidth * 0.19, 0.88, 1.22 )
    * ( 1.0 - abs( f.corner ) * 0.10 )
    * ( 1.0 - vMxCourseWear.x * 0.045 - vMxCourseWear.y * 0.035 );
  return f;
}
vec2 mxTrafficPos( vec2 p, vec2 fp, MxFrame f ) {
  float shift = -f.corner * f.halfWidth * 0.16
    + ( mxTrafficNoise( p.y, 0.027, 6.4 ) - 0.5 ) * 0.46;
  vec2 traffic = vec2( p.x - shift, p.y );
  // Torn soil edges are millimetres/centimetres, subordinate to the tyre
  // width. Fade this breakup before its frequency becomes sub-pixel.
  float tearFade = 1.0 - smoothstep( 0.025, 0.12, length( fp ) );
  if ( tearFade == 0.0 ) return traffic;
  float tearAcross = floor( p.x * 5.0 );
  float tearBlend = fract( p.x * 5.0 );
  tearBlend = tearBlend * tearBlend * ( 3.0 - 2.0 * tearBlend );
  float tear = mix( mxTrafficNoise( p.y, 1.7, tearAcross + 73.0 ),
    mxTrafficNoise( p.y, 1.7, tearAcross + 74.0 ), tearBlend );
  traffic.x += ( tear - 0.5 ) * 0.055 * tearFade;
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
  float broad = mxSoilNoise( p * vec2( 0.3, 0.085 ) );
  float broken = mxSoilNoise( p * vec2( 2.1, 0.67 ) );
  float wander = 0.045 * sin( p.y * 0.24 ) + ( broad - 0.5 ) * 0.16;
  float rakePhase = ( p.x + wander ) * 5.6;
  float rakeWidth = ( fp.x + 0.1 * fp.y ) * 5.6;
  float rake = ( 1.0 - smoothstep( 0.045, 0.16 + rakeWidth,
    abs( fract( rakePhase ) - 0.5 ) ) )
    * ( 1.0 - smoothstep( 0.32, 0.9, rakeWidth ) );
  float tread = max( passes.w, launch.w );
  float aggregateFade = 1.0 - smoothstep( 0.035, 0.12, length( fp ) );
  float aggregate = smoothstep( 0.63, 0.84, mxSoilNoise( p * 19.0 ) ) * aggregateFade;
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
  float rakeUnridden = rake * ( 1.0 - passes.z * 0.88 ) * ( 0.35 + broken * 0.65 );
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
    * ( 1.0 - mxPreparedPacked * 0.18 - mxPreparedGroove * 0.27
      + onSoil * passes.y * 0.095 + mxPreparedAggregate * 0.13 - tread * 0.045
      - onSoil * touchdown * 0.065 + onSoil * bermLip * 0.055 + mxPreparedCrest * 0.07
      + launch.y * 0.16 - launch.x * 0.08 );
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
  diffuseColor.rgb *= 1.0 - tacky * 0.24;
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
  vec3 r1 = cross( dpdy, normal ), r2 = cross( normal, dpdx );
  float determinant = dot( dpdx, r1 );
  vec3 gradient = sign( determinant ) *
    ( dFdx( mxPreparedRelief ) * r1 + dFdy( mxPreparedRelief ) * r2 );
  normal = normalize( max( abs( determinant ), 1e-8 ) * normal - gradient );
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
      'attribute vec4 mxCourse;\nattribute float mxCourseWidth;\nattribute vec4 mxCourseWear;\nattribute vec3 mxSoilTopo;\nvarying vec4 vMxCourse;\nvarying float vMxCourseWidth;\nvarying vec4 vMxCourseWear;\nvarying float vMxSoilTopo;',
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `vMxCourse = mxCourse;
vMxCourseWidth = mxCourseWidth;
vMxCourseWear = mxCourseWear;
vMxSoilTopo = mxSoilTopo.x;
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
