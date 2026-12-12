import * as T from 'three';
import { LIVERIES } from '../simulation/config.ts';
import type { Track } from '../simulation/track.ts';
import { box, canvasTexture, mergeStatic, mesh } from './geometry.ts';
import type { PaddockMaterials } from './paddock-detail.ts';
import { pitWallPlacement } from './pit-wall-station.ts';
import { drawWordmark } from './studio/brand-atlas.ts';

// Each work station serves two adjacent garages. The central pair have
// their own A24 command station and live displays, never overlap those.
const PAIRS = [0, 2, 6, 8, 10] as const;
const rows = 6;
const boardHeight = 84;

/** The long printed vinyl kick plate and the numbered end plates share one
 * mipmapped sheet. The colours match the actual garage order, so the plates
 * need no live race data and remain true across sessions and replay seeks. */
export function timingDeskLivery(track: Track) {
  const map = canvasTexture(512, rows * boardHeight, (c) => {
    c.fillStyle = '#172129';
    c.fillRect(0, 0, 512, rows * boardHeight);
    for (const bay of PAIRS) {
      const top = (bay / 2) * boardHeight;
      const center = top + boardHeight / 2;
      const number = (n: number) => String(n).padStart(2, '0');
      c.fillStyle = '#' + new T.Color(LIVERIES[bay]).getHexString();
      c.fillRect(0, top + 4, 386, boardHeight - 8);
      c.fillStyle = '#18252f';
      c.fillRect(42, top + 4, 288, boardHeight - 20);
      c.strokeStyle = '#f3f0df';
      drawWordmark(c, track.circuit.short, 182, center - 7, 25, { tracking: 0.21, slant: 0.13 });
      c.fillStyle = '#' + new T.Color(LIVERIES[bay + 1]).getHexString();
      c.fillRect(344, top + 4, 22, boardHeight - 8);
      c.fillRect(375, top + 4, 11, boardHeight - 8);
      c.fillRect(407, top + 4, 95, 10);
      drawWordmark(c, number(bay + 1), 454, center + 6, 37, { width: 0.91, weight: 0.21 });
    }
  });
  map.name = 'Pit timing station printed vinyl';
  return new T.MeshStandardMaterial({ map, roughness: 0.53 });
}

/** Five independent demountable engineer stations with open crossings, no
 * continuous wall. Each fits inside the A24 lane/runoff/grade envelope.
 * Steelwork, consoles and decals are static and share batches along the row. */
export function buildPitTimingDesks(track: Track, m: PaddockMaterials, livery: T.Material) {
  const row = new T.Group();
  row.name = 'Pit timing stations';
  for (const bay of PAIRS) {
    const site = pitWallPlacement(track, 70 + 9 * bay);
    const g = new T.Group();
    g.position.set(site.x, site.y, site.z);
    g.rotation.y = site.yaw;
    row.add(g);
    const sheltered = bay !== 2 && bay !== 8;
    const half = sheltered ? 3.42 : 2.72;
    const print = (w: number, h: number, u0: number, u1: number) => {
      const face = new T.PlaneGeometry(w, h);
      const uv = face.getAttribute('uv');
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          (u0 + uv.getX(i) * (u1 - u0)) / 512,
          1 - (bay / 2 + 0.96 - 0.92 * uv.getY(i)) / rows,
        );
      return face;
    };
    // Steel skid and folded aluminium casing. Bury the feet to the far
    // edge of the measured crossfall, so neither end floats on the apron.
    box(g, m.steel, 0.05, 0.04, 0, 2.32, 0.3, half * 2);
    box(g, m.cladding, -0.76, 0.58, 0, 0.62, 0.83, half * 2);
    box(g, m.interior, -0.75, 1.05, 0, 0.95, 0.117, half * 2 + 0.12);
    mesh(g, print(half * 2 - 0.15, 0.73, 3, 383), livery, -1.08, 0.585, 0).rotation.y =
      -Math.PI / 2;
    for (const side of [-1, 1]) {
      const z = side * (half - 0.21);
      box(g, m.steel, -0.89, 1.44, z, 0.091, 2.53, 0.087);
      box(g, m.cladding, -0.87, 2.18, z, 1.06, 0.74, 0.1);
      const end = mesh(g, print(1.02, 0.69, 403, 506), livery, -0.87, 2.18, z + side * 0.056);
      if (side < 0) end.rotation.y = Math.PI;
      box(g, m.steel, 0.54, 0.76, z, 0.088, 1.18, 0.084);
      box(g, m.steel, 0.02, 1.31, z, 1.07, 0.067, 0.067);
      if (sheltered) {
        box(g, m.steel, 0.9, 1.35, z, 0.072, 2.36, 0.072);
        // Bolted knee brace from the back of the canopy to the post.
        box(g, m.steel, 0.59, 2.23, z, 0.87, 0.061, 0.065).rotation.z = -0.68;
      }
    }
    if (sheltered) {
      box(g, m.cladding, 0.01, 2.58, 0, 2.87, 0.119, half * 2 + 0.17).rotation.z = -0.068;
      box(g, m.steel, -1.4, 2.68, 0, 0.097, 0.179, half * 2 + 0.18);
      box(g, m.steel, 1.42, 2.49, 0, 0.08, 0.135, half * 2 + 0.18);
    }
    // Hooded timing terminals. The backs and cable tray are visible from
    // the racing line, the recessed face and shelf from the service lane.
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * (sheltered ? 1.42 : 1.05);
      box(g, m.steel, -0.76, 1.41, z, 0.2, 0.61, 0.934).rotation.z = 0.111;
      box(g, m.interior, -0.641, 1.42, z, 0.042, 0.524, 0.862).rotation.z = 0.111;
      box(g, m.steel, -0.65, 1.75, z, 0.48, 0.051, 0.974);
      box(g, m.cladding, -0.34, 1.023, z, 0.46, 0.066, 0.944);
    }
  }
  mergeStatic(row);
  return row;
}
