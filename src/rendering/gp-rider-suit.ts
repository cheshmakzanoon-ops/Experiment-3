import * as T from 'three';
import { sampleProfile } from './profile-sampling.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** Original fitted torso, in metres from the unchanged pelvis joint.
 * [height, centre Z, half width, front depth, rear depth]. REF018/065/071
 * show a continuous seat, waist and shoulder saddle, not separate capsules.
 * The low pelvis retains enough volume to cover the moving trouser roots. */
export const GP_TORSO_PROFILE = [
  [-0.085, -0.005, 0.035, 0.03, 0.028],
  [-0.045, -0.008, 0.128, 0.087, 0.088],
  [0.005, -0.005, 0.178, 0.105, 0.107],
  [0.05, 0, 0.179, 0.112, 0.114],
  [0.125, 0.006, 0.151, 0.105, 0.108],
  [0.2, 0.012, 0.158, 0.113, 0.108],
  [0.3, 0.018, 0.186, 0.133, 0.115],
  [0.395, 0.018, 0.207, 0.129, 0.111],
  [0.44, 0.02, 0.204, 0.117, 0.103],
  [0.48, 0.022, 0.172, 0.094, 0.09],
  [0.515, 0.026, 0.108, 0.06, 0.062],
  [0.55, 0.03, 0.071, 0.05, 0.051],
] as const;

const TORSO_HEIGHTS = GP_TORSO_PROFILE.map(([y]) => y);
const TORSO_AXES = [1, 2, 3, 4].map((axis) => GP_TORSO_PROFILE.map((row) => row[axis]));
/** The aero housing grows out of the same skin with a broad, tangent base.
 * It stays between the shoulder blades and blends into the lumbar panel;
 * there is no second shiny shell, intersection seam or duplicate torso map. */
const HOUSING = [
  [0.14, 0, 0.06],
  [0.175, 0.003, 0.074],
  [0.24, 0.02, 0.096],
  [0.35, 0.047, 0.125],
  [0.415, 0.061, 0.122],
  [0.471, 0.045, 0.106],
  [0.515, 0.007, 0.08],
  [0.54, 0, 0.055],
] as const;
const HOUSING_HEIGHTS = HOUSING.map(([y]) => y);
const HOUSING_RISE = HOUSING.map(([, rise]) => rise);
const HOUSING_WIDTH = HOUSING.map(([, , width]) => width);

/** Eight leather pleats above the seat. The print and the light-catching
 * relief share the same coordinates on the 1024 × 512 torso wrap. */
export const GP_LUMBAR_PLEATS = {
  count: 8,
  first: 374,
  pitch: 7,
  width: 82,
  flare: 37,
  curve: 0.00075,
} as const;

/** Continuous torso with a shaped pelvis, shoulder slope and integrated aero
 * housing. A fixed sample budget replaces both old torso and hump meshes;
 * changing the profile's station count cannot silently inflate render cost. */
