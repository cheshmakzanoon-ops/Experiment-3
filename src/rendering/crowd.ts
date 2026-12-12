import { gpCrowdCardGeometry, installGpCrowdCard } from './gp-crowd-impostor.ts';
import { CROWD_WARDROBE_GLSL } from './crowd-wardrobe.ts';
import { audienceAtlas } from './start-finish-assets.ts';
import {
  HEAD_VARIATION_GLSL,
  HUMAN_TONE_GLSL,
  skinWrapLighting,
  spectatorKitGeometry,
} from './human-kit.ts';
import { installAudienceActions } from './audience-actions.ts';
import {
  SPECTATOR_EXPRESSION_GLSL,
  SPECTATOR_PORTRAIT_GLSL,
} from './spectator-portrait.ts';
import { SPECTATOR_APPAREL_FRAGMENT, SPECTATOR_APPAREL_VERTEX } from './spectator-apparel.ts';
import { SPECTATOR_GESTURES_GLSL } from './spectator-gestures.ts';
import { FLAG_ARM_GLSL, FLAG_BEARER } from './spectator-flag-grip.ts';
import { MX_SPECTATOR_GESTURE_GLSL } from './offroad/mx-spectator-gesture.ts';
import { TerraceSeats } from './terrace-seats.ts';
import { detailDistance } from './view-detail.ts';
import type { ShadowSubstitute } from './shadow-proxies.ts';
import { tagWeatherSurface } from './weather-presentation.ts';
import * as T from 'three';
import { PEOPLE_ASSET } from './people-asset.ts';
import { clamp } from '../core/math.ts';
import { crowdResponse, gpSpectatorYaw } from './crowd-response.ts';

/** Spectator heads are the crew head sculpt at this scale (see
 * scripts/lib/human-sculpt.ts); the shader's face frame divides it out. */
export const SPECTATOR_HEAD_SCALE = 0.96;
import { installCrowdImpostorShader, spectatorImpostorGeometry } from './crowd-impostor.ts';

export type CrowdDetail = 0 | 1 | 2 | 3;

/** Procedural spectators (sculpted seated body with a standing
 * correspondence, two builds). The seat plan is unchanged at every level. */
export function spectatorGeometry(detail: Exclude<CrowdDetail, 3>, variant: 'a' | 'b' = 'a') {
  if (![0, 1, 2].includes(detail)) throw new Error('Invalid crowd detail');
  const geometry = spectatorKitGeometry(variant, detail);
  const standing = geometry.getAttribute('standingPosition');
  const point = new T.Vector3();
  for (let i = 0; i < standing.count; i++)
    geometry.boundingBox!.expandByPoint(point.fromBufferAttribute(standing, i));
  geometry.boundingBox!.getBoundingSphere(geometry.boundingSphere!);
  return geometry;
}

/** Stable, inspectable cohorts. Width/height change the garments above the
 * planted feet, never seat positions or aisle clearance. */
