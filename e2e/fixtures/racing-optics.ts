import * as T from 'three';
import { createHeatHazeUniforms, HEAT_HAZE_GLSL } from '../../src/rendering/heat-haze.ts';
import {
  applyPaintFinish,
  installPaintFlakes,
  installPaintObservation,
  installRaceGrime,
  setPaintObservation,
} from '../../src/rendering/paint-finish.ts';

const w = 432,
  h = 240;
function changed(a: Uint8Array, b: Uint8Array, threshold = 0) {
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (
      Math.max(
        Math.abs(a[i] - b[i]),
        Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]),
      ) > threshold
    )
      count++;
  }
  return count;
}

/** Isolate the production clear coat and exhaust paths under fixed lighting.
 * No film grain, camera jitter, post AA or other sources of frame variation. */
export function capture() {
  const renderer = new T.WebGLRenderer();
  renderer.setSize(w, h);
  const gl = renderer.getContext();
  const panel = new T.Scene();
  const camera = new T.OrthographicCamera(-0.144, 0.144, 0.08, -0.08, 0.01, 4);
  camera.position.set(0, 0, 2.8);
  const paint = new T.MeshPhysicalMaterial({ color: 0xb52118 });
  applyPaintFinish(paint, 'metallic');
  installPaintFlakes(paint, 1, 0.002);
  installRaceGrime(paint);
  installPaintObservation(paint);
  const support = new T.CylinderGeometry(0.34, 0.34, 0.25, 160, 1, true);
  support.translate(0, 0, 1.8);
  const key = new T.DirectionalLight(0xfff8ef, 3.7);
  key.position.set(0.26, 0.04, 1);
  const fill = new T.DirectionalLight(0xb8d6ff, 2.1);
  fill.position.set(-0.65, -0.09, 0.9);
  panel.add(new T.Mesh(support, paint), key, fill, new T.HemisphereLight(0xdeadbf, 0xb5a7af, 1.1));
  const draw = (scene: T.Scene) => {
    renderer.render(scene, camera);
    const buffer = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    return buffer;
  };
  const observe = (wet: number, t: number, front = 1, rear = 1, spray = 0) => {
    setPaintObservation(paint, wet, front, rear, t, 48, spray);
    return draw(panel);
  };
  const dry = observe(0, 2);
  const rain = observe(1, 2);
  const image = renderer.domElement.toDataURL();
  const panelReport = {
    wet: changed(dry, rain, 1),
    flowing: changed(rain, observe(1, 2.27), 2),
    repeated: changed(rain, observe(1, 2)),
    dry: changed(dry, observe(0, 3)),
    sprayOnUpperNose: changed(dry, observe(0, 2, 1, 1, 1)),
    front: changed(dry, observe(0, 2, 0), 1),
    rear: changed(dry, observe(0, 2, 1, 0)),
  };
  // Encode the actual UV displacement as RG. Bound adjacent-pixel changes
  // on a flat receiver. Pixel-jittered ray integration has isolated spikes.
  const haze = createHeatHazeUniforms();
  haze.hazeOrigin.value[0].set(0, 0, -4, 0.14);
  haze.hazeAxis.value[0].set(0, 0.12, 1, 4);
  haze.hazeAxis.value[0].z = Math.sqrt(1 - 0.12 * 0.12);
  haze.hazeParam.value[0].set(1, 0.16, 0, 0);
  haze.hazeCount.value = 1;
  haze.hazePixels.value = 1;
  const depth = { value: -6 };
  const material = new T.ShaderMaterial({
    uniforms: { ...haze, depth, colorResolution: { value: new T.Vector2(w, h) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vUv;
      uniform vec2 colorResolution;
      uniform float depth;
      vec3 viewAtZ(vec2 p,float z){return vec3((p-.5)*vec2(.68,.38)*(-z),z);}
      float viewZAt(vec2 p){return depth;}
      ${HEAT_HAZE_GLSL}
      void main(){gl_FragColor=vec4(vec2(.5)+(heatHazeUv(vUv,depth)-vUv)*colorResolution*.48,0.,1.);}
    `,
  });
  const quad = new T.PlaneGeometry(2, 2);
  const shot = new T.Scene();
  shot.add(new T.Mesh(quad, material));
  const flow = (time: number, z = -6) => {
    depth.value = z;
    haze.hazeTime.value = time;
    return draw(shot);
  };
  const source = flow(2);
  let jump = 0,
    samples = 0,
    high = 0;
  for (let y = 1; y < h; y++)
    for (let x = 1; x < w; x++) {
      for (let k = 0; k < 2; k++) {
        const i = (x + y * w) * 4 + k;
        if (Math.abs(source[i] - 128) < 4) continue;
        samples++;
        const difference = Math.max(
          Math.abs(source[i] - source[i - 4]),
          Math.abs(source[i] - source[i - 4 * w]),
        );
        jump = Math.max(jump, difference);
        if (difference > 16) high++;
      }
    }
  const exhaust = {
    samples,
    jump,
    high,
    moving: changed(source, flow(2.05), 3),
    same: changed(source, flow(2)),
    blocked: changed(flow(1, -0.03), flow(3, -0.03)),
  };
  support.dispose();
  quad.dispose();
  paint.dispose();
  material.dispose();
  const error = gl.getError();
  renderer.dispose();
  return { image, exhaust, panelReport, error };
}