export function gpTorsoGeometry(detail: 'high' | 'mid' | 'far', protector = 1) {
  const sides = detail === 'high' ? 28 : detail === 'mid' ? 16 : 10,
    rows = detail === 'high' ? 30 : detail === 'mid' ? 15 : 8,
    first = GP_TORSO_PROFILE[0][0],
    last = GP_TORSO_PROFILE[GP_TORSO_PROFILE.length - 1][0],
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const y = T.MathUtils.lerp(first, last, row / rows),
      [centre, width, front, back] = TORSO_AXES.map((axis) =>
        sampleProfile(TORSO_HEIGHTS, axis, y),
      ),
      rise = protector * sampleProfile(HOUSING_HEIGHTS, HOUSING_RISE, y),
      housingWidth = sampleProfile(HOUSING_HEIGHTS, HOUSING_WIDTH, y),
      // The padded seat wraps two loaded hips. Its shallow centre valley
      // ends below the lumbar pleats and blends into the trouser roots.
      seatBand = Math.max(0, 1 - ((y - 0.031) / 0.104) ** 2) ** 2;
    for (let column = 0; column <= sides; column++) {
      // Place samples across the crown of the pad. A uniform ellipse with
      // the old superellipse exponent gave the rear housing a roof ridge.
      const theta = (column / sides) * Math.PI * 2,
        angle = theta - (detail === 'high' ? .064 : .026) * Math.sin(4 * theta),
        c = Math.cos(angle),
        s = Math.sin(angle),
        shape = (value: number) => Math.sign(value) * Math.abs(value) ** 0.8,
        x = Math.sign(c) * Math.abs(c) ** .9 * width,
        shoulderBlend = 1 - T.MathUtils.smoothstep(Math.abs(x), .012, housingWidth),
        scapula = Math.exp(-(((Math.abs(x) - .132) / .046) ** 2 + ((y - .393) / .084) ** 2)),
        housing = s < 0 ? rise * shoulderBlend + .006 * scapula * s ** 2 : 0,
        hip = Math.exp(-(((Math.abs(x) - 0.064) / 0.042) ** 2)),
        centreSeam = Math.exp(-((x / 0.031) ** 2)),
        seat = seatBand * Math.max(0, -s) ** 2 * (0.008 * hip - 0.009 * centreSeam);
      positions.push(x, y, centre + shape(s) * (s > 0 ? front : back) - housing - seat);
      uv.push(column / sides, row / rows);
      if (row < rows && column < sides) {
        const a = row * (sides + 1) + column,
          b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    // Cut the print by distance along the shaped back. Lock the side and
    // spine seams so each station keeps its width even in a tight tuck.
    const start = row * (sides + 1) + sides / 2;
    let arc = 0;
    for (let i = start + 1; i <= start + sides / 2; i++) {
      const k = i * 3;
      arc += Math.hypot(positions[k] - positions[k-3], positions[k+2] - positions[k-1]);
      uv[i * 2] = arc;
    }
    for (let i = start + 1; i <= start + sides / 2; i++) {
      uv[i * 2] = .5 + .5 * uv[i * 2] / arc;
    }
  }
  // Caps sit inside the seat and collar. Their separate planar UVs keep
  // leather derivatives valid and close the old hollow underside completely.
  for (const row of [0, rows]) {
    const y = T.MathUtils.lerp(first, last, row / rows),
      centre = sampleProfile(TORSO_HEIGHTS, TORSO_AXES[0], y),
      cap = positions.length / 3,
      ring = row * (sides + 1),
      v = row === 0 ? 0.015 : 0.985;
    positions.push(0, y, centre);
    uv.push(0.5, v);
    for (let column = 0; column <= sides; column++) {
      const i = (ring + column) * 3,
        x = positions[i],
        z = positions[i + 2];
      positions.push(x, y, z);
      uv.push(0.5 + x * 0.15, v + (z - centre) * 0.1);
    }
    for (let column = 0; column < sides; column++) {
      const a = cap + column + 1;
      if (row === 0) indices.push(cap, a, a + 1);
      else indices.push(cap, a + 1, a);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.name = 'GP continuous seat, torso and aero housing';
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  smoothGpSuitSeams(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export type GpSuitRegion = 'torso' | 'upper-arm' | 'forearm' | 'thigh' | 'shin';
/** Metres. Cut and pressure folds alter the existing skin only; the IK
 * joints, grips, pegs, recovery poses and collision bodies are unchanged. */
export const GP_SUIT_MAX_FOLD = 0.0032;
const PRESSURE: Record<GpSuitRegion, readonly [number, number, number, number]> = {
  torso: [0.31, 0.17, 4.3, 0.0032],
  'upper-arm': [0.71, 0.15, 3.7, 0.0018],
  forearm: [0.75, 0.14, 4.1, 0.0012],
  thigh: [0.73, 0.19, 4.4, 0.0021],
  shin: [0.56, 0.2, 3.6, 0.0008],
};

/** Average coincident skin normals without welding UVs or closing a designed
 * garment boundary. Loft UV seams used to leave a long crease on each limb. */
export function smoothGpSuitSeams(geometry: T.BufferGeometry) {
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal');
  if (!position || !normal) throw new Error('GP suit requires positions and normals');
  const coincident = new Map<string, number[]>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map((n) => Math.round(n * 1e6))
      .join('/');
    const group = coincident.get(key);
    if (group) group.push(i);
    else coincident.set(key, [i]);
  }
  const sum = new T.Vector3();
  for (const indices of coincident.values()) {
    if (indices.length < 2) continue;
    sum.set(0, 0, 0);
    for (const i of indices) sum.add(new T.Vector3().fromBufferAttribute(normal, i));
    sum.normalize();
    for (const i of indices) normal.setXYZ(i, sum.x, sum.y, sum.z);
  }
  normal.needsUpdate = true;
  return geometry;
}

/** Precomputed shape deltas leave the sewn openings, protected joint ring and
 * cuffs in place. Three applies them before skinning in colour and shadow
 * passes; the CPU only supplies two bounded weights. */
export function gpCompressionMorphs(geometry: T.BufferGeometry, deltas: readonly number[][], names: readonly string[]) {
  const positions = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal');
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [];
  geometry.morphAttributes.normal = [];
  for (const [index, values] of deltas.entries()) {
    const delta = new T.Float32BufferAttribute(values, 3),
      target = new T.BufferGeometry(),
      targetPositions = new Float32Array(positions.array.length);
    delta.name = names[index];
    for (let i = 0; i < targetPositions.length; i++)
      targetPositions[i] = positions.array[i] + delta.array[i];
    target.setAttribute('position', new T.BufferAttribute(targetPositions, 3));
    target.setIndex(geometry.index);
    target.computeVertexNormals();
    smoothGpSuitSeams(target);
    const targetNormals = target.getAttribute('normal'),
      normalDelta = new Float32Array(normals.array.length);
    for (let i = 0; i < normalDelta.length; i++)
      normalDelta[i] = targetNormals.array[i] - normals.array[i];
    geometry.morphAttributes.position.push(delta);
    geometry.morphAttributes.normal.push(new T.BufferAttribute(normalDelta, 3));
    target.dispose();
  }
}

/** The leathers gather above the seat as the rider folds over the tank.
 * Two load channels let the outside seam pull straight in a corner. Model
 * the larger tension lines in the silhouette and leave the stitched ribs
 * to the material. The rigid airbag, seat and shoulder openings stay fixed. */
export function gpWaistMorphs(geometry: T.BufferGeometry) {
  const positions = geometry.getAttribute('position');
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const flank = T.MathUtils.smoothstep(Math.abs(x), .038, .124);
    const band = T.MathUtils.smoothstep(y, .063, .124) *
      (1 - T.MathUtils.smoothstep(y, .235, .331));
    const along = y + .29 * z + .065 * Math.abs(x);
    const relief = (.0033 * Math.sin(70 * along) + .0016 * Math.sin(107 * along + .4)) *
      flank * band;
    const dx = Math.sign(x) * relief;
    const dz = z * 5 * relief;
    left.push(x > 0 ? dx : 0, 0, x > 0 ? dz : 0);
    right.push(x < 0 ? dx : 0, 0, x < 0 ? dz : 0);
  }
  gpCompressionMorphs(geometry, [left, right], ['left waist compression', 'right waist compression']);
}

/** Stationary, sparsely spaced compression folds. No per-frame deformation,
 * random state, extra attributes, triangles, textures or material slots. */
export function shapeGpSuitGeometry(geometry: T.BufferGeometry, region: GpSuitRegion) {
  const position = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv');
  if (!position || !uv || position.count !== uv.count)
    throw new Error('GP suit requires complete positions and UVs');
  const [centre, width, frequency, amplitude] = PRESSURE[region];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i),
      t = uv.getY(i),
      angle = uv.getX(i) * Math.PI * 2;
    if (![x, y, z, t, angle].every(Number.isFinite))
      throw new Error('Non-finite GP suit coordinate');
    const radius = Math.hypot(x, z);
    if (radius < 0.008) continue;
    // Zero at garment ends: the existing elbow/hip/neck joins retain their
    // position. Pressure follows a curved line across the skin, not a ring.
    const edge = T.MathUtils.smoothstep(t, 0.08, 0.2) * (1 - T.MathUtils.smoothstep(t, 0.84, 0.96)),
      envelope = Math.exp(-(((t - centre) / width) ** 2)) * edge,
      phase = Math.PI * 2 * (t * frequency + Math.sin(angle) * 0.14),
      relief = amplitude * envelope * Math.sin(phase) * (0.35 + 0.65 * Math.sin(angle) ** 2);
    position.setXYZ(i, x + (x / radius) * relief, y, z + (z / radius) * relief);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  smoothGpSuitSeams(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Two tailoring recipes share the existing materials: the one-piece torso
 * and each continuous sleeve/trouser skin. Cut coordinates are captured before
 * skinning, so a panel follows the solved body through riding and recovery.
 * REF_065 shows the ribbed rear shoulder saddle and matte elbow insert;
 * REF_071 shows hip accordion panels and paired outer-leg seam stitching. */
export type GpSuitCut = 'plain' | 'torso' | 'limb';

const TAILOR_HELPERS = `
float gpSuitStretch;
float gpSuitRib;
float gpSuitWear;
float gpSuitRoundBox(vec2 p, vec2 halfSize, float radius) {
  vec2 q=abs(p)-halfSize+radius;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
}
float gpSuitCoverage(float distance, float aa) {
  return 1.-smoothstep(-aa,aa,distance);
}
// Around-body arc distance in metres, continuous at the UV wrap seam.
float gpSuitArc(float centre, float circumference) {
  return abs(fract(vGpSuitUv.x-centre+.5)-.5)*circumference;
}
`;

function tailoring(cut: Exclude<GpSuitCut, 'plain'>) {
  const distance =
    cut === 'limb'
      ? `
  if (vGpSuitCut.x > .5) {
    bool sleeve=vGpSuitCut.x<1.5;
    float joint=vGpSuitCut.y;
    float radius=max(.025,length(vGpSuitBind.xz));
    float circumference=6.28318530718*radius;
    // Stretch belongs to the flexing inner joint, not the abrasion panel.
    float inner=gpSuitArc(sleeve ? .25 : .75,circumference);
    stretchDistance=gpSuitRoundBox(
      vec2(inner,vGpSuitBind.y-joint),
      sleeve ? vec2(.047,.119) : vec2(.062,.142),.019);
    float rear=gpSuitArc(.75,circumference);
    ribDistance=gpSuitRoundBox(
      vec2(rear,vGpSuitBind.y-(sleeve ? .072 : .09)),
      sleeve ? vec2(.067,.048) : vec2(.105,.065),.014);
    // Two quiet assembly seams run down the outer sleeve/trouser panels.
    float boundary=gpSuitArc(.06+.017*sin(vGpSuitBind.y*9.),circumference);
    float opposite=gpSuitArc(.44-.017*sin(vGpSuitBind.y*9.),circumference);
    longSeam=min(boundary,opposite);
    longSeam=max(longSeam,max(.035-vGpSuitBind.y,vGpSuitBind.y-(joint+.17)));
    float jointDistance=(vGpSuitBind.y-joint)/.09;
    gpSuitWear=exp(-jointDistance*jointDistance) *
      smoothstep(.2,.75,sleeve ? -sin(vGpSuitUv.x*6.28318530718) :
        sin(vGpSuitUv.x*6.28318530718));
    ribPitch=sleeve ? .0046 : .0056;
    ribAlong=vGpSuitBind.y+vGpSuitBind.x*.14;
  }`
      : `
  // The saddle sits beside the airbag hump; the housing itself stays quiet.
  ribDistance=max(gpSuitRoundBox(
    vec2(abs(vGpSuitBind.x)-.137,vGpSuitBind.y-.432),vec2(.052,.052),.018),
    vGpSuitBind.z+.025);
  // The reinforced seat panel reads from chase/rear-quarter views.
  stretchDistance=max(gpSuitRoundBox(
    vec2(vGpSuitBind.x,vGpSuitBind.y-.041),vec2(.128,.077),.034),
    vGpSuitBind.z+.035);
  ribPitch=.0048;
  ribAlong=vGpSuitBind.y+abs(vGpSuitBind.x)*.34;
  float hipDistance=(vGpSuitBind.y-.19)/.1;
  gpSuitWear=exp(-hipDistance*hipDistance) *
    smoothstep(.065,.12,abs(vGpSuitBind.x));`;
  const lumbar = GP_LUMBAR_PLEATS, last = lumbar.count - 1;
  const lumbarRelief = cut === 'torso' ? `
  // A 7-pixel step in the torso print spans 8.7 mm on the fitted skin.
  // Evaluate derivatives before clipping and retire the relief continuously
  // when a pixel covers a pleat. The underlying leather remains visible.
  float crossPanel = (vGpSuitUv.x - .75) * 1024.;
  float pleatRow = ((1. - vGpSuitUv.y) * 512. - ${lumbar.first}.
    - ${lumbar.curve} * crossPanel * crossPanel) / ${lumbar.pitch}.;
  float rowFootprint = max(fwidth(pleatRow), .001);
  if (abs(crossPanel) < ${lumbar.width + lumbar.flare}. && pleatRow > -.55 &&
      pleatRow < ${last + 0.55} && rowFootprint < .94) {
    float halfWidth = ${lumbar.width}. + ${lumbar.flare}. * sin(clamp(pleatRow / ${last}., 0., 1.) * 3.14159265);
    float pleats = (1. - smoothstep(halfWidth - 5., halfWidth, abs(crossPanel))) *
      smoothstep(-.55, -.18, pleatRow) * (1. - smoothstep(${last + 0.18}, ${last + 0.55}, pleatRow));
    float ridge = .5 + .5 * cos(pleatRow * 6.28318531);
    float response = pleats * (1. - smoothstep(.34, .94, rowFootprint));
    gpSuitHeight += .00075 * ridge * ridge * response;
    diffuseColor.rgb *= 1. - .15 * (1. - ridge) * response;
  }` : '';
  return `{
  float px=max(length(fwidth(vGpSuitBind)),.00004);
  float aa=max(px*.75,.00005);
  float stretchDistance=1., ribDistance=1., longSeam=1.;
  float ribPitch=.005, ribAlong=vGpSuitBind.y;
  gpSuitWear=0.;
  ${distance}
  gpSuitStretch=gpSuitCoverage(stretchDistance,aa);
  gpSuitRib=gpSuitCoverage(ribDistance,aa)*(1.-gpSuitStretch);
  float border=min(abs(stretchDistance),abs(ribDistance));
  // A recessed stitch channel and two rows of actual short stitch highlights.
  // Subpixel stitches fade away, leaving the readable tailored panel boundary.
  float seamWidth=.00095;
  float seam=(1.-smoothstep(seamWidth-aa,seamWidth+aa,min(border,longSeam))) *
    min(1.,seamWidth/aa);
  float stitchRows=min(abs(border-.0024),abs(border-.0043));
  stitchRows=min(stitchRows,abs(longSeam-.0021));
  float stitch=1.-smoothstep(.00023+aa,.0006+aa,stitchRows);
  float stitchPhase=fract((vGpSuitBind.y+vGpSuitBind.x*.13)/.0038);
  stitch*=smoothstep(.12,.22,stitchPhase)*(1.-smoothstep(.67,.8,stitchPhase));
  stitch*=1.-smoothstep(.0007,.0026,px);
  float ribResolve=1.-smoothstep(ribPitch*.45,ribPitch*1.3,px);
  float rib=sin(ribAlong*(6.28318530718/ribPitch));
  float weaveResolve=1.-smoothstep(.0008,.0032,px);
  float weave=sin(vGpSuitBind.y*2600.)*sin((vGpSuitBind.x+vGpSuitBind.z)*3100.);
  float creaseResolve=1.-smoothstep(.004,.022,px);
  float crease=0., wearTone=0.;
  if (creaseResolve > 0. && gpSuitWear > 0.) {
    crease=gpSuitNoise(vGpSuitBind*vec3(41.,107.,37.))-.5;
    wearTone=.4+.6*gpSuitNoise(vGpSuitBind*vec3(24.,11.,24.));
  }
  gpSuitHeight*=1.-gpSuitStretch*.9;
  gpSuitHeight+=gpSuitRib*rib*.00032*ribResolve +
    gpSuitStretch*weave*.000055*weaveResolve - seam*.00015 + stitch*.00011 +
    crease*.00019*gpSuitWear*creaseResolve;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.023,.029),gpSuitStretch*.87);
  ${lumbarRelief}
  ${cut === 'torso' ? `// Three broad pinches in the soft flank, running upward into the armhole.
  // Coordinates are bind metres; the printed hide follows the same spine.
  float side = sign(vGpSuitBind.x);
  float flank = smoothstep(.055,.132,abs(vGpSuitBind.x)) *
    smoothstep(.065,.135,vGpSuitBind.y)*(1.-smoothstep(.30,.397,vGpSuitBind.y));
  float station = (vGpSuitBind.y+.26*vGpSuitBind.z
    +.42*(abs(vGpSuitBind.x)-.135)+.85*vGpSuitBind.z*vGpSuitBind.z);
  float press = clamp(.46*gpSuitLoad.x+.67*gpSuitLoad.y*side+.16*gpSuitLoad.z,0.,1.);
  float wa=(station-.151+.012*press)/.0105;
  float wb=(station-.205+.018*press)/.012;
  float wc=(station-.265+.025*press)/.014;
  float ridge=exp(-wa*wa)+.82*exp(-wb*wb)+.52*exp(-wc*wc);
  float resolved=1.-smoothstep(.008,.032,px);
  float gathers=flank*press*resolved*(1.-gpSuitStretch)*(1.-gpSuitRib);
  gpSuitHeight+=.0029*gathers*ridge;
  diffuseColor.rgb*=1.-.056*gathers*ridge;` : ''}
  diffuseColor.rgb*=1.-gpSuitRib*.13-seam*.22;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.55+vec3(.16),stitch*.7);
  ${cut === 'limb' ? `
  if (vGpSuitCut.x>.5) {
    bool sleeve=vGpSuitCut.x<1.5;
    float y=vGpSuitBind.y, outer=-vGpSuitBind.x*vGpSuitCut.z;
    // Contact shadow against the ribcage and saddle. As the joint folds,
    // the stretch weave gathers and darkens deep inside the articulated V.
    float bodySide=1.-smoothstep(-.021,.034,outer);
    float overlap=1.-smoothstep(.02,sleeve ? .22 : .26,y);
    float jointOcclusion=(.08+.39*vGpSuitCut.w)*gpSuitStretch;
    diffuseColor.rgb*=(1.-.42*bodySide*overlap)*(1.-jointOcclusion);
    float jointLine=y-vGpSuitCut.y+.32*vGpSuitBind.x;
    float fabric=sin(286.*jointLine+.97*sin(72.*jointLine));
    gpSuitHeight+=.00115*fabric*jointOcclusion*creaseResolve;
    if (sleeve && y<.18) {
      // Soft stitched carrier running beneath the separate rigid slider.
      vec2 p=vec2(vGpSuitBind.z+.13*(y-.074),y-.074);
      float d=max(gpSuitRoundBox(p,vec2(.048-.08*p.y,.061),.036),.020-outer);
      float cradle=gpSuitCoverage(d-.007,aa);
      float bead=gpSuitCoverage(abs(d-.004)-.001,aa)*min(1.,.001/aa);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01,.012,.016),cradle);
      diffuseColor.rgb+=vec3(.057,.063,.069)*bead;
      gpSuitHeight=mix(gpSuitHeight,.00086*cradle+.00038*bead,cradle);
    }
  }` : ''}
  gpSuitWear*=creaseResolve*wearTone;
}`;
}

/** Metre-scale hide, tailored stretch panels and filtered stitches. The
 * surface owns no time-dependent state or extra texture; weather installs
 * afterward and owns the final damp roughness. No stitches become geometry. */
export function installGpSuitFinish(
  material: T.MeshPhysicalMaterial,
  perforated: boolean,
  cut: GpSuitCut = 'plain',
  loads?: T.Vector3,
  roadKit?: 'sport' | 'street' | 'classic',
) {
  const surface = roadKit ? `road-${roadKit}` : 'gp';
  const key = `${surface}-suit-${perforated ? 'perforated' : 'plain'}-${cut}-v8`;
  const foldLoad = cut === 'torso' ? { value: loads ?? new T.Vector3() } : undefined;
  chainShaderHook(material, key, (shader) => {
    if (foldLoad) shader.uniforms.gpSuitLoad = foldLoad;
    const coordinates =
      cut === 'plain'
        ? ''
        : `
varying vec2 vGpSuitUv;
${cut === 'limb' ? 'varying vec4 vGpSuitCut;' : ''}`;
    injectDeclarations(
      shader,
      'common',
      `varying vec3 vGpSuitBind;${coordinates}
${cut === 'limb' ? '#ifdef USE_SKINNING\nattribute vec3 gpSuitCut;\n#endif' : ''}`,
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `vGpSuitBind = position;
${cut !== 'plain' ? 'vGpSuitUv = uv;' : ''}
${cut === 'limb' ? `
#ifdef USE_SKINNING
  vGpSuitCut = vec4(gpSuitCut,0.);
  #ifdef USE_MORPHTARGETS
    vGpSuitCut.w = morphTargetInfluences[0];
  #endif
#else
  vGpSuitCut = vec4(0.);
#endif` : ''}`,
      'vertex',
    );
    if (cut === 'limb') {
      // Only redirect the colour atlas. Physical hide, roughness, joint relief
      // and stitching continue to use the full wrap in local bind coordinates.
      injectAfter(shader, 'uv_vertex', `
#if defined(USE_MAP) && defined(USE_SKINNING)
  vMapUv.x = (gpSuitCut.x > 1.5 ? .5 : 0.) + (2. + 508. * vMapUv.x) / 1024.;
  vMapUv.y = (130. + 380. * vMapUv.y) / 512.;
#endif`, 'vertex');
    }
    injectDeclarations(
      shader,
      'common',
      `varying vec3 vGpSuitBind;${coordinates}
${cut === 'torso' ? 'uniform vec3 gpSuitLoad;' : ''}
float gpSuitHeight;
float gpSuitPore;
float gpSuitGrain;
float gpSuitHash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float gpSuitNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(gpSuitHash(i),gpSuitHash(i+vec3(1,0,0)),f.x),
    mix(gpSuitHash(i+vec3(0,1,0)),gpSuitHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(gpSuitHash(i+vec3(0,0,1)),gpSuitHash(i+vec3(1,0,1)),f.x),
    mix(gpSuitHash(i+vec3(0,1,1)),gpSuitHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
${cut === 'plain' ? '' : TAILOR_HELPERS}`,
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `{
  float px=length(fwidth(vGpSuitBind));
  float fine=1.-smoothstep(.0012,.0042,px);
  // The filtered mean is exactly zero beyond the grain footprint.
  gpSuitGrain=fine > 0. ? (gpSuitNoise(vGpSuitBind*570.)-.5)*fine : 0.;
  gpSuitPore=0.;
  ${
    perforated
      ? `vec2 grid=vGpSuitBind.xy/.0038;
  grid.x+=mod(floor(grid.y),2.)*.5;
  float d=length((fract(grid)-.5)*.0038);
  float aa=max(fwidth(d),.00004);
  vec3 boundNormal=cross(dFdx(vGpSuitBind),dFdy(vGpSuitBind));
  float facing=abs(boundNormal.z)/max(length(boundNormal),1.e-10);
  gpSuitPore=(1.-smoothstep(.00029-aa,.00043+aa,d))*fine*smoothstep(.25,.75,facing);`
      : ''
  }
  gpSuitHeight=gpSuitGrain*.000065-gpSuitPore*.00012;
  diffuseColor.rgb*=1.+gpSuitGrain*.027-gpSuitPore*.14;
}
${cut === 'plain' ? '' : tailoring(cut)}`,
      'fragment',
    );
    injectAfter(
      shader,
      'roughnessmap_fragment',
      `roughnessFactor=clamp(roughnessFactor+gpSuitGrain*.05+gpSuitPore*.045,.48,.9);
${
  cut === 'plain'
    ? ''
    : `roughnessFactor=mix(roughnessFactor,.86,gpSuitStretch);
roughnessFactor=mix(roughnessFactor,.77,gpSuitRib);
roughnessFactor-=gpSuitWear*.055*(1.-gpSuitStretch);`
}`,
      'fragment',
    );
    injectAfter(
      shader,
      'normal_fragment_maps',
      `{
  vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
  vec3 r1=cross(dy,normal), r2=cross(normal,dx);
  float det=dot(dx,r1);
  vec3 gradient=sign(det)*(dFdx(gpSuitHeight)*r1+dFdy(gpSuitHeight)*r2);
  normal=normalize(max(abs(det),1.e-10)*normal-gradient);
}`,
      'fragment',
    );
  });
  return material;
}
