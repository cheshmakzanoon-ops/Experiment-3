import type * as T from 'three';
import { loadLazyData } from '../core/lazy-data.ts';
import { scannedGround } from '../rendering/ground/scan-store.ts';
import { controls, type Assist, type Controls, type WeatherPreset } from '../simulation/config.ts';
import {
  isRace,
  resolveEvents,
  type FestivalEvent,
  type FestivalResult,
} from '../simulation/open-world/festival-events.ts';
import { regionStructures } from '../simulation/open-world/placement.ts';
import {
  festivalDefaultVehicle,
  festivalVehicles,
  type FestivalCommand,
  type FestivalStatus,
} from '../simulation/open-world/session.ts';
import { openWorld } from '../simulation/open-world/world.ts';
import { F, H, R, RACE_BASE, carBase } from '../simulation/protocol.ts';
import { vehicleAt } from '../simulation/vehicles.ts';
import type { LightingMode } from '../rendering/daylight.ts';
import { FestivalRenderer } from '../rendering/open-world/festival-renderer.ts';
import { FestivalRiders } from '../rendering/festival-riders.ts';
import { LiveFrameClock } from '../rendering/live-frame-clock.ts';
import { TrafficCars } from '../rendering/traffic-cars.ts';
import type { GraphicsOptions, QualityPreset } from '../rendering/options.ts';
import type { AudioView } from '../audio/spatial.ts';
import type { Livery } from '../storage/livery.ts';
import { FestivalHud } from '../ui/festival-hud.ts';
import { minimapHeading } from '../ui/festival-map.ts';
import { FestivalControls, festivalMenuState } from './festival-controls.ts';
import { SessionLifetime } from './session-lifetime.ts';
import { emitGameEvent } from '../steam/events.ts';
import { FestivalStatusObserver } from '../steam/hooks.ts';
import {
  FESTIVAL_SAVE_KEY,
  festivalMachineChoice,
  recordFestivalBest,
  validateFestivalSave,
  type FestivalSave,
} from './festival-save.ts';
import type { FromOpenWorld, ToOpenWorld } from '../workers/open-world-protocol.ts';
import OpenWorldWorker from '../workers/open-world.worker.ts?worker&inline';
import TileWorker from '../workers/open-world-tiles.worker.ts?worker&inline';

/** What the application lends the festival while it runs. */
export interface FestivalHost {
  canvas: HTMLCanvasElement;
  /** The application's WebGL renderer (one context per canvas). */
  renderer: T.WebGLRenderer;
  /** Container for the festival HUD. */
  element: HTMLElement;
  quality: QualityPreset;
  graphics: GraphicsOptions;
  reducedMotion?: boolean;
  shake?: number;
  lighting: LightingMode;
  loading(text: string): void;
  loaded(): void;
  toast(message: string): void;
  /** Leave the festival (the host restores its own presentation). */
  exit(): void;
  /** The player's saved livery edit: catalogue bodies wear it over the
   * machine's default colourway (VehicleBodies.setPlayerLivery). */
  livery?(): Livery | null;
  /** Driving input on or off: off while a festival menu is open, so the
   * keyboard reaches its buttons (the host's InputController). */
  driving?(on: boolean): void;
  /** Hardware cues use accepted physics frames, independently of GPU cadence. */
  contactFeedback?(frame: Float32Array | null): void;
  /** Driving audio from the festival's frames (engine voices, contacts, wind). */
  audio?: {
    start(): Promise<void>;
    stop(): void;
    update(
      frame: Float32Array,
      cockpit: boolean,
      playing: boolean,
      view: AudioView,
      liveHuman: boolean,
    ): void;
  };
  /** Career/progression hook: every finished or abandoned event result. */
  onResult?(result: FestivalResult): void;
  /** Persisted festival state (discovered events, best results). */
  load?(): Promise<unknown>;
  save?(state: FestivalSave): Promise<void>;
}
export interface FestivalStartOptions {
  /** Cancel pending startup or close the running session with its host. */
  signal?: AbortSignal;
  vehicle?: string;
  weather?: WeatherPreset;
  assist?: Assist;
  seed?: number;
  /** Session identity for result run ids (the career pays each run once). */
  session?: string;
  /** Fast-travel to this event once the region has streamed in
   * (a career start). */
  travel?: string;
  /** The machine is the career's loan: driven this session, but not saved
   * as the festival's machine (it was not the player's choice). */
  loaner?: boolean;
}
export { FESTIVAL_SAVE_KEY, validateFestivalSave, type FestivalSave };

