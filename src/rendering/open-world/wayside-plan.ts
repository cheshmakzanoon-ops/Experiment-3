import { fieldAt } from '../../simulation/open-world/farm-fields.ts';
import { hash01, valueNoise } from '../../simulation/open-world/noise.ts';
import { StructureGrid, type Structure } from '../../simulation/open-world/placement.ts';
import {
  ROAD_FLAG,
  roadCandidates,
  type RoadEdge,
} from '../../simulation/open-world/road-network.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { TerrainStreamer } from './terrain.ts';

const pitch = 28,
  sector = 128;
export type WaysideType = 'broom' | 'scree' | 'herbs';
export interface WaysideRoot {
  kind: WaysideType;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  yaw: number;
  seed: number;
  hue: number;
}
interface Verge {
  edge: RoadEdge;
  start: number;
  row: number;
  x: number;
  z: number;
  y: number;
}
export interface WaysidePatch {
  strip: Verge;
  distance: number;
  roots: WaysideRoot[];
}
const bucket = (x: number, z: number) => x * 65536 + z;
const random = (row: number, stream: number, salt: number) => hash01(row, stream, 7107 + salt);

/** Index only the centreline stations up front. Exactly sampled heights,
 * junction clearance and vegetation clusters are needed only on near tiles. */
export class WaysidePlan {
  private readonly structures: StructureGrid;
  private readonly roads = roadCandidates();
  private readonly sectors = new Map<number, Verge[]>();
  private readonly p = trackPoint();
  constructor(
    private readonly world: OpenWorld,
    structures: readonly Structure[],
    private readonly terrain: Pick<TerrainStreamer, 'exactHeight'>,
  ) {
    this.structures = new StructureGrid(structures);
    const net = world.network;
    for (const edge of net.edges) {
      if (!['country', 'mountain', 'highway', 'dirt'].includes(edge.roadClass)) continue;
      let segment = edge.first;
      for (let row = 0; ; row++) {
        const start = 20 + pitch * row;
        if (start + pitch + 16 > edge.length) break;
        const station = edge.offset + start + pitch * 0.5;
        net.at(station, this.p);
        const { x, y, z } = this.p;
        while (segment < edge.last - 1 && net.s[segment + 1] <= station) segment++;
        if (
          (net.flags[segment] | net.flags[segment + 1]) & (ROAD_FLAG.BRIDGE | ROAD_FLAG.JUNCTION) ||
          world.field.flatWeight('town', x, z) > 0.36 ||
          world.field.flatWeight('airfield', x, z) > 0.28
        )
          continue;
        const key = bucket(Math.floor(x / sector), Math.floor(z / sector));
        let list = this.sectors.get(key);
        if (!list) this.sectors.set(key, (list = []));
        list.push({ edge, start, row, x, y, z });
      }
    }
  }
  nearby(x: number, y: number, z: number, radius: number) {
    const out: WaysidePatch[] = [];
    const r = radius + 32;
    for (let a = Math.floor((x - r) / sector); a <= Math.floor((x + r) / sector); a++)
      for (let b = Math.floor((z - r) / sector); b <= Math.floor((z + r) / sector); b++) {
        const sectorList = this.sectors.get(bucket(a, b));
        if (!sectorList) continue;
        for (const strip of sectorList) {
          const distance = (strip.x - x) ** 2 + (strip.y - y) ** 2 + (strip.z - z) ** 2;
          if (distance <= r * r) out.push({ strip, distance, roots: [] });
        }
      }
    return out.sort((a, b) => a.distance - b.distance);
  }

