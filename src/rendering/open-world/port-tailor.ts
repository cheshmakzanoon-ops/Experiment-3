import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREW_REST } from '../people-asset.ts';
import {
  crewBodyGeometry,
  crewHandGeometry,
  humanHeadGeometry,
  HUMAN_TONE_GLSL,
  skinWrapLighting,
} from '../human-kit.ts';
import { SPECTATOR_EXPRESSION_GLSL, SPECTATOR_PORTRAIT_GLSL } from '../spectator-portrait.ts';
import { chainShaderHook, injectBefore, injectAfter } from '../studio/shader-hooks.ts';

/** Bind the original sculpted head and hands to the shirt skeleton once.
 * One indexed geometry for the whole body, including the sun pass. No
 * meshes, bones or uniform palettes allocated per passer-by. */
export function portOutfit(female: boolean, lod: 1 | 2) {
  const body = crewBodyGeometry(female ? 'polof' : 'polo', lod);
  const head = humanHeadGeometry(female ? 'fem-bare' : 'bare', lod);
  const parts = [body, head, crewHandGeometry(1, true, true), crewHandGeometry(1, false, true)];
  parts.forEach((g, index) => {
    const n = g.getAttribute('position').count;
    g.deleteAttribute('color').deleteAttribute('crewCloth').deleteAttribute('uv');
    g.setAttribute(
      'portPart',
      new T.BufferAttribute(new Uint8Array(n).fill(!index ? 0 : index > 1 ? 1 : female ? 3 : 2), 1),
    );
    if (!index) return;
    const bone = index === 1 ? 2 : index === 2 ? 5 : 8;
    if (index > 1)
      g.translate(0, 0.057, 0.008)
        .rotateY(((index === 2 ? -1 : 1) * Math.PI) / 2)
        .rotateX(Math.PI);
    const p = CREW_REST[bone];
    g.translate(p.x, p.y, p.z);
    const joints = new Uint8Array(4 * n);
    const weights = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) {
      joints[4 * i] = bone;
      weights[4 * i] = 255;
    }
    g.setAttribute('crewJoint', new T.BufferAttribute(joints, 4));
    g.setAttribute('crewWeight', new T.BufferAttribute(weights, 4, true));
  });
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  whole.name = 'Port Ilse • street clothes';
  return whole;
}

const varyings = `
varying vec4 vPortRest;
varying vec2 vPortPerson;
varying vec3 vPortExpression;
`;

/** Jaw, hair and eyebrow offsets are defined in bind coordinates before
 * the head follows the neck. Depth and point-light passes use the same rig. */
export function bindPortrait(material: T.Material) {
  chainShaderHook(material, 'port-portrait-v1', (shader) => {
    injectAfter(
      shader,
      'common',
      `
attribute float portPart;
attribute vec4 portIdentity;
${SPECTATOR_EXPRESSION_GLSL}
`,
      'vertex',
    );
    injectBefore(
      shader,
      'project_vertex',
      `
if (portPart>1.5) {
  vec4 mood=vec4(portIdentity.y,0.,portIdentity.zw);
  vec3 hp=position-vec3(0.,${CREW_REST[2].y.toFixed(3)},0.);
  vec3 offset=fanPortraitOffset(hp,portIdentity.x,step(2.5,portPart),0.,mood);
  transformed+=mat3(crewTransform)*offset;
}
`,
      'vertex',
    );
  });
}

