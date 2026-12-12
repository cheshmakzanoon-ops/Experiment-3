import { preview } from 'vite';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, appendFileSync, readFileSync } from 'node:fs';
const [version, group, script, ...scenes] = process.argv.slice(2);
const outDir = '.cache/studio/bundle-' + version;
const server = await preview({
  configFile: false,
  build: { outDir },
  preview: { port: 5643, host: '127.0.0.1' },
});
const folder = '.cache/studio/' + group;
mkdirSync(folder, { recursive: true });
let failed = false;
async function shoot(config) {
  const {
    name,
    d,
    quality = 'high',
    width = 960,
    height = Math.round((width * 9) / 16),
    steps = 1260,
    lighting = 'day',
    weather = 'clear',
    traffic = true,
    opponents = 2,
    cuts = [{ camera: 'chase' }],
    ...other
  } = config;
  const now = Date.now(),
    log = (...msg) => console.log(name, Math.round((Date.now() - now) / 1000), ...msg);
  const mesa = process.env.SOFTWARE !== 'swift';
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
  const timer = setTimeout(() => browser.close(), 2700000);
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => {
      failed = true;
      log('error', e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('GL_INVALID')) failed = true;
      if (m.type() !== 'warning' || m.text().includes('GL_INVALID'))
        log(m.type(), m.text().slice(-1350));
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.evaluate((args) => window.boot(args), {
      d,
      quality,
      steps,
      lighting,
      weather,
      traffic,
      opponents,
      ...other,
    });
    let f = 0;
    for (const {
      camera = 'chase',
      count = 1,
      warm = 2,
      advance = 2,
      light,
      tag = camera,
    } of cuts) {
      for (let i = 0; i < count; i++) {
        const start = Date.now();
        const { image, ...info } = await page.evaluate((args) => window.shoot(args), {
          camera,
          advance,
          skip: i === 0 ? warm : 0,
          read: true,
          light,
        });
        const id = [name, tag, String(i).padStart(4, '0')].join('-');
        if (info.err) throw Error('WebGL error ' + info.err);
        writeFileSync(folder + '/' + id + '.png', Buffer.from(image.split(',')[1], 'base64'));
        appendFileSync(
          folder + '/frames.jsonl',
          JSON.stringify({ id, ...info, ms: Date.now() - start, version }) + '\n',
        );
        if (i < 2 || i === count - 1 || i % 10 === 0)
          log(id, info.calls, info.triangles, info.status.join(' '), info.size, Date.now() - start);
        f++;
      }
    }
  } catch (e) {
    failed = true;
    log(e);
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
for (const cfg of JSON.parse(readFileSync('.cache/studio/' + script + '.json')))
  if (!scenes.length || scenes.includes(cfg.name)) await shoot(cfg);
await server.close();
process.exitCode = failed ? 1 : 0;
