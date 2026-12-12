// Local engineering pass, recording each geometry submission *instead of*
// rasterising. Diagnostic data only. This script exports no images.
import { preview } from 'vite';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const [version, ...ids] = process.argv.slice(2);
const dir = '.cache/studio/audit-' + version;
mkdirSync(dir, { recursive: true });
const server = await preview({
  configFile: false,
  build: { outDir: '.cache/studio/bundle-' + version },
  preview: { host: '127.0.0.1', port: 5841 },
});
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: [
    '--use-gl=angle',
    '--use-angle=gl-egl',
    '--ignore-gpu-blocklist',
    '--gpu-watchdog-timeout-seconds=120',
  ],
  env: {
    ...process.env,
    LIBGL_ALWAYS_SOFTWARE: '1',
    EGL_PLATFORM: 'surfaceless',
    LP_NUM_THREADS: '1',
    MESA_SHADER_CACHE_DIR: process.cwd() + '/.cache/studio/mesa-shaders',
  },
});
const cond = [
  ['formula', 'high', 1260],
  ['formula', 'low', 1260],
  ['gp', 'high', 2000],
  ['mx', 'high', 1776],
  ['festival', 'high', 640],
];
for (const [d, quality, steps] of cond) {
  const key = d + '-' + quality;
  if (ids.length && !ids.includes(key)) continue;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const start = Date.now();
  page.on('pageerror', (err) => console.log('ERROR', key, err.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('ready'))
      console.log(key, m.type(), m.text().slice(-190));
  });
  const timer = setTimeout(() => page.close(), 600000);
  try {
    await page.goto(server.resolvedUrls.local[0]);
    await page.evaluate((args) => window.boot(args), {
      d,
      quality,
      steps,
      lighting: 'day',
      weather: 'clear',
      traffic: true,
      opponents: 2,
    });
    console.log(key, 'ready', Math.round((Date.now() - start) / 1000));
    const records = await page.evaluate(async () => {
      const r = window.view.renderer,
        passes = [],
        calls = [];
      let pass = -1;
      r.renderBufferDirect = (cam, scene, geo, mat, o, grp) => {
        const range = geo.drawRange,
          start = Math.max(0, range.start, grp?.start ?? 0),
          end = Math.min(
            range.start + range.count,
            grp ? grp.start + grp.count : Infinity,
            geo.index?.count ?? geo.attributes.position?.count ?? 0,
          );
        const instances = o.isInstancedMesh
          ? o.count
          : geo.isInstancedBufferGeometry
            ? Math.min(geo._maxInstanceCount ?? Infinity, geo.instanceCount)
            : 1;
        const triangles = Math.floor(Math.max(0, end - start) / 3) * instances,
          path = [];
        let obj = o;
        while (obj) {
          if (obj.name) path.unshift(obj.name);
          obj = obj.parent;
        }
        const bs = geo.boundingSphere;
        calls.push([
          pass,
          cam.type,
          triangles,
          instances,
          o.id,
          geo.id,
          mat.id,
          path.join('/'),
          mat.name,
          bs?.radius,
          o.layers.mask,
          cam.position.distanceTo(o.position),
          mat.type,
          geo.attributes.position?.count,
          mat.transparent,
        ]);
      };
      const render = r.render.bind(r);
      r.render = (scene, camera) => {
        const target = r.getRenderTarget(),
          width = target?.width ?? r.domElement.width,
          height = target?.height ?? r.domElement.height;
        pass = passes.length;
        passes.push([pass, scene.name, camera.type, target?.texture?.name, width, height]);
        return render(scene, camera);
      };
      const marks = [];
      for (const camera of ['chase', 'chase', 'cockpit', 'trackside']) {
        const s = performance.now(),
          first = calls.length,
          from = passes.length;
        if (window.view.constructor.name === 'FestivalRenderer' && camera === 'trackside') break;
        const x = await window.shoot({ camera, advance: 2, skip: 0, read: false });
        marks.push({
          camera,
          first,
          from,
          end: calls.length,
          ms: performance.now() - s,
          eye: x.eye,
        });
      }
      return { marks, calls, passes };
    });
    writeFileSync(dir + '/' + key + '.json', JSON.stringify(records));
    for (const { camera, first, end, ms } of records.marks)
      console.log(
        key,
        camera,
        end - first,
        records.calls.slice(first, end).reduce((a, b) => a + b[2], 0),
        Math.round(ms),
      );
  } catch (e) {
    console.log(key, e.message.slice(-830));
    process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    await page.close();
  }
}
await browser.close();
await server.close();
