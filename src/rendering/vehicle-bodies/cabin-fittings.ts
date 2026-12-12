import * as T from 'three';
import { wordmarkGlyph, wordmarkWidth } from '../studio/brand-atlas.ts';
import { roundedBox } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { placed, type Parts } from './parts.ts';

/** Stroke lettering for hard surfaces facing the seat. Local +X points
 * towards the driver's left. Square-cut ends overlap at stroke joints.
 * These tiny triangles share the existing metal batch and need no texture. */
export function cabinLegend(text: string, height: number, depth=0) {
  const points: number[] = [],
    index: number[] = [];
  const tracking = 0.22,
    half = height * 0.083;
  let pen = wordmarkWidth(text, height, { tracking }) / 2;
  for (const c of text.toUpperCase()) {
    const glyph = wordmarkGlyph(c);
    for (const stroke of glyph.s) {
      for (let j = 1; j < stroke.length; j++) {
        const [u, v] = stroke[j - 1],
          [s, t] = stroke[j];
        const x = pen - u * height * glyph.a,
          y = (v - 0.5) * height;
        const dx = (u - s) * height * glyph.a,
          dy = (t - v) * height;
        const len = Math.hypot(dx, dy);
        if (len < 1e-8) continue;
        const a = (half * dx) / len,
          b = (half * dy) / len;
        const first = points.length / 3;
        for (const end of [0, 1]) {
          const px = x + dx * end + (2 * end - 1) * a,
            py = y + dy * end + (2 * end - 1) * b;
          points.push(px + b, py - a, 0, px - b, py + a, 0);
        }
        index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
        // Exterior die-cast emblems need return walls down to their painted
        // panel. Interior engravings share the same glyphs with zero depth.
        if(depth>0)for(const [i0,i1] of [[0,1],[1,3],[3,2],[2,0]]) {
          const edge=points.length/3;
          for(const id of [first+i0,first+i1]){
            const x=points[id*3], y=points[id*3+1];
            points.push(x,y,0,x,y,depth);
          }
          index.push(edge,edge+1,edge+2,edge+2,edge+1,edge+3);
        }
      }
    }
    pen -= height * (glyph.a + tracking);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Two banks of retained switches. The face, boots, legends, keyed shafts
 * and guard rails all share the same inclined frame. */
export function addRaceSwitchBank(parts: Parts, top: number, rear: number) {
  const mount = placed(0, top - 0.094, rear - 0.021, 0.25, -0.12);
  const at = (x: number, y: number, z: number) => mount.clone().multiply(placed(x, y, z));
  const trim = sharedMaterials.trim(),
    metal = sharedMaterials.chrome();
  parts.add(roundedBox(0.211, 0.132, 0.032, 0.01, 2), sharedMaterials.carbon(), mount);
  const knob = (radius: number, depth: number, count = 12) =>
    new T.CylinderGeometry(radius, radius * 1.06, depth, count).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      parts.add(knob(0.0035, 0.003, 6), metal, at(0.094 * side, 0.055 * row, -0.017));
    }
    parts.add(new T.BoxGeometry(0.0015, 0.104, 0.001), trim, at(0.031 * side, 0, -0.0162));
  }
  parts.add(new T.BoxGeometry(0.183, 0.0015, 0.001), trim, at(0, 0, -0.0162));
  for (const [i, name] of ['IGN', 'WIP', 'RAIN', 'PIT', 'FAN', 'AUX'].entries()) {
    const x = 0.062 * (1 - (i % 3)),
      y = i < 3 ? 0.021 : -0.034;
    parts.add(cabinLegend(name, 0.007), metal, at(x, y + 0.021, -0.0166));
    parts.add(knob(0.013, 0.005), trim, at(x, y, -0.018));
    parts.add(knob(0.0107, 0.003, 16), metal, at(x, y, -0.0215));
    parts.add(knob(0.0085, 0.004), trim, at(x, y, -0.024));
    if (i % 3 === 0) {
      // Guarded ignition and pit limiter.
      parts.add(knob(0.007, 0.008), sharedMaterials.harness(), at(x, y, -0.029));
      for (const side of [-1, 1])
        parts.add(new T.BoxGeometry(0.003, 0.024, 0.018), metal, at(x + 0.016 * side, y, -0.025));
    } else {
      parts.add(knob(0.003, 0.016, 8).rotateX(0.3), metal, at(x, y + 0.002, -0.03));
      parts.add(knob(0.004, 0.01, 8).rotateX(0.3), trim, at(x, y + 0.005, -0.039));
    }
  }
}

/** Low outboard registers set into the dash, with tilted vanes, recessed
 * plenum and a brushed adjustment tab, plus the long demister slots. */
export function addDashVents(parts: Parts, half: number, top: number, rear: number, seatX: number) {
  const metal = sharedMaterials.chrome(),
    trim = sharedMaterials.trim();
  for (const side of [-1, 1]) {
    const x = side * (half - 0.09),
      y = top - 0.099;
    if (Math.abs(x) > seatX + 0.24) {
      parts.add(roundedBox(0.126, 0.081, 0.023, 0.01, 1), trim, placed(x, y, rear - 0.007));
      parts.add(roundedBox(0.114, 0.07, 0.006, 0.004, 1), metal, placed(x, y, rear - 0.017));
      parts.add(roundedBox(0.109, 0.065, 0.005, 0.004, 1), trim, placed(x, y, rear - 0.02));
      for (let i = -2; i <= 2; i++)
        parts.add(
          new T.BoxGeometry(0.102, 0.003, 0.01),
          sharedMaterials.plastic(),
          placed(x, y + i * 0.011, rear - 0.024, 0.28),
        );
      parts.add(
        new T.BoxGeometry(0.021, 0.005, 0.01),
        metal,
        placed(x - 0.016 * side, y, rear - 0.028),
      );
    }
    const width = Math.min(0.36, half * 0.67);
    parts.add(
      roundedBox(width, 0.009, 0.047, 0.004, 1),
      trim,
      placed(side * half * 0.54, top + 0.002, rear + 0.087),
    );
    for (let i = -1; i <= 1; i++)
      parts.add(
        new T.BoxGeometry(width - 0.008, 0.004, 0.004),
        sharedMaterials.plastic(),
        placed(side * half * 0.54, top + 0.007, rear + 0.087 + i * 0.011),
      );
  }
}
