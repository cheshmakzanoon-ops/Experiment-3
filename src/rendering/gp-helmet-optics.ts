import * as T from 'three';
import type { GpRiderSight } from './motorcycle-camera.ts';
import { HUMAN_FACE_GLSL, HUMAN_TONE_GLSL, humanHeadGeometry, skinWrapLighting } from './human-kit.ts';
import { chainShaderHook, injectAfter, injectBefore, injectDeclarations } from './studio/shader-hooks.ts';

/** Keep the brow, eyes, nose and temples of the original head sculpt. The
 * composite shell and padded throat hide the rest. Keeping the sculpt's
 * local frame lets the existing face shader follow the eyelids. */
export function gpEyePortFace(detail: 'high' | 'mid', entrant: number, material: T.MeshPhysicalMaterial) {
  const source = humanHeadGeometry('bare', detail === 'high' ? 1 : 2);
  const points = source.getAttribute('position'), normals = source.getAttribute('normal');
  const sourceIndex = source.index!;
  const remap = new Int32Array(points.count).fill(-1);
  const vertices: number[] = [], shading: number[] = [], index: number[] = [];
  for (let i = 0; i < sourceIndex.count; i += 3) {
    const a = sourceIndex.getX(i), b = sourceIndex.getX(i + 1), c = sourceIndex.getX(i + 2);
    const yA = points.getY(a), yB = points.getY(b), yC = points.getY(c);
    if (Math.max(yA, yB, yC) < -.048 || Math.min(yA, yB, yC) > .067 ||
        Math.max(points.getZ(a), points.getZ(b), points.getZ(c)) < .019) continue;
    for (const v of [a, b, c]) {
      if (remap[v] < 0) {
        remap[v] = vertices.length / 3;
        vertices.push(points.getX(v), points.getY(v), points.getZ(v));
        shading.push(normals.getX(v), normals.getY(v), normals.getZ(v));
      }
      index.push(remap[v]);
    }
  }
  source.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(shading, 3));
  geometry.setAttribute('gpFaceId', new T.BufferAttribute(new Float32Array(vertices.length / 3).fill(entrant + 1), 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'GP recessed brow and eyes';
  mesh.receiveShadow = true;
  return mesh;
}

/** The helmet already follows the preview with the neck. The eyes cover the
 * remaining angle into a turn or over a crest. The lid closes faster than it
 * opens, with a phase and interval stable for the same entrant on every LOD. */
export function gpEyePose(out: T.Vector3, entrant: number, time?: number, sight?: GpRiderSight) {
  const weight = T.MathUtils.clamp(Number.isFinite(sight?.weight) ? sight!.weight : 0, 0, 1);
  const yaw = Number.isFinite(sight?.yaw) ? sight!.yaw : 0;
  const grade = Number.isFinite(sight?.gradeChange) ? sight!.gradeChange : 0;
  let lid = 0;
  if (time !== undefined && Number.isFinite(time)) {
    const seed = Math.imul(entrant + 17, 0x45d9f3b) >>> 0;
    const interval = 3.8 + (seed & 1023) / 380;
    const phase = T.MathUtils.euclideanModulo(time + interval * ((seed >>> 10) & 1023) / 1024, interval);
    lid = T.MathUtils.smoothstep(phase, 0, .045) * (1 - T.MathUtils.smoothstep(phase, .065, .175));
  }
  return out.set(T.MathUtils.clamp(.36*yaw*weight, -.21, .21),
    T.MathUtils.clamp(.32*grade*weight, -.085, .085), lid);
}

// The pigmented iris sits behind the smooth, independently lit cornea.
// Resolve radial fibres only when several samples span the iris. Its darker
// limbal rim and warm inner collar survive farther from the portrait camera.
const IRIS_GLSL = /* glsl */ `
vec3 gpIrisColour(vec3 eyeNormal, vec3 pigment, vec3 sclera, float who, float px) {
  vec3 gaze = normalize(vec3(gpEyePose.xy, 1.));
  vec3 right = normalize(vec3(1., 0., -gpEyePose.x));
  vec2 iris = vec2(dot(eyeNormal, right), dot(eyeNormal, cross(gaze, right))) / .485;
  float radius = length(iris);
  float aa = clamp(px / .0058, .022, .42);
  float aperture = 1. - smoothstep(1. - aa, 1. + aa, radius);
  if (aperture <= 0.) return sclera;
  float collar = 1. - smoothstep(.46, .72, radius);
  vec3 stroma = pigment * mix(vec3(1.03, 1.01, 1.), vec3(1.32, .89, .64), collar);
  float fibreDetail = 1. - smoothstep(.00022, .00085, px);
  if (fibreDetail > 0. && radius > .26) {
    float theta = atan(iris.y, iris.x), seed = humanHash(who + 7.3) * 6.2832;
    float rays = sin(23. * theta + seed + 1.5 * radius)
      * sin(15. * theta - 2. * seed - .9 * radius);
    stroma *= 1. + .32 * rays * fibreDetail;
  }
  stroma *= 1. - .54 * smoothstep(.81, 1., radius);
  float pupil = 1. - smoothstep(.39 - aa * .6, .39 + aa * .6, radius);
  return mix(sclera, mix(stroma, vec3(.0055, .0046, .0041), pupil), aperture);
}
`;

/** Both shell and facial insert are opaque. The facial insert has an ID
 * starting at one. The default scalar attribute on every lacquered part is
 * zero, keeping the existing paint and decals on those pieces. */
export function installGpHelmetFace(material: T.MeshPhysicalMaterial, eyes: T.Vector3) {
  chainShaderHook(material, 'gp-helmet-interior-v3', (shader) => {
    shader.uniforms.gpEyePose = { value: eyes };
    injectDeclarations(shader, 'common', 'attribute float gpFaceId; varying vec4 vGpFace;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vGpFace = vec4(position,gpFaceId);', 'vertex');
    injectDeclarations(shader, 'common', `
#define GP_HELMET_GAZE
uniform vec3 gpEyePose;
varying vec4 vGpFace;
float gpFacialSkin;
${HUMAN_TONE_GLSL}
${IRIS_GLSL}
${HUMAN_FACE_GLSL}`, 'fragment');
    shader.fragmentShader = skinWrapLighting(shader.fragmentShader, 'gpFacialSkin');
    injectAfter(shader, 'color_fragment', `
gpFacialSkin = 0.;
float gpFaceRough = .62, gpFaceRelief = 0., gpCornea = 0., gpPortOcclusion = 1.;
float gpFacePixel = max(length(dFdx(vGpFace.xyz)),length(dFdy(vGpFace.xyz)));
if (vGpFace.w > .5) {
  float who = vGpFace.w - 1.;
  HumanFace face = humanFace(vGpFace.xyz,humanSkinTone(who),humanHairTone(who),who,0.,gpFacePixel,0.);
  diffuseColor.rgb = face.col;
  gpFacialSkin = face.skin;
  gpCornea = face.eye;
  // The open centre sees the sky. The brow lip and temple pads limit the
  // hemisphere visible to skin within about two centimetres of the shell.
  float temple = smoothstep(.047, .071, abs(vGpFace.x));
  float brow = smoothstep(.021, .053, vGpFace.y);
  gpPortOcclusion = 1. - max(.46 * temple, .36 * brow);
  gpFaceRough = mix(face.rough, .115, gpCornea);
  // A shallow tear film follows the lid aperture and reflects the incident light.
  vec2 irisOffset = vec2(abs(vGpFace.x) - .031, vGpFace.y - .0105);
  float cap = 1. - smoothstep(.0035, .0105, length(irisOffset));
  gpFaceRelief = face.bump + .00038 * cap * gpCornea;
}`, 'fragment');
    injectAfter(shader, 'roughnessmap_fragment', 'if (vGpFace.w > .5) roughnessFactor=gpFaceRough;', 'fragment');
    injectAfter(shader, 'metalnessmap_fragment', 'if (vGpFace.w > .5) metalnessFactor=0.;', 'fragment');
    injectAfter(shader, 'normal_fragment_maps', `
if (vGpFace.w > .5) normal = humanBumpNormal(-vViewPosition, normal, gpFaceRelief, faceDirection);`, 'fragment');
    injectAfter(shader, 'lights_physical_fragment', `
if (vGpFace.w > .5) {
  // Skin and the transparent tear film have their own dielectric reflection.
  material.specularColor = vec3(mix(.028, .020, gpCornea));
  #ifdef USE_CLEARCOAT
  material.clearcoat = 0.;
  #endif
}`, 'fragment');
    injectAfter(shader, 'aomap_fragment', `
reflectedLight.indirectDiffuse *= gpPortOcclusion;
reflectedLight.indirectSpecular *= sqrt(gpPortOcclusion);`, 'fragment');
  });
}

/** The paint and face share a material. Register finish changes to the
 * shell pigments, leaving the face lighting on its own branch. The pale
 * ceramic inserts carry a broader reflection than polished team enamel. */
export function installGpShellFinish(shell: T.MeshPhysicalMaterial) {
  chainShaderHook(shell, 'gp-helmet-pearl-v1', shader => {
    injectAfter(shader, 'color_fragment', `
      float gpPearl=0., gpPrimer=0.;
      if (vGpFace.w < .5) {
        float brightest=max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b);
        float darkest=min(min(diffuseColor.r,diffuseColor.g),diffuseColor.b);
        gpPearl=smoothstep(.38,.66,darkest);
        gpPrimer=1.-smoothstep(.018,.074,brightest);
        // Shallow extinction across the lower return and eye-port seal.
        diffuseColor.rgb*=.68+.32*smoothstep(-.085,-.039,vGpFace.y);
      }`, 'fragment');
    injectAfter(shader,'metalnessmap_fragment',`
      metalnessFactor *= 1.-.84*gpPearl-.78*gpPrimer;`,'fragment');
    injectAfter(shader,'roughnessmap_fragment',`
      roughnessFactor += .045*gpPearl+.19*gpPrimer;`,'fragment');
    injectAfter(shader,'lights_physical_fragment',`
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1.-.08*gpPearl-.70*gpPrimer;
        material.clearcoatRoughness = min(1.,material.clearcoatRoughness+.04*gpPearl+.23*gpPrimer);
      #endif`,'fragment');
  });
}

/** The lens has a cold blue or bronze interference coating according to
 * the entrant. The optical path length changes over the curved shield and
 * tapers toward the die cut. Preserve the original film tab and eye port. */
export function installGpVisorGlazing(visor: T.MeshPhysicalMaterial, entrant = 0) {
  visor.transparent = true;
  visor.depthWrite = false;
  visor.side = T.FrontSide;
  visor.color.setHex(entrant % 2 ? 0x211818 : 0x102134);
  visor.roughness = .081;
  visor.metalness = .22;
  visor.clearcoat = .91;
  visor.clearcoatRoughness = .068;
  visor.iridescence = .82;
  visor.iridescenceIOR = 1.71;
  visor.iridescenceThicknessRange = entrant % 2 ? [230, 370] : [295, 465];
  chainShaderHook(visor, 'gp-visor-glazing-v2', shader => {
    injectDeclarations(shader, 'common', 'varying vec2 vGpFilm;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vGpFilm=uv;', 'vertex');
    injectDeclarations(shader, 'common', 'varying vec2 vGpFilm;', 'fragment');
    injectAfter(shader,'lights_physical_fragment',`
      vec2 gpLensUV=clamp(vGpFilm,0.,1.);
      float gpLensEdge=smoothstep(.28,.49,abs(gpLensUV.x-.5));
      float gpLensTint=smoothstep(.32,.96,gpLensUV.y);
      #ifdef USE_IRIDESCENCE
        float gpCoating=.19+.73*gpLensTint-.13*gpLensEdge;
        material.iridescenceThickness=mix(iridescenceThicknessMinimum,
          iridescenceThicknessMaximum,gpCoating);
        material.iridescence*=1.-.66*gpLensEdge;
      #endif`, 'fragment');
    injectBefore(shader, 'opaque_fragment', `
      float gpViewCos=abs(dot(normalize(vViewPosition),normal));
      float gpGrazing=pow(1.-clamp(gpViewCos,0.,1.),3.);
      float gpDensity=.72+.16*gpLensTint+.07*gpLensEdge;
      diffuseColor.a=mix(gpDensity,.98,gpGrazing);`, 'fragment');
  });
  chainShaderHook(visor, 'gp-visor-tearoff-v1', (shader) => {
    injectAfter(shader, 'roughnessmap_fragment', `
      float gpPullTab=step(1.5,vGpFilm.x);
      float gpFilmHeight=mix(.076,.022,smoothstep(.45,.98,abs(2.*vGpFilm.x-1.)));
      vec2 gpFilmXY=abs(vGpFilm-.5)*vec2(.35,gpFilmHeight);
      vec2 gpDie=gpFilmXY-vec2(.35*.453-.005,gpFilmHeight*.5-.0088);
      float gpFilmDist=length(max(gpDie,0.))+min(max(gpDie.x,gpDie.y),0.)-.005;
      float gpPixel=max(fwidth(gpFilmDist),.00004);
      float gpEdge=0.;
      for(int i=0;i<2;i++) {
        float d=abs(gpFilmDist+float(i)*(.00028+.00063*smoothstep(.08,.15,gpFilmXY.x)));
        gpEdge+=clamp((.00014+.5*gpPixel-d)/gpPixel,0.,1.)*
          min(1.,.00052/gpPixel);
      }
      gpEdge=min(gpEdge,1.)*(1.-gpPullTab);
      roughnessFactor=mix(roughnessFactor, .16, max(gpEdge*.50,gpPullTab));
    `, 'fragment');
    injectBefore(shader, 'opaque_fragment', `
      vec3 gpFilmReflection=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
      outgoingLight+=gpEdge*(.35*gpFilmReflection+.14*outgoingLight);
      diffuseColor.a=mix(diffuseColor.a,min(.98,diffuseColor.a+.11),gpEdge);
      if(gpPullTab>.5){
        float gpFold=smoothstep(.49,.68,vGpFilm.x-2.);
        outgoingLight=.55*outgoingLight+gpFilmReflection*(.72+.42*gpFold);
        diffuseColor.a=mix(.24,.58,clamp(.64*gpGrazing+.40*gpFold,0.,1.));
      }
    `, 'fragment');
  });
}
