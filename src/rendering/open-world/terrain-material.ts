import { PORT_JOINT_GLSL } from './port-paving.ts';
import { FIELD_LAYER_GLSL } from './farm-material.ts';
import * as T from 'three';
import { SCAN_COMMON_GLSL } from '../ground/ground-glsl.ts';
import {
  scanLayerCall,
  scanMacroCall,
  scannedGround,
  scanUniformDeclarations,
  type ScanLayer,
} from '../ground/scan-store.ts';

/** Photographed sets of the festival terrain (Medium and above): meadow
 * grass, rock (slope-aligned), forest-floor soil, sandy gravel, snow. */
export const FESTIVAL_SCAN_LAYERS: readonly ScanLayer[] = Object.freeze([
  'meadow',
  'rock',
  'forest',
  'gravel',
  'snow',
]);
const SCAN_LUMA = 'vec3(0.2126, 0.7152, 0.0722)';
/** Festival scan block: per-layer colour ratios (and a blended detail normal)
 * from the photographed sets, applied to the calibrated layer colours. */
const FESTIVAL_SCAN_GLSL = /* glsl */ `
#ifdef APEX_SCAN
  vec2 scanDx = dFdx(vOwWorld.xz), scanDy = dFdy(vOwWorld.xz);
  vec3 scanWorldN = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
  vec3 worldDx = dFdx(vOwWorld), worldDy = dFdy(vOwWorld);
  ApexScanSample sGrass = ${scanLayerCall('meadow', 'p', 'scanDx', 'scanDy', 1.5)};
  vec3 scanGrass = mix(vec3(dot(sGrass.ratio, ${SCAN_LUMA})), sGrass.ratio, 0.55);
  vec3 scanMacro = ${scanMacroCall('meadow', 'p', 0.08)};
  scanGrass *= 1.0 + 0.45 * (dot(scanMacro, ${SCAN_LUMA}) - 1.0);
  grass *= scanGrass * mix(1.0, sGrass.ao, 0.35);
  owScanN = sGrass.n;
  owScanRough = sGrass.rough;
  ApexScanSample sLayer;
  if (rock > 0.004) {
    // Fixed metre projections keep the scan anchored across a curved face.
    vec3 w = max(vec3(0.0), pow(abs(scanWorldN), vec3(4.0)) - 0.018);
    w /= max(0.0001,w.x+w.y+w.z);
    vec3 rockRatio = vec3(0.0), slopes = vec3(0.0);
    if (w.y > 0.) {
      sLayer = ${scanLayerCall('rock','p','scanDx','scanDy',1.5,false)};
      rockRatio += w.y*sLayer.ratio;
      slopes += w.y*vec3(sLayer.n.x,0.,-sLayer.n.y)/max(0.35,sLayer.n.z);
    }
    if (w.x > 0.) {
      float axis = sign(scanWorldN.x);
      vec2 plane = vec2(axis*vOwWorld.z,vOwWorld.y);
      vec2 dx = vec2(axis*worldDx.z,worldDx.y), dy = vec2(axis*worldDy.z,worldDy.y);
      sLayer = ${scanLayerCall('rock','plane','dx','dy',1.5,false)};
      rockRatio += w.x*sLayer.ratio;
      slopes += w.x*vec3(0.,-sLayer.n.y,axis*sLayer.n.x)/max(0.35,sLayer.n.z);
    }
    if (w.z > 0.) {
      float axis = -sign(scanWorldN.z);
      vec2 plane = vec2(axis*vOwWorld.x,vOwWorld.y);
      vec2 dx = vec2(axis*worldDx.x,worldDx.y), dy = vec2(axis*worldDy.x,worldDy.y);
      sLayer = ${scanLayerCall('rock','plane','dx','dy',1.5,false)};
      rockRatio += w.z*sLayer.ratio;
      slopes += w.z*vec3(axis*sLayer.n.x,-sLayer.n.y,0.)/max(0.35,sLayer.n.z);
    }
    rockC *= rockRatio;
    owRockSlope = slopes * rock * (1.0-snow);
    owScanN = apexScanMixNormal(owScanN,vec3(0.,0.,1.),rock);
  }
  if (soil > 0.004) {
    sLayer = ${scanLayerCall('forest', 'p', 'scanDx', 'scanDy', 1.5, false)};
    soilC *= sLayer.ratio;
    owScanN = apexScanMixNormal(owScanN, sLayer.n, soil * (1.0 - rock));
  }
  if (sand > 0.004) {
    sLayer = ${scanLayerCall('gravel', 'p', 'scanDx', 'scanDy', 1.5, false)};
    sandC *= mix(vec3(dot(sLayer.ratio, ${SCAN_LUMA})), sLayer.ratio, 0.5);
    owScanN = apexScanMixNormal(owScanN, sLayer.n, sand * (1.0 - rock));
  }
  if (snow > 0.004) {
    sLayer = ${scanLayerCall('snow', 'p', 'scanDx', 'scanDy', 1.5, false)};
    snowC *= sLayer.ratio;
    owScanN = apexScanMixNormal(owScanN, sLayer.n, snow);
  }
#endif
`;
/** Shared GLSL value noise for the festival materials (world-space, no
 * textures, filtered by distance so it never aliases). */
