import { Vector3, type MeshPhysicalMaterial } from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';
type PaintVector = { value: Vector3 };
const observations = new WeakMap<
  MeshPhysicalMaterial,
  { observation: PaintVector; flow: PaintVector }
>();
const unit = (v: number) => Math.max(0, Math.min(1, v));

/** Snapshot projection, not a second body-water simulation. All inputs come
 * from current rain, loaded wheel contacts and recorded component health. */
export function setPaintObservation(
  material: MeshPhysicalMaterial,
  wet: number,
  frontHealth: number,
  rearHealth: number,
  seconds = 0,
  speed = 0,
  spray = 0,
) {
  if (
    !Number.isFinite(wet) ||
    !Number.isFinite(frontHealth) ||
    !Number.isFinite(rearHealth) ||
    !Number.isFinite(seconds) ||
    !Number.isFinite(speed) ||
    !Number.isFinite(spray)
  )
    throw new Error('Invalid paint observation');
  const pair = observations.get(material);
  if (!pair) return;
  pair.observation.value.set(unit(wet), 1 - unit(frontHealth), 1 - unit(rearHealth));
  const cycles = seconds / 8;
  pair.flow.value.set(cycles - Math.floor(cycles), speed / Math.hypot(21, speed), unit(spray));
}

/** A deterministic object-space pigment finish. Unresolved flecks fade to their
 * mean rather than sparkle at distance. No new texture, render pass, time source
 * or accumulated water state; bounded snapshot observations modulate the coat. */
const pigmentInstalled = new WeakSet<MeshPhysicalMaterial>();
export function installPaintFinish(material: MeshPhysicalMaterial) {
  if (pigmentInstalled.has(material)) return material;
  pigmentInstalled.add(material);
  material.userData.aurelPaintFinish = true;
  const previous = material.onBeforeCompile,
    previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintPosition=position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPosition;')
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        vec3 paintP=vPaintPosition*1100.0;
        float paintFootprint=max(length(dFdx(paintP)),length(dFdy(paintP)));
        float paintResolved=1.0-smoothstep(0.5,1.8,paintFootprint);
        float paintGrain=sin(paintP.x+sin(paintP.z))*sin(paintP.y*1.13+paintP.z);
        float paintPanel=sin(vPaintPosition.z*3.1)*sin(vPaintPosition.x*4.7+vPaintPosition.y*3.3);
        roughnessFactor=clamp(roughnessFactor+paintGrain*paintResolved*0.018+paintPanel*0.009,0.06,1.0);
      `,
      );
  };
  material.customProgramCacheKey = () => `${previousKey}|aurel-filtered-pigment-v2`;
  return material;
}

/**
 * Pinned beads and larger deposits on a clear coat. Each site fills and drains
 * on its own cadence. The path is projected onto the panel, so a flat wing
 * cannot miss the water by falling between layers of a 3-D scatter field.
 */
const COAT_RELIEF = /* glsl */ `
vec2 apexBeadSlope(vec2 uv, vec2 gravity, float seed, float phase, float pixel) {
  // Stretch only in the flow direction. Pinned sites never slide as the
  // vehicle accelerates. Mobile sites have room within the cell for the
  // head to travel, with a thinner trail uphill from it.
  vec2 slope = vec2(0.);
  for (int layer = 0; layer < 2; layer++) {
    bool mobile = layer == 1;
    vec2 rate = mobile ? vec2(58., 34.) : vec2(176.);
    vec2 pos = uv * rate;
    vec3 rnd = apexPaintRandom(vec3(floor(pos), seed + float(layer)));
    vec2 d = fract(pos) - .5;
    float size = mix(.13, .235, rnd.y);
    float fade = 1. - smoothstep(.00052, .0019, pixel);
    if (mobile) {
      float charge = fract(rnd.z + phase * (rnd.x > .5 ? 5. : 3.));
      float descent = smoothstep(.18, .92, charge);
      fade = smoothstep(.0, .19, charge) * (1. - smoothstep(.8, 1., charge));
      d -= (rnd.xy - .5) * vec2(.26, .10) + (.5 - descent) * gravity * vec2(.3, .43);
      // The front is round, and the rear narrows along the sheared film.
      float trail = smoothstep(.0, .24, dot(d, gravity));
      d += gravity * (.065 * trail);
      size *= 1. - .2 * trail;
    } else d -= (rnd.xz - .5) * .5;
    vec2 local = d / size;
    float cap = max(0., 1. - dot(local, local));
    slope += local * (cap * fade) * vec2(1., mobile ? .68 : 1.);
  }
  return slope;
}`;

const WATER_COAT = /* glsl */ `
#ifdef USE_CLEARCOAT
  if (max(paintObservation.x, paintFlow.z) > 0.001) {
    vec3 dx = dFdx(vPaintPosition), dy = dFdy(vPaintPosition);
    vec3 vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition);
    float footprint = max(length(dx), length(dy));
    // Mip out the relief, keeping the broad wet reflection at race distances.
    float relief = 1. - smoothstep(.0011, .0055, footprint);
    if (paintWater > 0. && relief > 0.) {
      vec3 weight = abs(normalize(cross(dx, dy) + vec3(1.e-20)));
      weight *= weight;
      weight *= weight;
      weight /= max(.00001, weight.x + weight.y + weight.z);
      vec3 grad = vec3(0.);
      vec2 flow = vec2(1., paintFlow.y);
      if (weight.x > .01)
        grad.yz += weight.x * apexBeadSlope(vPaintPosition.yz, flow, 17., paintFlow.x, footprint);
      if (weight.y > .01)
        grad.xz += weight.y * apexBeadSlope(vPaintPosition.xz, vec2(0., flow.y), 21., paintFlow.x, footprint);
      if (weight.z > .01)
        grad.xy += weight.z * apexBeadSlope(vPaintPosition.xy, vec2(0., 1.), 27., paintFlow.x, footprint);
      vec3 tilt = apexObjectToView(grad, dx, dy, vx, vy);
      tilt -= clearcoatNormal * dot(clearcoatNormal, tilt);
      clearcoatNormal = normalize(clearcoatNormal + tilt * (1.04 * paintWater * relief));
    }
  }