  /** Rural hedge remnants run for a few bends, with gates and occasional
   * gaps. Road cuts collect stones in bands below the steeper faces.
   * Neither mask changes the drivable terrain or the collision tree list. */
  populate(patch: WaysidePatch) {
    const {
      strip: { edge, start, row },
      roots,
    } = patch;
    const { network: net, region } = this.world;
    const q = this.p;
    const { halfWidth, shoulder } = edge.spec;
    const alpine = edge.roadClass === 'mountain';
    roots.length = 0;
    for (let i = 0; i < 20; i++) {
      const id = row * 20 + i,
        along = start + (pitch * (i + 0.5)) / 20;
      net.at(edge.offset + along, q);
      for (const side of [-1, 1]) {
        const stream = edge.index * 3 + side;
        const band = valueNoise(along * 0.0093, stream * 0.79, 153);
        const damp = valueNoise(along * 0.061, stream * 0.67, 317);
        const pocket = random(id, stream, 7);
        const top = q.y > 174 || alpine;
        const heading = Math.atan2(q.tx, q.tz);
        const scatter = (
          kind: WaysideType,
          offset: number,
          d: number,
          width: number,
          height: number,
          yaw: number,
          seed: number,
          hue: number,
        ) => {
          const across = side * (halfWidth + shoulder + offset);
          const x = q.x + q.nx * across + q.tx * d;
          const z = q.z + q.nz * across + q.tz * d;
          const y = this.terrain.exactHeight(x, z);
          if (
            y === null ||
            y < region.seaLevel + 0.82 ||
            y > 474 ||
            Math.abs(y - q.y) > offset * 1.35 + 0.5 ||
            net.covering(x, z, NaN, Math.min(1.35, 0.46 + width * 0.36), this.roads) ||
            this.structures.blocks(x, z, 0.62 + width * 0.57) ||
            (region.id === 'solvane' && fieldAt(x, z))
          )
            return;
          roots.push({ x, y, z, width, height, kind, yaw, seed, hue });
        };

        // Flowering broom and gorse colonise the older field boundaries.
        // More occasional, lower cushions take their place above tree line.
        const hedge = top ? band > 0.25 : band > -0.072;
        if ((hedge || damp > 0.38) && pocket > 0.088) {
          const broad = !top && hedge;
          const offset = broad ? 6.24 + 3.2 * band + 1.3 * damp : 2.58 + pocket * 2.1;
          const mass = random(id, stream, 9);
          const height = (broad ? 1.29 : 0.55) + 0.72 * mass + 0.42 * damp;
          scatter(
            'broom',
            offset,
            0.49 * (pocket - 0.5),
            (broad ? 1.73 : 1.03) + 0.51 * mass,
            height,
            pocket * 6.28,
            mass,
            band,
          );
        }

        // The toes of steep banks shed rounded gravel and fractured slabs.
        if (top || (damp < -0.14 && pocket > 0.32)) {
          const offset = 0.97 + pocket * (top ? 4.27 : 1.63);
          const across = side * (halfWidth + shoulder + offset);
          const y = this.terrain.exactHeight(q.x + q.nx * across, q.z + q.nz * across);
          if (y !== null) {
            const bank = Math.max(0, Math.min(1, (y - q.y) / (offset * 0.64)));
            if (bank > 0.13 || (top && pocket > 0.67)) {
              const size = 0.14 + bank * 0.81 + random(id, stream, 17) * 0.42;
              for (let j = 0; j < 3; j++) {
                const seed = random(id, stream, 18 + j);
                const w = size * (j === 0 ? 1 : 0.15 + seed * 0.53);
                scatter(
                  'scree',
                  offset + (j === 0 ? 0 : seed * 0.6),
                  j === 0 ? 0 : (j === 1 ? -1 : 1) * (0.26 + 0.63 * seed),
                  w,
                  w * (0.43 + 0.34 * seed),
                  heading + 0.89 * (seed - 0.5),
                  seed,
                  bank,
                );
              }
            }
          }
        }

        if (damp + 0.81 * pocket < 0.035) continue;
        const width = 0.8 + 0.66 * pocket;
        const height = (top ? 0.41 : 0.58) + 0.31 * damp + 0.33 * random(id, stream, 31);
        const hue = random(Math.floor(id / 9), stream, 37);
        for (let j = 0; j < (damp > 0.31 ? 3 : 2); j++) {
          const seed = random(id, stream, 38 + j);
          const offset = j === 0 ? 0.94 + 1.12 * seed : 2.54 + 0.83 * j + seed * 2.82;
          scatter(
            'herbs',
            offset,
            seed - 0.5,
            width * (0.73 + 0.57 * seed),
            height * (0.81 + 0.47 * seed),
            6.28 * seed,
            seed,
            hue,
          );
        }
      }
    }
  }
}
