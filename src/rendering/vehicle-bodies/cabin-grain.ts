import type * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';

/** Pebbled hide in local coordinates. Sample the undeformed glove so that
 * the grain stretches with finger flex. Filter the two scales separately
 * as the camera recedes. Both scales cost no texture or material instance. */
export function leatherGrain(material:T.MeshStandardMaterial, glove = false) {
  chainShaderHook(material,glove ? 'cabin-glove-grain-v1' : 'cabin-leather-grain-v1',(shader)=>{
    injectDeclarations(shader,'common','varying vec3 vHidePosition;','vertex');
    injectAfter(shader,'begin_vertex',glove ? 'vHidePosition=position*0.04;' : 'vHidePosition=position;', 'vertex');
    injectDeclarations(shader,'common',`
      varying vec3 vHidePosition;
      float hideCell(vec3 p) {
        vec3 a=fract(floor(p)*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yxz+19.19);
        return fract((a.x+a.y)*a.z)-.5;
      }
    `,'fragment');
    injectAfter(shader,'color_fragment',`
      float hidePixel=max(length(dFdx(vHidePosition)),length(dFdy(vHidePosition)));
      float hideCoarse=(1.-smoothstep(.0018,.0038,hidePixel))*hideCell(vHidePosition*286.);
      float hideFine=(1.-smoothstep(.00035,.00135,hidePixel))*hideCell(vHidePosition*806.);
      float hideGrain=hideCoarse*.38+hideFine*.62;
      diffuseColor.rgb*=1.+.19*hideGrain;
    `,'fragment');
    injectAfter(shader,'roughnessmap_fragment','roughnessFactor+=.18*hideGrain;', 'fragment');
  });
  return material;
}

/** Arm UVs identify a tailored sleeve inside the main suit material. Other
 * uniform pieces use conventional positive UVs. The cuff and seams remain
 * attached as the arm rolls and the car-specific suit colour changes. */
export function sleeveBinding(material:T.MeshStandardMaterial) {
  chainShaderHook(material,'cabin-sleeve-binding-v1',shader=>{
    injectDeclarations(shader,'common','varying vec2 vSleeve;','vertex');
    injectAfter(shader,'begin_vertex','vSleeve=uv;', 'vertex');
    injectDeclarations(shader,'common','varying vec2 vSleeve;', 'fragment');
    injectAfter(shader,'color_fragment',`
      float sleeveU=-vSleeve.y-1.;
      float sleeveSeam=abs(vSleeve.x);
      float sleeveEdge=max(.001,fwidth(sleeveU));
      float cuffMask=smoothstep(.814-sleeveEdge,.814+sleeveEdge,sleeveU);
      float piping=1.-smoothstep(.009,.011+sleeveEdge,abs(sleeveU-.801));
      float binding=1.-smoothstep(.006,.01+sleeveEdge,abs(sleeveU-.894));
      float stitched=1.-smoothstep(.034,.092+fwidth(sleeveSeam),sleeveSeam);
      if (sleeveU>=0.) {
        diffuseColor.rgb*=1.-.43*stitched;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.019,.025),.74*cuffMask);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.42,.43),.69*piping+.36*binding);
      }
    `, 'fragment');
  });
}