export function spectatorVariation(index: number, seed: number, canStand: boolean) {
  if (!Number.isInteger(index) || index < 0 || !Number.isSafeInteger(seed))
    throw new Error('Invalid spectator identity');
  const hash = (value: number) => {
    let h = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const group = hash((Math.floor(index / 3) + 1) ^ seed);
  return [
    0.9 + hash((index + 1) ^ seed) * 0.2,
    0.94 + hash((index + 631) ^ seed) * 0.12,
    canStand && group > 0.7 ? 1 : 0,
    hash((index + 917) ^ seed),
  ] as const;
}

interface CrowdUniforms {
  crowdClock: { value: T.Vector2 };
  crowdMotion: { value: number };
  crowdReaction?: { value: T.Vector2 };
  crowdPassA?: { value: T.Vector4 };
  crowdPassB?: { value: T.Vector4 };
  crowdPassVelocity?: { value: T.Vector4 };
  crowdGpYaw?: { value: number };
  crowdGpSeats?: { value: T.Vector3 };
  crowdLodRange?: { value: T.Vector2 };
}

/** A spatial, not time-integrated handoff. Every spectator has one stable rank
 * and is rendered at exactly one LOD even inside a transition band. Individual
 * silhouettes switch at different distances instead of an entire stand popping.
 * Rewinds and paused camera movement do not accumulate a fading animation. */
export function crowdLodRanges(distance: number, out: readonly T.Vector2[], gpCards = false) {
  if (!Number.isFinite(distance) || distance < 0 || out.length !== 4)
    throw new Error('Invalid crowd handoff');
  out.forEach((range) => range.set(0, 0));
  const smooth = (start: number, end: number) => {
    const t = clamp((distance - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // The close sculpt (faces, hands, fold detail) only where a face spans
  // enough pixels to show it; beyond ~50 visual metres the mid sculpt is
  // indistinguishable and several times cheaper per spectator.
  if (distance < 58) {
    const weight = smooth(46, 58);
    out[0].set(weight, 1);
    out[1].set(0, weight);
  } else if (distance < 242) {
    const weight = smooth(218, 242);
    out[1].set(weight, 1);
    out[2].set(0, weight);
  } else {
    const weight = gpCards ? smooth(338, 397) : smooth(420, 480);
    out[2].set(weight, 1);
    out[3].set(0, weight);
  }
  return out;
}
const deform = `
${HEAD_VARIATION_GLSL}
${SPECTATOR_EXPRESSION_GLSL}
${SPECTATOR_APPAREL_VERTEX}
varying vec4 vFanExpression;
attribute vec3 crowdPerson;
attribute vec3 crowdSurface;
#define crowdJoint crowdPerson.x
#define skinMask crowdPerson.y
#define crowdAccessory crowdPerson.z
attribute float spectatorPhase;
attribute vec4 spectatorStyle;
attribute vec3 standingPosition;
attribute vec3 standingNormal;
varying float vCrowdAccessory;
uniform vec2 crowdClock;
uniform float crowdMotion;
uniform vec2 crowdReaction;
#ifdef GP_CROWD_GAZE
uniform float crowdGpYaw;
// Local centre and the two slopes through the actual end seats.
uniform vec3 crowdGpSeats;
#endif
#ifdef MX_CROWD_PASS
${MX_SPECTATOR_GESTURE_GLSL}
#endif
#ifdef CIRCUIT_AUDIENCE
${FLAG_ARM_GLSL}
#endif
float crowdBearer() { return step(${FLAG_BEARER.toFixed(1)},spectatorStyle.w); }
// A flag needs a free hand. Other spectators can rest both arms folded.
float crowdCrossed() { return step(.66, fract(spectatorPhase * 6.71)) * (1.-crowdBearer()); }
mat3 crowdYaw(float angle) {
  float c=cos(angle), s=sin(angle);
  return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
}
float crowdFocus() {
  #ifdef GP_CROWD_GAZE
  float packTurn = crowdGpYaw;
  #ifdef USE_INSTANCING
  float seatOffset = instanceMatrix[3].z - crowdGpSeats.x;
  packTurn += seatOffset * (seatOffset < 0. ? crowdGpSeats.y : crowdGpSeats.z);
  #endif
  return packTurn * (.66 + .34 * fract(spectatorPhase * 4.73));
  #else
  return 0.;
  #endif
}
mat3 crowdTurn() {
  if (crowdJoint > .5 && crowdJoint < 2.5 && crowdCrossed() > .5) return mat3(1.);
  float wave = (sin(crowdClock.x + spectatorPhase) * 0.7
    + sin(crowdClock.y + spectatorPhase * 1.73) * 0.3) * crowdMotion;
  float angle = crowdJoint > 2.5 ? wave * 0.075 : wave * 0.035;
  vec2 nearby = vec2(0.0);
  #ifdef MX_CROWD_PASS
  if (crowdJoint > .5) {
    float offset = crowdJoint > 2.5 ? mxLookLead(spectatorPhase) : -mxCheerLag(spectatorPhase, crowdJoint);
    nearby = mxAudienceFocus(offset);
  }
  #endif
  if (crowdJoint > .5 && crowdJoint < 2.5) {
    #ifdef MX_CROWD_PASS
    angle -= mxRaisedHand(spectatorPhase, crowdJoint, nearby.y, crowdClock, crowdReaction);
    #else
    float participant = smoothstep(.18,.5,fract(spectatorPhase * 2.17));
    float gesture = .86 + .14 * sin(crowdClock.x * 3. + spectatorPhase * 1.9);
    // Stable one-arm/both-arm cohorts, not twelve thousand synchronized poses.
    float handChoice=fract(spectatorPhase*4.13);
    float activeHand=handChoice<.34 ? step(1.5,crowdJoint) : handChoice<.68 ? 1.-step(1.5,crowdJoint) : 1.;
    participant*=activeHand;
    angle -= participant * ((crowdReaction.x + nearby.y*.72) * .82 * gesture + crowdReaction.y * .48);
    #endif
  }
  if (crowdJoint < 0.5) angle = 0.0;
  float c = cos(angle), s = sin(angle);
  if (crowdJoint > 2.5) {
    float gaze = angle + (fract(spectatorPhase*3.71)-.5)*.22 + nearby.x*.57;
    return crowdYaw(gaze);
  }
  return mat3(c,s,0., -s,c,0., 0.,0.,1.);
}
float crowdRestLean() {
  float lean = (fract(spectatorPhase*1.93)-.5)*.09;
  #ifdef CIRCUIT_AUDIENCE
  // Lean forward as the pack reaches this block, recoil on an impact.
  // Flag holders keep a fixed shoulder datum for the independent pole batch.
  float listen = .36 + .64*fract(spectatorPhase*2.73);
  lean += (1.-crowdBearer()) * (listen * (.13*crowdReaction.y - .095*crowdReaction.x)
    + .012 * crowdMotion * sin(2.*crowdClock.x + spectatorPhase));
  #endif
  return lean;
}
vec3 crowdShape(vec3 p) {
  p.z *= spectatorStyle.x;
  if (p.y > .1) p.y = .1 + (p.y-.1) * spectatorStyle.y;
  p.x += max(0.,p.y-.12)*crowdRestLean();
  return p;
}
vec3 crowdPivot() {
  vec3 p = crowdJoint > 2.5 ? vec3(.08,.565,0.) : vec3(.09,.50,crowdJoint < 1.5 ? -.165 : .165);
  p += vec3(-.44,.50,0.) * spectatorStyle.z;
  return crowdShape(p);
}
${SPECTATOR_GESTURES_GLSL}
`;

/** Match colour and shadow deformation. Bounded angles are smaller than the
 * expanded instance bounds. No wall-clock animation, opacity sorting or alpha
 * test is needed; colour/skin variation comes from original vertex attributes. */
export function installCrowdShader(material: T.Material, uniforms: CrowdUniforms, colour: boolean, clipInactiveSeats = false) {
  material.onBeforeCompile = (shader) => {
    if (!shader.vertexShader.includes('#include <begin_vertex>'))
      throw new Error('Crowd shader position hook missing');
    Object.assign(shader.uniforms, uniforms);
    if (uniforms.crowdPassA && !uniforms.crowdPassVelocity)
      shader.uniforms.crowdPassVelocity = { value: new T.Vector4(0, 0, 0, 0) };
    if (uniforms.crowdGpYaw) shader.uniforms.crowdGpSeats = uniforms.crowdGpSeats ?? { value: new T.Vector3() };
    shader.uniforms.crowdReaction = uniforms.crowdReaction ?? { value: new T.Vector2() };
    shader.uniforms.crowdLodRange = uniforms.crowdLodRange ?? { value: new T.Vector2(0, 1) };
    shader.vertexShader =
      (uniforms.crowdPassA ? '#define MX_CROWD_PASS\n' : '') +
      (uniforms.crowdGpYaw ? '#define GP_CROWD_GAZE\n' : '') +
      (!uniforms.crowdPassA && !clipInactiveSeats ? '#define CIRCUIT_AUDIENCE\n' : '') +
      (clipInactiveSeats ? 'uniform vec2 crowdLodRange;\n' : '') +
      'varying float vCrowdRank;\n' +
      deform +
      (colour
        ? 'attribute vec3 spectatorSkin; varying float vCrowdCloth; varying vec4 vCrowdBind; varying vec4 vCrowdTop; varying vec3 vCrowdSkinTone; varying vec2 vCrowdTags; varying vec3 vCrowdSurface;\n'
        : '') +
      shader.vertexShader;
    // Resolve a joint's local pose once, before both normal and position.
    // In particular a hero spectator samples the animation atlas only once.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
vCrowdRank = min(.9999999, spectatorPhase / 6.28318530718);
${clipInactiveSeats ? 'if (vCrowdRank < crowdLodRange.x || vCrowdRank >= crowdLodRange.y) { gl_Position = vec4(2., 2., 2., 1.); return; }' : ''}
// Shells: 0 body, 1 cap, 2 phone, 3 resting arms, 4 folded arms, 6 cup.
float crowdArmsFolded = crowdCrossed();
float crowdHandFree = (1. - crowdArmsFolded) * (1. - crowdBearer());
float crowdPhone = step(.82, spectatorStyle.w) * crowdHandFree;
float crowdCup = step(fract(spectatorPhase * 4.37), .22) * crowdHandFree * (1. - crowdPhone);
vCrowdAccessory = crowdAccessory < .5 ? 1. : crowdAccessory < 1.5 ? step(.55,spectatorStyle.w)
  : crowdAccessory < 2.5 ? crowdPhone : crowdAccessory < 3.5 ? 1. - crowdArmsFolded
  : crowdAccessory < 4.5 ? crowdArmsFolded : crowdAccessory < 5.5 ? 0. : crowdCup;
#ifdef CIRCUIT_AUDIENCE
// Use the fully jointed free-arm surface for crossed arms as well. The
// fixed folded-arm shell is retained for the independent stadium pose.
if (crowdAccessory==3.) vCrowdAccessory=1.;
if (crowdAccessory==4.) vCrowdAccessory=0.;
#endif
float attention = crowdFocus();
float chestYaw = 0.;
mat3 jointTurn = crowdTurn();
#ifdef CIRCUIT_AUDIENCE
  // The ribcage follows part-way, blending down to zero across the waist.
  // Arms (including their accessories) rotate with the shoulder sockets.
  float upper = crowdJoint > .5 ? 1. : smoothstep(.17,.39,position.y);
  chestYaw = attention * .27 * upper * (1. - crowdBearer());
  if (crowdJoint == 2.) {
    if (crowdBearer() > .5) jointTurn = supporterArm(crowdClock.x, spectatorPhase);
    else if (crowdCup > .5) jointTurn = mat3(1.);
  }
#endif
vFanExpression = vec4(0.);
if (crowdJoint > 2.5) {
  vFanExpression = fanExpression(spectatorPhase, crowdClock, attention, crowdReaction);
  jointTurn = crowdYaw(attention - chestYaw) * jointTurn;
  // Rotate the jaw and cranium through the top of the neck only. The
  // shirt collar stays with the ribcage in both baked body poses.
  jointTurn = mat3(1.) + smoothstep(.547,.599,position.y)*(jointTurn-mat3(1.));
}
mat3 chestTurn = crowdYaw(chestYaw);
vec3 hip = crowdShape(mix(vec3(.06,.11,0.), vec3(-.35,.53,0.), spectatorStyle.z));
vec3 jointPivot = crowdPivot();
vec3 socket = hip + chestTurn * (jointPivot - hip);
#ifdef CIRCUIT_AUDIENCE
if (crowdJoint > .5 && crowdJoint < 2.5 && vCrowdAccessory > .5) {
  vec3 armShift=vec3(0.);
  if (crowdBearer() < .5) fanGesture(jointPivot, crowdPhone, crowdCup, crowdArmsFolded, jointTurn, armShift);
  if (crowdJoint==2.) fanGrip(jointPivot, crowdPhone, crowdCup, jointTurn, armShift);
  socket += chestTurn * armShift;
}
#endif
mat3 posedTurn = chestTurn * jointTurn;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 crowdBody = mix(position,standingPosition,spectatorStyle.z);
// Per-person face width, nose and jaw (head vertices; the standing head is
// a translation of the seated one, so the offset applies to both).
if (crowdJoint > 2.5 || (crowdAccessory<.5 && position.y>.536 && position.x<.023 && abs(position.z)<.068)) {
  vec3 hp=vec3(position.z, position.y - .665, .06 - position.x) / ${SPECTATOR_HEAD_SCALE.toFixed(2)};
  vec3 faceOffset = humanHeadVariation(vec3(position.z, position.y - .665, .06 - position.x) / ${SPECTATOR_HEAD_SCALE.toFixed(2)}, spectatorPhase * 7.31);
  if (crowdAccessory<.5)
    faceOffset += fanPortraitOffset(hp,spectatorPhase,crowdSurface.z,
      step(.55,spectatorStyle.w),vFanExpression);
  faceOffset *= ${SPECTATOR_HEAD_SCALE.toFixed(2)};
  crowdBody += vec3(-faceOffset.z, faceOffset.y, faceOffset.x);
}
crowdBody+=fanTailor(position,mix(normal,standingNormal,spectatorStyle.z),
  spectatorPhase,crowdAccessory,crowdSurface.y);
vec3 shaped = crowdShape(crowdBody);
vec3 transformed = posedTurn * (shaped - jointPivot) + socket;
// Unselected shells collapse to a point: no fragments, no shadow.
if (vCrowdAccessory < .5) transformed = socket;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
objectNormal = mix(objectNormal,standingNormal,spectatorStyle.z);
objectNormal.z /= spectatorStyle.x;
if (mix(position.y,standingPosition.y,spectatorStyle.z) > .1) objectNormal.y /= spectatorStyle.y;
// Inverse-transpose of the stable torso shear, shared with shadow poses.
float shapedY=mix(position.y,standingPosition.y,spectatorStyle.z);
if(shapedY>.1) shapedY=.1+(shapedY-.1)*spectatorStyle.y;
if(shapedY>.12) objectNormal.y-=crowdRestLean()*objectNormal.x;
objectNormal = posedTurn * normalize(objectNormal);`,
    );
    // Complementary half-open ranges use the same rank in colour AND depth.
    // No transparent sorting, alpha blend, wall time or camera-facing shadow trick.
    if (!shader.fragmentShader.includes('#include <alphatest_fragment>'))
      throw new Error('Crowd shader coverage hook missing');
    shader.fragmentShader =
      'uniform vec2 crowdLodRange; varying float vCrowdRank; varying float vCrowdAccessory;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      '#include <alphatest_fragment>\nif (vCrowdRank < crowdLodRange.x || vCrowdRank >= crowdLodRange.y || vCrowdAccessory < .5) discard;',
    );
    if (colour) {
      shader.fragmentShader =
        CROWD_WARDROBE_GLSL +
        'varying float vCrowdCloth; varying vec4 vCrowdBind; varying vec4 vCrowdTop; varying vec3 vCrowdSkinTone; varying vec2 vCrowdTags; varying vec3 vCrowdSurface;\n' +
        'float crowdSkinLight; float crowdBump; float crowdRough; float crowdGlint; float crowdAo;\n' +
        HUMAN_TONE_GLSL +
        'varying vec4 vFanExpression;\n' +
        SPECTATOR_PORTRAIT_GLSL +
        SPECTATOR_APPAREL_FRAGMENT +
        shader.fragmentShader;
      // Soft wrapped terminator on skin only (faces, necks, hands).
      shader.fragmentShader = skinWrapLighting(shader.fragmentShader, 'crowdSkinLight');
      // Clothing, skin, hair and printed details are resolved per fragment in
      // the seated bind frame (facing -X, lateral Z): seams stay crisp at
      // every LOD and pose, with no vertex-colour smearing across triangles.
      // Portrait landmarks occupy the shared crew head frame.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 p = vCrowdBind.xyz;
  float joint = vCrowdBind.w;
  float ph = vCrowdTop.w;
  vec3 top = crowdGarmentColour(vCrowdTop.rgb, ph);
  vec3 skin = vCrowdSkinTone;
  // Derivatives first, in uniform control flow (pixel footprint in metres).
  float px = length(fwidth(p));
  float armT = vCrowdSurface.y;
  float tw = max(fwidth(armT), 1e-4);
  float aa = max(px, 1e-4);
  float h2 = fract(ph*5.31), h3 = fract(ph*7.13), h5 = fract(ph*11.7), h6 = fract(ph*3.91), h7 = fract(ph*13.3), h8 = fract(ph*17.9);
  vec3 trousers = h2<.42 ? vec3(.06,.085,.15) : h2<.66 ? vec3(.022,.022,.026) : h2<.82 ? vec3(.26,.22,.15) : h2<.92 ? vec3(.14,.14,.15) : vec3(.55,.53,.48);
  vec3 shoes = h3<.27 ? vec3(.38,.37,.34) : h3<.79 ? vec3(.024,.025,.028) : vec3(.15,.10,.06);
  float shortSleeve = fanSleeve(ph), shorts = step(h3,.2);
  // Arms are separate shells (joint exactly 1 or 2, away from the neck);
  // body/head boundary triangles interpolate 0..3 and split at 1.5.
  bool arm = vCrowdTags.y > 2.5 && vCrowdTags.y < 5.5;
  bool head = !arm && vCrowdTags.y < .5 && (p.y > .566 || (p.y > .536 && p.x<.023 && abs(p.z)<.068));
  vec3 c = top;
  float sk = 0.;
  float rough = .8 + .1 * h5;
  float bump = 0.;
  // Fabric folds fade before they could alias.
  float folds = 1. - smoothstep(.004, .012, px);
  crowdGlint = 0.;
  if (arm) {
    // Hands beyond the cuff (baked arm coordinate: .5 elbow, .9 wrist);
    // short sleeves end square across the upper arm, not on a world plane.
    float hand = smoothstep(.872, .872 + tw, armT);
    float bare = shortSleeve * smoothstep(.3, .3 + tw, armT);
    sk = max(hand, bare);
    // Two-tone (raglan) sleeves on some shirts.
    c = mix(top, top*.35 + vec3(.02), max(step(.7, h6),1.-step(.22,fanStyle(ph))));
    // Bunching at the elbow crease and the cuff; a turned hem on short sleeves.
    float elbow = smoothstep(.36, .44, armT) * (1.-smoothstep(.56, .66, armT));
    bump += .00061 * sin(armT * 109. + p.y * 26. + ph) * elbow;
    bump += .00046 * sin(armT * 211.) * smoothstep(.78, .84, armT) * (1. - shortSleeve);
    bump -= .00077 * smoothstep(.27, .3, armT) * (1. - bare) * shortSleeve;
    float cuff=armT-mix(.863,.291,shortSleeve);
    float rib=fanLine(cuff+.015,.021,tw);
    float piping=fanLine(cuff+.023,.0026,tw);
    c*=1.-.27*rib;
    c=mix(c,vec3(.73,.69,.605),piping*step(.27,h7));
    bump+=.00049*rib-.00019*piping;
    bump *= folds * (1. - sk);
  } else if (head) {
    sk = 1.;
  } else {
    // Torso / legs: waistband, thighs forward, shins, socks and shoes.
    float legs = max(smoothstep(.19 + aa, .19 - aa, p.y), step(p.x, -.1) * step(p.y, .25));
    c = mix(c, trousers, legs);
    rough = mix(rough, .86, legs);
    float shin = step(p.y, .075) * step(p.x, -.22);
    sk = shorts * shin * step(-.2, p.y);
    float shoe = step(p.y, -.205) * step(p.x, -.2);
    c = mix(c, shoes, shoe);
    rough = mix(rough, .5, shoe);
    // Ribbing wraps around the neck in the plane of the sculpted collar.
    // A world-height cut would expose both shoulders of the shirt.
    float neck = length(vec2(.96*(p.x-.089),p.z));
    float collar = .551 + .38*(p.x-.089);
    float edge = max(neck-.06,collar-p.y);
    float opening = 1.-smoothstep(-aa,aa,edge);
    sk = max(sk,max(opening,smoothstep(.555,.565,p.y)));
    float welt = fanLine(edge-.005,.005,aa)*(1.-legs);
    float weltPrint = fanLine(edge-.007,.0011,aa)*(1.-legs);
    c *= 1.-.33*welt;
    c = mix(c,vec3(.75,.71,.64),weltPrint*step(.61,h6));
    bump+=.00053*welt;
    if(legs<.5 && p.y>.16 && p.y<.553) fanJersey(p,ph,top,aa,c,rough,bump);
    // Seated drape: soft horizontal folds across the stomach, creases where
    // the thighs meet the hips, gathering behind the knees and at the hems.
    float belly = smoothstep(.13, .17, p.y) * smoothstep(.32, .26, p.y) * smoothstep(-.02, -.08, p.x);
    bump += .0016 * sin(p.y * 105. + 3. * sin(p.z * 21. + ph)) * belly;
    float lap = smoothstep(.1, .14, p.y) * smoothstep(.26, .2, p.y) * smoothstep(.0, -.06, p.x) * smoothstep(-.24, -.14, p.x);
    bump += .0013 * sin(p.z * 70. + p.x * 45. + ph) * lap;
    // Creases fanning from the knee up the top of the thigh.
    float knee = smoothstep(-.42, -.34, p.x) * smoothstep(-.2, -.3, p.x) * smoothstep(.1, .17, p.y);
    bump += .001 * sin(p.z * 60. + (p.x + .3) * 25. * sign(p.z) + ph) * knee;
    float hem = smoothstep(-.12, -.16, p.y) * smoothstep(-.21, -.18, p.y) * step(p.x, -.2);
    bump += .0011 * sin(p.y * 220. + p.z * 30.) * hem;
    // Shoulder-to-chest drag lines on the shirt.
    float chest = smoothstep(.3, .36, p.y) * smoothstep(.52, .46, p.y) * (1. - legs);
    bump += .0007 * sin(p.z * 48. + p.y * 30. + ph) * chest;
    bump *= folds * (1. - sk) * (1. - shoe);
  }
  vec3 hairCol = mix(vec3(.012,.008,.006), vec3(.15,.078,.025), fract(ph*1.31));
  hairCol = fract(ph*9.7) > .85 ? vec3(.42,.3,.16) : fract(ph*9.7) > .8 ? vec3(.3,.3,.29) : hairCol;
  // Skin: subtle warmth and blotch on necks and hands too, never flat paint.
  vec3 skinCol = skin * (1. + (humanNoise(p * 140. + ph) - .5) * .08 * folds);
  c = mix(c, skinCol, sk);
  rough = mix(rough, .55, sk);
  crowdSkinLight = sk;
  if (arm && vCrowdTags.y < 3.5 && armT>.72) {
    float resolved=1.-smoothstep(.0015,.006,px);
    if (p.x<-.219 && resolved>.001) {
      // Four nail beds and the opposed thumb. Coordinates come from the
      // knuckle arch in spectator-arms.ts, before wrist articulation.
      float lateral=abs(p.z);
      float digit=clamp(floor((lateral-.084)/.018),0.,3.);
      float lengthM=digit<.5?.068:digit<1.5?.075:digit<2.5?.069:.056;
      float u=(-p.x-.231+.002*abs(digit-1.))/lengthM;
      float axis=.12+(digit-1.5)*.018+u*((digit-1.5)*.0019-.0024);
      float h=.202-.0019*abs(digit-1.25)-(.016+digit*.0027)*(.04*u+.67*u*u+.29*u*u*u);
      float dorsal=smoothstep(.0006,.005,p.y-h);
      vec2 uv=vec2((lateral-axis)/.0059,(u-.841)*lengthM/.0081);
      float nail=(1.-smoothstep(.86-aa*120.,1.08+aa*120.,length(uv)))*dorsal;
      nail=max(nail,fanSoftSpot(vec2(lateral,p.x),vec2(.076,-.234),vec2(.0075,.01))
        *smoothstep(.189,.195,p.y));
      float knuckle=fanSoftSpot(vec2(u,lateral-axis),vec2(.389,0.),vec2(.138,.008));
      float line=fanLine(u-.37,.012,aa*18.)*knuckle*dorsal;
      c*=1.-resolved*(.11*line+vec3(-.04,.084,.069)*knuckle);
      c=mix(c,mix(skin*vec3(1.05,.82,.84),vec3(.81,.66,.565),.26),nail*resolved);
      bump+=resolved*(.00018*nail-.000116*line);
      rough=mix(rough,.33,nail*resolved);
    }
    if (joint<1.5 && h6>.61 && shortSleeve>.5) {
      float strap=fanLine(armT-.791,.021,tw);
      vec2 dialCoord=vec2(p.x+.113,(p.z+.151)*.93);
      float radius=length(dialCoord);
      float dial=(1.-smoothstep(.019-aa,.019+aa,radius))*smoothstep(.214,.223,p.y);
      float rim=fanLine(radius-.017,.0018,aa);
      float wear=max(strap,dial);
      vec3 graphite=vec3(.013,.016,.021);
      c=mix(c,graphite,wear);
      c=mix(c,vec3(.455,.422,.387),rim*dial);
      rough=mix(rough,.28,dial);
      crowdSkinLight*=1.-wear;
      bump+=resolved*(.00061*strap+.00145*dial+.00069*rim*dial);
    }
  }
  if (head) {
    // Crew head frame (x lateral, y up, z forward) about the head centre, at
    // the spectator head scale (scripts/lib/human-sculpt.ts).
    vec3 hp = vec3(p.z, p.y - .665, .06 - p.x) / ${SPECTATOR_HEAD_SCALE.toFixed(2)};
    float fem = step(.5, vCrowdSurface.z);
    HumanFace face = humanFace(hp, skin, hairCol, ph, fem, px / ${SPECTATOR_HEAD_SCALE.toFixed(2)}, vFanExpression, step(.55,vCrowdTags.x));
    c = face.col;
    rough = face.rough;
    bump = face.bump;
    crowdGlint = face.glint;
    crowdSkinLight = face.skin;
    vec3 hq = vec3(abs(hp.x), hp.y, hp.z);
    float faceSide = (1. - face.hair) * smoothstep(.02, .06, hp.z);
    if(h8<.23) {
      // Curved dark lenses, raised acetate rims, nose bridge and temples.
      vec2 uv=vec2((hq.x-.032)/.024,(hp.y-.011)/.015);
      float lens=length(uv*vec2(.88+.12*abs(uv.x),1.));
      float coverage=1.-smoothstep(.97-26.*aa,.98+26.*aa,lens);
      float temple=fanLine(hp.y-.018,.0021,aa)*smoothstep(.037,.059,hq.x)*smoothstep(-.011,.007,hp.z);
      float bridge=fanLine(hp.y-.018,.0018,aa)*(1.-smoothstep(.011,.018,hq.x));
      float shades=max(max(bridge,coverage)*faceSide,temple);
      float glass=faceSide*(1.-smoothstep(.78-26.*aa,.83+26.*aa,lens));
      vec3 polar=mix(vec3(.006,.009,.014),vec3(.064,.107,.14),
        smoothstep(-.19,.31,uv.y+.193*uv.x));
      c=mix(c,vec3(.008,.008,.011),shades);
      c=mix(c,polar,glass);
      rough=mix(rough,.17,shades);
      crowdGlint*=1.-shades;
      crowdSkinLight*=1.-shades;
      bump+=.001*shades*folds;
    }
  }
  if (vCrowdTags.y > 5.5) {
    // Waxed paper cup with a rolled lip, recessed drinking surface and
    // diagonal team-colour print. The top reads as a dark opening.
    float r=length(vec2(p.x+.255,p.z-.105));
    float printY=p.y-.257+.28*(p.z-.105);
    float stripe=max(fanLine(printY,.016,aa),fanLine(printY+.024,.0022,aa));
    float lid=smoothstep(.298,.301,p.y);
    float lip=fanLine(r-.032,.003,aa)*lid;
    c=mix(vec3(.85,.81,.723),mix(top,vec3(.48,.056,.027),.46),stripe);
    c=mix(c,vec3(.054,.022,.01),lid*(1.-lip));
    rough=.49-.22*lid;
    bump=folds*(lip*.00077+.00021*stripe);
    crowdSkinLight=0.;
  } else if (vCrowdTags.y > 1.5 && vCrowdTags.y < 2.5) {
    float glass=smoothstep(.228,.230,p.y);
    vec2 uv=vec2(p.z-.11,p.x+.25);
    float display=fanRect(uv,vec2(.03,.064),aa)*glass;
    float rim=1.-fanRect(uv,vec2(.032,.068),aa);
    float lens=length(uv-vec2(-.019,-.055));
    float camera=fanLine(lens,.008,aa)*(1.-glass);
    float ring=fanLine(lens-.007,.0012,aa)*(1.-glass);
    c=mix(vec3(.019,.021,.029),vec3(.07,.118,.15),display);
    c=mix(c,vec3(.006,.006,.011),camera);
    c+=vec3(.135,.13,.13)*max(ring,rim);
    rough=.25-.16*max(display,camera);
    bump=folds*(.00095*camera+.0004*ring);
    crowdSkinLight=0.;
  } else if (vCrowdTags.y > .5 && vCrowdTags.y < 1.5) {
    fanCap(p,ph,top,aa,c,rough,bump);
    crowdSkinLight=0.;
  }
  // Original close-range cotton weave. The warp/weft microrelief fades as
  // its pitch approaches screen pixels; it cannot glitter over a distant
  // packed grandstand or turn skin into fabric. No new texture or draw call.
  float textilePixel = 1. - smoothstep(.0012, .0060, px);
  float textileShoeMask = step(p.y, -.205) * step(p.x, -.2);
  bool garment = arm || (!head && vCrowdTags.y < .5);
  if (textilePixel > .005 && sk < .01 && textileShoeMask < .5 && garment) {
    textilePixel *= .28*(1.-smoothstep(.0002,.0012,px));
    float warp = sin(p.y * 2760. + p.x * 383. + ph * .6);
    float weft = sin(p.z * 3150. - p.y * 179. + ph * .9);
    bump += .00024 * (warp * .6 + weft * .4) * textilePixel;
    rough = clamp(rough + .022 * warp * weft * textilePixel, .42, 1.);
  }
  crowdRough = rough;
  crowdBump = bump;
  // Faces keep only a little of the baked occlusion (no dark eye sockets).
  crowdAo = head ? mix(1., vCrowdSurface.x, .4) : vCrowdSurface.x;
  diffuseColor.rgb = c;
}`,
      );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = crowdRough;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = humanBumpNormal(-vViewPosition, normal, crowdBump, faceDirection);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.22) * crowdGlint;',
        )
        // Baked contact occlusion (armpits, lap, seat back, neck under the
        // jaw) darkens the ambient/sky and reflection terms, and a little of
        // the direct light, as an aoMap would.
        .replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= crowdAo;
reflectedLight.indirectSpecular *= crowdAo;
reflectedLight.directDiffuse *= mix(1., crowdAo, .35);`,
        );
      if (!shader.vertexShader.includes('#include <color_vertex>'))
        throw new Error('Crowd shader colour hook missing');
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
vCrowdTop = vec4(instanceColor.rgb, spectatorPhase);
#else
vCrowdTop = vec4(vec3(.5), spectatorPhase);
#endif
vCrowdSkinTone = spectatorSkin;
// Seated bind position (the standing body is a deformation of it).
vCrowdBind = vec4(position, crowdJoint);
vCrowdTags = vec2(spectatorStyle.w, crowdAccessory);
vCrowdSurface = crowdSurface;
vCrowdCloth = 1. - step(.5, skinMask);
vColor.rgb = vec3(1.);`,
      );
    }
  };
  material.customProgramCacheKey = () =>
    `apex-procedural-crowd-v19-${colour ? 'colour' : 'depth'}${uniforms.crowdPassA ? '-mx-pass-v2' : ''}${uniforms.crowdGpYaw ? '-gp-gaze' : ''}${clipInactiveSeats ? '-mx-seat-range' : ''}`;
}