export const OW_NOISE_GLSL = /* glsl */ `
float owHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float owNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(owHash(i), owHash(i + vec2(1.0, 0.0)), u.x),
             mix(owHash(i + vec2(0.0, 1.0)), owHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float owFbm(vec2 p, float detail) {
  float s = owNoise(p) * 0.5;
  s += owNoise(p * 2.07 + 17.1) * 0.25 * detail;
  s += owNoise(p * 4.13 - 9.7) * 0.125 * detail;
  return s / (0.5 + 0.375 * detail);
}
`;

export interface TerrainUniforms {
  owWet: { value: number };
  owSnowTint: { value: number };
  /** 1 on High and ULTRA: view-dependent grass scattering (see below). */
  owGrassDetail: { value: number };
  /** Still-water datum for the beach swash zone; far below the world (off)
   * until the festival renderer sets the region's sea level. */
  owSeaLevel: { value: number };
  owCultivated: { value: number };
}
/** View-dependent sward response (High and ULTRA). A meadow is not a
 * Lambertian plane: looking toward a low sun, light forward-scatters through
 * thin backlit blades (a warm yellow-green glow along the sun's path); with
 * the sun behind the viewer, blades hide their own shadows and the turf
 * brightens around the antisolar point (the opposition hot spot). Both are
 * lobes on the existing sun irradiance (shadowed), weighted by grass cover. */
export const TERRAIN_GRASS_SCATTER = Object.freeze({
  /** Forward lobe exponent and gain over the Lambert response. */
  forwardPower: 5,
  forward: 0.11,
  /** Transmitted tint relative to the grass albedo (chlorophyll window). */
  transmit: Object.freeze([1.25, 1.55, 0.55] as const),
  /** Opposition lobe exponent and relative gain. */
  hotSpotPower: 10,
  hotSpot: 0.32,
});
/**
 * Festival terrain: one physically based material blending five layers per
 * pixel — meadow grass (with forest-floor and dry variants), rock, soil
 * (ploughed fields, verges, worn town ground), sand and snow — from the
 * tile's per-vertex layer weights (slope, height and biome), broken up by
 * world-space noise so the transitions read as ground, not as gradients.
 * Albedos are linear reflectances of real materials (grass ~0.1, rock ~0.2,
 * sand ~0.45, snow ~0.85); roughness and a noise-derived detail normal
 * follow each layer; standing water darkens and smooths the porous layers.
 */
