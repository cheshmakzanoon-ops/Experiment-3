import * as T from 'three';
import { Random } from '../../core/math.ts';
import { liveryScheme } from '../car-livery.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import type { MxCrowdPass } from './mx-crowd-pass.ts';
import { STADIUM } from './stadium-dimensions.ts';

const TEAMS = 8;
const COLUMNS = 4;

/** The same entrants and numbers as the bike plates. Four 256px panels per
 * row leave a bleed margin so the other team's dye cannot cross a seam. */
function supporterInk() {
  if (typeof document === 'undefined') {
    const fallback = new T.DataTexture(new Uint8Array([213, 177, 103, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('MX supporter artwork requires canvas');
  for (let id = 0; id < TEAMS; id++) {
    const { primary, secondary, accent, title } = liveryScheme(id);
    c.save();
    c.translate((id % COLUMNS) * 256, Math.floor(id / COLUMNS) * 128);
    c.fillStyle = primary;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = secondary;
    c.fillRect(0, 90, 256, 38);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(137, 0);
    c.lineTo(96, 128);
    c.lineTo(0, 128);
    c.fill();
    c.fillStyle = accent;
    c.fillRect(0, 9, 256, 4);
    c.fillRect(0, 111, 256, 6);
    c.save();
    c.transform(1, 0, -0.21, 1, 0, 0);
    c.font = '900 91px Arial, sans-serif';
    c.fillText(String(id + 2).padStart(2, '0'), 36, 94, 86);
    c.fillStyle = '#faf4e2';
    c.font = '900 43px Arial, sans-serif';
    c.fillText('GO!', 150, 67, 78);
    c.restore();
    c.fillStyle = '#faf4e2';
    c.font = 'bold 16px Arial, sans-serif';
    c.fillText(title, 125, 106, 110);
    c.restore();
  }
  const ink = new T.CanvasTexture(canvas);
  ink.colorSpace = T.SRGBColorSpace;
  ink.anisotropy = 4;
  return ink;
}

/** Supporter cloth tied to the intermediate and back guardrails. Pins stay
 * wrapped over the actual top tube. Airflow and the crowd's local reaction
 * only lift the hanging skirt, with a travelling fold from the loose edge. */
export function mxSupporterRail(
  floor: T.Box3,
  pass: MxCrowdPass,
  clock: T.IUniform<T.Vector2>,
) {
  const vertices: number[] = [], uvs: number[] = [], folds: number[] = [], indices: number[] = [];
  const centre = floor.getCenter(new T.Vector3()), size = floor.getSize(new T.Vector3());
  const random = new Random(190418);
  const cols = 12, rows = 6;
  for (const tier of [9, STADIUM.tiers - 1]) {
    const upper = tier >= 10;
    const reach = tier * STADIUM.depth + (upper ? STADIUM.concourse : 0);
    const y = floor.min.y + (tier + 1) * STADIUM.rise + (upper ? 1.6 : 0) + 1.03;
    for (let side = 0; side < 4; side++) {
      const across = side % 2 === 1;
      const n = new T.Vector3(Math.sin(side * Math.PI / 2), 0, Math.cos(side * Math.PI / 2));
      const offset = (across ? size.x : size.z) / 2 + reach + STADIUM.depth / 2 - 0.56;
      const extent = (across ? size.z : size.x) + reach * 2;
      const bays = Math.floor(extent / 19);
      for (let bay = 0; bay < bays; bay++) {
        if (random.next() < 0.32) continue;
        const position = ((bay + 0.21 + random.next() * 0.58) / bays - 0.5) * extent;
        const id = Math.floor(random.next() * TEAMS);
        const w = 1.74 + random.next() * 1.28, h = Math.min(1.13, w * 0.41);
        const sag = 0.034 + random.next() * 0.075, phase = random.next() * 6.28;
        const base = vertices.length / 3;
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
          const u = i / cols, v = j / rows;
          const pin = Math.sin(Math.PI * u);
          const crease = Math.sin(phase + u * 23 + v * (u - 0.5) * 3);
          // A shallow arc over the tube rolls into vertical folds.
          const z = -offset + (j === 0 ? -0.014 : 0.075 + v * (0.084 + crease * 0.064));
          const x = position + (u - 0.5) * w * (1 - 0.071 * v * v);
          const drop = j === 0 ? -0.041 : ((j - 1) / (rows - 1)) * h + pin * sag;
          vertices.push(centre.x + n.z * x + n.x * z, y - drop, centre.z - n.x * x + n.z * z);
          uvs.push((id % COLUMNS + 0.018 + 0.964 * u) / COLUMNS,
            1 - (Math.floor(id / COLUMNS) + 0.028 + 0.944 * v) / 2);
          folds.push(n.x, n.z, Math.max(0, (j - 1) / (rows - 1)) ** 1.5, phase + u * 5.3);
          if (i < cols && j < rows) {
            const k = base + j * (cols + 1) + i, b = k + cols + 1;
            indices.push(k, b, k + 1, k + 1, b, b + 1);
          }
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute('mxRailFold', new T.Float32BufferAttribute(folds, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.12;
  const map = supporterInk();
  const material = new T.MeshStandardMaterial({
    map, roughness: 0.9, metalness: 0, name: 'Arena Nord supporter cotton',
  });
  chainShaderHook(material, 'mx-rail-fabric-v1', shader => {
    shader.uniforms.mxRailA = pass.a;
    shader.uniforms.mxRailB = pass.b;
    shader.uniforms.mxRailClock = clock;
    injectDeclarations(shader, 'common', `
      attribute vec4 mxRailFold;
      uniform vec4 mxRailA, mxRailB;
      uniform vec2 mxRailClock;
      float mxRailCheer(vec4 rider) {
        vec2 d = rider.xy - position.xz;
        return rider.z * (1. - smoothstep(.02, .66, dot(d,d) * rider.w));
      }`, 'vertex');
    injectAfter(shader, 'begin_vertex', `{
      float cheer = min(1., mxRailCheer(mxRailA) + mxRailCheer(mxRailB));
      float wave = sin(mxRailFold.w - 3. * mxRailClock.x + sin(mxRailClock.y + mxRailFold.z));
      float lift = mxRailFold.z * (.024 + .072 * cheer) * (.5 + .5 * wave);
      transformed.xz += mxRailFold.xy * lift;
      transformed.y += .46 * lift;
    }`, 'vertex');
    injectAfter(shader, 'lights_fragment_end', `
      // The reverse of the cloth catches the lit panel immediately behind it.
      reflectedLight.indirectDiffuse += material.diffuseColor * vec3(.24, .26, .29);
    `, 'fragment');
  });
  const mesh = new T.Mesh(g, material);
  mesh.name = 'Arena Nord supporter flags tied to grandstand rails';
  mesh.receiveShadow = true;
  return mesh;
}
