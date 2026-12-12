import type * as T from 'three';
import { chainShaderHook, injectAfter, injectBefore, injectDeclarations } from '../studio/shader-hooks.ts';
import { gateMxDetail } from './mx-quality.ts';

/**
 * A few centimetres of fractured sod sit on the blade-built shoulder.
 * The soil's photographed aggregate stays underneath. The two closest
 * seeds give the distance to the crack as well as a bounded slope, so a
 * grazing view does not amplify a hard albedo cut into a black pixel.
 */
export function installMxBankCrust(material: T.MeshPhysicalMaterial) {
  gateMxDetail(material);
  chainShaderHook(material, 'mx-windrow-fracture-v1', shader => {
    injectDeclarations(shader, 'common', `
      attribute float mxLooseLift;
      varying float vMxLooseLift;`, 'vertex');
    injectAfter(shader, 'begin_vertex', 'vMxLooseLift = mxLooseLift;', 'vertex');
    injectDeclarations(shader, 'common', /* glsl */ `
      varying float vMxLooseLift;
      float mxCrustToe = 0.;
      vec2 mxCrustSlope = vec2(0.);
      vec3 mxCrustSeed(vec2 tile) {
        vec3 h = fract(tile.xyx * vec3(.1031, .1030, .0973));
        h += dot(h, h.yzx + 33.33);
        return fract((h.xxy + h.yzz) * h.zyx);
      }
      vec4 mxCrustFacet(vec2 ground, float pixel) {
        vec2 p = mat2(.8, -.6, .6, .8) * ground * 15.8;
        vec2 cell = floor(p), f = fract(p);
        float d = 6., nextD = 6., tone = .5;
        vec2 slope = vec2(0.);
        for (int j = -1; j <= 1; ++j) {
          for (int i = -1; i <= 1; ++i) {
            vec2 offset = vec2(float(i), float(j));
            vec3 seed = mxCrustSeed(cell + offset);
            vec2 dist = f - offset - .11 - .78 * seed.xy;
            float distance2 = dot(dist, dist);
            if (distance2 < d) {
              nextD = d;
              d = distance2;
              tone = seed.z;
              slope = dist;
            } else nextD = min(nextD, distance2);
          }
        }
        float gap = min(.8, .011 + pixel * 5.);
        float crust = smoothstep(.0, gap + .117, nextD - d);
        float crown = crust * (1. - smoothstep(.02, .72, d));
        float shade = mix(.68, 1.24, tone) * (.6 + .43 * crust + .19 * crown);
        vec2 normal = mat2(.8, .6, -.6, .8) * slope;
        return vec4(normal * (.36 + .46 * crust), shade, crown * .56 + tone * .44);
      }`, 'fragment');
    injectAfter(shader, 'color_fragment', /* glsl */ `{
      vec2 ground = vApexWorld.xz + vApexWorld.y * vec2(.23, -.19);
      vec2 footprint = fwidth(ground);
      float pixel = max(footprint.x, footprint.y);
      float range = 1. - smoothstep(.009, .043, pixel);
      vec3 bed = mxCrustSeed(floor(ground * 31.));
      #ifdef MX_HIGH_DETAIL
        if (range > .002) {
          vec4 facet = mxCrustFacet(ground, pixel);
          diffuseColor.rgb *= mix(1., facet.z, range);
          mxCrustSlope = range * facet.xy;
          bed.x = mix(bed.x, facet.w, .8);
        }
      #endif
      // Shallow earth breaks off at the toe. Cover vanishes continuously
      // into the measured terrain height, in centimetres, before distant
      // subpixel fragments can start crawling between frames.
      float toe = 1. - smoothstep(.002, .061, vMxLooseLift);
      mxCrustToe = range * (.018 * (1. - bed.x) - .0035);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.78, .73, .69), toe);
    }`, 'fragment');
    injectAfter(shader, 'normal_fragment_maps', /* glsl */ `{
      vec3 tilt = mat3(viewMatrix) * vec3(mxCrustSlope.x, 0., mxCrustSlope.y);
      normal = normalize(normal + tilt - normal * dot(normal, tilt));
    }`, 'fragment');
    injectBefore(shader, 'opaque_fragment',
      'if (vMxLooseLift < mxCrustToe) discard;', 'fragment');
  });
}