/**
 * The festival session controller: owns the open-world simulation worker,
 * the terrain tile worker, the festival renderer (on the application's GL
 * context) and the HUD; turns application input and actions into festival
 * commands; streams snapshots into the renderer; forwards typed results to
 * the career hook and persists discoveries and best results.
 */
export class FestivalSession {
  private worker: Worker;
  private tiles: Worker;
  private renderer: FestivalRenderer | null = null;
  private hud: FestivalHud | null = null;
  private current: Float32Array | null = null;
  private previous: Float32Array | null = null;
  private readonly liveFrames = new LiveFrameClock();
  /** Wall time of the last submitted presentation, retained across GPU/idle skips. */
  private lastTime = 0;
  private renderedState: 'driving' | 'paused' | 'photo' | null = null;
  private redrawRevision = 0;
  private renderedRevision = -1;
  private resizeRevision = 0;
  private renderedResizeRevision = 0;
  private status: FestivalStatus | null = null;
  /** Achievements: turns status samples into jump / chain / discovery events. */
  private readonly achievements = new FestivalStatusObserver(emitGameEvent);
  private traffic: TrafficCars | null = null;
  private riders: FestivalRiders | null = null;
  private controls: FestivalControls | null = null;
  /** Fast travel in progress: the simulation is held and frames are not
   * drawn while the destination streams in behind the loading screen. */
  private travelling = false;
  private events: readonly FestivalEvent[] = [];
  private disposed = false;
  private pageSuspended = false;
  private pageEpoch = 0;
  private booting = true;
  private commandSerial = 0;
  private readonly commandRequests = new Map<
    number,
    { resolve(): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }
  >();
  private readyResolve: (() => void) | null = null;
  private readyReject: ((e: Error) => void) | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private save: FestivalSave;
  private releaseMouseLook() {
    if (document.pointerLockElement === this.host.canvas) document.exitPointerLock();
  }
  private readonly photoKeys = (event: KeyboardEvent) => {
    if (!this.renderer?.photo || event.code !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.setPhoto(false);
  };
  private constructor(
    private readonly host: FestivalHost,
    save: FestivalSave | null,
    private readonly lifetime: SessionLifetime,
  ) {
    this.save = save ?? {
      version: 1,
      discovered: [],
      best: {},
      vehicle: festivalDefaultVehicle(),
      traffic: true,
    };
    this.worker = new OpenWorldWorker();
    try {
      this.tiles = new TileWorker();
    } catch (error) {
      this.worker.terminate();
      throw error;
    }
    this.worker.onmessage = (event: MessageEvent<FromOpenWorld>) => this.receive(event.data);
    this.worker.onerror = (event) =>
      this.fail(new Error(event.message || 'Festival worker failed'), true);
    this.worker.onmessageerror = () =>
      this.fail(new Error('Festival message could not be decoded'), true);
    this.tiles.onerror = (event) =>
      this.fail(new Error(event.message || 'Festival terrain worker failed'), true);
    this.tiles.onmessageerror = () =>
      this.fail(new Error('Festival terrain message could not be decoded'), true);
    this.lifetime.signal.addEventListener('abort', () => this.dispose(), { once: true });
    window.addEventListener('keydown', this.photoKeys, true);
    const options = { signal: this.lifetime.signal };
    host.canvas.addEventListener('dblclick', () => {
      if (this.renderer?.mode === 'cockpit' && this.drivingInputEnabled && !this.renderer.photo)
        void host.canvas.requestPointerLock?.()?.then(
          () => {
            if (this.disposed) this.releaseMouseLook();
          },
          () => {
            if (!this.disposed) host.toast('Mouse look unavailable.');
          },
        );
    }, options);
    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement === host.canvas && this.drivingInputEnabled)
        this.renderer?.moveCockpitLook(event.movementX, event.movementY);
    }, options);
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== host.canvas) this.renderer?.centreLook();
    }, options);
    // OrbitControls handles these inputs itself. Request their next available
    // photo draw immediately; passive photography keeps the normal idle cap.
    host.canvas.addEventListener('pointermove', (event) => {
      if (this.renderer?.photo && event.buttons) this.redrawRevision++;
    }, options);
    host.canvas.addEventListener('wheel', () => {
      if (this.renderer?.photo) this.redrawRevision++;
    }, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // Browsers may stop RAF altogether while hidden.
        this.host.contactFeedback?.(null);
        this.lastTime = 0;
        this.renderedState = null;
      }
    }, options);
  }
  static async start(host: FestivalHost, options: FestivalStartOptions = {}) {
    const lifetime = new SessionLifetime('Festival session closed', options.signal);
    let session: FestivalSession | null = null;
    try {
      lifetime.check();
      host.loading('Building the Solvane festival region…');
      lifetime.check();
      // The festival shares the circuit scenery and crew kits; production builds
      // serve their authored tables from separate chunks (src/core/lazy-data.ts).
      await lifetime.wait(loadLazyData());
      lifetime.check();
      await lifetime.frame();
      lifetime.check();
      const saved = await lifetime.wait(host.load?.().catch(() => null) ?? Promise.resolve(null));
      lifetime.check();
      session = new FestivalSession(host, validateFestivalSave(saved), lifetime);
      lifetime.check();
      await session.boot(options);
      lifetime.check();
      session.booting = false;
    } catch (error) {
      lifetime.close(error instanceof Error ? error : new Error(String(error)));
      session?.dispose();
      throw error;
    }
    return session;
  }
  private loading(message: string) {
    this.lifetime.check();
    this.host.loading(message);
    this.lifetime.check();
  }
  private async boot(options: FestivalStartOptions) {
    const host = this.host;
    const world = openWorld();
    this.loading('Planning event routes and town streets…');
    await this.lifetime.delay(0);
    this.lifetime.check();
    const events = resolveEvents(world);
    this.events = events;
    const structures = regionStructures(world);
    this.loading('Building roads, buildings and water…');
    await this.lifetime.delay(0);
    this.lifetime.check();
    const renderer = new FestivalRenderer(
      host.renderer,
      host.canvas,
      world,
      events,
      structures,
      this.tiles,
    );
    this.renderer = renderer;
    renderer.reducedMotion = host.reducedMotion ?? false;
    renderer.shake = host.shake ?? renderer.shake;
    renderer.setQuality(host.quality, host.graphics);
    renderer.lighting = host.lighting;
    renderer.cars.bodies.setPlayerLivery(host.livery?.() ?? null);
    this.loading('Loading photographed trees…');
    await this.lifetime.wait(renderer.loadPhotoVegetation());
    this.lifetime.check();
    this.loading('Loading authored coastal details…');
    await this.lifetime.wait(Promise.all([renderer.loadAuthoredDetails(), renderer.loadStreetDetails()]));
    this.lifetime.check();
    for (const id of this.save.discovered) renderer.discovered.add(id);
    // Ambient traffic (instanced) and motorcycles (the bike presentation)
    // share the festival scene; both are posed before each draw.
    this.traffic = new TrafficCars();
    this.riders = new FestivalRiders();
    renderer.scene.add(this.traffic.root, this.riders.root);
    renderer.registerVehicleRoot(this.riders.root);
    renderer.registerVehicleRoot(this.traffic.root);
    this.riders.shells.install = () => {
      if (!this.disposed) renderer.refreshVehicleMaterials();
    };
    const vehicles = festivalVehicles();
    const machine = festivalMachineChoice(options, this.save.vehicle);
    const vehicle = machine.drive;
    this.save.vehicle = machine.save;
    this.hud = new FestivalHud(host.element, world, events, vehicles, {
      start: (id) => this.command({ type: 'start', event: id }),
      continue: () => this.command({ type: 'continue' }),
      retry: (id) => void this.travel(id, true),
      cancel: () => this.command({ type: 'cancel' }),
      reset: () => {
        this.command({ type: 'reset' });
        this.setPaused(false);
      },
      resume: () => this.setPaused(false),
      exit: () => this.host.exit(),
      lighting: (mode) => {
        renderer.lighting = mode;
        this.redrawRevision++;
        this.openMenu();
      },
      vehicle: (id) => {
        this.save.vehicle = id;
        this.command({ type: 'vehicle', id });
        void this.persist();
        this.setPaused(false);
      },
      travel: (id) => void this.travel(id),
      autopilot: (on) => {
        this.command({ type: 'autopilot', value: on });
        this.setPaused(false);
      },
      traffic: (on) => {
        this.save.traffic = on;
        this.command({ type: 'traffic', value: on });
        void this.persist();
        this.openMenu();
      },
      map: () => this.openMap(),
      photo: (open) => this.setPhoto(open),
      photoAngle: (angle) => {
        renderer.photoAngle(angle);
        this.redrawRevision++;
      },
    });
    const hud = this.hud;
    this.controls = new FestivalControls(hud, {
      pause: (value) => this.post({ type: 'pause', value }),
      driving: (on) => {
        if (!on) {
          this.releaseMouseLook();
          host.contactFeedback?.(null);
        }
        host.driving?.(on);
      },
      menuState: () => festivalMenuState(this.status, this.save, this.renderer?.lighting ?? 'day'),
      card: () => (hud.cardOpen ? (this.status?.card?.id ?? null) : null),
      start: (id) => this.command({ type: 'start', event: id }),
      continue: () => this.command({ type: 'continue' }),
    });
    this.loading('Starting the festival simulation…');
    const ready = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
      this.readyTimer = setTimeout(() => {
        this.fail(new Error('The festival simulation did not start.'), true);
      }, 20000);
    });
    this.post({
      type: 'init',
      options: {
        vehicle,
        weather: options.weather ?? 'clear',
        assist: options.assist ?? 'sport',
        seed: options.seed ?? 73021,
        discovered: this.save.discovered,
        session: options.session,
        traffic: this.save.traffic !== false,
      },
    });
    await ready;
    this.lifetime.check();
    // The worker is paused from init onward. A selected event supplies its
    // post-travel snapshot before we allocate tiles or warm the first view.
    const destination = options.travel ? events.find((event) => event.spec.id === options.travel) : undefined;
    if (destination) {
      this.loading(`Travelling to ${destination.spec.name}…`);
      await this.commandAndWait({ type: 'travel', event: destination.spec.id });
      this.lifetime.check();
    }
    this.loading(destination ? `Streaming terrain at ${destination.spec.name}…` : 'Streaming terrain around Port Ilse…');
    const frame = this.current!;
    const x = frame[carBase(0) + F.X],
      z = frame[carBase(0) + F.Z];
    const deadline = performance.now() + 20000;
    while (!renderer.ready(x, z) && performance.now() < deadline && !this.disposed) {
      renderer.prestream(x, z);
      await this.lifetime.delay(30);
      this.lifetime.check();
    }
    for (let i = 0; i < 20 && !this.disposed; i++) {
      renderer.prestream(x, z);
      await this.lifetime.delay(20);
      this.lifetime.check();
    }
    if (renderer.photoSky.enabled) {
      this.loading('Loading the photographed sky…');
      await this.lifetime.wait(renderer.photoSky.ready(frame[H.CLOUD], renderer.lighting));
      this.lifetime.check();
    }
    if (scannedGround.enabled) {
      this.loading('Loading photographed ground…');
      await this.lifetime.wait(scannedGround.ready());
      this.lifetime.check();
    }
    // Bake and link what the first frames need while the loading screen is still up.
    await this.lifetime.wait(renderer.prepareGpu(
      this.current!,
      (message) => {
        if (!this.disposed) this.loading(message);
      },
      () => this.disposed,
      () => this.lifetime.frame(),
    ));
    this.lifetime.check();
    await this.lifetime.wait(host.audio?.start().catch(() => undefined) ?? Promise.resolve());
    this.lifetime.check();
    host.loaded();
    this.lifetime.check();
    if (!renderer.ready(x, z)) {
      this.setPaused(true);
      host.toast('The destination is still loading. Try again from the pause menu.');
    } else this.post({ type: 'pause', value: false });
  }
  private post(message: ToOpenWorld, transfer: Transferable[] = []) {
    if (this.disposed) return;
    if (this.pageSuspended &&
      (message.type === 'input' || (message.type === 'pause' && !message.value))) return;
    if (message.type === 'pause') this.liveFrames.setPaused(message.value);
    try {
      this.worker.postMessage(message, transfer);
    } catch (error) {
      this.fail(error instanceof Error ? error : new Error(String(error)), true);
    }
  }
  private settleReady(error?: Error) {
    if (this.readyTimer !== null) clearTimeout(this.readyTimer);
    this.readyTimer = null;
    const resolve = this.readyResolve, reject = this.readyReject;
    this.readyReject = null;
    this.readyResolve = null;
    if (error) reject?.(error);
    else resolve?.();
  }
  private rejectCommands(error: Error) {
    for (const request of this.commandRequests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.commandRequests.clear();
  }
  private fail(error: Error, fatal = false) {
    if (this.disposed) return;
    const leave = fatal && !this.booting;
    this.settleReady(error);
    this.rejectCommands(error);
    if (this.booting || fatal) this.lifetime.close(error);
    try {
      this.host.toast(`Festival error: ${error.message}`);
    } finally {
      // Reporting cannot retain the closed session's canvas/input ownership.
      // Startup failures instead propagate through start() to the host owner.
      if (leave) this.host.exit();
    }
  }
  private receive(msg: FromOpenWorld) {
    if (this.disposed) return;
    switch (msg.type) {
      case 'ready':
        break;
      case 'frame': {
        const frame = new Float32Array(msg.buffer);
        // Every superseded buffer goes back, whatever its size: the worker
        // keeps those of the current field size and drops the rest.
        if (this.previous && this.previous !== this.current && this.previous.buffer.byteLength > 0)
          this.post({ type: 'recycle', buffer: this.previous.buffer as ArrayBuffer }, [
            this.previous.buffer as ArrayBuffer,
          ]);
        if (this.disposed) return;
        this.previous = this.current ?? frame;
        this.current = frame;
        this.liveFrames.observe(
          frame,
          performance.now(),
          msg.traffic ? new Float32Array(msg.traffic) : null,
        );
        if (this.drivingInputEnabled && !this.status?.autopilot)
          this.host.contactFeedback?.(frame);
        this.settleReady();
        break;
      }
      case 'status': {
        const worker = this.worker;
        const ownsStatus = () => !this.disposed && this.worker === worker;
        try {
          if (!Number.isSafeInteger(msg.sequence) || msg.sequence < 1)
            throw new Error('Invalid festival status receipt');
          this.status = msg.status;
          this.achievements.observe(msg.status);
          if (this.renderer) {
            for (const id of msg.status.discovered) {
              if (!this.renderer.discovered.has(id)) {
                this.renderer.discovered.add(id);
                if (!this.save.discovered.includes(id)) {
                  this.save.discovered.push(id);
                  void this.persist();
                }
              }
            }
            this.renderer.activeEvent = msg.status.event?.id ?? null;
            this.renderer.gate = msg.status.event?.gate ?? null;
          }
        } catch (error) {
          if (ownsStatus()) this.fail(error instanceof Error ? error : new Error(String(error)), true);
        } finally {
          // A consumer can synchronously close or replace its session. Only
          // the still-owning worker may receive this packet's credit back.
          if (ownsStatus()) this.post({ type: 'statusAck', sequence: msg.sequence });
        }
        break;
      }
      case 'result':
        this.recordResult(msg.result);
        break;
      case 'command-result': {
        const request = this.commandRequests.get(msg.requestId);
        if (!request) break;
        clearTimeout(request.timer);
        this.commandRequests.delete(msg.requestId);
        if (msg.error !== undefined) request.reject(new Error(msg.error));
        else request.resolve();
        break;
      }
      case 'error':
        this.fail(new Error(msg.message), msg.fatal === true);
        break;
    }
  }
  private recordResult(result: FestivalResult) {
    this.hud?.recordActivity(result);
    this.host.onResult?.(result);
    if (recordFestivalBest(this.save, result)) void this.persist();
  }
  private async persist() {
    if (this.disposed) return;
    try {
      await this.host.save?.(this.save);
    } catch {
      /* Saving festival progress is best effort; driving continues. */
    }
  }
  command(command: FestivalCommand) {
    this.post({ type: 'command', command });
  }
  /** Resolve only after the worker's command snapshot and status arrive.
   * Travel must retain input/loading ownership through this round trip. */
  private commandAndWait(command: FestivalCommand) {
    if (this.disposed) return Promise.reject(new Error('Festival session closed'));
    const requestId = ++this.commandSerial;
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.commandRequests.delete(requestId);
        reject(new Error('The festival simulation did not confirm the move.'));
      }, 8000);
      this.commandRequests.set(requestId, { resolve, reject, timer });
      this.post({ type: 'command', command, requestId });
    });
  }
  /** Fast travel to an event: the car is placed at once, and the
   * simulation stays held behind the loading screen until the terrain and
   * cover at the destination are resident (bounded wait), so the player
   * never drives onto coarse or missing ground. */
  private async travel(id: string, retry = false) {
    const renderer = this.renderer,
      event = this.events.find((e) => e.spec.id === id);
    if (!renderer || !event || this.travelling || this.disposed || this.pageSuspended) return;
    const pageEpoch = this.pageEpoch;
    this.travelling = true;
    this.lastTime = 0;
    this.renderedState = null;
    // Retrying from the results is not already paused. Hold physics and
    // input before moving the car until the destination is resident.
    this.setPaused(true);
    this.hud?.showMenu(false);
    this.hud?.showMap(false);
    this.hud?.hideResults();
    this.host.loading(
      `${retry ? 'Preparing another run at' : 'Travelling to'} ${event.spec.name}…`,
    );
    let complete = false;
    try {
      // A skill challenge begins at its gate: a retry arrives on the road
      // behind it (when there is one) and drives in, as the first run did.
      const skill = retry && !isRace(event.spec.kind) && !!event.runUp;
      await this.commandAndWait({ type: 'travel', event: id, runUp: skill });
      this.lifetime.check();
      const { x, z } = skill ? event.runUp! : event.marker,
        deadline = performance.now() + 12000;
      while (!renderer.ready(x, z) && performance.now() < deadline && !this.disposed) {
        renderer.prestream(x, z);
        await this.lifetime.delay(30);
        this.lifetime.check();
      }
      if (this.disposed) return;
      if (!renderer.ready(x, z))
        throw new Error('The destination is still loading. Try again from the pause menu.');
      if (retry && !skill) await this.commandAndWait({ type: 'start', event: id });
      complete = true;
    } catch (error) {
      if (!this.disposed)
        this.host.toast(error instanceof Error ? error.message : 'Travel could not finish.');
    } finally {
      this.travelling = false;
      if (!this.disposed) {
        this.host.loaded();
        // A successful travel may finish after a history-cache return. Its old
        // automatic resume permission does not survive that navigation.
        this.setPaused(!complete || pageEpoch !== this.pageEpoch);
      }
    }
  }
  input(input: Controls) {
    if (this.drivingInputEnabled) this.post({ type: 'input', input: { ...input } });
  }
  private openMenu() {
    this.controls?.openMenu();
  }
  private openMap() {
    if (!this.isPaused) this.setPaused(true);
    const frame = this.current;
    this.hud?.showMap(
      true,
      new Set(this.status?.discovered ?? []),
      frame ? { x: frame[carBase(0) + F.X], z: frame[carBase(0) + F.Z] } : undefined,
    );
  }
  private setPhoto(open: boolean) {
    if (!this.renderer || !this.hud || this.travelling) return;
    if (open) this.setPaused(true);
    this.renderer.setPhoto(open);
    this.redrawRevision++;
    this.hud.showPhoto(open);
    if (!open) this.setPaused(false);
  }
  /** Pause (menu open, driving input off) or resume (FestivalControls). */
  setPaused(value: boolean) {
    this.controls?.setPaused(value || this.pageSuspended);
  }
  /** Retain the world across history navigation, with a fresh presentation
   * clock and a pause that only a new player action may release. */
  setPageSuspended(value: boolean) {
    if (this.disposed || this.pageSuspended === value) return;
    if (value) this.post({ type: 'input', input: controls() });
    this.pageSuspended = value;
    if (value) this.pageEpoch++;
    else this.post({ type: 'input', input: controls() });
    this.lastTime = 0;
    this.renderedState = null;
    this.setPaused(true);
    this.host.audio?.stop();
  }
  get isPaused() {
    return this.controls?.paused ?? false;
  }
  /** Hosts keep polling the mapped pause action while results own input,
   * even though rival finishers may still be moving in the worker. */
  get drivingInputEnabled() {
    return !this.disposed && !this.pageSuspended && !this.travelling &&
      (this.controls?.drivingInputEnabled ?? false);
  }
  /** Application actions while the festival drives; true when consumed. */
  action(name: string) {
    if (this.disposed) return false;
    if (this.pageSuspended) return true;
    // Fast travel owns the session until the destination has streamed in.
    if (this.travelling) return name !== 'mute';
    switch (name) {
      case 'pause':
        if (this.renderer?.photo) {
          this.setPhoto(false);
          return true;
        }
        this.controls?.togglePause();
        return true;
      case 'camera':
        this.releaseMouseLook();
        this.renderer?.changeCamera();
        this.redrawRevision++;
        return true;
      case 'replay':
        // R: reset to the road (the festival has no replay).
        this.command({ type: 'reset' });
        return true;
      case 'autopilot':
        this.command({ type: 'autopilot', value: !this.status?.autopilot });
        return true;
      case 'telemetry': {
        if (this.hud?.mapOpen) this.hud.showMap(false);
        else this.openMap();
        return true;
      }
      case 'pit':
        if (this.status?.card) this.command({ type: 'start', event: this.status.card.id });
        else if (this.status?.mode === 'finished') this.command({ type: 'continue' });
        return true;
      case 'blur':
      case 'deviceLost':
        if (!this.isPaused) this.setPaused(true);
        return true;
      default:
        return name !== 'mute';
    }
  }
  /** One animation frame. */
  frame(time: number) {
    const renderer = this.renderer,
      hud = this.hud,
      controls = this.controls,
      pageEpoch = this.pageEpoch;
    if (!renderer || !this.current || this.disposed || this.pageSuspended || this.travelling) return;
    const ownsFrame = () => !this.disposed && !this.pageSuspended && !this.travelling &&
      this.pageEpoch === pageEpoch && this.renderer === renderer && this.hud === hud &&
      this.controls === controls;
    let submitted = false;
    if (document.hidden) {
      // Hidden time must not become camera/effect catch-up on the next view.
      // HUD/gamepad and audio servicing below still observe the retained pose.
      this.lastTime = 0;
      this.renderedState = null;
    } else {
      const state = renderer.photo ? 'photo' : this.isPaused ? 'paused' : 'driving',
        revision = this.redrawRevision,
        resizeRevision = this.resizeRevision;
      try {
        // Poll even between idle draws so failures are observed promptly. A
        // requested redraw bypasses cadence only, never shared GPU ownership.
        const ready = renderer.canSubmitFrame();
        if (!ownsFrame()) return;
        if (ready && (state === 'driving' || this.renderedState !== state ||
          this.renderedRevision !== revision || time - this.lastTime >= 1000 / 15 - 1e-6)) {
          const live = this.liveFrames.sample(performance.now());
          if (live) {
            const { a, b, alpha } = live;
            const wall = Math.max(0.001,
              (time - (this.renderedState === null ? time - 16 : this.lastTime)) / 1000);
            if (this.renderedResizeRevision !== resizeRevision) renderer.resize();
            if (!ownsFrame()) return;
            // Pose only an admitted draw, from the exact same measured pair
            // as the cars. Skipped callbacks leave the presented frame intact.
            this.riders?.update(a, b, alpha, renderer.camera, this.host.quality);
            if (!ownsFrame()) return;
            this.traffic?.update(
              live.auxiliaryA,
              live.auxiliaryB,
              alpha,
              renderer.night,
              b[H.TIME],
              renderer.camera,
              this.host.canvas.height,
            );
            if (!ownsFrame()) return;
            submitted = renderer.draw(a, b, alpha, Math.min(0.08, wall));
            if (!ownsFrame()) return;
            if (submitted) {
              this.lastTime = time;
              this.renderedState = state;
              this.renderedRevision = revision;
              this.renderedResizeRevision = resizeRevision;
            }
          }
        }
      } catch (error) {
        this.fail(error instanceof Error ? error : new Error(String(error)), true);
        return;
      }
    }
    const o = carBase(0),
      presented = renderer.presented.value;
    const qx = presented[o + F.QX],
      qy = presented[o + F.QY],
      qz = presented[o + F.QZ],
      qw = presented[o + F.QW];
    // Car forward (0, 0, 1) rotated by the orientation: heading for the map.
    const fx = 2 * (qx * qz + qw * qy),
      fz = 1 - 2 * (qx * qx + qy * qy);
    const spec = vehicleAt(Math.round(presented[o + RACE_BASE + R.VEHICLE])).spec;
    const heading = minimapHeading(fx, fz);
    const status = this.status;
    if (status && hud) {
      hud.update(
        status,
        presented[o + F.X],
        presented[o + F.Z],
        heading,
        Math.round(presented[o + F.GEAR]),
        (presented[o + F.RPM] - spec.idleRPM) / Math.max(1, spec.limiterRPM - spec.idleRPM),
        renderer.guidance.cue,
        renderer.driftCue,
      );
      // Gamepad actions can dispose, start travel, suspend the page or replace
      // children. None may continue using the old presentation after returning.
      if (!ownsFrame()) return;
    }
    controls?.syncInput();
    if (!ownsFrame()) return;
    if (submitted && status && hud) {
      const pane = renderer.mode === 'cockpit' && !renderer.photo
        ? renderer.cars.bodies.cabinOf(0)?.navigationPane ?? null : null;
      if (pane) {
        const road = status.road;
        const route = status.event?.id ?? status.card?.id ?? '';
        renderer.cars.navigation.update(pane, hud.minimap, road, presented[H.TIME],
          presented[o + F.X], presented[o + F.Z], heading, route, status.discovered.length, renderer.night);
      } else renderer.cars.navigation.detach();
    }
    this.host.audio?.update(
      presented,
      renderer.mode === 'hood' || renderer.mode === 'cockpit',
      !this.isPaused && !document.hidden,
      renderer.audioView.value,
      false,
    );
  }
  resize() {
    this.resizeRevision++;
    this.redrawRevision++;
  }
  setReducedMotion(value: boolean, shake = this.host.shake) {
    this.host.reducedMotion = value;
    this.host.shake = shake;
    if (this.renderer) {
      this.renderer.reducedMotion = value;
      if (shake !== undefined) this.renderer.shake = shake;
      this.redrawRevision++;
    }
  }
  diagnostics() {
    return this.renderer?.diagnostics() ?? null;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const controls = this.controls,
      traffic = this.traffic,
      riders = this.riders,
      renderer = this.renderer,
      hud = this.hud;
    // Revoke child ownership before any cleanup callback can reenter. A child
    // reporting failure must not keep the remaining session or workers alive.
    this.controls = null;
    this.traffic = null;
    this.riders = null;
    this.renderer = null;
    this.hud = null;
    this.current = this.previous = null;
    this.status = null;
    const failures: unknown[] = [];
    const release = (cleanup: () => void) => {
      try {
        cleanup();
      } catch (error) {
        failures.push(error);
      }
    };
    release(() => this.lifetime.close());
    const error = this.lifetime.signal.reason as Error;
    release(() => this.settleReady(error));
    release(() => this.rejectCommands(error));
    release(() => this.releaseMouseLook());
    release(() => window.removeEventListener('keydown', this.photoKeys, true));
    release(() => controls?.dispose());
    release(() => this.host.audio?.stop());
    release(() => {
      this.worker.onmessage = null;
    });
    release(() => {
      this.worker.onerror = null;
    });
    release(() => {
      this.worker.onmessageerror = null;
    });
    release(() => {
      this.tiles.onerror = null;
    });
    release(() => {
      this.tiles.onmessageerror = null;
    });
    release(() => this.worker.terminate());
    release(() => this.tiles.terminate());
    release(() => traffic?.dispose());
    release(() => riders?.dispose());
    release(() => renderer?.dispose());
    release(() => hud?.dispose());
    if (failures.length) throw failures[0];
  }
}
