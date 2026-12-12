import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { periodicCutGLSL } from './road-tyre-mould.ts';

/** The pad's swept annulus is polished steel; the vane edges and unworn
 * ridge keep their darker finish. The wear pattern turns with the disc. */
export function finishRoadRotor(
  material: T.MeshStandardMaterial,
  radius: number,
  slotted: boolean,
  mould: { value: T.Vector2 },
) {
  material.color.setHex(0x939391);
  chainShaderHook(material, `road-brake-${slotted ? 'slotted' : 'plain'}-v3`, (shader) => {
    shader.uniforms.rotorRadius = { value: radius };
    shader.uniforms.rotorMould = mould;
    injectDeclarations(shader, 'common', 'varying vec3 rotorLocal;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'rotorLocal=vec3(position.yz,abs(normal.x));', 'vertex');
    injectDeclarations(
      shader,
      'common',
      `varying vec3 rotorLocal; uniform float rotorRadius; uniform vec2 rotorMould;
      ${slotted ? periodicCutGLSL : ''}`,
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `
      float rotorR=length(rotorLocal.xy), track=rotorR/rotorRadius;
      float padBand=smoothstep(.59,.65,track)*(1.-smoothstep(.977,.997,track))*smoothstep(.77,.96,rotorLocal.z);
      float witness=cos(rotorR*3141.59)*(1.-smoothstep(.0003,.0011,fwidth(rotorR)));
      float transfer=.5+.33*sin(track*96.+.6*sin(track*23.))+.17*sin(track*181.);
      float rotorBore=0., rotorChamfer=0.;
      float rotorSlot=0.;
      ${
        slotted
          ? `float phase=atan(rotorLocal.y,rotorLocal.x)/6.2831853 + .064*(track-.78);
      vec2 tangent=vec2(-rotorLocal.y,rotorLocal.x)/(6.2831853*max(dot(rotorLocal.xy,rotorLocal.xy),.00001));
      float anglePixel=abs(dot(tangent,dFdx(rotorLocal.xy)))+abs(dot(tangent,dFdy(rotorLocal.xy)));
      rotorSlot=roadSipe(phase*10.,.013,10.*max(anglePixel,rotorMould.y))*smoothstep(.67,.7,track)*(1.-smoothstep(.92,.95,track));
      // Three staggered rows of small circular recesses. Distance and
      // rotational exposure both resolve to the average darkened pad area.
      float row=clamp(floor((track-.668)*10.),0.,2.);
      float centre=.713+.096*row;
      float theta=fract(phase*30.+row*.36)-.5;
      vec2 offset=vec2(theta*centre*.20944,track-centre)*rotorRadius;
      float pixel=max(.00012,fwidth(rotorR)+max(anglePixel,rotorMould.y)*6.2831853*rotorR);
      float blur=smoothstep(.0024,.011,pixel);
      float radial=1.-smoothstep(.043,.054,abs(track-centre));
      float d=length(offset);
      rotorBore=mix(1.-smoothstep(.0025-pixel*.35,.0025+pixel*.35,d),.042*radial,blur);
      rotorChamfer=(1.-smoothstep(.0001,.00095,abs(d-.0033)))*(1.-blur);
      rotorChamfer*=.4+.6*clamp((offset.x+offset.y)*220.,0.,1.);`
          : ''
      }
      diffuseColor.rgb*=mix(vec3(.53,.49,.44),vec3(.90+.08*transfer+.035*witness),padBand)*(1.-.74*rotorSlot*padBand);
      diffuseColor.rgb*=1.+(.52*rotorChamfer-.925*rotorBore)*padBand;
    `,
      'fragment',
    );
    injectAfter(
      shader,
      'roughnessmap_fragment',
      'roughnessFactor=mix(.64,.36+.069*transfer+.037*witness+.136*rotorSlot+.25*rotorBore-.18*rotorChamfer,padBand);',
      'fragment',
    );
    injectAfter(
      shader,
      'emissivemap_fragment',
      `float sweptHeat=smoothstep(.61,.81,track)*(1.-.28*smoothstep(.92,1.,track));
        totalEmissiveRadiance*=.08+(.42+.55*sweptHeat+.095*transfer)*padBand*(1.-.49*rotorSlot)*(1.-.85*rotorBore);`,
      'fragment',
    );
  });
}

/** The colour buffer keeps the cast paint, spring and retainers in one draw. */
export function caliperTint(g: T.BufferGeometry, hex: number) {
  const c = new T.Color(hex),
    data = new Uint16Array(g.getAttribute('position').count * 3);
  const r = Math.round(c.r * 65535),
    b = Math.round(c.b * 65535),
    green = Math.round(c.g * 65535);
  for (let i = 0; i < data.length; i += 3) {
    data[i] = r;
    data[i + 1] = green;
    data[i + 2] = b;
  }
  g.setAttribute('color', new T.BufferAttribute(data, 3, true));
  return g;
}
