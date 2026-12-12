import type { SessionReplay } from '../../storage/replay-pages.ts';
import * as T from 'three';
import { clamp } from '../../core/math.ts';
import {
  TrackTerrainSurface,
  type TerrainRenderDelta,
} from '../../simulation/offroad/course-terrain.ts';
import { H } from '../../simulation/protocol.ts';
import { MxVenueWind } from './mx-venue-wind.ts';
import { Track } from '../../simulation/track.ts';
import type { BuildQueue } from '../build-queue.ts';
import type { QualityPreset } from '../options.ts';
import { installLightPools } from '../studio/light-pools.ts';
import { Roost } from './roost.ts';
import { Stadium } from './stadium.ts';
import { StartGate } from './start-gate.ts';
import { mxStartLanes } from './mx-launch-soil.ts';
import { TerrainView } from './terrain-view.ts';
import { MxCourseDressing } from './mx-course-dressing.ts';
import { MxCourseLandmarks } from './mx-course-landmarks.ts';
import { MxRidgeWoodland } from './mx-ridge-woodland.ts';
import { installMxArenaLighting } from './mx-arena-lighting.ts';
import { MxTyreTraces } from './mx-tyre-traces.ts';
import { MxLooseSoil } from './mx-loose-soil.ts';
import { MxEarthWindrows } from './mx-earth-windrows.ts';
import { MxMeadow } from './mx-meadow.ts';
import { MxSpectators } from './mx-spectators.ts';
import { mxMarshalLocations } from './mx-trackside-furniture.ts';
import type { MarshalLocation } from '../marshal-staff.ts';

export { installMud, installMudOn, mudUniforms, type MudUniforms } from './mud.ts';
export { DirtBikeModel } from './dirt-bike-model.ts';
/**
 * Off-road venue presentation (WP41), owned by the CircuitScene of a terrain
 * venue: the deformable course terrain, the start gate (motocross and
 * supercross), the supercross stadium bowl, and roost from spinning wheels.
 * Fed by the snapshot (`update`) and by the worker's terrain keyframes
 * (`record`, `showAt` in replays); never written back to the simulation.
 */
