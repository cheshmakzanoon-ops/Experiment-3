/** Local-only Vite entry for scripts/discipline-look.mjs. No game or QA hooks. */
import { RacingRenderer } from '../../src/rendering/renderer.ts';
import { graphicsPreset, isQualityPreset } from '../../src/rendering/options.ts';
import { Simulation } from '../../src/simulation/world.ts';
import { DEFAULT_OPTIONS } from '../../src/simulation/config.ts';
import { F, H, carBase } from '../../src/simulation/protocol.ts';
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

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 30));
async function capture(discipline: string, quality: string, mode: string, steps: number) {
  const canvas = document.querySelector('canvas');
  if (!canvas || !isQualityPreset(quality) || (mode !== 'chase' && mode !== 'cockpit')) {
    throw new Error('Invalid capture setup');
  }
  canvas.style.cssText = 'display:block;width:100vw;height:100vh';
  document.body.style.margin = '0';
  const graphics = graphicsPreset(quality);
  await loadLazyData();
  let sim: Simulation | OpenWorldSimulation;
  let view: RacingRenderer | FestivalRenderer;
  if (discipline === 'festival') {
    sim = new OpenWorldSimulation({ traffic: false, seed: 73021 });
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
    view.lighting = 'day';
    await view.loadPhotoVegetation();
    await Promise.all([view.loadAuthoredDetails(), view.loadStreetDetails()]);
  } else {
    const gp = discipline === 'gp',
      mx = discipline === 'mx';
    sim = new Simulation({
      ...DEFAULT_OPTIONS,
      mode: 'race',
      opponents: 2,
      circuit: gp ? 'poggio-alto' : mx ? 'valley-ridge-mx' : 'aurel',
      vehicles: gp || mx ? Array(3).fill(gp ? 'gpr1' : 'mx450') : undefined,
    });
    sim.autoPlayer = true;
    const renderer = await RacingRenderer.create(
      canvas,
      sim.track,
      () => {},
      () => false,
      { quality, graphics, gpGrid: gp },
    );
    if (!renderer) throw new Error('Circuit construction cancelled');
    view = renderer;
  }
  for (let i = 0; i < steps; i++) sim.step(1 / 120);
  const a = sim.makeFrame(),
    b = sim.makeFrame();
  if (view instanceof FestivalRenderer) {
    const x = b[carBase(0) + F.X],
      z = b[carBase(0) + F.Z];
    for (let i = 0; i < 600 && (i < 25 || !view.ready(x, z)); i++) {
      view.prestream(x, z);
      await tick();
    }
    if (!view.ready(x, z)) throw new Error('Terrain unavailable');
  }
  view.resize();
  if (view.photoSky.enabled) await view.photoSky.ready(b[H.CLOUD], view.lighting);
  if (scannedGround.enabled) await scannedGround.ready();
  console.log('Ready at', b[H.TIME], 'seconds,', b[carBase(0) + F.SPEED], 'm/s');
  view.changeCamera(mode);
  // Advance the actual presentation history. Capture the third draw before
  // the browser can discard the back buffer, as in the game's photo mode.
  for (let f = 0; f < 3; f++) {
    while (!view.canSubmitFrame()) await tick();
    a.set(b);
    sim.step(1 / 120);
    sim.step(1 / 120);
    sim.writeFrame(b);
    view.draw(a, b, 1, 1 / 60);
    console.log('Frame', f + 1, 'draws', view.renderer.info.render.calls);
    if (f < 2) await tick();
  }
  const blob = await captureRenderedCanvas(canvas);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
Object.assign(window, { capture });
