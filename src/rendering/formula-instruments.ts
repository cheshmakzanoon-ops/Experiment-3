import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** Six moulded button caps. The legends are evaluated on the cap in local
 * millimetres. The cap matrix owns the click travel and wheel rotation.
 * Stencil symbols mirror on the two banks except for the energy bolt. */
export function selectorCapMaterial() {
  const material = new T.MeshStandardMaterial({ roughness: 0.43, metalness: 0.055 });
  material.name = 'Tactile switch caps';
  chainShaderHook(material, 'formula-switch-cap-v1', (shader) => {
    injectDeclarations(shader, 'common', 'varying vec4 vSwitch;', 'vertex');
    injectAfter(
      shader,
      'begin_vertex',
      `
      vSwitch=vec4(-position.xz*1000.,instanceMatrix[3].x,instanceMatrix[3].y);
    `,
      'vertex',
    );
    injectDeclarations(
      shader,
      'common',
      `
      varying vec4 vSwitch;
      float switchStroke(vec2 p,vec2 a,vec2 b) {
        vec2 delta=b-a;
        return length(p-a-delta*clamp(dot(p-a,delta)/dot(delta,delta),0.,1.));
      }
    `,
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `{
      vec2 p=vSwitch.xy;
      float r=length(p);
      float px=clamp(fwidth(r),.055,1.2);
      float face=1.-smoothstep(6.8-px,6.8+px,r);
      float inset=1.-smoothstep(.19-px*.45,.19+px*.45,abs(r-6.32));
      // A single arrow on each top cap, energy and plus/minus below.
      vec2 arrow=vec2(-p.x*sign(vSwitch.z),abs(p.y));
      float mark=switchStroke(arrow,vec2(2.,0.),vec2(-1.65,3.25));
      float bolt=min(switchStroke(p,vec2(1.25,3.85),vec2(-1.97,-.36)),
                     switchStroke(p,vec2(-1.25,-3.85),vec2(1.97,.36)));
      bolt=min(bolt,switchStroke(p,vec2(-1.97,-.36),vec2(1.97,.36)));
      float adjust=switchStroke(p,vec2(-3.3,0.),vec2(3.3,0.));
      adjust=min(adjust,switchStroke(p,vec2(0.,-3.3),vec2(0.,3.3))+8.*step(0.,vSwitch.z));
      mark=mix(mark,bolt,step(vSwitch.w,.02));
      mark=mix(mark,adjust,step(vSwitch.w,0.));
      float glyph=1.-smoothstep(.72-.52*px,.72+.52*px,mark);
      diffuseColor.rgb*=mix(.54,1.,face)*(1.-inset*.42);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.016,.019),glyph);
    }`,
      'fragment',
    );
  });
  return material;
}

/** Radially integrate a bare die, diffuser edge and clear lens. Reduce
 * to the source colour at distance. Preserve the independent live state
 * and brightness of each shift LED in its instance attribute. */
export function shiftLensMaterial() {
  const material = new T.MeshBasicMaterial({ name: 'Smoked shift LED lenses' });
  chainShaderHook(material, 'formula-shift-lens-v1', (shader) => {
    injectDeclarations(shader, 'common', 'varying vec2 vLightCup;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vLightCup=position.xy/vec2(.0053,.0033);', 'vertex');
    injectDeclarations(shader, 'common', 'varying vec2 vLightCup;', 'fragment');
    injectAfter(
      shader,
      'color_fragment',
      `{
      float r=length(vLightCup);
      float resolve=1.-smoothstep(.15,.92,fwidth(r));
      float die=1.-smoothstep(.13,.66,r);
      float lip=1.-smoothstep(.65,1.,r);
      float glint=1.-smoothstep(.04,.23,length(vLightCup-vec2(.24,.57)));
      vec3 colour=diffuseColor.rgb;
      float power=max(max(colour.r,colour.g),colour.b);
      vec3 cup=colour*(.22+.69*lip+1.1*die)+vec3(.14*glint+.29*die*power);
      diffuseColor.rgb=mix(colour,cup,resolve);
    }`,
      'fragment',
    );
  });
  return material;
}

/** Anodised adjusters with enamel identification rings. Select by the
 * fixed location in the steering assembly. Their pointers rotate on top. */
export function rotaryMaterial() {
  const material = new T.MeshStandardMaterial({
    color: 0x353d3f,
    metalness: 0.61,
    roughness: 0.35,
    name: 'Anodised adjustment crown',
  });
  chainShaderHook(material, 'formula-anodised-selector-v1', (shader) => {
    injectDeclarations(shader, 'common', 'varying vec4 vRotary;', 'vertex');
    injectAfter(
      shader,
      'begin_vertex',
      'vRotary=vec4(position*1000.,instanceMatrix[3].x);',
      'vertex',
    );
    injectDeclarations(shader, 'common', 'varying vec4 vRotary;', 'fragment');
    injectAfter(
      shader,
      'color_fragment',
      `{
      float r=length(vRotary.xy);
      float px=clamp(fwidth(r),.08,1.25);
      vec3 pigment=mix(vec3(.43,.57,.73),vec3(.044,.61,.42),step(-.02,vRotary.w));
      pigment=mix(pigment,vec3(.91,.52,.08),step(.02,vRotary.w));
      float enamel=1.-smoothstep(1.3-px,1.3+px,abs(r-13.35));
      float lip=1.-smoothstep(.51-px,.51+px,abs(r-16.24));
      float trim=smoothstep(14.3,16.7,r);
      float lever=step(vRotary.z,-7.1);
      vec3 face=mix(diffuseColor.rgb,vec3(.021,.022,.024),trim);
      face=mix(face,pigment,enamel);
      face=mix(face,vec3(.41,.42,.4),lip*.53);
      diffuseColor.rgb=mix(face,vec3(.17,.2,.21),lever);
    }`,
      'fragment',
    );
  });
  return material;
}
