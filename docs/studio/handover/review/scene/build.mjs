import { build } from 'vite';
import { writeFileSync, readFileSync } from 'node:fs';
const label = process.argv[2];
if (!/^[a-z0-9_-]+$/i.test(label)) throw Error('bad label');
const entry = '.cache/studio/entry-' + label + '.ts';
let src = readFileSync('.cache/studio/capture-template.ts', 'utf8');
if (label === 'base') src = src.replaceAll('../../src/', './baseline/src/');
writeFileSync(entry, src);
await build({
  logLevel: 'warn',
  plugins: [
    {
      name: 'local-studio',
      transformIndexHtml: { order: 'pre', handler: (s) => s.replace('/src/main.ts', '/' + entry) },
    },
  ],
  build: { outDir: '.cache/studio/bundle-' + label, chunkSizeWarningLimit: 40000 },
});
