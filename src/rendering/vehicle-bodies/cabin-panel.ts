import * as T from 'three';
import type { CabinLayout } from './cabin.ts';
import { pressing, tubeGeometry } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import type { Parts } from './parts.ts';

/** Full-width moulding. The instrument peak rises on the driver's side,
 * with a softer outboard return to each door. All the trim follows these
 * stations, including the hidden return under the metal ribbon. */
export function addSculptedDash(
  shell: Parts,
  trim: Parts,
  layout: CabinLayout,
  half: number,
  base: number,
  screen: number,
) {
  const { rear, top, front } = layout.dash!;
  const seat = layout.seat[0];
  const stations = 40;
  const ribbon: T.Vector3[][] = [];
  const welting: [number, number, number][] = [];
  const shellRings = Array.from({length: stations + 1}, (_, i) => {
    const u = (2 * i) / stations - 1, x = u * half;
    const edge = Math.abs(u) ** 4;
    const crest = Math.exp(-(((x - seat) / (layout.race ? 0.167 : 0.195)) ** 4));
    const peak = crest * (layout.race ? 0.004 : 0.025);
    const rise = peak - 0.008 * (1 - edge) + 0.007 * edge;
    const draw = 0.015 * edge + crest * (layout.race ? 0.002 : 0.018);
    const p = (up: number, forward: number) => new T.Vector3(x, top + up, rear + forward);
    // The wrap is deliberately lower where the display module meets it.
    const wrap = rise - (layout.race ? 0.055 : 0.044);
    const depth = -draw - 0.001;
    ribbon.push([
      p(wrap + 0.003, depth + 0.008), p(wrap + 0.002, depth),
      p(wrap + 0.0005, depth - 0.0025), p(wrap - 0.0025, depth - 0.0025),
      p(wrap - 0.004, depth), p(wrap - 0.008, depth + 0.01),
    ]);
    welting.push(p(rise - 0.005, 0.009 - draw).toArray());
    return [
      p(-0.26, 0.018), p(-0.26, front - rear),
      new T.Vector3(x, Math.max(base, top) + 0.004, front),
      new T.Vector3(x, Math.max(base - 0.002, top + 0.003), Math.min(screen, front - 0.01)),
      p(rise * 0.4, 0.056), p(rise - 0.001, 0.031 - draw * 0.73),
      p(rise - 0.003, 0.016 - draw), p(rise - 0.006, 0.009 - draw),
      p(rise - 0.012, 0.003 - draw), p(rise - 0.022, -draw),
      p(wrap + 0.003, -draw), p(wrap - 0.004, 0.003 - draw),
      p(wrap - 0.009, 0.009 - draw), p(-0.087, 0.002 - 0.4 * draw),
      p(-0.173, -0.001), p(-0.238, 0.008),
    ];
  });
  shell.add(
    pressing(shellRings, [3,4,5,6,7,8,9,12,13,14,15]),
    layout.race ? sharedMaterials.carbonSatin() : sharedMaterials.leather(),
  );
  trim.add(pressing(ribbon, [1,2,3,4]), layout.race ? sharedMaterials.trim() : sharedMaterials.chrome());
  trim.add(tubeGeometry(welting, 0.0012, 52, 5), sharedMaterials.trim());
}

/** Canted instrument eyebrows. The padded lip overlaps the display's edge,
 * runs into the dashboard and returns to the sides of the module. */
export function addInstrumentHood(
  parts: Parts,
  mount: T.Matrix4,
  width: number,
  height: number,
  electric: boolean,
) {
  const rail: T.Vector3[][] = [];
  const top: T.Vector3[][] = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const u = (2 * i) / steps - 1;
    const x = u * (width / 2 + 0.029);
    const end = u ** 6;
    const arch = electric ? 0.011 * (1-u*u) : 0.014 * Math.sin(Math.PI*u) ** 2;
    const y = height * 0.5 + 0.008 + arch - 0.021 * end;
    const z = -0.026 + 0.007 * end;
    const p = (up: number, forward: number) => new T.Vector3(x, y + up, z + forward);
    top.push([
      p(-0.005, 0.093), p(-0.006, 0.012), p(-0.004, 0.004),
      p(0.0005, 0), p(0.006, -0.001), p(0.013, 0.002),
      p(0.017, 0.009), p(0.02, 0.024), p(0.011, 0.089),
    ]);
    rail.push([p(0.002, 0.003),p(0.002, -0.001),p(0.004, -0.002),p(0.005, 0.003)]);
  }
  parts.add(pressing(top,[1,2,3,4,5,6,7]), sharedMaterials.plastic(), mount);
  parts.add(pressing(rail,[1,2]), sharedMaterials.chrome(), mount);
}

/** Close the changing distance from the straight crash beam to the bowed
 * glass with an inner, non-reflective cowl tray. Its shallow edge meets
 * the existing black frit; the lower return lands inside the dashboard. */
export function addScuttleTray(
  shell: Parts, house: import('./closed-body.ts').Greenhouse, layout: CabinLayout, half:number,
) {
  if (!house.model.s.windowForm) return;
  const dash = layout.dash!;
  const ring = house.rings(0).at(-1)!;
  const inner: T.Vector3[][] = [];
  const base = Math.max(house.base(house.zWs), dash.top);
  for (const side of [-1,1]) {
    for(let i=0; i<=6; i++) {
      if(side===1 && i===0) continue;
      const j=side===1 ? ring.half.length-1-i : ring.half.length-7+i;
      const [width,y] = ring.half[j];
      const z = ring.depths?.[j] ?? ring.z;
      const x = width * side;
      inner.push([
        new T.Vector3(x,base-0.031,dash.front-0.033),
        new T.Vector3(x,base+0.001,dash.front-0.028),
        new T.Vector3(x,base+0.006,dash.front-0.015),
        new T.Vector3(x,y-0.009,z-0.024),
        new T.Vector3(x,y-0.002,z-0.01),
        new T.Vector3(x,y-0.002,z-0.005),
        new T.Vector3(x,y-0.034,z-0.002),
      ]);
    }
  }
  for(const side of [-1,1]) {
    const edge=side<0?inner[0]:inner.at(-1)!;
    const lip=edge.map(v=>new T.Vector3(side*half,v.y-0.004,Math.min(v.z,house.zWs-0.002)));
    if(side<0) inner.unshift(lip);
    else inner.push(lip);
  }
  shell.add(pressing(inner,[1,2,3,4]), layout.race?sharedMaterials.carbonSatin():sharedMaterials.leather());
}
