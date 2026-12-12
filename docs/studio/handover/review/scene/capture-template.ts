import { RacingRenderer } from '../../src/rendering/renderer.ts';
import { graphicsPreset } from '../../src/rendering/options.ts';
import { Simulation } from '../../src/simulation/world.ts';
import { DEFAULT_OPTIONS } from '../../src/simulation/config.ts';
import { F, H, R, RACE_BASE, carBase } from '../../src/simulation/protocol.ts';
import { captureRenderedCanvas } from '../../src/rendering/frame-capture.ts';
import { loadLazyData } from '../../src/core/lazy-data.ts';
import { FestivalRenderer } from '../../src/rendering/open-world/festival-renderer.ts';
import { createWebGLRenderer } from '../../src/rendering/webgl-renderer.ts';
import { OpenWorldSimulation } from '../../src/simulation/open-world/session.ts';
import { openWorld } from '../../src/simulation/open-world/world.ts';
import { regionStructures } from '../../src/simulation/open-world/placement.ts';
import { resolveEvents } from '../../src/simulation/open-world/festival-events.ts';
import TileWorker from '../../src/workers/open-world-tiles.worker.ts?worker&inline';
import { scannedGround } from '../../src/rendering/ground/scan-store.ts';
const tick = () => new Promise((r) => setTimeout(r, 16));
const canvas = document.querySelector('canvas');
canvas.style = 'display:block;width:100vw;height:100vh';
document.body.style.margin = '0';
let view,
  sim,
  a,
  b,
  frames = 0,
  mode;
const o = carBase(0);
const status = () =>
  [
    frames,
    b[H.TIME],
    b[o + F.SPEED],
    b[o + F.G_LAT],
    b[o + F.G_LONG],
    b[o + F.X],
    b[o + F.Y],
    b[o + F.Z],
  ].map((v) => +v.toFixed(3));
window.boot = async function ({
  d,
  quality,
  steps,
  vehicle,
  weather,
  lighting,
  opponents,
  event,
  traffic,
  settings,
  circuit,
  spawn,
}) {
  const graphics = { ...graphicsPreset(quality), ...settings };
  await loadLazyData();
  if (d === 'festival') {
    sim = new OpenWorldSimulation({ traffic, seed: 73021, weather, vehicle, spawn });
    if (event) sim.command({ type: 'travel', event });
    sim.command({ type: 'autopilot', value: true });
    const world = openWorld();
    view = new FestivalRenderer(
      createWebGLRenderer(canvas).renderer,
      canvas,
      world,
      resolveEvents(world),
      regionStructures(world),
      new TileWorker(),
    );
    view.setQuality(quality, graphics);
    view.lighting = lighting;
    await view.loadPhotoVegetation();
    await Promise.all([view.loadAuthoredDetails(), view.loadStreetDetails()]);
  } else {
    const gp = d === 'gp',
      mx = d === 'mx';
    sim = new Simulation({
      ...DEFAULT_OPTIONS,
      mode: 'race',
      weather,
      opponents,
      circuit: circuit || (gp ? 'poggio-alto' : mx ? 'valley-ridge-mx' : 'aurel'),
      vehicles:
        vehicle || gp || mx
          ? Array(opponents + 1).fill(vehicle || (gp ? 'gpr1' : 'mx450'))
          : undefined,
    });
    sim.autoPlayer = true;
    view = await RacingRenderer.create(
      canvas,
      sim.track,
      () => {},
      () => false,
      { quality, graphics, gpGrid: gp },
    );
    view.lighting = lighting;
  }
  for (let i = 0; i < steps; i++) sim.step(1 / 120);
  a = sim.makeFrame();
  b = sim.makeFrame();
  if (d === 'festival') {
    const x = b[o + F.X],
      z = b[o + F.Z];
    for (let i = 0; i < 1600 && (i < 60 || !view.ready(x, z)); i++) {
      view.prestream(x, z);
      await tick();
    }
    if (!view.ready(x, z)) throw Error('terrain unavailable');
  }
  view.resize();
  if (view.photoSky?.enabled) await view.photoSky.ready(b[H.CLOUD], view.lighting);
  if (scannedGround.enabled) await scannedGround.ready();
  let gl = view.renderer.getContext();
  console.log(
    'ready',
    gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    status().join(','),
  );
  if (settings?.profile) {
    const r = view.renderer,
      fn = r.render.bind(r);
    let idx = 0;
    r.render = function (scene, camera) {
      const before = performance.now(),
        priorCalls = r.info.render.calls,
        priorTri = r.info.render.triangles;
      fn(scene, camera);
      const after = performance.now();
      let dest = r.getRenderTarget();
      let label =
        (dest?.texture?.name || dest?.constructor.name || 'screen') +
        ':' +
        (dest?.width || canvas.width) +
        'x' +
        (dest?.height || canvas.height);
      const tris = r.info.render.triangles - priorTri;
      if (tris > 5000 || after - before > 80)
        console.log(
          'draw',
          idx,
          scene.name,
          camera.type,
          label,
          r.info.render.calls - priorCalls,
          tris,
          Math.round(after - before),
        );
      idx++;
    };
  }
  Object.assign(window, { view, sim, b, graphics });
};
window.shoot = async function (params) {
  const { camera, skip, advance, read, light } = params;
  if (light && view.lighting !== light) {
    view.lighting = light;
    if (view.photoSky?.enabled) await view.photoSky.ready(b[H.CLOUD], light);
  }
  if (camera !== mode) {
    mode = camera;
    view.changeCamera(camera);
  }
  for (let f = 0; f <= skip; f++) {
    while (!view.canSubmitFrame()) await tick();
    a.set(b);
    for (let i = 0; i < advance; i++) sim.step(1 / 120);
    sim.writeFrame(b);
    if (frames < 4) console.log('submit', frames, mode, status().join(','));
    view.draw(a, b, 1, advance / 120);
    if (frames < 4)
      console.log(
        'issued',
        frames,
        view.renderer.info.render.calls,
        view.renderer.info.render.triangles,
      );
    frames++;
    if (f === skip) {
      const info = view.renderer.info.render;
      const gl = view.renderer.getContext();
      let result = {
        status: status(),
        calls: info.calls,
        triangles: info.triangles,
        eye: view.camera.position.toArray(),
        fov: view.camera.fov,
        err: gl.getError(),
        size: [canvas.width, canvas.height],
      };
      if (read) {
        const blob = await captureRenderedCanvas(canvas);
        result.image = await new Promise((r) => {
          const reader = new FileReader();
          reader.onload = () => r(reader.result);
          reader.readAsDataURL(blob);
        });
      }
      return result;
    }
    await tick();
  }
};
