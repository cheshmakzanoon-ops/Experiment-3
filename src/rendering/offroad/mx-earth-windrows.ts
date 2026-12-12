import * as T from 'three';
import { mod, Random, smooth } from '../../core/math.ts';
import { TrackTerrainSurface } from '../../simulation/offroad/course-terrain.ts';
import { TERRAIN } from '../../simulation/terrain.ts';
import { Track, trackPoint } from '../../simulation/track.ts';
import { markItems } from '../attribute-ranges.ts';
import { installScannedMaps, libraryAlbedo } from '../ground/scanned-ground.ts';
import { materials } from '../materials/index.ts';
import { installMxArenaLighting, mxArenaLampGrid } from './mx-arena-lighting.ts';
import { installMxBankCrust } from './mx-bank-crust.ts';
import { onMxAtmosphere } from './mx-quality.ts';
import { collectOffroadMaps, disposeOffroadResources } from './owned-resources.ts';
import type { TerrainView } from './terrain-view.ts';

interface BankSection {
  geometry: T.BufferGeometry;
  /** The actual receiving triangle is determined by station and offset.
   * Keep these in metres so the last short cell closes at the lap length. */
  contact: Float32Array;
  cells: Int32Array;
}

const SECTION = 144;
const COLUMNS = 5;
/** Pushed-up soil beyond the riding corridor. A low shelf breaks into
 * separate piles behind the blade, interrupted for starts, service access
 * and adjacent lanes. These support no collision or additional tyre load.
 * The foot is buried and the open top catches light on the crest. */
export class MxEarthWindrows {
  readonly root = new T.Group();
  private readonly sections: BankSection[] = [];
  private readonly material: T.MeshPhysicalMaterial;
  private readonly maps = new Set<T.Texture>();
  private readonly unsubscribe: () => void;
  private receiver: TerrainView | null = null;
  private revision = -1;
  private disposed = false;
  private enabled = true;

