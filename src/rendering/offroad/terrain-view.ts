import * as T from 'three';
import { clamp, mod } from '../../core/math.ts';
import {
  TrackTerrainSurface,
  type CourseTerrain,
  type TerrainRenderDelta,
} from '../../simulation/offroad/course-terrain.ts';
import { COURSE_CELL, SOIL_KINDS, relief, type SoilKind } from '../../simulation/offroad/course.ts';
import { Track, trackPoint } from '../../simulation/track.ts';
import { TERRAIN } from '../../simulation/terrain.ts';
import { materials } from '../materials/index.ts';
import { markItems } from '../attribute-ranges.ts';
import { installScannedSoil, soilSlotOf, soilSlots, writeSoilSlot } from '../ground/soil-splat.ts';
import type { ScanLayer } from '../ground/scan-store.ts';
import { installMxSoilDetail, MX_SOIL_COLOURS, MX_SX_SOIL_COLOURS } from './mx-soil-detail.ts';
import { installMxSoilMorphology, MX_SOIL_MORPHOLOGY_KINDS } from './mx-soil-morphology.ts';
import { installMxCutBank } from './mx-cut-bank.ts';
import { installMxArenaApron } from './mx-arena-apron.ts';
import { installMxSoilParallax } from './mx-soil-parallax.ts';
import { mxStartLanes } from './mx-launch-soil.ts';
import { mxSoilSample, sampleMxSoilTransition } from './mx-soil-transition.ts';
import { installMxTerrainShadow } from './mx-terrain-shadow.ts';
import { MxTerrainNormalEdges } from './mx-terrain-normal-edges.ts';
import { brakingBumpSample, sampleBrakingBumps } from '../../simulation/offroad/braking-bumps.ts';
import { installMxBrakingBumps } from './mx-braking-bumps.ts';
import { mxCourseWearSample, sampleMxCourseWear } from './mx-course-wear.ts';
import { MxTrafficSweep } from './mx-traffic-sweep.ts';
import { collectOffroadMaps, disposeOffroadResources } from './owned-resources.ts';

/** Soil albedo per kind (sRGB; the soil detail map multiplies it). */
export const SOIL_COLOURS: Readonly<Record<SoilKind, number>> = Object.freeze({
  hardpack: 0x8a6d50,
  loam: 0x6c5440,
  sand: 0xb39b74,
  mud: 0x4c3b2c,
  gravel: 0x8d857a,
  asphalt: 0x4b4c4d,
  turf: 0x56683b,
});
/** Render rows per mesh chunk (1 m each): culled and re-uploaded per chunk. */
const CHUNK_ROWS = 96;
interface Chunk {
  mesh: T.Mesh;
  first: number;
  rows: number;
  base: Float32Array;
  edges: MxTerrainNormalEdges | null;
  dirtyFirst: number;
  dirtyLast: number;
  heightDirty: boolean;
}
/** One recorded export, for replays (the soil as it was at that time). */
interface Keyframe {
  time: number;
  delta: TerrainRenderDelta;
}
/**
 * Deformable course terrain mesh (WP41): the course band as a render grid of
 * 2 x 2 physics cells (0.5 m across, 1 m along the lap) laid in the Track
 * frame, posed from the authoritative terrain state the physics worker
 * exports with each surface keyframe (rut depth and compaction per block,
 * session wetness). The base ground (Track cross-section plus the jumps,
 * berms and joker island) is computed locally from the same course data;
 * vertices over another section of the course (hairpin legs, parallel
 * straights) are dropped. Soil kind is the vertex colour; moisture darkens
 * through the shared soil material. Keyframes are kept for the session so a
 * replay shows the ruts as they were at its time.
 */
