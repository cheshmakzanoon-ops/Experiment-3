import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { build } from 'vite';
import { fixtureDefine } from './fixtures/owner-build.ts';
import type * as Fixture from './fixtures/racing-optics.ts';

test('running exhaust stays coherent and wet clear coat follows the replay clock', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const built = await build({
    configFile: false,
    define: fixtureDefine(),
    logLevel: 'error',
    build: {
      write: false,
      lib: {
        entry: resolve('e2e/fixtures/racing-optics.ts'),
        name: 'RacingOptics',
        formats: ['iife'],
      },
    },
  });
  const bundle = Array.isArray(built) ? built[0] : built;
  if (!('output' in bundle)) throw Error('Missing optics bundle');
  const script = bundle.output.find((e) => e.type === 'chunk');
  if (!script || script.type !== 'chunk') throw Error('Missing optics script');
  await page.setContent('<!doctype html><title>Racing optics</title>');
  await page.addScriptTag({ content: script.code });
  const { image, ...report } = await page.evaluate(() =>
    (window as unknown as { RacingOptics: typeof Fixture }).RacingOptics.capture(),
  );
  await info.attach('panel.png', {
    body: Buffer.from(image.split(',')[1], 'base64'),
    contentType: 'image/png',
  });
  await info.attach('report.json', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  console.log(report);
  expect(errors).toEqual([]);
  expect(report.error).toBe(0);
  const { panelReport, exhaust } = report;
  expect(panelReport.dry).toBe(0);
  expect(panelReport.repeated).toBe(0);
  expect(panelReport.wet).toBeGreaterThan(1000);
  expect(panelReport.flowing).toBeGreaterThan(100);
  expect(panelReport.sprayOnUpperNose).toBe(0);
  expect(panelReport.front).toBeGreaterThan(1000);
  expect(panelReport.rear).toBe(0);
  expect(exhaust.samples).toBeGreaterThan(500);
  expect(exhaust.moving).toBeGreaterThan(500);
  expect(exhaust.same).toBe(0);
  expect(exhaust.blocked).toBe(0);
  expect(exhaust.high / exhaust.samples).toBeLessThan(0.005);
});
