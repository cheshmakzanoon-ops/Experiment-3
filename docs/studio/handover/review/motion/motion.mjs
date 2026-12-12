import { build } from 'vite';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const [id = 'trial', frames = '0,48,95', res = '768', ...seq] = process.argv.slice(2);
const root = '.cache/studio',
  dir = root + '/motion-' + id;
mkdirSync(dir, { recursive: true });
const out = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    lib: { entry: root + '/motion-view.ts', name: 'Studio', formats: ['iife'] },
  },
});
const chunk = (Array.isArray(out) ? out[0] : out).output.find((o) => o.type === 'chunk');
const server = createServer((req, res) => {
  const path = req.url;
  if (/^\/(gp|formula|mx|festival)\.(json|f32)$/.test(path))
    return res.end(readFileSync(root + '/motion' + path));
  res.end('<!doctype html><body></body>');
}).listen(0, '127.0.0.1');
const mesa = process.env.GPU === 'mesa';
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: [
    '--use-gl=angle',
    mesa ? '--use-angle=gl-egl' : '--use-angle=swiftshader',
    mesa ? '--ignore-gpu-blocklist' : '--enable-unsafe-swiftshader',
    '--gpu-watchdog-timeout-seconds=120',
  ],
  env: {
    ...process.env,
    LIBGL_ALWAYS_SOFTWARE: '1',
    EGL_PLATFORM: 'surfaceless',
    LP_NUM_THREADS: '2',
    MESA_SHADER_CACHE_DIR: process.cwd() + '/.cache/studio/mesa-shaders',
  },
});
let failed = false;
const start = Date.now();
for (const d of seq.length ? seq : ['gp', 'formula', 'mx', 'festival']) {
  const page = await browser.newPage();
  const trace = (...args) => console.log(Math.round((Date.now() - start) / 1000), d, ...args);
  page.on('console', (m) => {
    if (m.type() === 'error') {
      failed = true;
      trace(m.text().slice(-1200));
    }
  });
  page.on('pageerror', (e) => {
    failed = true;
    trace(e.message);
  });
  try {
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.addScriptTag({ content: chunk.code });
    await page.evaluate(
      async ([d, width]) => {
        window.shot = await Studio.sceneFor(d, width, (width * 9) / 16);
      },
      [d, +res],
    );
    trace('ready');
    for (const i of frames === 'all'
      ? Array.from({ length: 96 }, (_, i) => i)
      : frames.split(',').map(Number)) {
      const v = await page.evaluate((i) => window.shot(i), i);
      if (v.err) throw Error('GL error ' + v.err);
      writeFileSync(
        dir + '/' + d + '-' + String(i).padStart(3, '0') + '.png',
        Buffer.from(v.url.split(',')[1], 'base64'),
      );
      if (i % 8 === 0 || frames !== 'all' || i === 95) trace(i, v.calls, v.triangles);
    }
  } catch (e) {
    failed = true;
    trace(e.message.slice(-950));
  } finally {
    await page.close();
  }
}
await browser.close();
server.close();
if (failed) process.exitCode = 1;