export class OffroadScene {
  readonly group = new T.Group();
  terrain: TerrainView | null = null;
  tyreTraces: MxTyreTraces | null = null;
  gate: StartGate | null = null;
  stadium: Stadium | null = null;
  dressing: MxCourseDressing | null = null;
  landmarks: MxCourseLandmarks | null = null;
  ridgeWoodland: MxRidgeWoodland | null = null;
  looseSoil: MxLooseSoil | null = null;
  windrows: MxEarthWindrows | null = null;
  spectators: MxSpectators | null = null;
  meadow: MxMeadow | null = null;
  readonly roost: Roost;
  readonly marshalLocations: MarshalLocation[] = [];
  private lastTime = NaN;
  private replayTime = NaN;
  private replayCut = true;
  private readonly wind = new MxVenueWind();
  private disposed = false;
  private readonly pending: {
    delta: TerrainRenderDelta | undefined;
    time: number;
    live: boolean;
  }[] = [];
  /** The 128 px paint probe keeps the venue silhouette, track, earth colour and
   * crowd cards. Individual grass blades, scattered pebbles, tread marks and
   * airborne roost belong to the riding camera. A static sun bake must also
   * leave moving gate leaves and people out of the ground's lasting shadow. */
  appendCaptureExclusions(roots: T.Object3D[], pass: 'probe' | 'static-shadow') {
    if (!this.gate) return;
    for (const object of [
      this.roost.points,
      this.roost.clods,
      this.roost.contactShadows,
      this.tyreTraces?.mesh,
      this.stadium?.nearCrowd,
    ]) {
      if (object) roots.push(object);
    }
    if (pass === 'probe') {
      for (const object of [this.meadow?.root, this.dressing?.turf, this.looseSoil?.root, this.windrows?.root])
        if (object) roots.push(object);
    } else {
      roots.push(this.gate.movingLeaves);
      if (this.spectators) roots.push(this.spectators.root);
      if (this.stadium) roots.push(this.stadium.crowd);
    }
  }
  constructor(
    readonly track: Track,
    construction: BuildQueue,
  ) {
    const surface = Track.offroadOf(track);
    if (!(surface instanceof TrackTerrainSurface)) throw new Error('Not a terrain venue');
    const course = surface.course;
    const startLanes = mxStartLanes(course.spec.gate);
    this.roost = new Roost(track);
    this.group.name = 'Off-road venue';
    this.group.add(this.roost.points);
    if (this.roost.clods) this.group.add(this.roost.clods);
    if (this.roost.contactShadows) this.group.add(this.roost.contactShadows);
    try {
      this.queue(construction, 'Off-road course terrain', 3, () => {
        this.terrain = new TerrainView(track, startLanes);
        this.roost.groundHeight = (s, lateral, plane) => this.terrain!.heightAt(s, lateral, plane);
        // Night venues light the soil with the floodlight pools, like a ribbon.
        installLightPools(this.terrain.material);
        if (this.stadium) installMxArenaLighting(this.terrain.material, this.stadium.lampGrid);
        this.group.add(this.terrain.group);
        if (course.kind === 'motocross' || course.kind === 'supercross') {
          this.tyreTraces = new MxTyreTraces(track);
          this.group.add(this.tyreTraces.mesh);
        }
        for (const p of this.pending.splice(0)) this.terrain.record(p.delta, p.time, p.live);
        this.syncLooseSoil();
      });
      if (course.spec.gate)
        this.queue(construction, 'Off-road start gate', 1, () => {
          this.gate = new StartGate(track, course, startLanes);
          this.roost.startPad = this.gate;
          this.group.add(this.gate.root);
        });
      if (course.kind === 'supercross')
        this.queue(construction, 'Supercross stadium', 2, () => {
          this.stadium = new Stadium(track);
          if (this.terrain) installMxArenaLighting(this.terrain.material, this.stadium.lampGrid);
          this.group.add(this.stadium.root);
        });
      if (track.circuit.id === 'valley-ridge-mx')
        this.queue(construction, 'Valley Ridge distant woodland', 1, () => {
          this.ridgeWoodland = new MxRidgeWoodland(track);
          this.group.add(this.ridgeWoodland.root);
        });
      if (course.kind === 'motocross' || course.kind === 'supercross') {
        this.queue(construction, 'MX course furniture and shoulders', 3, () => {
          this.dressing = new MxCourseDressing(track, this.wind);
          this.marshalLocations.push(
            ...mxMarshalLocations(track, this.dressing.trackside.plan.sites),
          );
          this.group.add(this.dressing.root, this.dressing.turf);
        });
        this.queue(construction, 'MX loose soil', 1, () => {
          this.looseSoil = new MxLooseSoil(track);
          this.windrows = new MxEarthWindrows(track);
          this.group.add(this.looseSoil.root, this.windrows.root);
          this.syncLooseSoil();
        });
        if (course.kind === 'motocross')
          // After the furniture: onlookers keep clear of its service bays and posts.
          this.queue(construction, 'MX spectators and marshals', 4, () => {
            this.spectators = new MxSpectators(track, this.dressing?.trackside.plan.sites ?? [], this.dressing?.courseSites);
            this.group.add(this.spectators.root, this.spectators.rails);
          });
        if (course.kind === 'motocross') {
          this.meadow = new MxMeadow(
            track,
            () => this.dressing?.trackside.plan.sites ?? [],
            this.wind,
          );
          this.group.add(this.meadow.root);
          this.meadow.queueInitial(construction);
        }
        this.queue(construction, 'MX course identities and jump profiles', 2, () => {
          this.landmarks = new MxCourseLandmarks(track, this.dressing?.courseSites);
          this.group.add(this.landmarks.root);
        });
      }
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  /** A running queue may resume after its renderer closes. Every owned task
   * checks the owner's lifetime, independently of the queue's caller signal. */
  private queue(construction: BuildQueue, label: string, priority: number, work: () => void) {
    construction.add(label, priority, () => {
      if (this.disposed) return;
      try {
        work();
      } catch (error) {
        this.dispose();
        throw error;
      }
    });
  }
  /** Prepare optional scenery inside the renderer's existing paused graphics
   * transaction. Its owner releases or restores assets after compilation. */
  async prepareQuality(
    quality: QualityPreset,
    cancelled: () => boolean,
    yieldControl: () => Promise<void>,
  ) {
    if (this.disposed) return false;
    return this.meadow
      ? this.meadow.prepareQuality(quality, () => this.disposed || cancelled(), yieldControl)
      : null;
  }
  recordWheelPassage(frame: Float32Array) {
    if (!this.disposed) this.tyreTraces?.record(frame, this.roost);
  }
  /** A worker surface keyframe's terrain export. */
  record(delta: TerrainRenderDelta | undefined, time: number, live: boolean) {
    if (this.disposed || !delta) return;
    if (this.terrain) {
      this.terrain.record(delta, time, live);
      if (live) this.syncLooseSoil();
    } else this.pending.push({ delta, time, live });
  }
  /** Replay: show the terrain as it was at `time`; null returns to live. */
  showAt(time: number | null) {
    if (this.disposed) return;
    if (time === null) this.terrain?.showLive();
    else this.terrain?.showAt(time);
    this.syncLooseSoil();
  }
  /** A slider seek, camera hold and ordinary forward playback have
   * different histories, even when two requests are only a frame apart. */
  invalidateReplayRoost() {
    this.replayCut = true;
  }
  showReplayAt(time: number, replay: Pick<SessionReplay, 'visitRecentFrames'>) {
    this.showAt(time);
    if (this.disposed || !this.roost.clods) return true;
    if (this.replayCut || time < this.replayTime || time - this.replayTime > 0.25) {
      const last = this.roost.rebuildAt(time, replay);
      if (last === null) return false;
      this.lastTime = last;
      this.replayCut = false;
    }
    this.replayTime = time;
    return true;
  }
  returnToLive(replay: SessionReplay | null) {
    this.showAt(null);
    this.replayTime = NaN;
    this.replayCut = true;
    if (this.disposed || !this.roost.clods) return;
    const last = replay ? this.roost.rebuildAt(replay.end, replay) : null;
    if (last === null) this.roost.clear();
    this.lastTime = last ?? NaN;
  }
  private syncLooseSoil() {
    if (!this.terrain || !this.looseSoil) return;
    this.looseSoil.conform(this.terrain);
    this.looseSoil.setWetness(this.terrain.soilWetness);
    this.windrows?.conform(this.terrain);
  }
  update(frame: Float32Array, measured = frame) {
    if (this.disposed) return;
    this.gate?.update(frame, measured);
    if (this.stadium) {
      this.stadium.update(frame[H.TIME], frame);
      this.stadium.timing.update(frame);
    }
    const time = frame[H.TIME],
      dt = Number.isFinite(this.lastTime) ? clamp(time - this.lastTime, 0, 0.1) : 0;
    if (this.meadow) this.wind.set(frame[H.WIND_X], frame[H.WIND_Z]);
    this.dressing?.update(time, frame);
    this.spectators?.update(time, frame);
    this.meadow?.update(time);
    // Even a sub-frame reverse seek can cross a takeoff/contact edge.
    // Drop particles and edge history before reading that earlier snapshot.
    if (time < this.lastTime) this.roost.clear();
    this.lastTime = time;
    this.roost.update(frame, dt);
    if (this.terrain) this.tyreTraces?.show(time, this.terrain);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    // Detach before any nested disposal, so the renderer's generic traversal
    // cannot dispose the same instance buffers, templates or texture handles.
    this.group.removeFromParent();
    this.group.visible = false;
    this.pending.length = 0;
    this.roost.groundHeight = null;
    this.tyreTraces?.dispose();
    this.terrain?.dispose();
    this.gate?.dispose();
    this.stadium?.dispose();
    this.dressing?.dispose();
    this.landmarks?.dispose();
    this.ridgeWoodland?.dispose();
    this.looseSoil?.dispose();
    this.windrows?.dispose();
    this.spectators?.dispose();
    this.meadow?.dispose();
    this.marshalLocations.length = 0;
    this.roost.dispose();
    this.group.clear();
  }
}
/** The off-road presentation for a terrain venue, else null. */
export function offroadSceneFor(track: Track, construction: BuildQueue) {
  return Track.offroadOf(track) instanceof TrackTerrainSurface
    ? new OffroadScene(track, construction)
    : null;
}