#endif`;

const PANEL_CONDITION = /* glsl */ `
  float paintWater = 0., paintScuff = 0.;
  if (max(paintObservation.x, paintFlow.z) > .001) {
    // The loaded tyre wake strikes the lower panels, leaving the top of
    // the monocoque dry when the driver runs through standing water.
    float wake = (1. - smoothstep(-.17, .23, vPaintPosition.y)) *
      smoothstep(.16, .54, abs(vPaintPosition.x));
    paintWater = max(paintObservation.x, paintFlow.z * wake);
    diffuseColor.rgb *= 1. - .038 * paintWater;
  }
  if (max(paintObservation.y, paintObservation.z) > .001) {
    vec3 pos = vPaintPosition;
    float panel = max(paintObservation.y * smoothstep(1.44, 2.05, pos.z),
                      paintObservation.z * smoothstep(1.55, 2.16, -pos.z));
    // Scraped clear coat, transferred rubber and scattered chips along
    // the strike direction. Broad dulling survives beyond scratch range.
    vec2 uv = vec2(pos.x + pos.z*.24, pos.y + pos.z*.20 + pos.x*.035);
    vec3 patchId = apexPaintRandom(vec3(floor(uv * vec2(3., 9.)), sign(pos.z)));
    vec2 lanes = uv * vec2(6., 155.);
    vec2 footprint = fwidth(lanes);
    vec3 fleck = apexPaintRandom(vec3(floor(lanes), sign(pos.z)));
    vec2 offset = fract(lanes) - .5;
    offset.y += (fleck.x - .5) * .42 + offset.x * (fleck.y - .5) * .17;
    float line = 1. - smoothstep(.04, .31, abs(offset.y));
    line *= 1. - smoothstep(.24, .5, abs(offset.x));
    line *= smoothstep(.31, .79, fleck.z) * (1. - smoothstep(.5, 1.5, footprint.y));
    vec2 zone = fract(uv * vec2(3., 9.)) - .5;
    float rub = (1. - smoothstep(.12, .49, length(zone))) * patchId.x;
    paintScuff = panel * (.15 + rub * .53 + line * .31);
    vec3 transfer = mix(vec3(.028, .023, .02), vec3(.32, .29, .24), line * fleck.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, transfer, paintScuff * .76);
  }
`;

/** Explicit dynamic layer. Static pigment-only callers need no uniforms. */
export function installPaintObservation(material: MeshPhysicalMaterial) {
  installPaintFinish(material);
  if (observations.has(material)) return material;
  const observation = { value: new Vector3() },
    flow = { value: new Vector3() };
  observations.set(material, { observation, flow });
  const previous = material.onBeforeCompile,
    previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.paintObservation = observation;
    shader.uniforms.paintFlow = flow;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${FLAKE_DECLARATIONS}
        ${COAT_RELIEF}
        uniform vec3 paintObservation;
        uniform vec3 paintFlow;`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PANEL_CONDITION}`)
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>\n${WATER_COAT}`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness = min(1., mix(material.clearcoatRoughness, .068 + geometryRoughness, paintWater) + .24 * paintScuff);
          material.clearcoat *= 1. - .5 * paintScuff;
        #endif
        material.roughness = clamp(material.roughness * (1. - .14 * paintWater) + .29 * paintScuff, .053, 1.);
      `,
      );
  };
  material.customProgramCacheKey = () => `${previousKey}|snapshot-wet-component-damage-v3`;
  return material;
}

