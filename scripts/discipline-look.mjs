/** Run from repo root. This builds an isolated fixture. The release entry and dist stay untouched.
 * CHROMIUM_PATH=/usr/bin/chromium node scripts/discipline-look.mjs after formula,gp,mx,festival high chase 1260
 */
import { build, preview } from 'vite';
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const [
  label = 'review',
  events = 'formula,gp,mx,festival',
  quality = 'high',
  mode = 'chase',
  start = '1260',
] = process.argv.slice(2);
const disciplines = events.split(',');
if (
  !/^[a-zA-Z0-9_-]+$/.test(label) ||
  disciplines.some((d) => !['festival', 'mx', 'gp', 'formula'].includes(d)) ||
  !['chase', 'cockpit'].includes(mode) ||
  !['low', 'medium', 'high', 'ultra'].includes(quality) ||
  !/^\d{1,5}$/.test(start)
)
  throw new Error(
    'Expected a label, comma-separated disciplines, quality, camera and initial simulation steps',
  );
const dir = '.cache/look/' + label;
const outDir = '.cache/look/bundle-' + label;
await build({
  logLevel: 'warn',
  plugins: [
    {
      name: 'discipline-look',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          if (!html.includes('/src/main.ts')) throw new Error('Game entry not found');
          return html.replace('/src/main.ts', '/e2e/fixtures/discipline-look.ts');
        },
      },
    },
  ],
  build: { outDir, chunkSizeWarningLimit: 40000 },
});
const server = await preview({
  configFile: false,
  build: { outDir },
  preview: { port: 5521, host: '127.0.0.1' },
});
try {
  for (const event of disciplines) {
    const now = Date.now(),
      log = (...msg) => console.log(event, Math.round((Date.now() - now) / 1000), ...msg);
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--gpu-watchdog-timeout-seconds=120',
      ],
    });
    const timer = setTimeout(() => browser.close(), 900000);
    try {
      const page = await browser.newPage({ viewport: { width: 896, height: 504 } });
      page.on('pageerror', (err) => {
        process.exitCode = 1;
        log('error', err.message);
      });
      page.on('console', (m) => {
        if (m.type() === 'error' || m.text().includes('GL_INVALID')) process.exitCode = 1;
        if (m.type() !== 'warning' || m.text().includes('GL_INVALID'))
          log(m.type(), m.text().slice(-1600));
      });
      await page.goto(server.resolvedUrls.local[0]);
      const url = await page.evaluate(
        (args) => window.capture(...args),
        [event, quality, mode, Number(start)],
      );
      const path = dir + '-' + event + '-' + quality + '-' + mode + '.png';
      if (!url.startsWith('data:image/png;base64,')) throw new Error('Expected PNG capture');
      writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
      log(path);
    } catch (e) {
      process.exitCode = 1;
      log(e);
    } finally {
      clearTimeout(timer);
      await browser.close();
    }
  }
} finally {
  await server.close();
}
