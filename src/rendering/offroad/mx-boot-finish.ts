import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { gateMxDetail } from './mx-quality.ts';

/**
 * Paint in the continuous boot last before the ankle skin bends. The top
 * binding sits above the buckle at 273 mm. The heel cup rolls into a
 * narrow rubber rand on the toe. No UV re-wrap or separate patch mesh.
 */
export function installMxBootFinish(
  shell: T.MeshStandardMaterial, primary: number, accent: number,
) {
  gateMxDetail(shell);
  const team = new T.Color(primary), trim = new T.Color(accent);
  chainShaderHook(shell, 'mx-boot-guard-v1', shader => {
    shader.uniforms.mxBootTeam = { value: team };
    shader.uniforms.mxBootTrim = { value: trim };
    injectDeclarations(shader, 'common', 'varying vec3 vMxLast;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vMxLast = position;', 'vertex');
    injectDeclarations(shader, 'common', /* glsl */ `
      varying vec3 vMxLast;
      uniform vec3 mxBootTeam, mxBootTrim;
      float mxBootRough = 0.;
      float mxBootBand(float d, float r, float aa) {
        return 1. - smoothstep(max(0., r-aa), r+aa, abs(d));
      }`, 'fragment');
    injectAfter(shader, 'color_fragment', /* glsl */ `{
      vec3 last = vec3(abs(vMxLast.x), -vMxLast.y, vMxLast.z);
      float h = last.y, z = last.z;
      float pixel = max(.00035, max(length(dFdx(last)), length(dFdy(last))) * .72);
      float fine = 1. - smoothstep(.0015, .011, pixel);
      float side = smoothstep(.026, .051, last.x);
      vec3 rubber = vec3(.025,.028,.031);
      vec3 team = .88 * mxBootTeam + .12 * rubber;
      float binding = h + .19 * z;
      float cuff = smoothstep(.29 - pixel, .29 + pixel, binding);
      float selvedge = mxBootBand(binding - .293, .0028, pixel);
      float tibia = smoothstep(.114, .17, h) * (1. - smoothstep(.259, .292, h));
      // Narrow coloured stiffener beneath the lateral catches with
      // diagonal flex gutters running back into the Achilles panel.
      float yoke = z + .018 + .07 * (h-.17);
      float rail = side * tibia * mxBootBand(yoke, .018, pixel);
      float hinge = length(vec2(h - .065, z + .013));
      float pivot = mxBootBand(hinge - .032, .003, pixel) * side;
      float sole = h + .017 - .008 * smoothstep(.091, .154, z);
      float heel = 1. - smoothstep(-.058 - pixel, -.058 + pixel, z + .59 * (h - .018));
      float rand = 1. - smoothstep(.012 - pixel, .012 + pixel, sole);
      float grip = max(rand, heel * (1. - smoothstep(.069,.088,h)));
      float facing = smoothstep(.09, .148, z);
      vec3 dye = mix(diffuseColor.rgb, team, max(cuff, rail) * .92);
      dye = mix(dye, mxBootTrim, .84 * max(selvedge, pivot));
      dye = mix(dye, rubber, .94 * grip);
      mxBootRough = .13 * grip - .15 * max(cuff, rail);
      #ifdef MX_HIGH_DETAIL
        float slits = mxBootBand(fract((h-.4*z)*86.)-.5, .19, pixel*86.);
        float flex = slits * rail * fine;
        dye *= 1. - .53 * flex;
        mxBootRough += .14 * flex;
        // Scuffed satin finish along the exposed last. Tangential marks
        // are intentionally small and fade before reaching a pixel.
        float nick = .5 + .5 * sin(1690.*h + 183.*z + 9.*sin(57.*z + 193.*h));
        float scuff = max(facing, heel) * fine * (.18 + .58 * nick*nick);
        dye = mix(dye, vec3(.36,.31,.244), .31 * scuff);
        mxBootRough += .12 * scuff;
      #endif
      diffuseColor.rgb = dye;
    }`, 'fragment');
    injectAfter(shader, 'roughnessmap_fragment',
      'roughnessFactor = clamp(roughnessFactor + mxBootRough, .36, .99);', 'fragment');
  });
}