/** Paint finish table (ART_BIBLE_A §6.1, D06). `flake` scales the metallic
 * flake tilt, `peel` is the clear-coat orange-peel slope. */
export const PAINT_FINISHES = Object.freeze({
  gloss: Object.freeze({
    metalness: 0,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    flake: 0,
    peel: 0.002,
  }),
  metallic: Object.freeze({
    metalness: 0.5,
    roughness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    flake: 1,
    peel: 0.002,
  }),
  satin: Object.freeze({
    metalness: 0.1,
    roughness: 0.48,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
    flake: 0,
    peel: 0,
  }),
  matte: Object.freeze({
    metalness: 0,
    roughness: 0.62,
    clearcoat: 0,
    clearcoatRoughness: 0,
    flake: 0,
    peel: 0,
  }),
});
export type PaintFinish = keyof typeof PAINT_FINISHES;

/** Set `material`'s lobes to `finish` and record it (`userData.paintFinish`). */
export function applyPaintFinish(material: MeshPhysicalMaterial, finish: PaintFinish) {
  const f = PAINT_FINISHES[finish];
  if (!f) throw new Error('Unknown paint finish');
  material.metalness = f.metalness;
  material.roughness = f.roughness;
  material.clearcoat = f.clearcoat;
  material.clearcoatRoughness = f.clearcoatRoughness;
  material.userData.paintFinish = finish;
  return material;
}

/** Shared GLSL helpers: an integer cell hash and the object-to-view mapping of
 * a surface direction through the screen-space Jacobian of the two positions
 * (no tangents, no model matrix in the fragment stage). */
const FLAKE_DECLARATIONS = `#ifndef APEX_PAINT_FLAKE_DECLARED
#define APEX_PAINT_FLAKE_DECLARED
uvec3 apexPaintHash3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 apexPaintRandom(vec3 cell) {
  return vec3(apexPaintHash3(uvec3(ivec3(cell) + 1048576))) * (1.0 / 4294967296.0);
}
vec3 apexObjectToView(vec3 d, vec3 ox, vec3 oy, vec3 vx, vec3 vy) {
  float a11 = dot(ox, ox), a12 = dot(ox, oy), a22 = dot(oy, oy);
  float det = a11 * a22 - a12 * a12;
  vec2 r = vec2(dot(d, ox), dot(d, oy));
  vec2 ab = vec2(a22 * r.x - a12 * r.y, a11 * r.y - a12 * r.x) / max(det, 1e-30);
  return det > 1e-30 ? ab.x * vx + ab.y * vy : vec3(0.0);
}
#endif`;
/** Flake cell size (0.4 mm) and the distance by which the sparkle is gone. */
export const PAINT_FLAKE = Object.freeze({ cell: 0.0004, fadeStart: 4, fadeEnd: 10, tilt: 0.18 });
/** Face-to-flop of a metallic base coat. Aligned flakes return light towards
 * the specular direction, so a metallic panel is lightest seen face-on and
 * falls to a darker, more saturated flop colour towards grazing incidence
 * (unlike a solid colour, which keeps its lightness). `depth` is the lightness
 * lost at full flop, `chroma` the share of the flop that is the saturated
 * (self-filtered) pigment colour and `power` shapes the travel; it follows the
 * smooth base normal, so it holds at every distance where the flakes fade. */