export class TerrainView {
  readonly group = new T.Group();
  /** Increments when the actual triangulated receiving surface moves. */
  geometryRevision = 0;
  /** Last displayed geometry revision that moved a corner of each soil cell. */
  readonly heightRevisions: Uint32Array;
  readonly material: T.MeshPhysicalMaterial;
  private readonly terrain: CourseTerrain;
  private readonly footRoad = trackPoint();
  private readonly triangleA = new T.Vector3();
  private readonly triangleB = new T.Vector3();
  private readonly triangleC = new T.Vector3();
  private readonly depth: Float32Array;
  private readonly compaction: Float32Array;
  private readonly chunks: Chunk[] = [];
  private readonly history: Keyframe[] = [];
  private shown = -1;
  private wetness = 0;
  private disposed = false;
  private readonly ownedTextures = new Set<T.Texture>();
  private readonly motocross: boolean;
  /** Photographed soil sets of this course (ground/soil-splat.ts). */
  readonly soilSlots: readonly ScanLayer[];
  /** Broad variation uses a resident soil scan, never the MX/SX turf slot. */
  readonly soilMacro: ScanLayer;
  private readonly supercross: boolean;
  constructor(readonly track: Track, startLanes?: ReturnType<typeof mxStartLanes>) {
    const surface = Track.offroadOf(track);
    if (!(surface instanceof TrackTerrainSurface)) throw new Error('Not a terrain venue');
    this.terrain = surface.terrain;
    this.motocross = surface.kind === 'motocross' || surface.kind === 'supercross';
    this.supercross = surface.kind === 'supercross';
    const t = this.terrain,
      blocks = t.renderColumns * t.renderRows;
    this.depth = new Float32Array(blocks);
    this.heightRevisions = new Uint32Array(blocks);
    this.compaction = new Float32Array(blocks);
    this.group.name = 'Off-road course terrain (deformable)';
    this.material = materials.soil({ tile: 0.28 });
    collectOffroadMaps(this.material, this.ownedTextures);
    // Kinds on this course (cells off the course read as the venue's turf).
    const kinds = new Set<SoilKind>(['turf']);
    for (let i = 0; i < t.soil.length; i++) kinds.add(SOIL_KINDS[t.soil[i]] ?? 'loam');
    if (this.motocross) kinds.add('hardpack');
    this.soilSlots = soilSlots(kinds);
    // The macro tap is not blurred: a forest-floor scan stretches needles
    // across the worked track. Both MX courses use resident mineral earth.
    this.soilMacro = this.motocross ? 'dryEarth' : this.soilSlots[0];
    installScannedSoil(this.material, this.soilSlots, this.soilMacro);
    if (this.motocross) {
      const gate = surface.course.spec.gate;
      installMxSoilDetail(this.material, track.length, this.supercross, gate?.s, startLanes ?? mxStartLanes(gate));
      installMxSoilMorphology(this.material);
      installMxBrakingBumps(this.material);
      installMxTerrainShadow(this.material);
      installMxSoilParallax(this.material);
      if (this.supercross) installMxArenaApron(this.material, true);
      else installMxCutBank(this.material);
    }
    for (let first = 0; first < t.renderRows; first += CHUNK_ROWS)
      this.chunks.push(this.buildChunk(first, Math.min(CHUNK_ROWS, t.renderRows - first)));
    this.joinNormals(true);
  }
  private buildChunk(first: number, rows: number): Chunk {
    const t = this.terrain,
      track = this.track,
      L = track.length,
      cols = t.renderColumns,
      p = trackPoint(),
      q = trackPoint(),
      colour = new T.Color();
    const sample = this.motocross ? mxSoilSample() : null,
      bank = this.motocross ? { bed: 0, lip: 0 } : undefined,
      section = relief(),
      wear = this.motocross ? mxCourseWearSample() : null,
      sweep = this.motocross ? new MxTrafficSweep() : null,
      braking = this.motocross ? brakingBumpSample() : null,
      brakingSpans = t.course.spec.brakingBumps ?? [],
      brakingHeight = Math.max(0.001, ...brakingSpans.map((span) => span.height));
    const palette = this.motocross
      ? SOIL_KINDS.map(
          (kind) => new T.Color((this.supercross ? MX_SX_SOIL_COLOURS : MX_SOIL_COLOURS)[kind]),
        )
      : [];
    // A prepared MX line is mineral soil, not the photographed roots/leaves
    // of an undisturbed forest floor. Reuse dry earth's granular detail for
    // worked loam as well as its broad colour variation above.
    // Physics kind, moisture, vertex albedo and every non-MX venue stay intact.
    const slots = this.motocross
      ? SOIL_KINDS.map((kind) =>
          soilSlotOf(
            kind === 'loam' && this.soilSlots.includes('dryEarth') ? 'hardpack' : kind,
            this.soilSlots,
          ),
        )
      : [];
    const vx = cols + 1,
      vz = rows + 1,
      count = vx * vz;
    const position = new Float32Array(count * 3),
      colours = new Float32Array(count * 3),
      state = new Float32Array(count * 3),
      layers = new Float32Array(count * 4),
      mxCourse = this.motocross ? new Float32Array(count * 4) : null,
      mxCourseWidth = this.motocross ? new Float32Array(count) : null,
      mxCourseWear = this.motocross ? new Float32Array(count * 4) : null,
      mxSoilMix = this.motocross ? new Float32Array(count * 4) : null,
      mxBrakingWork = this.motocross ? new Float32Array(count * 4) : null,
      topoSize = this.supercross ? 2 : 4,
      mxSoilTopo = this.motocross ? new Float32Array(count * topoSize) : null,
      uv = new Float32Array(count * 2),
      base = new Float32Array(count),
      keep = new Uint8Array(count);
    const stepLateral = COURSE_CELL.lateral * 2,
      stepAlong = COURSE_CELL.along * 2;
    for (let r = 0; r < vz; r++) {
      const s = Math.min(L, (first + r) * stepAlong);
      track.at(s, p);
      if (wear && sweep) {
        sampleMxCourseWear(t.course, s, p.curvature, wear);
        sweep.prepare(t.course, s, p.curvature);
      }
      // Inside a tight turn the band would fold over the centre of curvature.
      const inside = Math.abs(p.curvature) > 1e-4 ? 0.85 / Math.abs(p.curvature) : Infinity;
      for (let c = 0; c < vx; c++) {
        const k = r * vx + c;
        let lateral = t.lateralMin + c * stepLateral;
        if (p.curvature * lateral > 0 && Math.abs(lateral) > inside)
          lateral = Math.sign(lateral) * inside;
        const x = p.x + p.nx * lateral,
          z = p.z + p.nz * lateral,
          h = t.course.groundAt(s, lateral, p, section, bank);
        if (mxSoilTopo && sweep) {
          mxSoilTopo[k * topoSize + 1] = sweep.at(lateral);
          // Surveyed fill height and falling outward grade. A naturally
          // sloping hillside has neither, even on an inclined straight.
          if (!this.supercross) {
            mxSoilTopo[k * topoSize + 2] = section.h;
            mxSoilTopo[k * topoSize + 3] = -Math.sign(lateral) * section.dl;
          }
        }
        base[k] = h;
        position[k * 3] = x;
        position[k * 3 + 1] = h;
        position[k * 3 + 2] = z;
        // Track-frame UV (lateral, lap metres / 5): the soil detail runs
        // along the lap and the night light pools read the same frame.
        uv[k * 2] = lateral / 5;
        uv[k * 2 + 1] = s / 5;
        // A vertex nearer another part of the course belongs to that part.
        const nearest = Math.abs(track.nearest(x, z, q));
        const gap = Math.abs(mod(q.s - s + L / 2, L) - L / 2);
        keep[k] = gap < 6 || nearest >= Math.abs(lateral) - 0.5 ? 1 : 0;
        const cell = t.cellIndex(
          clamp(lateral, t.lateralMin, t.lateralMin + t.columns * COURSE_CELL.lateral - 0.01),
          s,
        );
        const kind = cell < 0 ? 'turf' : t.soilKind(cell);
        if (sample) {
          sampleMxSoilTransition(t, lateral, s, sample);
          colour.setRGB(0, 0, 0);
          for (let soil = 0; soil < SOIL_KINDS.length; soil++) {
            const weight = sample.weights[soil];
            colour.r += palette[soil].r * weight;
            colour.g += palette[soil].g * weight;
            colour.b += palette[soil].b * weight;
            if (slots[soil] < this.soilSlots.length - 1) layers[k * 4 + slots[soil]] += weight;
          }
          state[k * 3] = sample.moisture;
          if (mxSoilMix)
            for (let component = 0; component < MX_SOIL_MORPHOLOGY_KINDS.length; component++)
              mxSoilMix[k * 4 + component] =
                sample.weights[SOIL_KINDS.indexOf(MX_SOIL_MORPHOLOGY_KINDS[component])];
        } else {
          // Preserve the pre-existing RX/stage rendering byte for byte.
          colour.setHex(SOIL_COLOURS[kind]).convertSRGBToLinear();
          state[k * 3] = cell < 0 ? 0 : t.baseMoisture[cell] / 255;
          writeSoilSlot(layers, k, soilSlotOf(kind, this.soilSlots), this.soilSlots.length);
        }
        colours[k * 3] = colour.r;
        colours[k * 3 + 1] = colour.g;
        colours[k * 3 + 2] = colour.b;
        if (braking && bank && mxBrakingWork) {
          sampleBrakingBumps(brakingSpans, s, lateral, L, braking);
          mxBrakingWork[k * 4] = braking.work;
          mxBrakingWork[k * 4 + 1] = clamp(braking.h / brakingHeight, 0, 1);
          mxBrakingWork[k * 4 + 2] = bank.bed;
          mxBrakingWork[k * 4 + 3] = bank.lip;
        }
        if (mxCourse) {
          mxCourse[k * 4] = lateral;
          mxCourse[k * 4 + 1] = s;
          mxCourse[k * 4 + 2] = sample
            ? 1 -
              sample.weights[SOIL_KINDS.indexOf('turf')] -
              sample.weights[SOIL_KINDS.indexOf('asphalt')]
            : kind === 'turf' || kind === 'asphalt'
              ? 0
              : 1;
          mxCourse[k * 4 + 3] = clamp(p.curvature * 20, -1, 1);
          if (mxCourseWidth) mxCourseWidth[k] = p.width;
          if (mxCourseWear && wear) {
            mxCourseWear[k * 4] = wear.launch;
            mxCourseWear[k * 4 + 1] = wear.landing;
            mxCourseWear[k * 4 + 2] = wear.air;
            mxCourseWear[k * 4 + 3] = wear.berm;
          }
        }
      }
    }
    if (mxSoilTopo && mxCourse) {
      // Presentation-only drainage: concavity of the prepared ground at the
      // scale of lips, landings, rollers and berm feet (base course, not the
      // live ruts, which the soil shader already reads). Neighbours beyond
      // this strip come from the same analytic course, so strips agree.
      const height = (row: number, column: number, k: number) => {
        const c = clamp(column, 0, vx - 1);
        if (row >= 0 && row < vz) return base[row * vx + c];
        return t.baseHeight(
          mod(mxCourse[k * 4 + 1] + (row - Math.floor(k / vx)) * stepAlong, L),
          mxCourse[(Math.floor(k / vx) * vx + c) * 4],
        );
      };
      for (let r = 0; r < vz; r++)
        for (let c = 0; c < vx; c++) {
          const k = r * vx + c,
            h = base[k];
          const near =
              (height(r - 2, c, k) +
                height(r + 2, c, k) +
                height(r, c - 2, k) +
                height(r, c + 2, k)) /
                4 -
              h,
            far = (height(r - 5, c, k) + height(r + 5, c, k)) / 2 - h;
          mxSoilTopo[k * topoSize] = clamp((near * 0.6 + far * 0.4) / 0.22, -1, 1);
        }
    }
    const index: number[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = r * vx + c,
          b = a + 1,
          d = a + vx,
          e = d + 1;
        if (!(keep[a] && keep[b] && keep[d] && keep[e])) continue;
        index.push(a, d, b, b, d, e);
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.BufferAttribute(position, 3).setUsage(T.DynamicDrawUsage),
    );
    geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    geometry.setAttribute(
      'apexSoilState',
      new T.BufferAttribute(state, 3).setUsage(T.DynamicDrawUsage),
    );
    geometry.setAttribute('apexSoilLayers', new T.BufferAttribute(layers, 4));
    if (mxCourse) geometry.setAttribute('mxCourse', new T.BufferAttribute(mxCourse, 4));
    if (mxCourseWidth)
      geometry.setAttribute('mxCourseWidth', new T.BufferAttribute(mxCourseWidth, 1));
    if (mxCourseWear) geometry.setAttribute('mxCourseWear', new T.BufferAttribute(mxCourseWear, 4));
    if (mxSoilMix) geometry.setAttribute('mxSoilMix', new T.BufferAttribute(mxSoilMix, 4));
    if (mxBrakingWork)
      geometry.setAttribute('mxBrakingWork', new T.BufferAttribute(mxBrakingWork, 4));
    if (mxSoilTopo) geometry.setAttribute('mxSoilTopo', new T.BufferAttribute(mxSoilTopo, topoSize));
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.setAttribute('uv1', new T.BufferAttribute(uv.slice(), 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    (geometry.getAttribute('normal') as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    // Ruts only lower a vertex, by at most the simulation's depth cap. Keep
    // conservative bounds for every replay/live state without a full bounds
    // scan on each sparse update or a chunk disappearing at a frustum edge.
    const depression = TERRAIN.maxDepth + 1e-4; // Float32 position upload allowance.
    geometry.boundingSphere!.radius += depression;
    geometry.boundingBox!.min.y -= depression;
    const mesh = new T.Mesh(geometry, this.material);
    mesh.name = `Course terrain ${first}-${first + rows} m`;
    mesh.receiveShadow = true;
    mesh.castShadow = this.motocross;
    this.group.add(mesh);
    const edges = this.motocross ? new MxTerrainNormalEdges(geometry, vx) : null;
    return { mesh, first, rows, base, edges, dirtyFirst: Infinity, dirtyLast: -1, heightDirty: false };
  }
  /** A worker keyframe: record it (replays) and, live, show it. */
  record(delta: TerrainRenderDelta | undefined, time: number, live: boolean) {
    if (!delta) return;
    // A full export (session start, flashback) replaces the field: keyframes
    // at or after its time belong to the abandoned timeline.
    if (delta.reset) {
      while (this.history.length && this.history.at(-1)!.time >= time) this.history.pop();
      this.shown = -1;
    }
    this.history.push({ time, delta });
    if (live) this.showLive();
  }
  /** Show the newest recorded state. */
  showLive() {
    this.showIndex(this.history.length - 1);
  }
  /** Show the field as it was at race time `time` (replay). */
  showAt(time: number) {
    let lo = -1;
    for (let i = 0; i < this.history.length; i++) if (this.history[i].time <= time) lo = i;
    this.showIndex(lo);
  }
  private showIndex(target: number) {
    if (target === this.shown) return;
    // Forward from the shown state when possible; else rebuild from the
    // last full export at or before the target.
    let from = this.shown + 1;
    if (target < this.shown || this.shown < 0) {
      // Before the first export there is no session soaking. Restore this
      // alongside the fields: a seek to -1 must not keep a later wet film.
      this.setWetness(0);
      from = 0;
      for (let i = target; i >= 0; i--)
        if (this.history[i].delta.reset) {
          from = i;
          break;
        }
      // A full export below clears the previous display itself. Earlier
      // than the first export (or with only deltas), start from clean soil.
      if (target < 0 || !this.history[from].delta.reset) this.clearBlocks();
    }
    for (let i = from; i <= target; i++) this.apply(this.history[i].delta);
    this.shown = target;
    this.upload();
  }
  private clearBlocks() {
    for (let block = 0; block < this.depth.length; block++)
      if (this.depth[block] !== 0 || this.compaction[block] !== 0) this.setBlock(block, 0, 0);
  }
  private apply(delta: TerrainRenderDelta) {
    if (delta.reset) this.clearBlocks();
    const b = delta.blocks;
    for (let k = 0; k + 2 < b.length; k += 3) {
      const block = b[k];
      if (!(block >= 0 && block < this.depth.length)) continue;
      this.setBlock(block, b[k + 1], b[k + 2]);
    }
    this.setWetness(delta.wetness);
  }
  private setBlock(block: number, depth: number, compaction: number) {
    const heightChanged = this.depth[block] !== depth;
    if (!heightChanged && this.compaction[block] === compaction) return;
    const cols = this.terrain.renderColumns;
    if (heightChanged) {
      // The moved corner supports up to four imprint cells across the lap seam.
      const previous = (block - cols + this.depth.length) % this.depth.length;
      const revision = this.geometryRevision + 1;
      this.heightRevisions[block] = this.heightRevisions[previous] = revision;
      if (block % cols !== 0)
        this.heightRevisions[block - 1] = this.heightRevisions[previous - 1] = revision;
    }
    this.depth[block] = depth;
    this.compaction[block] = compaction;
    const row = Math.floor(block / cols), column = block % cols;
    const index = Math.floor(row / CHUNK_ROWS), chunk = this.chunks[index];
    this.writeBlock(chunk, row - chunk.first, column, depth, compaction, heightChanged);
    // The first row of each strip is also the preceding strip's final row.
    if (row === chunk.first) {
      const previous = this.chunks[mod(index - 1, this.chunks.length)];
      this.writeBlock(previous, previous.rows, column, depth, compaction, heightChanged);
    }
  }
  private writeBlock(
    chunk: Chunk, row: number, column: number, depth: number, compaction: number, heightChanged: boolean,
  ) {
    const columns = this.terrain.renderColumns;
    const first = row * (columns + 1) + column;
    // The outer edge duplicates the final soil block at the ribbon's boundary.
    const last = first + Number(column === columns - 1);
    const g = chunk.mesh.geometry;
    const position = g.getAttribute('position'), state = g.getAttribute('apexSoilState');
    for (let vertex = first; vertex <= last; vertex++) {
      if (heightChanged) position.setY(vertex, chunk.base[vertex] - depth);
      state.setY(vertex, compaction);
      state.setZ(vertex, depth);
    }
    chunk.dirtyFirst = Math.min(chunk.dirtyFirst, first);
    chunk.dirtyLast = Math.max(chunk.dirtyLast, last);
    chunk.heightDirty ||= heightChanged;
  }
  private setWetness(wetness: number) {
    this.wetness = wetness;
    (this.material.userData.soil as { apexSoilWetness: T.IUniform<number> }).apexSoilWetness.value =
      this.wetness;
  }
  private upload() {
    const stride = this.terrain.renderColumns + 1;
    if (this.chunks.some((chunk) => chunk.heightDirty)) this.geometryRevision++;
    for (const chunk of this.chunks) {
      const { dirtyFirst, dirtyLast } = chunk;
      if (dirtyLast < dirtyFirst) continue;
      const g = chunk.mesh.geometry;
      markItems(g.getAttribute('apexSoilState') as T.BufferAttribute, dirtyFirst, dirtyLast);
      if (chunk.heightDirty) {
        markItems(g.getAttribute('position') as T.BufferAttribute, dirtyFirst, dirtyLast);
        g.computeVertexNormals();
        // Only triangles touching a moved vertex can affect its neighbours.
        // The shared edge normals are marked separately after both strips update.
        const normal = g.getAttribute('normal') as T.BufferAttribute;
        const firstNormal = Math.max(0, dirtyFirst - stride - 1);
        const lastNormal = Math.min(normal.count - 1, dirtyLast + stride + 1);
        markItems(normal, firstNormal, lastNormal);
        chunk.edges?.refresh();
      }
    }
    // First update every changed face ring, then combine raw area-weighted
    // contributions. A near-edge rut can change a neighbour's edge normal
    // even when none of that neighbour's own positions/state changed.
    this.joinNormals();
    for (const chunk of this.chunks) {
      chunk.dirtyFirst = Infinity;
      chunk.dirtyLast = -1;
      chunk.heightDirty = false;
    }
  }
  private joinNormals(all = false) {
    if (!this.motocross) return;
    for (let i = 0; i < this.chunks.length; i++) {
      const current = this.chunks[i],
        next = this.chunks[(i + 1) % this.chunks.length];
      if (all || current.heightDirty || next.heightDirty) current.edges!.join(next.edges!);
    }
  }
  /** Cacheable cell of a stationary mark in the deforming soil ribbon. */
  heightCellAt(s: number, lateral: number) {
    const t = this.terrain;
    const column = (lateral - t.lateralMin) / (COURSE_CELL.lateral * 2);
    if (column < 0 || column > t.renderColumns) return -1;
    const row = Math.min(t.renderRows - 1, Math.floor(mod(s, this.track.length) / (COURSE_CELL.along * 2)));
    return row * t.renderColumns + Math.min(t.renderColumns - 1, Math.floor(column));
  }
  /** Height of the currently displayed grid at course coordinates. Cosmetic
   * ground contacts can follow live/replayed ruts without reading the later
   * worker state. Use the mesh's two triangles, not bilinear interpolation:
   * the latter lifts particles off a saddle or sinks them below a rut lip.
   * The short final row wraps at the true lap length. Outside the mesh band
   * the original course ground remains the receiver. No simulation writes. */
  heightAt(s: number, lateral: number, plane?: T.Plane) {
    const t = this.terrain,
      station = mod(s, this.track.length),
      across = COURSE_CELL.lateral * 2,
      along = COURSE_CELL.along * 2,
      column = (lateral - t.lateralMin) / across;
    if (column < 0 || column > t.renderColumns) return t.baseHeight(station, lateral);
    const row = Math.min(t.renderRows - 1, Math.floor(station / along)),
      chunk = this.chunks[Math.floor(row / CHUNK_ROWS)],
      positions = chunk.mesh.geometry.getAttribute('position'),
      c = Math.min(t.renderColumns - 1, Math.floor(column)),
      x = column - c,
      z = (station - row * along) / (Math.min(this.track.length, (row + 1) * along) - row * along),
      a = (row - chunk.first) * (t.renderColumns + 1) + c,
      b = a + 1,
      d = a + t.renderColumns + 1,
      e = d + 1;
    if (plane) {
      const lower = x + z <= 1;
      plane.setFromCoplanarPoints(
        this.triangleA.fromBufferAttribute(positions, lower ? a : e),
        this.triangleB.fromBufferAttribute(positions, lower ? d : b),
        this.triangleC.fromBufferAttribute(positions, lower ? b : d),
      );
      if (plane.normal.y < 0) plane.negate();
    }
    if (x + z <= 1) {
      const h = positions.getY(a);
      return h + (positions.getY(b) - h) * x + (positions.getY(d) - h) * z;
    }
    const h = positions.getY(e);
    return h + (positions.getY(d) - h) * (1 - x) + (positions.getY(b) - h) * (1 - z);
  }
  /** The same deformed face as heightAt, expressed as a world-space plane. */
  planeAtWorld(point: T.Vector3, out: T.Plane) {
    if (this.disposed) return false;
    const lateral = this.track.nearest(point.x, point.z, this.footRoad, point.y);
    const column = (lateral - this.terrain.lateralMin) / (COURSE_CELL.lateral * 2);
    if (column < 0 || column > this.terrain.renderColumns) return false;
    this.heightAt(this.footRoad.s, lateral, out);
    return out.normal.y > 0.1;
  }
  /** Session soaking of the soil as currently shown, 0..1. */
  get soilWetness() {
    return this.wetness;
  }
  /** Deformed blocks shown (diagnostics, tests). */
  get deformedBlocks() {
    let n = 0;
    for (let i = 0; i < this.depth.length; i++) if (this.depth[i] > 0) n++;
    return n;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    disposeOffroadResources([this.group], [this.material], this.ownedTextures);
    this.chunks.length = 0;
    this.history.length = 0;
    this.ownedTextures.clear();
  }
}
