import * as T from 'three';
import { carvedGroundHeight } from '../../simulation/open-world/ground-height.ts';
import { StructureGrid, type Structure } from '../../simulation/open-world/placement.ts';
import { roadCandidates } from '../../simulation/open-world/road-network.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';

export interface Terrace {
  x: number;
  y: number;
  z: number;
  yaw: number;
  shade: number;
}

/** Location of the slatted seat cushion and heading toward the table.
 * Furniture and character rig use this same chair frame. */
export function terraceChair(terrace: Terrace, side: number) {
  const angle = terrace.yaw + side * 0.12 + (side > 0 ? Math.PI : 0);
  return {
    x: terrace.x + Math.sin(angle) * 0.83,
    y: terrace.y,
    z: terrace.z + Math.cos(angle) * 0.83,
    yaw: angle + Math.PI,
    seat: 0.467 + 0.047 / 2,
  };
}

/** Light café furniture confined to the broad, level returns of Port
 * Ilse shop blocks. Check every layer of the road including the footway,
 * and leave the recessed front doors and narrow service alleys clear. */
export function portTerraces(world: OpenWorld, structures: readonly Structure[]) {
  const occupied = new StructureGrid(structures);
  const sites: Terrace[] = [],
    roads = roadCandidates();
  const ground = (x: number, z: number) => carvedGroundHeight(world.carver, x, z);
  for (const s of structures) {
    if (!s.frontSide || s.hz < 5.5 || (s.kind !== 'shop' && s.kind !== 'block')) continue;
    const c = Math.cos(s.heading),
      n = Math.sin(s.heading);
    for (const side of [-1, 1]) {
      const column: Terrace[] = [];
      const u = side * (s.hx + 3.28);
      for (let v = 2.5 - s.hz; v < s.hz - 1.96; v += 4.45) {
        const x = s.x + c * u - n * v;
        const z = s.z + n * u + c * v;
        if (
          occupied.blocks(x, z, 2.94) ||
          world.network.covering(x, z, NaN, 4.25, roads) ||
          world.field.flatWeight('town', x, z) < 0.86 ||
          sites.some((site) => (x - site.x) ** 2 + (z - site.z) ** 2 < 4.3 ** 2)
        )
          continue;
        const y = ground(x, z);
        if (
          Math.abs(y - s.base - 0.5) > 0.48 ||
          Math.abs(y - ground(x + 1.2, z)) > 0.075 ||
          Math.abs(y - ground(x - 1.2, z)) > 0.075 ||
          Math.abs(y - ground(x, z + 1.2)) > 0.075 ||
          Math.abs(y - ground(x, z - 1.2)) > 0.075
        )
          continue;
        column.push({
          x,
          y,
          z,
          yaw: -s.heading + 0.13 * Math.sin(x * 0.53 + z * 0.81),
          shade: [0xad5434, 0x326f74, 0xc28b38, 0x883831][(s.style >>> 12) % 4],
        });
      }
      if (column.length >= 2) sites.push(...column);
      if (sites.length >= 70) return sites;
    }
  }
  return sites;
}

/** Octagonal tensioned canvas with a rolled crown, curved panel edge and
 * scalloped hanging hem. Cloth UVs pin the dome while the free 18 cm of
 * skirt shares the pennants' wind deformation in colour and shadow passes. */
export function terraceParasol() {
  const xyz: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    color: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4;
    const panel = xyz.length / 3;
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 5; k++) {
        const t = k / 4,
          fold = Math.sin(t * Math.PI);
        const radius = [0.045, 0.57, 1.73, 1.73][row];
        const y = [2.95, 2.71, 2.32, 2.16][row] - fold * (row === 3 ? 0.066 : 0.019);
        xyz.push(
          radius * ((1 - t) * Math.cos(a) + t * Math.cos(b)),
          y,
          radius * ((1 - t) * Math.sin(a) + t * Math.sin(b)),
        );
        const tone = (row === 3 ? 0.75 : 1) * (1 - 0.075 * fold);
        color.push(tone, tone, tone);
        uv.push((i + t) / 8, row === 3 ? (0.16 + 0.047 * fold) / 0.88 : 0);
        if (row && k) {
          const r = panel + row * 5 + k;
          index.push(r - 6, r - 5, r, r - 6, r, r - 1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Stoneware, a shallow saucer and a coffee surface share one lathe. */
export function coffeeService() {
  const sections = [
    [0, 0.002],
    [0.069, 0.002],
    [0.085, 0.014],
    [0.038, 0.008],
    [0.045, 0.019],
    [0.051, 0.089],
    [0.044, 0.089],
    [0.043, 0.08],
    [0, 0.08],
  ];
  const g = new T.LatheGeometry(
    sections.map(([x, y]) => new T.Vector2(x, y)),
    9,
  );
  const tint = new T.Color();
  const colours: number[] = [];
  for (let i = 0; i < g.getAttribute('position').count; i++) {
    tint.setHex(i % sections.length >= 7 ? 0x3e2414 : 0xe4dbc7);
    colours.push(tint.r, tint.g, tint.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  return g;
}