export const PAINT_FLOP = Object.freeze({ depth: 0.42, chroma: 0.55, power: 1.6 });
const flakeGlsl = (amount: number) => `{
  // Metallic flake (D06): 0.4 mm cells in object space, a glitter LOD that never
  // makes cells smaller than ~1.5 px (two levels blended like a mip), averaged
  // tilt shrinking with the flakes per cell, gone by ${PAINT_FLAKE.fadeEnd} m.
  vec3 flakeOx = dFdx(vPaintPosition), flakeOy = dFdy(vPaintPosition);
  vec3 flakeVx = dFdx(-vViewPosition), flakeVy = dFdy(-vViewPosition);
  float flakePixel = max(length(flakeOx), length(flakeOy));
  float flakeLevel = max(0.0, log2(max(flakePixel, 1e-7) * 1.5 / ${PAINT_FLAKE.cell}));
  float flakeLod = floor(flakeLevel), flakeBlend = flakeLevel - flakeLod;
  float flakeFade = 1.0 - smoothstep(${PAINT_FLAKE.fadeStart.toFixed(1)}, ${PAINT_FLAKE.fadeEnd.toFixed(1)}, length(vViewPosition));
  vec3 flakeTilt = vec3(0.0);
  float flakeCover = 0.0;
  for (int k = 0; k < 2; k++) {
    float level = flakeLod + float(k);
    float size = ${PAINT_FLAKE.cell} * exp2(level);
    vec3 r = apexPaintRandom(floor(vPaintPosition / size) + level * 7919.0);
    vec3 s = apexPaintRandom(floor(vPaintPosition / size) + level * 7919.0 + 104729.0);
    float weight = (k == 0 ? 1.0 - flakeBlend : flakeBlend) * step(0.82, r.x) * inversesqrt(exp2(level));
    flakeTilt += weight * apexObjectToView(vec3(r.y, r.z, s.x) * 2.0 - 1.0, flakeOx, flakeOy, flakeVx, flakeVy);
    flakeCover += weight;
  }
  // Face-to-flop: lightness and chroma travel with the base normal's view angle.
  float flopTravel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${PAINT_FLOP.power.toFixed(2)});
  float flopPeak = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 1e-4));
  vec3 flopColour = mix(diffuseColor.rgb, diffuseColor.rgb * diffuseColor.rgb / flopPeak, ${PAINT_FLOP.chroma.toFixed(3)});
  diffuseColor.rgb = mix(diffuseColor.rgb, flopColour * ${(1 - PAINT_FLOP.depth).toFixed(3)}, ${Math.min(1, amount).toFixed(4)} * flopTravel);
  flakeTilt -= normal * dot(normal, flakeTilt);
  normal = normalize(normal + ${(PAINT_FLAKE.tilt * amount).toFixed(4)} * flakeFade * flakeTilt);
  metalnessFactor = min(1.0, metalnessFactor + ${(0.25 * amount).toFixed(4)} * flakeFade * flakeCover);
}`;
const peelGlsl = (slope: number) => `#ifdef USE_CLEARCOAT
{
  // Orange peel (D06): a 7 mm ripple in the coat normal only (analytic object
  // gradient of three skewed waves), faded once a wave spans under ~2 px.
  vec3 peelOx = dFdx(vPaintPosition), peelOy = dFdy(vPaintPosition);
  float peelPixel = max(length(peelOx), length(peelOy));
  float peelResolved = 1.0 - smoothstep(0.0015, 0.0035, peelPixel);
  vec3 peelP = vPaintPosition * (6.2831853 / 0.007);
  vec3 peelA = vec3(0.83, 0.31, 0.47), peelB = vec3(-0.29, 0.77, 0.57), peelC = vec3(0.41, -0.52, 0.75);
  vec3 peelG = cos(dot(peelP, peelA)) * peelA + cos(dot(peelP, peelB) + 1.7) * peelB +
    cos(dot(peelP, peelC) + 4.1) * peelC;
  vec3 peelV = apexObjectToView(peelG, peelOx, peelOy, dFdx(-vViewPosition), dFdy(-vViewPosition));
  peelV -= clearcoatNormal * dot(clearcoatNormal, peelV);
  clearcoatNormal = normalize(clearcoatNormal - ${(slope / 1.2).toFixed(6)} * peelResolved * peelV);
}
#endif`;

/**
 * Metallic flakes in the base layer and orange peel in the clear coat, chained
 * after `installPaintFinish` (whose `vPaintPosition` it reads). Constants only:
 * no uniform, texture or time source, so the paint keeps its zero-uniform
 * contract; the amounts are baked into the GLSL and the hook key.
 */
export function installPaintFlakes(material: MeshPhysicalMaterial, flake: number, peel: number) {
  if (![flake, peel].every(Number.isFinite) || flake < 0 || flake > 2 || peel < 0 || peel > 0.02)
    throw new Error('Invalid paint flake setting');
  installPaintFinish(material);
  if (flake === 0 && peel === 0) return false;
  const key = `paint-flake-${Math.round(flake * 100)}-${Math.round(peel * 10000)}-v2`;
  return chainShaderHook(material, key, (shader) => {
    injectDeclarations(shader, 'common', FLAKE_DECLARATIONS, 'fragment');
    if (flake > 0) injectAfter(shader, 'normal_fragment_maps', flakeGlsl(flake), 'fragment');
    if (peel > 0) injectAfter(shader, 'clearcoat_normal_fragment_maps', peelGlsl(peel), 'fragment');
  });
}