export function dressPortResidents(material: T.MeshStandardMaterial) {
  chainShaderHook(material, 'solvane-street-clothes-v2', (shader) => {
    injectAfter(
      shader,
      'common',
      `
${varyings}
`,
      'vertex',
    );
    injectAfter(
      shader,
      'color_vertex',
      `
vPortRest = vec4(position,portPart);
float forearm = dot(crewWeight,step(vec4(2.5),crewJoint)-step(vec4(8.5),crewJoint));
vPortPerson = vec2(portIdentity.x,forearm);
vPortExpression = portIdentity.yzw;
`,
      'vertex',
    );
    injectAfter(
      shader,
      'common',
      `
${varyings}
float portSkin = 0.;
float portFinish = .79;
${HUMAN_TONE_GLSL}
${SPECTATOR_PORTRAIT_GLSL}
`,
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `
{
  float person = vPortPerson.x;
  vec3 skin = humanSkinTone(person);
  vec3 p = vPortRest.xyz;
  vec3 footprint = fwidth(p);
  float px = max(.0005,max(max(footprint.x,footprint.y),footprint.z));
  if (vPortRest.w > 1.5) {
    vec3 hair = humanHairTone(person);
    vec3 hp = p - vec3(0.,${CREW_REST[2].y.toFixed(3)},0.);
    if (px < .04) {
      vec4 mood = vec4(vPortExpression.x,0.,vPortExpression.yz);
      HumanFace face = humanFace(hp,skin,hair,person,step(2.5,vPortRest.w),px,mood,0.);
      diffuseColor.rgb = face.col;
      portFinish = face.rough;
      portSkin = face.skin;
    } else {
      portSkin = 1. - smoothstep(.012,.087,hp.y-hp.z*.72);
      diffuseColor.rgb = mix(hair,skin,portSkin);
    }
  } else if (vPortRest.w > .5) {
    diffuseColor.rgb = skin;
    portSkin = 1.;
    portFinish = .58;
  } else {
    vec3 fabric = diffuseColor.rgb;
    float sleeve = smoothstep(.27,.7,vPortPerson.y);
    float halfPixel = max(.003,footprint.y*.5);
    float detail = 1.-smoothstep(.016,.063,px);
    float stripe = step(.71,fract(person*.618034)) * (.5+.5*cos(p.y*(94.+31.*fract(person*.523))));
    // Marine stripes, contrasting ribbed hems and a woven collar.
    float cuff = 1.205 + .022*cos(person);
    float neck = 1.476 - .32*p.z;
    float band = mix(neck-p.y,p.y-cuff,sleeve);
    fabric = mix(fabric,vec3(.82,.79,.70),stripe*.87*detail);
    fabric *= 1.-.44*(1.-smoothstep(.012,.024,band))*detail;
    float denim = fract(person*.372);
    vec3 trousers = mix(vec3(.024,.044,.075),vec3(.145,.218,.26),denim);
    trousers = mix(trousers,vec3(.46,.36,.225),step(.77,denim));
    float waist = .947+.027*cos(13.*p.x+person);
    trousers *= 1.-.36*smoothstep(waist-.067,waist,p.y)*detail;
    float leg = (1.-sleeve)*(1.-smoothstep(waist-halfPixel,waist+halfPixel,p.y));
    fabric = mix(fabric,trousers,leg);
    vec3 shoe = mix(vec3(.044,.027,.022),vec3(.63,.61,.56),step(.51,fract(person*.393)));
    shoe = mix(vec3(.58,.55,.47),shoe,smoothstep(.028-halfPixel,.028+halfPixel,p.y));
    fabric = mix(shoe,fabric,smoothstep(.116-halfPixel,.116+halfPixel,p.y));
    portSkin = max(smoothstep(neck-halfPixel,neck+halfPixel,p.y)*step(length(p.xz),.074),
      sleeve*(1. - smoothstep(cuff-halfPixel,cuff+halfPixel,p.y)));
    diffuseColor.rgb = mix(fabric,skin,portSkin);
    diffuseColor.rgb *= .64+.36*smoothstep(.0,.075,p.y);
    portFinish = mix(.81,.58,portSkin);
  }
}
`,
      'fragment',
    );
    injectAfter(shader, 'roughnessmap_fragment', 'roughnessFactor = portFinish;', 'fragment');
    shader.fragmentShader = skinWrapLighting(shader.fragmentShader, 'portSkin');
  });
}
