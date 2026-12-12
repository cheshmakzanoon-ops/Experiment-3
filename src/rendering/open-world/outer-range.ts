import * as T from 'three';
import { fbm, ridged, valueNoise } from '../../simulation/open-world/noise.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import { OW_NOISE_GLSL } from './terrain-material.ts';

const sectors = 896;
const rows = 18;
const arch = 2.12;
const smooth = T.MathUtils.smoothstep;

/** An inland watershed wraps around the *outside* of the 8 km region.
 * The near lip starts under the streamed horizon hills. A folded plan
 * and two separate crest lines give the valley parallax in far chase.
 * There are no mountains across the open southern sea. */
export function outerRangeGeometry(region: OpenWorld['region']) {
  const count = (sectors + 1) * (rows + 1);
  const vertices = new Float32Array(count * 3);
  const index = new Uint16Array(sectors * rows * 6);
  const seed = region.seed + 173;
  let offset = 0;
  for (let i = 0; i <= sectors; i++) {
    const azimuth = (i / sectors - 0.5) * 2 * arch;
    const x = Math.sin(azimuth),
      z = Math.cos(azimuth);
    // A rounded square keeps the range behind the coast's east and west
    // ends even for a camera in a corner of the world.
    const norm = (x ** 6 + z ** 6) ** (1 / 6);
    const sx = x / norm,
      sz = z / norm;
    const curve = valueNoise(sx * 2.2, sz * 2.2, seed);
    const turn = valueNoise(sx * 3.71, sz * 3.71, seed + 1);
    for (let j = 0; j <= rows; j++) {
      const k = j * (sectors + 1) + i;
      const t = j / rows;
      const distance = region.half + 1510 + 6500 * t + curve * 450 + Math.sin(t * 8) * turn * 260;
      const px = sx * distance,
        pz = sz * distance;
      const coast = smooth(pz, -3190, 3140) * (1 - smooth(Math.abs(azimuth), 1.75, arch));
      const shoulder = Math.exp(-(((t - 0.27 - 0.071 * turn) / 0.21) ** 2));
      const ridge = Math.exp(-(((t - 0.748 - 0.149 * curve) / 0.223) ** 2));
      const relief = ridged((px + pz * 0.22) / 2680, (pz - px * 0.39) / 1985, seed + 53, 5);
      const folds = fbm(px / 1625, pz / 2760, seed + 147, 4);
      // Broad massifs and low saddles carry the distant skyline. Erosion
      // folds have more influence on the exposed inland faces than at sea.
      const hills = fbm((px + pz * 0.36) / 5950, (pz - px * 0.17) / 4150, seed + 61, 3);
      const massif = smooth(hills, -0.231, 0.266);
      const elevation =
        106 + shoulder * (337 + 251 * massif - 79 * turn) + ridge * (630 + 1114 * massif);
      const base = smooth(t, 0, 0.215) * (1 - smooth(t, 0.897, 1));
      const altitude =
        (elevation * (0.737 + 0.34 * relief + 0.254 * folds) + 54 * relief) * base * coast;
      vertices[k * 3] = px;
      vertices[k * 3 + 1] = region.seaLevel - 41 + altitude;
      vertices[k * 3 + 2] = pz;
      if (i < sectors && j < rows) {
        const b = k + sectors + 1;
        index[offset++] = k;
        index[offset++] = b;
        index[offset++] = k + 1;
        index[offset++] = k + 1;
        index[offset++] = b;
        index[offset++] = b + 1;
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(vertices, 3));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function outerRange(world: OpenWorld) {
  const material = new T.MeshStandardMaterial({ roughness: 0.91 });
  chainShaderHook(material, 'festival-outer-range-v1', (shader) => {
    injectAfter(shader, 'common', 'varying vec3 vRange;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vRange = position;', 'vertex');
    injectAfter(shader, 'common', `varying vec3 vRange;\n${OW_NOISE_GLSL}`, 'fragment');
    injectAfter(
      shader,
      'color_fragment',
      `
{
  vec3 worldUp = normalize((vec4(vNormal,0.) * viewMatrix).xyz);
  float altitude = vRange.y;
  float slope = 1.-clamp(worldUp.y,0.,1.);
  vec2 plane = vec2(vRange.x*.68-vRange.z*.74,altitude);
  float strata = owFbm(plane*.0038+vRange.xz*.0005,1.);
  float waterline = owNoise(vRange.xz*.003+17.);
  float crag = owNoise(plane*vec2(.035,.071)+strata*1.48);
  float stone = smoothstep(.045,.37,slope+.19*(strata-.43));
  float canopy = 1.-smoothstep(473.,881.,altitude+191.*strata+235.*slope);
  vec3 forest = mix(vec3(.042,.074,.066),vec3(.081,.132,.101),waterline);
  vec3 alpine = mix(vec3(.101,.147,.132),vec3(.154,.184,.152),strata);
  vec3 shale = mix(vec3(.083,.102,.131),vec3(.194,.203,.214),strata);
  vec3 slopeColour = mix(mix(alpine,forest,canopy),shale,stone);
  // Shaded gullies retain streaks of old snow on the high north faces.
  float line = altitude-1428.+(strata-.5)*518.+(waterline-.5)*285.-slope*616.;
  float ice = smoothstep(-26.,93.,line+(crag-.5)*169.);
  slopeColour *= .76+.38*strata+.117*crag;
  diffuseColor.rgb = mix(slopeColour,vec3(.53,.62,.698)*(.789+.21*crag),ice);
}
`,
      'fragment',
    );
  });
  const mesh = new T.Mesh(outerRangeGeometry(world.region), material);
  mesh.name = 'Solvane • outer watershed';
  mesh.matrixAutoUpdate = false;
  return mesh;
}