/** Race grime (presentation only, object space, zero uniforms): a film of
 * brake dust and rubber that rises from the floor line with a broken edge,
 * spray streaks along the flanks behind the front wheels, and a dirtier rear
 * end behind the tyres. It darkens and dulls the paint; every streak and speck
 * converges to its mean before one pixel spans it. Car frame: x across,
 * y up (paint shells span -0.35 to 0.71 m), z forward (axles at +1.82 and -1.62 m). */
export const RACE_GRIME = Object.freeze({
  /** Linear grime colour: warm brake-dust grey-brown. */
  colour: Object.freeze([0.06, 0.052, 0.045] as const),
  /** Floor-line film: full below `floor`, gone above `floor + rise`. */
  floor: -0.27,
  rise: 0.25,
  /** Darkening of the film, the wheel wake and the rear. */
  film: 0.45,
  wake: 0.38,
  rear: 0.32,
  /** Roughness added under full grime. */
  roughness: 0.16,
});
const grimeV3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`;
const GRIME_COMMON = `#ifndef APEX_RACE_GRIME_DECLARED
#define APEX_RACE_GRIME_DECLARED
float apexGrimeHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float apexGrimeNoise(vec2 p) {
  float footprint = max(length(dFdx(p)), length(dFdy(p)));
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  float n = mix(mix(apexGrimeHash(i), apexGrimeHash(i + vec2(1., 0.)), u.x),
    mix(apexGrimeHash(i + vec2(0., 1.)), apexGrimeHash(i + vec2(1., 1.)), u.x), u.y);
  return mix(.5, n, 1. - smoothstep(.35, 1.2, footprint));
}
float apexRaceGrime = 0.;
#endif`;
const GRIME_COLOUR = `{
  vec3 gp = vPaintPosition;
  float gBreak = apexGrimeNoise(gp.xz * vec2(7.0, 2.3)) * .6 + apexGrimeNoise(gp.zy * vec2(23.0, 31.0)) * .4;
  float gFilm = 1. - smoothstep(${RACE_GRIME.floor.toFixed(3)}, ${(RACE_GRIME.floor + RACE_GRIME.rise).toFixed(3)}, gp.y + (gBreak - .5) * .12);
  // Spray behind each front tyre, along the sidepod flank and floor edge.
  float gSide = smoothstep(.36, .58, abs(gp.x));
  float gWakeZ = (1. - smoothstep(1.15, 1.55, gp.z)) * smoothstep(-.9, .4, gp.z);
  float gStreak = apexGrimeNoise(vec2(gp.y * 46., gp.z * 2.6 + gp.x * 3.)) ;
  float gWake = gSide * gWakeZ * (1. - smoothstep(-.06, .22, gp.y)) * smoothstep(.42, .78, gStreak);
  // Behind the rear tyres: diffuser, crash structure, lower endplates.
  float gRear = (1. - smoothstep(-2.05, -1.72, gp.z)) * (1. - smoothstep(-.05, .35, gp.y)) * (.55 + .45 * gBreak);
  apexRaceGrime = clamp(gFilm * ${RACE_GRIME.film.toFixed(3)} + gWake * ${RACE_GRIME.wake.toFixed(3)} + gRear * ${RACE_GRIME.rear.toFixed(3)}, 0., .6);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${grimeV3(RACE_GRIME.colour)}, apexRaceGrime);
}`;
export const RACE_GRIME_HOOK = 'race-grime-v1';
/** Chain race grime onto a car paint material (after its finish and livery). */
export function installRaceGrime(material: MeshPhysicalMaterial) {
  installPaintFinish(material);
  return chainShaderHook(material, RACE_GRIME_HOOK, (shader) => {
    injectDeclarations(shader, 'common', GRIME_COMMON, 'fragment');
    injectAfter(shader, 'color_fragment', GRIME_COLOUR, 'fragment');
    injectAfter(
      shader,
      'roughnessmap_fragment',
      `roughnessFactor = min(1., roughnessFactor + ${RACE_GRIME.roughness.toFixed(3)} * apexRaceGrime / .6);`,
      'fragment',
    );
    injectAfter(
      shader,
      'lights_physical_fragment',
      `#ifdef USE_CLEARCOAT
        material.clearcoatRoughness = min(1., material.clearcoatRoughness + .12 * apexRaceGrime);
      #endif`,
      'fragment',
    );
  });
}
