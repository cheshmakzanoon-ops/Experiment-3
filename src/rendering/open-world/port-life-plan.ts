import { carvedGroundHeight } from '../../simulation/open-world/ground-height.ts';
import { hash01 } from '../../simulation/open-world/noise.ts';
import { StructureGrid, type Structure } from '../../simulation/open-world/placement.ts';
import { roadCandidates } from '../../simulation/open-world/road-network.ts';
import { townFootways } from '../../simulation/open-world/town-footways.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';
import { terraceChair, type Terrace } from './port-terraces.ts';

interface Resident {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Stable across streaming, culling and distance changes. */
  seed: number;
}
export interface Guest extends Resident {
  seat: number;
  side: number;
  kind: 'guest';
}
export interface Shopper extends Resident {
  kind: 'walker';
  /** Height at every whole metre along the path outside the shoulder. */
  heights: Float32Array;
  length: number;
  dx: number;
  dz: number;
}
export type PortPerson = Shopper | Guest;

export function pathHeight(walk: Shopper, distance: number) {
  const d = Math.min(walk.length, Math.max(0, distance));
  const i = Math.min(walk.length - 1, Math.floor(d));
  return walk.heights[i] + (walk.heights[i + 1] - walk.heights[i]) * (d - i);
}

/** Use the shop-side apron of complete, continuous Port Ilse pavements.
 * Crossings, corners, slip roads, ramps and the river are all excluded.
 * This is a walking route on the landward side of the simulated shoulder,
 * independent of the traffic network. No moving vehicles are spawned. */
export function portLifePlan(
  world: OpenWorld,
  structures: readonly Structure[],
  terraces: readonly Terrace[],
) {
  const plan: PortPerson[] = [];
  if (!structures.length || world.region.id !== 'solvane') return plan;
  for (const table of terraces) {
    const guests = hash01(Math.round(table.x), Math.round(table.z), 512);
    for (const side of [-1, 1]) {
      // Occasional empty tables and lone customers interrupt the pairs.
      if (guests < 0.13 || (guests < 0.34 && side === -1)) continue;
      const seat = terraceChair(table, side);
      const seed = hash01(Math.round(table.x), Math.round(table.z), 831 + side);
      plan.push({ kind: 'guest', ...seat, side, seed });
    }
  }

  const net = world.network,
    buildings = new StructureGrid(structures),
    query = roadCandidates();
  const footways = townFootways(net);
  const p = trackPoint(),
    q = trackPoint();
  for (const edge of net.edges) {
    if (edge.roadClass !== 'town') continue;
    const { halfWidth, shoulder } = edge.spec;
    for (const side of [-1, 1]) {
      let segment = edge.first;
      const offset = side * (halfWidth + shoulder + 0.205);
      for (let bay = 0; ; bay++) {
        const seed = hash01(edge.index * 3 + side, bay, 1079);
        const station = 26 + bay * 61 + (side > 0 ? 17 : 0) + seed * 9;
        const length = 12 + Math.floor(hash01(edge.index, bay * side, 945) * 7);
        if (station + length + 20 > edge.length) break;
        net.at(edge.offset + station, p);
        net.at(edge.offset + station + length, q);
        if (p.tx * q.tx + p.tz * q.tz < 0.99997) continue;
        const x = p.x + p.nx * offset,
          z = p.z + p.nz * offset;
        const dx = (q.x + q.nx * offset - x) / length;
        const dz = (q.z + q.nz * offset - z) / length;
        const heights = new Float32Array(length + 1);
        let clear = true,
          shop = false;
        for (let i = 0; i <= length; i++) {
          const s = edge.offset + station + i;
          while (segment < edge.last - 1 && net.s[segment + 1] <= s) segment++;
          const t = (s - net.s[segment]) / (net.s[segment + 1] - net.s[segment]);
          const px = x + dx * i,
            pz = z + dz * i;
          if (
            footways.strength(edge, segment, t, side) < 0.999 ||
            net.covering(px, pz, NaN, 0.15, query) ||
            buildings.blocks(px, pz, 0.96) ||
            world.field.flatWeight('town', px, pz) < 0.88
          ) {
            clear = false;
            break;
          }
          shop ||= buildings.blocks(px, pz, 2.2);
          heights[i] = carvedGroundHeight(world.carver, px, pz);
          if (i && Math.abs(heights[i] - heights[i - 1]) > 0.07) {
            clear = false;
            break;
          }
        }
        if (!clear || !shop) continue;
        plan.push({
          kind: 'walker',
          x,
          z,
          y: heights[0],
          yaw: Math.atan2(dx, dz),
          length,
          dx,
          dz,
          heights,
          seed,
        });
      }
    }
  }
  return plan;
}