  constructor(track: Track) {
    const surface = Track.offroadOf(track);
    if (!(surface instanceof TrackTerrainSurface) ||
      (surface.kind !== 'motocross' && surface.kind !== 'supercross'))
      throw new Error('Earth windrows require a motocross course');
    const indoor = surface.kind === 'supercross';
    this.root.name = 'MX loose earth outside the racing line';
    this.material = materials.soil({
      tile: 0.8,
      prepared: { colour: indoor ? 0x67442d : 0x765437, moisture: 0.24, compaction: 0.07 },
    });
    this.material.vertexColors = true;
    // The broad blades carry smooth normals. Small fractured facets are
    // resolved at the scale of the clods rather than the 34 cm survey step.
    this.material.flatShading = false;
    this.material.name = 'MX broken clay and loam on the shoulder';
    collectOffroadMaps(this.material, this.maps);
    installScannedMaps(this.material, 'dryEarth', libraryAlbedo(this.material));
    installMxBankCrust(this.material);
    if (indoor) installMxArenaLighting(this.material, mxArenaLampGrid(track));

    const rng = new Random(indoor ? 40827 : 9023);
    const point = trackPoint(), nearby = trackPoint();
    const course = surface.course, gate = course.spec.gate;
    for (let start = 0; start < track.length; start += SECTION) {
      const positions: number[] = [], indices: number[] = [], anchors: number[] = [];
      const colours: number[] = [], uv: number[] = [];
      const end = Math.min(start + SECTION, track.length);
      for (const side of [-1, 1] as const) {
        let s = start + rng.next() * 0.8;
        while (s + 1.1 < end) {
          const length = Math.min(end - s, 1.6 + 6.5 * rng.next());
          const strength = (0.064 + rng.next() * 0.115) * (indoor ? 0.7 : 1);
          const spread = (0.44 + 0.54 * rng.next()) * (indoor ? 0.69 : 1);
          const steps = Math.max(5, Math.ceil(length / 0.34));
          let prior = -1;
          for (let row = 0; row <= steps; row++) {
            const t = (row + (row === 0 || row === steps ? 0 : (rng.next() - 0.5) * 0.46)) / steps;
            const station = s + t * length;
            track.at(station, point);
            const legal = course.legalWidth(point.width, station, side);
            const outer = side * (legal + spread + 0.40);
            const byGate = gate && Math.abs(mod(station - gate.s + track.length / 2,
              track.length) - track.length / 2) < 9;
            // The terrain band deliberately trims the inside of a hairpin
            // and skips any triangle belonging to a nearer racing lane.
            const l = track.nearest(point.x + point.nx * outer, point.z + point.nz * outer, nearby);
            const gap = Math.abs(mod(nearby.s - station + track.length / 2, track.length)
              - track.length / 2);
            if (byGate || (track.pit.side === side && track.isPitSection(station)) ||
                point.curvature * outer > 0.82 || (gap > 6 && Math.abs(l) < Math.abs(outer) + 0.37)) {
              // Bury the cut end too, so no open lip is visible across a
              // chute where another riding lane interrupted the blade.
              if (prior >= 0)
                for (let j = 0; j < COLUMNS; j++) anchors[3 * (prior + j) + 2] = -0.046;
              prior = -1;
              continue;
            }

            const bank = positions.length / 3;
            const width = spread * (0.52 + 0.48 * rng.next());
            const toe = legal + 0.055 + 0.12 * (1 + Math.sin(station * 1.26 + side)) +
              0.041 * rng.next();
            const fade = smooth(0, 0.16, t) * (1 - smooth(0.67, 1, t));
            const height = strength * fade * (0.19 + rng.next());
            const crest = 1 + Math.floor(rng.next() * 3);
            const crumb = 0.44 + 0.55 * rng.next();
            for (let j = 0; j < COLUMNS; j++) {
              const edge = j === 0 || j === COLUMNS - 1;
              const u = (j + (edge ? 0 : 0.66 * (rng.next() - 0.5))) / (COLUMNS - 1);
              const across = side * (toe + width * u);
              const lift = edge || prior < 0 || row === steps ? -0.046 :
                height * (j === crest ? 1 : 0.11 + 0.75 * rng.next()) - 0.009;
              positions.push(point.x + point.nx * across, 0, point.z + point.nz * across);
              anchors.push(station, across, lift);
              uv.push(across, station + lift * 0.36);
              // Cool, exposed wet cores under a paler crust. The lip is
              // loose and dry, with contact darkening where soil piles meet.
              const tone = crumb * (edge ? 0.37 : (j === crest ? 1.2 : 0.8) * (0.59 + 0.85 * rng.next()));
              colours.push(tone, tone * (0.9 + 0.14 * u), tone * (0.87 + 0.21 * u));
              if (j && prior >= 0) {
                const a = prior + j - 1, b = bank + j - 1;
                if (side > 0) indices.push(a, b, a + 1, a + 1, b, b + 1);
                else indices.push(a, a + 1, b, a + 1, b + 1, b);
              }
            }
            prior = bank;
          }
          s += length + 0.26 + rng.next() ** 2 * 3.5;
        }
      }
      if (!indices.length) continue;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(positions.length), 3)
        .setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('uv1', new T.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('mxLooseLift', new T.Float32BufferAttribute(
        Float32Array.from({ length: anchors.length / 3 }, (_, i) => anchors[3 * i + 2]), 1,
      ));
      geometry.setIndex(indices);
      this.sections.push({
        geometry, contact: Float32Array.from(anchors), cells: new Int32Array(positions.length / 3),
      });
      const mesh = new T.Mesh(geometry, this.material);
      mesh.name = 'MX windrows ' + start + '-' + Math.ceil(end) + ' m';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.unsubscribe = onMxAtmosphere(enabled => {
      this.enabled = enabled;
      this.root.visible = enabled && !!this.receiver;
    });
  }

  /** Keep moved feet anchored on the same live/replayed triangles as the
   * loose stones. Held frames and moisture-only deltas never touch the mesh. */
  conform(view: TerrainView) {
    if (this.disposed) return;
    this.material.userData.soil.apexSoilWetness.value = view.soilWetness;
    const fresh = this.receiver !== view;
    if (!fresh && this.revision === view.geometryRevision) return;
    for (const { geometry, contact, cells } of this.sections) {
      const position = geometry.getAttribute('position') as T.BufferAttribute;
      let first = position.count, last = -1;
      for (let i = 0; i < position.count; i++) {
        const k = i * 3;
        if (fresh) cells[i] = view.heightCellAt(contact[k], contact[k + 1]);
        else if (cells[i] < 0 || view.heightRevisions[cells[i]] <= this.revision) continue;
        const y = Math.fround(view.heightAt(contact[k], contact[k + 1]) + contact[k + 2]);
        if (!fresh && y === position.getY(i)) continue;
        position.setY(i, y);
        first = Math.min(first, i);
        last = i;
      }
      if (last < first) continue;
      markItems(position, first, last);
      geometry.computeVertexNormals();
      markItems(geometry.getAttribute('normal') as T.BufferAttribute,
        Math.max(0, first - COLUMNS - 1), Math.min(position.count - 1, last + COLUMNS + 1));
      if (fresh) {
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        geometry.boundingBox!.expandByScalar(TERRAIN.maxDepth + 0.001);
        geometry.boundingSphere!.radius += TERRAIN.maxDepth + 0.001;
      }
    }
    this.receiver = view;
    this.revision = view.geometryRevision;
    this.root.visible = this.enabled;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.receiver = null;
    disposeOffroadResources([this.root], [this.material], this.maps);
    this.sections.length = 0;
  }
}
