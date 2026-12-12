import { readFileSync } from 'node:fs';
const [label = 'packed', scene = 'formula-high', cam = '1', what = 'all', limit = '13'] =
  process.argv.slice(2);
const { marks, calls, passes } = JSON.parse(
  readFileSync('.cache/studio/audit-' + label + '/' + scene + '.json'),
);
const { first, end } = marks[+cam];
const groups = {};
for (const [
  pass,
  camera,
  n,
  k,
  id,
  geo,
  mat,
  path,
  material,
  rad,
  layers,
  dist,
  type,
  vcount,
  transparent,
] of calls.slice(first, end)) {
  const [_, title, kind, target, width, height] = passes[pass] || [];
  const key =
    camera == 'OrthographicCamera' ? 'shadow' : target?.slice(0, 26) || width + 'x' + height;
  const curr = (groups[key] ??= { n: 0, c: 0, p: new Map() });
  curr.n += n;
  curr.c++;
  const name = path.length ? path : material || type + ' [' + vcount + ']';
  const item = curr.p.get(name) ?? { name, n: 0, c: 0, k: 0, max: 0, geo, rad };
  item.n += n;
  item.c++;
  item.k += k;
  item.max = Math.max(item.max, k);
  curr.p.set(name, item);
}
for (const [name, report] of Object.entries(groups)) {
  if (report.n < 12000 || (what !== 'all' && !name.toLowerCase().includes(what))) continue;
  console.log(scene, name, report.n, report.c);
  for (const src of [...report.p.values()].sort((a, b) => b.n - a.n).slice(0, Number(limit)))
    console.log(' ', src.n, src.c + 'd', src.k + 'i', src.geo, src.name.slice(-98));
}
