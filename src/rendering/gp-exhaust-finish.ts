import * as T from 'three';
import { ROAD_SIDE_CAN } from './gp-exhaust-datums.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** The GP-R1's conical end cap and pressure-formed case meet at two
 * rolled joints. Spend the segments on the silhouette and the weld
 * shoulders. The refracting exhaust plume shares the lip datum. */
export function gpCanProfile() {
  return [
    [0.03, -0.108],
    [0.03, -0.153],
    [0.033, ROAD_SIDE_CAN.lip],
    [0.037, -0.157],
    [0.044, -0.135],
    [0.052, -0.118],
    [0.0538, -0.115],
    [0.0538, -0.11],
    [0.0522, -0.108],
    [0.056, 0.103],
    [0.0569, 0.105],
    [0.0569, 0.109],
    [0.053, 0.128],
    [0.034, 0.15],
  ];
}

/** A belt of oxides around a weld runs from blue/grey through straw
 * into bare titanium. Author it once in local metres so batching cannot
 * slide it onto other metal. No texture or per-pixel interference noise. */
export function gpExhaustTemper(g: T.BufferGeometry, belly = false) {
  const p = g.getAttribute('position');
  const tint = g.getAttribute('color');
  const c = new T.Color();
  const straw = new T.Color(0xf6c681);
  const blue = new T.Color(0x7183ba);
  const violet = new T.Color(0x9768a5);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const wave = Math.sin(6 * Math.atan2(p.getX(i), p.getZ(i)) + 0.85);
    const band = 0.84 + 0.14 * wave;
    c.fromBufferAttribute(tint, i);
    if (belly) {
      if (y > 0.005) c.lerp(blue, band);
      else if (y > 0) c.lerp(straw, band);
    } else if (y < -0.14) {
      c.lerp(straw, 0.52 * band);
    } else if (y <= -0.117) {
      c.lerp(blue, band);
    } else if (y <= -0.109) {
      c.lerp(violet, band * 0.54).multiplyScalar(1.24);
    } else if (y < 0 || y > 0.11) {
      c.lerp(straw, band * 0.65);
    } else if (y > 0.104) {
      c.lerp(blue, band);
    }
    tint.setXYZ(i, c.r, c.g, c.b);
  }
}

/** A dim view of hot gas through the baffle. This is a presentation proxy
 * for exhaust flow, not a stored metal temperature. The outside of the can
 * receives zero radiance at every throttle and all LODs. */
export function gpExhaustFlow(rpm = 0, limit: number, throttle = 0) {
  if (!Number.isFinite(rpm) || !Number.isFinite(throttle) || !(limit > 0)) return 0;
  return (
    T.MathUtils.smoothstep(rpm / limit, 0.47, 0.96) *
    (0.12 + 0.88 * T.MathUtils.clamp(throttle, 0, 1))
  );
}

export function installGpExhaustFlow(material: T.Material, flow: T.IUniform<number>) {
  return chainShaderHook(material, 'gp-exhaust-flow-v1', (shader) => {
    shader.uniforms.gpExhaustFlow = flow;
    injectDeclarations(
      shader,
      'common',
      'attribute float gpBore; varying float vGpBore;',
      'vertex',
    );
    injectAfter(shader, 'begin_vertex', 'vGpBore = gpBore;', 'vertex');
    injectDeclarations(
      shader,
      'common',
      'uniform float gpExhaustFlow; varying float vGpBore;',
      'fragment',
    );
    injectAfter(
      shader,
      'emissivemap_fragment',
      'totalEmissiveRadiance += vec3(.32,.036,.004) * gpExhaustFlow * vGpBore;',
      'fragment',
    );
  });
}