export function crowdDetail(distance: number, previous: CrowdDetail, gpCards = false): CrowdDetail {
  if (!Number.isFinite(distance) || distance < 0) throw new Error('Invalid crowd distance');
  if (previous === 0 && distance < 58) return 0;
  if (previous === 1 && distance > 46 && distance < 242) return 1;
  if (previous === 2 && distance > 218 && distance < (gpCards ? 397 : 480)) return 2;
  if (previous === 3 && distance > (gpCards ? 338 : 420)) return 3;
  return distance < 52 ? 0 : distance < 230 ? 1 : distance < (gpCards ? 368 : 450) ? 2 : 3;
}

/** A spatially culled cluster shares all instance storage across its levels.
 * One draw outside handoff bands, two only within a band, never three. */
export class CrowdCluster {
  readonly root = new T.Group();
  readonly levels: readonly T.InstancedMesh[];
  private readonly normalCasters: ShadowSubstitute[];
  private readonly gpCasters: ShadowSubstitute[];
  private readonly rankedSeats?: TerraceSeats;
  private readonly mxCasters?: [ShadowSubstitute[], ShadowSubstitute[]];
  private gpShadowDetail = false;
  private useLowShadow = false;
  readonly uniforms = {
    crowdClock: { value: new T.Vector2() },
    crowdMotion: { value: 0 },
    crowdReaction: { value: new T.Vector2() },
  };
  readonly audienceTime = { value: 0 };
  readonly gpYaw?: { value: number };
  readonly gpSeats?: { value: T.Vector3 };
  private seatLimits = new T.Vector2(Infinity, -Infinity);
  private endSeat = new T.Vector3();
  level: CrowdDetail = 0;
  readonly lodRanges = [new T.Vector2(0, 1), new T.Vector2(), new T.Vector2(), new T.Vector2()];
  private centre = new T.Vector3();
  private localCentre = new T.Vector3();
  constructor(
    matrices: readonly T.Matrix4[],
    colors: readonly T.Color[],
    seed: number,
    material: T.MeshStandardMaterial,
    authoredFamily?: number,
    private readonly gpSeatSide = 0,
    standingBank = false,
    private readonly formulaSeatSide = 0,
    private readonly mxSeatSide = 0,
  ) {
    if (!matrices.length || matrices.length !== colors.length || !Number.isSafeInteger(seed))
      throw new Error('Invalid spectator cluster');
    this.root.name = `Authored crowd cluster ${seed}`;
    this.root.userData.authoredPeople = PEOPLE_ASSET;
    if (gpSeatSide || formulaSeatSide || mxSeatSide) {
      this.gpYaw = { value: 0 };
      this.gpSeats = { value: new T.Vector3() };
    }
    const phase = new Float32Array(matrices.length),
      skin = new Float32Array(matrices.length * 3),
      style = new Float32Array(matrices.length * 4);
    const frontRow = Math.min(...matrices.map((m) => m.elements[13]));
    const skinPalette = [0xe3b9a2, 0xc99a7e, 0xa97559, 0x84573f, 0x5c3c2c, 0x3d2a20, 0xd4a68a].map(
      (c) => new T.Color(c),
    );
    for (let i = 0; i < matrices.length; i++) {
      let hash = (i + 1) ^ seed;
      hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
      hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
      hash ^= hash >>> 16;
      phase[i] = ((hash >>> 0) / 4294967296) * Math.PI * 2;
      style.set(spectatorVariation(i, seed, matrices[i].elements[13] > frontRow + 0.6), i * 4);
      if (standingBank) style[i * 4 + 2] = 1;
      const c = skinPalette[Math.abs((i * 17 + seed) % skinPalette.length)];
      skin.set([c.r, c.g, c.b], i * 3);
      this.endSeat.setFromMatrixPosition(matrices[i]);
      this.localCentre.add(this.endSeat);
      this.seatLimits.x = Math.min(this.seatLimits.x, this.endSeat.z);
      this.seatLimits.y = Math.max(this.seatLimits.y, this.endSeat.z);
    }
    this.localCentre.multiplyScalar(1 / matrices.length);
    const phases = new T.InstancedBufferAttribute(phase, 1),
      skins = new T.InstancedBufferAttribute(skin, 3),
      styles = new T.InstancedBufferAttribute(style, 4);
    const atlas = authoredFamily === undefined ? null : audienceAtlas();
    const levels: T.InstancedMesh[] = [];
    for (const level of [0, 1, 2, 3] as const) {
      const colorMaterial = material.clone();
      colorMaterial.vertexColors = true;
      // Authored partial shelter, not ray-traced rain occlusion. The existing
      // skin/head masks keep faces out of the cloth response at every LOD.
      tagWeatherSurface(colorMaterial, 'fabric', 0.25, level === 3 ? 'impostor' : 'spectator');
      const depth =
        level === 3 ? undefined : new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      const distanceMaterial = level === 3 ? undefined : new T.MeshDistanceMaterial();
      const uniforms = { ...this.uniforms, crowdLodRange: { value: this.lodRanges[level] },
        ...(this.gpYaw && { crowdGpYaw: this.gpYaw, crowdGpSeats: this.gpSeats }) };
      if (level === 3 && gpSeatSide)
        installGpCrowdCard(colorMaterial, this.lodRanges[level], Math.abs((authoredFamily ?? Math.floor(seed / 7)) % 2));
      else if (level === 3) installCrowdImpostorShader(colorMaterial, this.lodRanges[level]);
      else {
        installCrowdShader(colorMaterial, uniforms, true, !!mxSeatSide);
        installCrowdShader(depth!, uniforms, false, !!mxSeatSide);
        installCrowdShader(distanceMaterial!, uniforms, false, !!mxSeatSide);
      }
      if (atlas && level < 2) {
        for (const material of [colorMaterial, depth!, distanceMaterial!])
          installAudienceActions(material, atlas, this.audienceTime);
      }
      if (atlas && level === 0) colorMaterial.addEventListener('dispose', () => atlas.dispose());
      const geometry =
        level === 3
          ? gpSeatSide ? gpCrowdCardGeometry() : spectatorImpostorGeometry()
          : spectatorGeometry(
              level,
              (authoredFamily ?? Math.floor(seed / 7)) % 2 === 0 ? 'a' : 'b',
            );
      geometry.setAttribute('spectatorPhase', phases);
      geometry.setAttribute('spectatorSkin', skins);
      geometry.setAttribute('spectatorStyle', styles);
      const people = new T.InstancedMesh(geometry, colorMaterial, matrices.length);
      if (levels.length) {
        people.instanceMatrix = levels[0].instanceMatrix;
        people.instanceColor = levels[0].instanceColor;
      } else
        matrices.forEach((matrix, i) => {
          people.setMatrixAt(i, matrix);
          people.setColorAt(i, colors[i]);
        });
      people.name = `${this.root.name} detail ${level}`;
      people.castShadow = level !== 3;
      people.receiveShadow = true;
      people.customDepthMaterial = depth;
      people.customDistanceMaterial = distanceMaterial;
      people.visible = level === 0;
      people.computeBoundingBox();
      people.computeBoundingSphere();
      // Include the arm reach and card rotation about the same occupied
      // seat. Keep both in the culling volume without changing seat transforms.
      const guard = 0.6;
      people.boundingBox!.expandByScalar(guard);
      people.boundingSphere!.radius += guard;
      levels.push(people);
      this.root.add(people);
    }
    this.levels = levels;
    // Merge the occupied rank intervals before the shadow pass. Within
    // handoff bands both tiers are visible, but neither tier alone owns
    // every spectator. Keep a single volumetric caster per seat.
    if (mxSeatSide || gpSeatSide || formulaSeatSide)
      this.rankedSeats = new TerraceSeats(levels);
    this.normalCasters = [this.makeShadowPair(0, 1, true)];
    if (mxSeatSide) {
      this.mxCasters = [[this.makeShadowPair(0, 1, true)], [this.makeShadowPair(1, 2, true)]];
    }
    // The low 3D sculpt preserves limbs, seat contact and gesturing. Its
    // shadow remains volumetric at every angle, including low afternoon sun.
    this.gpCasters = gpSeatSide || formulaSeatSide
      ? [...this.normalCasters, this.makeShadowPair(1, 2, true)]
      : this.normalCasters;
  }
  get seatCount() {
    return this.levels[0].instanceMatrix.count;
  }
  seatIndex(level: number, seat: number) {
    return this.rankedSeats?.index(level, seat) ?? seat;
  }
  private makeShadowPair(fine: number, coarse: number, includeVisibleCoarse = false): ShadowSubstitute {
    const source = this.lodRanges[fine], target = this.lodRanges[coarse], saved = new T.Vector2();
    let savedCount = 0;
    return {
      fine: this.levels[fine],
      coarse: this.levels[coarse],
      includeVisibleCoarse,
      begin: () => {
        saved.copy(target);
        if (includeVisibleCoarse && target.y > target.x)
          target.set(Math.min(target.x, source.x), Math.max(target.y, source.y));
        else target.copy(source);
        if (this.rankedSeats) {
          savedCount = this.levels[coarse].count;
          this.levels[coarse].count = this.rankedSeats.count(coarse, target);
        }
      },
      end: () => {
        target.copy(saved);
        if (this.rankedSeats) this.levels[coarse].count = savedCount;
      },
    };
  }
  shadowSubstitute() { return this.normalCasters[0]; }
  shadowSubstitutes() {
    if (this.mxCasters) return this.mxCasters[this.levels[0].visible ? 0 : 1];
    return this.useLowShadow ? this.gpCasters : this.normalCasters;
  }
  update(
    time: number,
    camera: T.Vector3,
    rain: number,
    frame?: Float32Array,
    fov = 58,
    aspect = 16 / 9,
    gpGrid = false,
    renderHeight = 1080,
    formulaGrid = false,
  ) {
    if (
      !Number.isFinite(time) ||
      !Number.isFinite(rain) ||
      !Number.isFinite(camera.x + camera.y + camera.z)
    )
      throw new Error('Invalid crowd presentation');
    this.root.updateWorldMatrix(true, false);
    this.centre.copy(this.localCentre).applyMatrix4(this.root.matrixWorld);
    this.gpShadowDetail = !!this.gpSeatSide && gpGrid;
    const formulaGaze = formulaGrid && !!this.formulaSeatSide;
    const trackTraffic = this.gpShadowDetail || formulaGaze || !!this.mxSeatSide;
    const distance = this.centre.distanceTo(camera);
    const lensDistance = detailDistance(distance, fov, aspect);
    // A face occupying four pixels at 540p spans sixteen pixels at 2160p.
    // Scale the track-facing stands' handoff bands to the colour target. The
    // actual metre distance below still governs reactions to passing traffic.
    const visualDistance = trackTraffic && Number.isFinite(renderHeight) && renderHeight > 0
      ? lensDistance * clamp(1080 / renderHeight, 0.5, 2)
      : lensDistance;
    // Resolve near silhouettes with the mid sculpt. Beyond the first
    // rows a hand spans less than one texel in the sun map. The lowest
    // volumetric sculpt still animates and casts a true three-dimensional
    // shadow. Cards are never used for shadows.
    this.useLowShadow = this.gpShadowDetail || (formulaGaze && visualDistance > 28);
    // Traffic relevance stays in world metres. Only mesh selection follows
    // magnification, so zooming cannot invent a distant crowd reaction.
    crowdResponse(frame, this.centre, this.uniforms.crowdReaction.value).multiplyScalar(
      clamp((180 - distance) / 50, 0, 1) * (1 - clamp(rain / 60, 0, 0.4)),
    );
    if (this.gpYaw && this.gpSeats) {
      const m = this.root.matrixWorld.elements;
      const side = (this.gpSeatSide || this.formulaSeatSide || this.mxSeatSide) / (Math.hypot(m[8], m[10]) || 1);
      const scan = trackTraffic && frame && visualDistance < 480;
      const lead = formulaGaze ? 0.135 : 0;
      this.gpYaw.value = scan ? gpSpectatorYaw(frame, this.centre, side * m[8], side * m[10], lead) : 0;
      const slopes = this.gpSeats.value.set(this.localCentre.z, 0, 0);
      // A rider abreast of the middle row is still approaching one end of a
      // long terrace and receding from the other. Sample three real seats per
      // block. The GPU interpolates them for the whole crowd and shadow pass.
      if (scan) {
        for (let i = 0; i < 2; i++) {
          const offset = this.seatLimits.getComponent(i) - this.localCentre.z;
          if (Math.abs(offset) < .25) continue;
          this.endSeat.copy(this.centre);
          this.endSeat.x += m[8] * offset;
          this.endSeat.z += m[10] * offset;
          const endYaw = gpSpectatorYaw(frame, this.endSeat, side * m[8], side * m[10], lead);
          slopes.setComponent(i + 1, (endYaw - this.gpYaw.value) / offset);
        }
      }
    }
    this.level = crowdDetail(visualDistance, this.level, this.gpShadowDetail);
    crowdLodRanges(visualDistance, this.lodRanges, this.gpShadowDetail);
    this.levels.forEach((mesh, i) => {
      const range = this.lodRanges[i];
      if (this.rankedSeats) mesh.count = this.rankedSeats.count(i, range);
      mesh.visible = range.y > range.x;
    });
    // Both frequencies wrap at their own complete cycle, avoiding a long-race
    // float-time jump. The exact same replay timestamp restores the same pose.
    const cycle = Math.PI * 2;
    this.uniforms.crowdClock.value.set((time * 0.71) % cycle, (time * 0.43) % cycle);
    this.audienceTime.value = ((time % 4) + 4) % 4;
    this.uniforms.crowdMotion.value =
      clamp((120 - distance) / 40, 0, 1) * (1 - clamp(rain / 40, 0, 0.4));
  }
}