export function terrainMaterial(): T.MeshStandardMaterial & { userData: { ow: TerrainUniforms } } {
  const material = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0,
  }) as T.MeshStandardMaterial & {
    userData: { ow: TerrainUniforms };
  };
  material.name = 'Festival terrain (layered PBR)';
  material.polygonOffset = true;
  material.polygonOffsetFactor = 1;
  material.polygonOffsetUnits = 2;
  const uniforms: TerrainUniforms = {
    owWet: { value: 0 },
    owSnowTint: { value: 1 },
    owGrassDetail: { value: 0 },
    owSeaLevel: { value: -1e4 },
    owCultivated: { value: 0 },
  };
  const G = TERRAIN_GRASS_SCATTER,
    g4 = (v: number) => v.toFixed(4);
  material.userData.ow = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, scannedGround.uniformsFor(FESTIVAL_SCAN_LAYERS));
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 splat;
attribute vec4 shade;
#ifdef USE_MORPHTARGETS
attribute vec4 parentSplat;
attribute vec4 parentShade;
#endif
varying vec4 vSplat;
varying vec4 vShade;
varying vec3 vOwWorld;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vSplat = splat;
vShade = shade;
#ifdef USE_MORPHTARGETS
vSplat = mix(splat, parentSplat, morphTargetInfluences[0]);
vShade = mix(shade, parentShade, morphTargetInfluences[0]);
#endif`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vOwWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float owWet;
uniform float owSnowTint;
uniform float owGrassDetail;
uniform float owSeaLevel;
float owGrass = 0.0;
varying vec4 vSplat;
varying vec4 vShade;
varying vec3 vOwWorld;
${OW_NOISE_GLSL}
${PORT_JOINT_GLSL}
${FIELD_LAYER_GLSL}
float owRoughness;
float owBedRelief;
vec2 owBump;
#ifdef APEX_SCAN
${scanUniformDeclarations(FESTIVAL_SCAN_LAYERS)}
vec3 owScanN = vec3(0.0, 0.0, 1.0);
vec3 owRockSlope = vec3(0.0);
float owScanRough = 1.0;
#endif
${SCAN_COMMON_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float dist = length(vViewPosition);
  float near = 1.0 - smoothstep(60.0, 420.0, dist);
  float mid = 1.0 - smoothstep(400.0, 2600.0, dist);
  vec2 p = vOwWorld.xz;
  float macro = owFbm(p * 0.0021, 1.0);
  float meso = owFbm(p * 0.019, mid);
  float micro = owFbm(p * 0.21, near);
  // Layer weights broken up by noise (height-blend style transitions).
  float rock = clamp(vSplat.x * (0.75 + 0.6 * meso) - 0.08 + 0.25 * (micro - 0.5) * vSplat.x, 0.0, 1.0);
  float soil = clamp(vSplat.y * (0.7 + 0.6 * meso), 0.0, 1.0);
  float sand = clamp(vSplat.z * (0.85 + 0.3 * micro), 0.0, 1.0);
  float snow = clamp(vSplat.w * (0.8 + 0.5 * meso) - 0.05, 0.0, 1.0);
  float town = abs(vShade.w);
  float forest = vShade.y;
  // Grass: lush to dry by macro noise, darker forest floor under woods.
  vec3 lush = vec3(0.055, 0.111, 0.039), dry = vec3(0.141, 0.159, 0.057);
  vec3 grass = mix(lush, dry, smoothstep(0.35, 0.75, macro));
  float upland = smoothstep(140.,515.,vOwWorld.y);
  grass *= (.674 + .574 * meso) * mix(vec3(1.),vec3(.82,.88,.95),upland);
  grass *= 1.+.086*(micro-.5);
  grass = mix(grass, vec3(0.055, 0.07, 0.03) * (0.8 + 0.4 * micro), smoothstep(0.3, 0.8, forest) * 0.85);
  if (owGrassDetail > 0.5) {
    // Sward mosaic (High and ULTRA): species and moisture patches tens of
    // metres across shift the hue between yellow- and blue-green, seeding
    // patches turn to straw, and tussock-scale mottling carries the turf's
    // texture into the middle distance where the scanned detail has
    // filtered to its mean. A meadow then reads as vegetation, not a lawn.
    float swardMix = smoothstep(0.3, 0.7, owFbm(p * 0.035 + vec2(11.3, 4.1), mid));
    float swardStraw = smoothstep(0.6, 0.78, owFbm(p * 0.012 + vec2(-7.7, 2.9), 1.0));
    float swardTuft = owNoise(p * 0.45 + vec2(3.7, -1.3)) - 0.5;
    float swardOpen = (1.0 - forest) * (1.0 - town);
    grass *= mix(vec3(1.0), mix(vec3(0.9, 0.96, 1.07), vec3(1.1, 1.03, 0.84), swardMix), swardOpen);
    grass = mix(grass, vec3(0.2, 0.175, 0.085), swardStraw * 0.34 * swardOpen);
    grass *= 1.0 + swardTuft * 0.16 * (1.0 - smoothstep(150.0, 420.0, dist)) * swardOpen;
  }
  // Short airfield and park turf, worn paving in towns.
  grass = mix(grass, mix(vec3(0.17, 0.165, 0.15), vec3(0.11, 0.15, 0.06), smoothstep(0.4, 0.7, meso)), town * 0.8);
  // Tilted bedding continues through adjoining cuts and over tile boundaries.
  // Use absolute world coordinates, so changing the camera or a surface
  // normal cannot rotate the rock texture across a crest.
  float bedCoord = vOwWorld.y * 0.26 + dot(p, vec2(0.032, -0.019)) + 1.7 * macro + 0.24 * meso;
  float bedFilter = 1.0 - smoothstep(0.08, 0.48, fwidth(bedCoord));
  float bedDistance = abs(fract(bedCoord) - 0.5);
  float lamina = (1.0 - smoothstep(0.017, 0.092, bedDistance)) * bedFilter;
  float face = 0.5 + 0.5 * cos(6.283185 * (bedCoord + 0.16));
  face = mix(0.5, face, bedFilter);
  float fractureCoord = dot(p, vec2(0.081, 0.119)) - vOwWorld.y * 0.052 + 1.4 * meso;
  float fracture = (1.0 - smoothstep(0.012, 0.065, abs(fract(fractureCoord) - 0.5)))
    * (1.0 - smoothstep(0.055, 0.35, fwidth(fractureCoord)));
  vec3 shale = mix(vec3(0.118,0.137,0.151), vec3(0.232,0.242,0.234), macro);
  vec3 sandstone = mix(vec3(0.202,0.164,0.127), vec3(0.335,0.29,0.212), meso);
  vec3 rockC = mix(shale, sandstone, smoothstep(0.32,0.76,macro + 0.13 * (face-0.5)));
  rockC *= (0.88 + 0.24 * face) * (0.92 + 0.16 * micro) * (1.0 - 0.26 * fracture);
  rockC = mix(rockC, vec3(0.33,0.317,0.27), lamina * 0.56);
  owBedRelief = rock * (0.052 * face + 0.028 * lamina - 0.035 * fracture) * (1.0 - snow);
  // Farm presence is interpolated tile data, not a row coordinate. Repeating
  // that scalar with fract() would turn each terrain triangle into hard
  // green/gold contour bands. Crop variation stays continuous in world space.
  float field = vShade.z;
  vec3 crop = mix(vec3(0.13, 0.16, 0.052), vec3(0.20, 0.19, 0.075),
    smoothstep(0.25, 0.8, macro * 0.7 + meso * 0.3));
  vec3 earth = mix(vec3(0.16, 0.115, 0.075), vec3(0.24, 0.19, 0.13), micro);
  vec3 soilC = mix(earth, crop, smoothstep(0.06, 0.42, field) * 0.75);
  vec3 sandC = mix(vec3(0.42, 0.37, 0.27), vec3(0.6, 0.54, 0.41), meso) * (0.9 + 0.2 * micro);
  vec3 snowC = vec3(0.82, 0.84, 0.88) * (0.94 + 0.06 * micro) * owSnowTint;
  ${FESTIVAL_SCAN_GLSL}
  // Road verges: compacted, dusty.
  float verge = smoothstep(.38, .88, vShade.x+.29*(micro-.5)+.17*(meso-.5)) * (1.-snow);
  vec3 col = grass;
  col = mix(col, soilC, soil);
  vec4 cropBed = owFieldLayer(p, dFdx(p), dFdy(p), meso, micro);
  col = mix(col, cropBed.rgb, cropBed.a);
  col = mix(col, sandC, sand);
  col = mix(col, rockC, rock);
  // Keep the weathered shoulder and the cut bank close in albedo
  // where their different tessellations meet on a banking transition.
  vec3 dust = vec3(.152,.139,.118)*(.73+.54*micro);
  dust *= 1.+.2*(owNoise(p*9.72)-.5)*(1.-smoothstep(.02,.13,max(fwidth(p.x),fwidth(p.y))));
  col = mix(col, dust, verge * .74);
  col = mix(col, snowC, snow);
  owGrass = (1.0 - soil) * (1.0 - sand) * (1.0 - rock) * (1.0 - snow) * (1.0 - verge * 0.6) * (1.0 - town * 0.5);
  owRoughness = mix(0.93, 0.78, rock);
  owRoughness = mix(owRoughness, 0.96, soil * 0.6);
  owRoughness = mix(owRoughness, 0.88, sand);
  owRoughness = mix(owRoughness, 0.42, snow);
#ifdef APEX_SCAN
  owRoughness = clamp(owRoughness * mix(owScanRough, 1.0, max(rock, snow)), 0.05, 1.0);
#endif
  // Standing water: porous layers darken and smooth (not snow or rock faces).
  float wet = owWet * (1.0 - snow) * (1.0 - 0.6 * rock);
  col *= 1.0 - 0.38 * wet;
  owRoughness = mix(owRoughness, 0.32, wet * 0.75);
  // Beach swash zone: sand and shingle stay saturated a little above the
  // still-water line (darker and glossy, mirroring the sky at grazing), with
  // a ragged drying edge and a faint strand line of wrack along its top.
  float owAbove = vOwWorld.y - owSeaLevel;
  if (owAbove < 2.0) {
    float owEdge = 0.55 + 0.4 * meso + 0.14 * (micro - 0.5);
    float owShore = clamp(sand + 0.6 * soil + 0.4 * rock, 0.0, 1.0) * (1.0 - snow) * (1.0 - town);
    float owDamp = (1.0 - smoothstep(owEdge * 0.3, owEdge, owAbove)) * owShore;
    // The last swash leaves a glassy film right at the water's edge.
    float owFilm = (1.0 - smoothstep(0.02, 0.12, owAbove)) * owShore;
    float owStrand = (1.0 - smoothstep(0.0, 0.07, abs(owAbove - owEdge - 0.12)))
      * smoothstep(0.45, 0.7, micro) * owShore * near;
    col *= (1.0 - 0.56 * owDamp) * (1.0 - 0.24 * owStrand);
    owRoughness = mix(owRoughness, 0.17, owDamp * 0.9);
    owRoughness = mix(owRoughness, 0.07, owFilm);
  }
  diffuseColor.rgb = col;
  // Detail normal: gradient of the micro and meso relief (fades with distance).
  float e = 0.35;
  float h0 = owFbm(p * 0.21, near) * near * (0.35 + 0.65 * rock + 0.3 * soil) + meso * 0.6 * mid;
  float hx = owFbm((p + vec2(e, 0.0)) * 0.21, near) * near * (0.35 + 0.65 * rock + 0.3 * soil) + owFbm((p + vec2(e, 0.0)) * 0.019, mid) * 0.6 * mid;
  float hz = owFbm((p + vec2(0.0, e)) * 0.21, near) * near * (0.35 + 0.65 * rock + 0.3 * soil) + owFbm((p + vec2(0.0, e)) * 0.019, mid) * 0.6 * mid;
  owBump = vec2(hx - h0, hz - h0) / e * (0.55 * (1.0 - snow * 0.7));
  // Port Ilse uses the paved contact material. Its town mask previously
  // coloured turf brown and let beach sand show between footways and doors.
  float urban = smoothstep(0.50,0.64,vShade.w) * smoothstep(-0.5,0.2,owAbove) * (1.0-snow);
  vec2 footprint = max(fwidth(p),vec2(0.0001));
  // The town field runs over a steep harbour bank. Streets use plan coordinates,
  // but the exposed face has horizontal masonry courses measured from sea level.
  vec3 quayNormal = cross(dFdx(vOwWorld), dFdy(vOwWorld));
  float quayIncline = 1.0 - abs(quayNormal.y) * inversesqrt(max(dot(quayNormal, quayNormal), 1.0e-16));
  float quay = smoothstep(0.035,0.20,quayIncline) * smoothstep(0.42,0.62,vShade.w)
    * (1.0-smoothstep(5.0,7.5,owAbove)) * (1.0-snow);
  vec2 wallMetres = vec2(p.x*0.989 + p.y*0.148, owAbove);
  vec2 wallFootprint = max(fwidth(wallMetres), vec2(0.0001));
  urban *= 1.0-quay;
  if(urban>0.001) {
    // A stretcher course of granite setts meets buff limestone flags in
    // the squares. Break the bond on irregular rows and at inlaid borders.
    bool apron = verge > .16;
    float rowHeight = apron ? .23 : .72;
    float row = floor(p.y/rowHeight);
    float width = apron ? .46 : mix(.93,1.43,owHash(vec2(row,15.)));
    vec2 size = vec2(width,rowHeight);
    vec2 grid = p/size;
    grid.x += .5*mod(row,2.) + (apron ? 0. : .23*owHash(vec2(row,25.)));
    vec2 cell = floor(grid), f = fract(grid);
    vec2 pixel = footprint/size;
    float joint = apron ? .004 : .0055;
    float joints = max(portBand(grid.x,joint/width,pixel.x),portBand(grid.y,joint/rowHeight,pixel.y));
    float res = max(pixel.x,pixel.y);
    float resolve = 1.-smoothstep(.11,.69,res);
    float value = (owHash(cell + vec2(72,114))-.5)*resolve;
    float px = max(footprint.x,footprint.y);
    float grain = (owNoise(p*45.)-.5)*(1.-smoothstep(.003,.025,px));
    float weather = owNoise(p*1.27+17.)-.5;
    float border = portBand((p.y+.19)/8.64,.019,footprint.y/8.64);
    vec3 mean = mix(vec3(.226,.203,.168),vec3(.285,.278,.252),.28+.58*meso);
    mean = mix(mean,vec3(.173,.176,.166),apron ? .62 : .38*border);
    vec3 stone = mean*(1.+.22*value+grain*.16+weather*.095);
    vec3 paved = mix(stone,mean*.45,joints)*(.91+.16*micro);
#ifdef APEX_SCAN
    // Use the photographed aggregate at a smaller scale than the beach.
    // Only its fine pores survive the cutting and honing of the stone.
    if (px < .25) {
      sLayer = ${scanLayerCall('gravel','p*2.6','scanDx*2.6','scanDy*2.6',1.5,false)};
      float pore = .34*(1.-smoothstep(.06,.25,px));
      paved *= 1.+pore*(clamp(dot(sLayer.ratio, ${SCAN_LUMA}),.47,1.56)-1.);
      owScanN = normalize(mix(owScanN,mix(vec3(0,0,1),sLayer.n,pore),urban));
    } else owScanN = normalize(mix(owScanN,vec3(0,0,1),urban));
    owRockSlope *= 1.-urban;
#endif
    float moisture = min(1.,wet*(1.12-.2*weather+.36*joints));
    diffuseColor.rgb=mix(diffuseColor.rgb,paved*(1.-moisture*.31),urban);
    owRoughness=mix(owRoughness,mix(.84+.065*weather+.048*value,.32+.16*joints,moisture),urban);
    // The shallow rounded joints catch side light. Their slope vanishes
    // before the sett does, keeping long street views stable in motion.
    vec2 edge = min(f,1.-f)*size;
    vec2 bevel = (1.-smoothstep(vec2(joint),vec2(joint+.012),edge))*sign(.5-f);
    owBump=mix(owBump,bevel*.21*(1.-smoothstep(.006,.033,px)),urban);
    owGrass*=1.-urban;
  }
  if (quay>0.001) {
    // Course endpoints vary independently along each row. Filter in metres
    // before fading to the blockwork mean when the camera can no longer resolve it.
    float courseHeight = 0.42;
    float v = (wallMetres.y + 0.019*(owNoise(vec2(wallMetres.x*0.34,1.7))-0.5))/courseHeight;
    float row = floor(v);
    float width = mix(0.79,1.24,owHash(vec2(row,16.4)));
    float u = wallMetres.x/width + owHash(vec2(row,81.2));
    vec2 face = 1. - vec2(portBand(u,.007/width,wallFootprint.x/width),
      portBand(v,.007/courseHeight,wallFootprint.y/courseHeight));
    float resolve = 1.0-smoothstep(0.12,0.65,max(wallFootprint.x/width,wallFootprint.y/courseHeight));
    float block = owHash(vec2(floor(u),row));
    float tooth = (owNoise(wallMetres*21.0)-0.5)*(1.0-smoothstep(0.012,0.06,max(wallFootprint.x,wallFootprint.y)));
    vec3 stone = mix(vec3(0.133,0.150,0.149),vec3(0.255,0.239,0.203),0.32+0.40*meso);
    float dressed = face.x*face.y;
    vec3 surface = mix(vec3(0.111,0.117,0.107),stone*(0.81+0.38*block+0.12*tooth),dressed);
    surface = mix(stone,surface,resolve);
    float tideHeight = 0.72+0.21*owNoise(vec2(wallMetres.x*0.43,2.1));
    float tide = 1.0-smoothstep(tideHeight-0.26,tideHeight+0.24,owAbove);
    float damp = max(tide,owWet*0.77);
    surface *= mix(vec3(1.0),vec3(0.48,0.57,0.47),tide)*(1.0-0.14*owWet);
    diffuseColor.rgb = mix(diffuseColor.rgb,surface,quay);
    owRoughness = mix(owRoughness,mix(0.88,0.39,damp),quay);
    owBedRelief = mix(owBedRelief,(0.021*dressed+0.003*tooth)*resolve,quay);
    owBump *= 1.0-quay;
    owGrass *= 1.0-quay;
#ifdef APEX_SCAN
    owScanN = normalize(mix(owScanN,vec3(0,0,1),quay));
    owRockSlope *= 1.0-quay;
#endif
  }
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = owRoughness;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (owGrassDetail > 0.5 && owGrass > 0.001) {
  // directLight still holds the (only) sun after the light loop, shadowed.
  vec3 owL = directionalLights[0].direction;
  float owSunN = clamp(dot(geometryNormal, owL), 0.0, 1.0);
  float owGraze = 1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
  vec3 owLambert = directLight.color * material.diffuseColor * RECIPROCAL_PI;
  float owForward = pow(clamp(dot(-geometryViewDir, owL), 0.0, 1.0), ${g4(G.forwardPower)});
  float owHot = pow(clamp(dot(geometryViewDir, owL), 0.0, 1.0), ${g4(G.hotSpotPower)});
  reflectedLight.directDiffuse += owLambert * owGrass * (
    vec3(${G.transmit.map(g4).join(', ')}) * owForward * owGraze * smoothstep(0.0, 0.2, owSunN) * ${g4(G.forward / 0.3183)}
    + owHot * owSunN * ${g4(G.hotSpot)});
}
#endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
// Surface gradient of the bedding displacement, also defined on vertical faces.
vec3 owDx = dFdx(-vViewPosition), owDy = dFdy(-vViewPosition);
vec3 owAcross = cross(owDy, normal), owAlong = cross(normal, owDx);
float owDet = dot(owDx, owAcross);
vec3 owReliefGradient = sign(owDet) * (dFdx(owBedRelief) * owAcross + dFdy(owBedRelief) * owAlong);
normal = normalize(max(abs(owDet), 1e-6) * normal - owReliefGradient);
normal = normalize(normal + (viewMatrix * vec4(-owBump.x, 0.0, -owBump.y, 0.0)).xyz);
#ifdef APEX_SCAN
normal = apexScanPerturb(normal, owScanN, 1.1);
vec3 owRockView = mat3(viewMatrix) * owRockSlope;
normal = normalize(normal + 1.1 * (owRockView-normal*dot(normal,owRockView)));
#endif`,
      );
  };
  material.customProgramCacheKey = () => 'festival-terrain-v12-honed-stone';
  scannedGround.register(material, FESTIVAL_SCAN_LAYERS);
  return material;
}
