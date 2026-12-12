import { currentLocale, resolveLocale, t } from './i18n/index.ts';
import { startupLocale } from './i18n/startup.ts';
import {
  graphicsSettingsChanged,
  runSettingsChange,
  yieldBrowserTask,
  type SettingsPhase,
} from './core/settings-transition.ts';
import { raceBriefing } from './ui/race-briefing.ts';
import { GridPresentationClock } from './core/grid-presentation.ts';
import { GridPresentationPanel } from './ui/grid-presentation.ts';
import './ui/grid-presentation.css';
import { menuPreview, shouldDrawMenu } from './rendering/menu-preview.ts';
import { MenuFramePacing } from './rendering/menu-frame-pacing.ts';
import { MenuPreviewReceipt } from './rendering/menu-preview-receipt.ts';
import { LiveFrameClock } from './rendering/live-frame-clock.ts';
import { motocrossMenuPreview } from './rendering/offroad/menu-bike.ts';
import { VEHICLES, vehicleAt, vehicleDefinition } from './simulation/vehicles.ts';
import { WEATHER_CATALOGUE } from './simulation/weather-catalogue.ts';
import type { CareerSave } from './career/save.ts';
import { shouldDrawReplay } from './rendering/replay-presentation.ts';
import { TabEvidence } from './ui/tab-evidence.ts';
import { ReferenceSessionReview, referenceSessionPanel } from './ui/reference-session.ts';
import { escapeHtml } from './ui/team-hub.ts';
import { SessionReview } from './core/session-review.ts';
import { ReviewInputEvidence, type ReviewHardware } from './ui/review-hardware.ts';
import {
  PresentationReview,
  matchesReviewWeather,
  reviewFrame,
  reviewBudget,
  type ReviewWorkload,
} from './rendering/presentation-review.ts';
import { ReviewVideo } from './ui/review-video.ts';
import { ReferenceEvidenceStore, referenceCapture } from './ui/reference-evidence.ts';
import {
  isEngineeringSample,
  PauseHandshake,
  type ClientMessage,
  type WorkerMessage,
} from './workers/diagnostics.ts';
import '@fontsource-variable/saira/wdth.css';
import '@fontsource-variable/saira/wdth-italic.css';
import './ui/style.css';
import { PerformanceCapture, type FrameMetrics } from './core/performance.ts';
declare const __APEX_SOURCE_FINGERPRINT__: string;
declare const __APEX_SOURCE_COMMIT__: string | null;
import { Track } from './simulation/track.ts';
import { circuitDefinition, type CircuitId } from './simulation/circuits.ts';
import {
  controls,
  DEFAULT_OPTIONS,
  DRIVERS,
  racingSession,
  validateOptions,
  validateSetup,
  type SessionOptions,
} from './simulation/config.ts';
import { gpGridForVehicles } from './simulation/gp-grid.ts';
import { meetingFromEvent } from './ui/offroad-meeting.ts';
import { MeetingFlow } from './ui/meeting-flow.ts';
import { B, BIKE_BASE, F, H, O, OFFROAD_BASE, R, RACE_BASE, carBase } from './simulation/protocol.ts';
import { safetyCarPose } from './rendering/studio/safety-car.ts';
import { RacingRenderer, type CarTemplateTransfer } from './rendering/renderer.ts';
import { Interface, shortTime } from './ui/interface.ts';
import { ghostPose } from './core/ghost-lap.ts';
import { dialogCloseOutcome } from './core/dialog-close.ts';
import { applyHudScale } from './core/hud-scale.ts';
import { selectedPitCompound } from './ui/race-day-hud.ts';
import { ReplayDirector, ReplayHud } from './ui/replay-hud.ts';
import { FlashbackPanel, flashbackAllowed } from './ui/flashback.ts';
import { setupContext } from './ui/setup-screen.ts';
import { FLASHBACK } from './core/flashback.ts';
import { TimeTrialRecords } from './session/time-trial-records.ts';
import { ReplayClock } from './session/replay-clock.ts';
import {
  CHAMPIONSHIP_KEY,
  complete,
  newChampionship,
  nextRound,
  qualifyingGrid,
  raceResult,
  recordRound,
  standings,
  validateChampionship,
  type Championship,
} from './core/championship.ts';
import { InputController, type TouchAction } from './input/controller.ts';
import { InputPump } from './input/pump.ts';
import { RacingAudio } from './audio/engine.ts';
import { MUSIC_AVAILABLE } from './audio/music.ts';
import {
  SaveStore,
  DEFAULT_SETTINGS,
  validateSettings,
  downloadBlob,
  type Settings,
} from './storage/data.ts';
import { TelemetryExport } from './storage/telemetry-export.ts';
import { SessionReplay } from './storage/replay-pages.ts';
import { RadioArbiter } from './core/radio.ts';
import { Rumble, rumbleFrom } from './input/rumble.ts';
import { EVENTS, eventSession, rulesetFor } from './simulation/events.ts';
import { eventHub } from './ui/event-cards.ts';
import { RadioCaption } from './ui/radio-caption.ts';
import { TelemetryRecorder } from './storage/recorders.ts';
import { clamp, lerp } from './core/math.ts';
import {
  changeTeam,
  driverProfile,
  newTeam,
  researchSetup,
  rewardIncome,
  rewardRace,
  validateTeam,
  type TeamAction,
  type TeamState,
  type ResearchId,
  type Department,
  type DriverId,
} from './storage/team-career.ts';
import { TeamMediaView } from './ui/team-media.ts';
import { teamHub, type HubPage } from './ui/team-hub.ts';
import { PhotoStudio } from './ui/photo-studio.ts';
import { referenceReview, bindReferenceReview } from './ui/reference-review.ts';
import { REFERENCES } from './ui/reference-catalogue.ts';
import { referenceRoute } from './ui/reference-routes.ts';
import { drivingAcademy, academyConfirmation, programmeHud } from './ui/driving-academy.ts';
import { LiveSky, liveSkyPreferred } from './rendering/live-sky.ts';
import {
  readLightChoice,
  resolveLighting,
  sessionLight,
  writeLightChoice,
  type LightChoice,
  type LightPreset,
} from './rendering/light-choice.ts';
import { UiSounds } from './audio/ui-sounds.ts';
import { CONTINUE_KEY, validateContinue, type ContinueEntry } from './ui/continue-entry.ts';
import {
  FIRST_RUN_KEY,
  firstLapHint,
  shouldShowFirstRun,
  validateFirstRun,
  type FirstRunRecord,
} from './ui/first-run.ts';
import { wildcardProgress } from './ui/wildcard-board.ts';
import { seasonPlan } from './career/next-up.ts';
import { systemReducedMotion } from './ui/presentation.ts';
import { clock, nextFromPlan, nextHtml, resultFacts, resultRows } from './ui/results-board.ts';
import { renderShareCard, shareCardFilename } from './ui/results-card.ts';
import { circuitArt } from './ui/track-art.ts';
import { requestObserver, storedObserver } from './rendering/sky-ephemeris.ts';
import { PracticeProgramme } from './simulation/practice-programme.ts';
import { CareerController, type CareerSession } from './career/controller.ts';
import { wildcardEntry } from './career/wildcard-series.ts';
import type { GuideMode } from './rendering/driving-guide.ts';
import type { FestivalSession } from './session/free-roam.ts';
import { SessionStartOwner } from './session/session-start-owner.ts';
import { WorkerReadiness } from './session/worker-readiness.ts';
import { emitGameEvent } from './steam/events.ts';
import { emitLapRecord, emitRaceFinished, emitSessionStarted } from './steam/hooks.ts';
import { startAchievements } from './steam/runtime.ts';
import { startLeaderboards, type LeaderboardRuntime } from './steam/leaderboard-runtime.ts';
import { loadRecords, recordsHtml, type RecordsTab, type RecordsView } from './ui/records-board.ts';
import { clockText, demoPolicy, festivalClock, type FestivalClock } from './release/demo.ts';
import { demoSessionLock } from './release/demo-gates.ts';
import { openWishlist } from './release/wishlist.ts';
import { demoClockHtml, demoEndHtml } from './ui/demo-plate.ts';
/** Position, speed, lean and flight of car 0 in a snapshot (diagnostics only). */
function presentedCar(frame: Float32Array) {
  const o = carBase(0);
  return {
    x: frame[o + F.X] ?? 0,
    y: frame[o + F.Y] ?? 0,
    z: frame[o + F.Z] ?? 0,
    speed: frame[o + F.SPEED] ?? 0,
    lean: frame[o + BIKE_BASE + B.LEAN] ?? 0,
    riderWeight: frame[o + OFFROAD_BASE + O.BODY] ?? 0,
    airborne: frame[o + OFFROAD_BASE + O.AIRBORNE] ?? 0,
    airTime: frame[o + OFFROAD_BASE + O.AIR_TIME] ?? 0,
  };
}
type State = 'menu' | 'loading' | 'driving' | 'paused' | 'results' | 'replay' | 'photo' | 'pregame';
/** The one save store: the language is read from it before the application exists. */
const saveStore = new SaveStore();
export class GameApp {
  private readonly gridClock = new GridPresentationClock();
  private gridPanel: GridPresentationPanel | null = null;
  private gridAutomatic = false;
  private gridBriefingOpen = false;
  private dirtGateRelease: 'draw' | 'gpu' | 'paint' | 'released' | null = null;
  private reusedDirtGateFrames = 0;
  private track = new Track();
  private ui: Interface;
  private photoStudio: PhotoStudio;
  private team: TeamState = newTeam();
  private teamPage: HubPage = 'overview';
  private mediaView: TeamMediaView | null = null;
  private teamBusy = false;
  private sessionId = '';
  private usedDemonstration = false;
  /** Festival free roam: while set it owns input, frames and the canvas. */
  private readonly festivalOwner = new SessionStartOwner<FestivalSession>();
  private get festival() {
    return this.festivalOwner.session;
  }
  private get festivalStarting() {
    return this.festivalOwner.starting;
  }
  private leaderboards: LeaderboardRuntime | null = null;
  /** RECORDS screen: what was read when it opened, so its tabs do not read the save again. */
  private recordsView: RecordsView | null = null;
  /** Steam demo: the coast visit clock and its HUD chip (null in the full game). */
  private demoClock: FestivalClock | null = null;
  private demoClockAt = 0;
  private demoClockShown = -1;
  private demoChip: HTMLElement | null = null;
  private programme = new PracticeProgramme();
  /** Driver career (src/career): licences, events, garage and payments. */
  private career: CareerController;
  /** A two-moto off-road meeting in progress (EVENTS or CAREER). */
  private meetings: MeetingFlow;
  private inspectedReference: number | null = null;
  private referenceEvidence = ReferenceEvidenceStore.browser();
  private referenceSession: ReferenceSessionReview;
  private photoReturn: State = 'menu';
  private photoReturnHub = false;
  private frozenPhoto: Float32Array | null = null;
  private captureRequested = false;
  private capturingPhoto = false;
  private renderer: RacingRenderer | null = null;
  /** LIVE lighting: the real sky over the player's location. */
  private liveSky = new LiveSky();
  /** The LIGHT dial: the player's standing time-of-day choice (stored per profile). */
  private lightChoice: LightChoice = readLightChoice();
  /** Menu sounds: they play the front end's `motobound:cue` events. */
  private readonly uiSounds = new UiSounds({
    settings: () => ({
      volume: this.settings.volume,
      muted: this.audio.muted || this.pageSuspended || this.disposed,
      level: this.settings.audioLevels.ui,
    }),
  });
  private liveSkyChecked = -Infinity;
  private input: InputController;
  private audio = new RacingAudio();
  private store = saveStore;
  /** Time Trial: records the player's laps and plays the saved PB as a ghost. */
  private readonly records = new TimeTrialRecords({
    store: this.store,
    toast: (message) => this.ui.toast(message),
    playerName: () => this.ui.playerName,
  });
  /** Saved championship, and the calendar round the current weekend belongs to. */
  private championship: Championship | null = null;
  private championshipRound = -1;
  private exporter = new TelemetryExport();
  private exporting = false;
  private presentationReview = new PresentationReview();
  private reviewMetrics = reviewFrame();
  private reviewVideo = new ReviewVideo();
  private sessionReview = new SessionReview();
  private tabEvidence = new TabEvidence(__APEX_SOURCE_FINGERPRINT__);
  private reviewInputs = new ReviewInputEvidence();
  private reviewMachineEvidence: ReviewHardware | null = null;
  private performanceCapture = new PerformanceCapture();
  private profileMachine = '';
  private profileWorkload = '';
  private profileMetrics: FrameMetrics = {
    renderCPUms: 0,
    physicsMs: 0,
    drawCalls: 0,
    triangles: 0,
    gpuMs: null,
    gpuSequence: 0,
  };
  private savingSettings = false;
  private settingsPhase: SettingsPhase = 'idle';
  private settingsResizePending = false;
  private disposed = false;
  private pageSuspended = false;
  /** Revokes pre-navigation automatic completions without replacing a retained
   * circuit worker's session generation. */
  private pageEpoch = 0;
  private pageMenuRecovery = false;
  private readonly pageWaiters = new Set<() => void>();
  private settings: Settings = structuredClone(DEFAULT_SETTINGS);
  private worker: Worker | null = null;
  private current: Float32Array | null = null;
  private previous: Float32Array | null = null;
  private readonly liveFrames = new LiveFrameClock();
  private state: State = 'loading';
  private options: SessionOptions = { ...DEFAULT_OPTIONS };
  /** Display-only menu snapshot. Keep worker frames intact for transfer-pool
   * recycling, paused-tick receipts and the recorded session. */
  private menuMachineFrame: Float32Array | null = null;
  private auto = false;
  private ers: 0 | 1 | 2 = 1;
  /** One-shot DRS and ERS overtake presses, sent with the next input sample. */
  private drsPress = false;
  private overtakePress = false;
  private replayHud!: ReplayHud;
  private readonly replayDirector = new ReplayDirector();
  private readonly radio = new RadioArbiter();
  private readonly rumble = new Rumble();
  private radioCaption: RadioCaption;
  /** D31 flashback: used this session, choosing a point, waiting for the worker. */
  private flashbacks = 0;
  private flashbackMode = false;
  private flashbackPending = false;
  private flashbackResumeEpoch = 0;
  private flashbackPanel!: FlashbackPanel;
  private safetyCarScratch = ghostPose();
  private inputPump: InputPump;
  private previousTime = 0;
  private renderedAt = 0;
  private renderedState: State | null = null;
  private showroomMachine = 'apx01';
  /** The strip between the board and the paddock rail (fractions of the width), from the layout. */
  private showroomWindow: { left: number; right: number } | null = null;
  private menuPreviewPending = false;
  private menuCovered = false;
  private readonly menuFrames = new MenuFramePacing();
  private readonly menuPreviewReceipt = new MenuPreviewReceipt();
  private menuPreviewSubmission: number | null = null;
  private menuPresentationActive = false;
  private readonly menuPreviewView = { circuit: '', width: 0, height: 0 };
  private viewportRedrawPending = false;
  private presentationFrames = 0;
  /** RAF identifiers may be zero; only null means no callback is pending. */
  private timer: number | null = null;
  private generation = 0;
  private rendererBuild = 0;
  private replay: SessionReplay | null = null;
  private telemetry: TelemetryRecorder | null = null;
  private replayA: Float32Array | null = null;
  private replayB: Float32Array | null = null;
  private readonly replayClock = new ReplayClock();
  /** Replay-clock witness (F01): callbacks that could not advance playback. */
  private replayStall = { buffering: 0, gpuDeferred: 0, lastBufferedTarget: -1 };
  private replayReturn: State = 'paused';
  private comparison = false;
  private liveSurface: {
    water: Float32Array;
    rubber: Float32Array;
    marbles: Float32Array;
    frozen?: Float32Array;
    time: number;
  } | null = null;
  private appliedReplaySurfaceTime = -Infinity;
  private recordingWarnings: string[] = [];
  private graphClock = 0;
  private telemetryReturn: State = 'paused';
  private errorStopped = false;
  private circuitStartup: WorkerReadiness | null = null;
  private initTimeout = 0;
  constructor() {
    startAchievements({ store: this.store, toast: (message) => this.ui.toast(message) });
    // Steam leaderboards: inert in a browser and in a shell without leaderboard support.
    this.leaderboards = startLeaderboards({
      store: this.store,
      toast: (message) => this.ui.toast(message),
    });
    window.addEventListener('keydown', this.reviewKeyboard);
    const element = document.getElementById('app')!;
    this.ui = new Interface(element, this.track, {
      action: (name) => this.action(name),
      start: (options, holdOnGrid) => {
        if ((options.mode as string) === 'festival') {
          void this.startFestival(options).catch((e) => this.fail(e));
          return;
        }
        // A session started from the paddock form is outside the championship.
        this.championshipRound = -1;
        this.ui.championshipNote = '';
        void this.start(options, false, holdOnGrid).catch((e) => this.fail(e));
      },
      apply: (s) => this.applySettings(s),
      seek: (value) => {
        this.seekReplay(value);
      },
      replaySpeed: (value) => {
        this.replayClock.setRate(value);
      },
      previewMachine: (id) => this.previewSelectedMachine(id, true),
      showroomWindow: (free) => {
        this.showroomWindow = free;
        if (this.renderer) this.renderer.showroomWindow = free;
        this.viewportRedrawPending = true;
      },
      light: (choice) => {
        this.chooseLight(choice);
        // LIVE follows the real sky over the player's location: ask once, when it is chosen.
        if (choice === 'live') void requestObserver().catch(() => undefined);
      },
      remember: (entry) => this.rememberEntry(entry),
      previewAudio: (settings) => {
        if (this.disposed || this.pageSuspended) return;
        void this.audio
          .previewDriving(settings)
          .catch((error) => this.ui.toast(`Audio preview unavailable: ${String(error)}`));
      },
      exportSetup: () =>
        downloadBlob(
          new Blob([JSON.stringify({ version: 1, setup: this.settings.setup }, null, 2)], {
            type: 'application/json',
          }),
          'motobound-setup.json',
        ),
      importSetup: (file) => void this.importSetup(file),
    });
    this.replayHud = new ReplayHud(element);
    this.radioCaption = new RadioCaption(element);
    this.meetings = new MeetingFlow({
      modal: (html) => this.ui.modalContent(html),
      focus: (selector) =>
        this.ui.get('modalContent').querySelector<HTMLElement>(selector)?.focus(),
      closeModal: () => this.ui.closeModal(),
      toast: (message) => this.ui.toast(message),
      start: (options, career) =>
        this.start(options, false, false, career).catch((e) => this.fail(e)),
      riderName: (id) => (id === 0 ? this.ui.playerName : (DRIVERS[id] ?? `RIDER ${id + 1}`)),
      resultsExtra: () => this.ui.resultsExtra,
      opened: () => {
        this.championshipRound = -1;
        this.ui.championshipNote = '';
      },
    });
    this.career = new CareerController({
      store: this.store,
      modal: (html) => this.ui.modalContent(html),
      modalRoot: () => this.ui.get('modalContent'),
      toast: (message) => this.ui.toast(message),
      setResultsExtra: (html) => {
        this.ui.resultsExtra = html;
      },
      setResultsLead: (html) => {
        this.ui.resultsLead = html;
      },
      // The WILDCARD SERIES door on the paddock board shows the medal tally.
      changed: (save) => {
        this.ui.setWildcardProgress(wildcardProgress(save));
        this.refreshResultsNext(save);
      },
      start: (options, career) => {
        // A career session is outside the legacy championship weekend.
        this.championshipRound = -1;
        this.ui.championshipNote = '';
        if (career.event?.key.startsWith('wildcard.'))
          this.rememberEntry({
            version: 1,
            kind: 'wildcard',
            id: career.event.key.slice('wildcard.'.length),
          });
        void this.start(options, false, false, career).catch((e) => this.fail(e));
      },
      meeting: (options, career, name) => this.meetings.open(name, options, career),
      pause: () => this.pause(),
      state: () => this.state,
      track: () => this.track,
      setup: () => this.settings.setup,
      assist: () => this.ui.options.assist,
      // Festival career runs: free roam in the career's machine, straight
      // to a discovered event when one was chosen.
      festival: (start) => {
        if (this.state !== 'menu' && this.state !== 'results') {
          this.ui.toast(t('Return to the paddock to enter the festival.'));
          return;
        }
        this.ui.closeModal();
        const options = { ...this.ui.options, vehicles: [start.vehicle] };
        void this.startFestival(options, { travel: start.travel, loaner: start.loaner }).catch(
          (e) => this.fail(e),
        );
      },
    });
    // The career consumes the festival's typed results (pay once per run).
    this.career.listen(window);
    this.flashbackPanel = new FlashbackPanel(this.ui.get('replayBar'));
    const identity = this.ui.get('buildIdentity');
    identity.textContent = __APEX_SOURCE_COMMIT__
      ? `BUILD / ${__APEX_SOURCE_COMMIT__.slice(0, 7)}`
      : `SOURCE / ${__APEX_SOURCE_FINGERPRINT__.slice(0, 7)}`;
    identity.title = __APEX_SOURCE_COMMIT__ ?? __APEX_SOURCE_FINGERPRINT__;
    this.referenceSession = new ReferenceSessionReview(
      element,
      __APEX_SOURCE_FINGERPRINT__,
      this.referenceEvidence,
    );
    this.photoStudio = new PhotoStudio(element, {
      change: (value) => this.renderer?.setPhoto(value, this.frozenPhoto?.[H.CARS] ?? 1),
      preview: (value) => this.renderer?.setLivery(value),
      save: async (value) => {
        await this.saveTeam(changeTeam(this.team, { type: 'livery', value }));
      },
      capture: () => {
        if (this.state !== 'photo' || this.capturingPhoto || this.captureRequested) return;
        this.captureRequested = true;
        this.photoStudio.captureBusy(true);
      },
      unlinkReference: () => {
        this.inspectedReference = null;
      },
      close: () => this.closePhoto(),
    });
    // The studio is not a dialog: own Escape even when a slider/button has focus.
    element.addEventListener('keydown', (event) => {
      if (this.state === 'photo' && event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closePhoto();
      }
    });
    this.input = new InputController(this.settings, (name) => this.action(name));
    this.inputPump = new InputPump((dt) => {
      if (this.disposed || this.pageSuspended || this.errorStopped || document.hidden) return;
      const festival = this.festival;
      if (festival) {
        if (!festival.drivingInputEnabled) this.input.pollActions(['pause']);
        else {
          const input = this.input.update(dt);
          // An input action can pause or synchronously close this session.
          if (this.pageSuspended || this.festival !== festival || !festival.drivingInputEnabled) return;
          festival.input(input);
          input.shift = 0;
        }
        return;
      }
      if (this.state !== 'driving') {
        if (this.state === 'replay' && !this.ui.telemetryModal.open && !this.ui.modal.open)
          this.input.pollActions(['pause', 'camera', 'replay', 'mute', 'debug']);
        else if (
          this.state === 'paused' &&
          !this.ui.telemetryModal.open &&
          document.querySelector('#modal [data-action="resume"]')
        )
          this.input.pollActions(['pause']);
        else this.input.pollActions('off');
        return;
      }
      const input = this.input.update(dt);
      // A device fault may have paused the session during update().
      if (this.pageSuspended || this.state !== 'driving') return;
      input.ers = this.ers;
      input.drs = this.drsPress;
      input.overtake = this.overtakePress;
      this.drsPress = this.overtakePress = false;
      this.post({ type: 'input', input: { ...input } });
      input.shift = 0;
    });
    this.inputPump.start();
    element
      .querySelectorAll<HTMLElement>('[data-touch]')
      .forEach((e) => this.input.bindTouch(e, e.dataset.touch as TouchAction));
    window.addEventListener('resize', () => {
      this.performanceCapture.interrupt('Viewport changed');
      this.interruptReview('Viewport changed');
      // Quality preparation owns render targets until its save settles. Apply
      // the latest viewport once afterward, not concurrently with compilation.
      if (this.savingSettings) this.settingsResizePending = true;
      else if (this.festival) this.festival.resize();
      else this.renderer?.resize();
      this.viewportRedrawPending = true;
      if (this.state === 'menu') this.menuPreviewReceipt.request('resize');
      this.renderedState = null; // Restore a resized backdrop once, including behind an editor.
    });
    window.addEventListener('blur', this.suspendOnBlur);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // A hidden tab may deliver no RAF at all. Break the active timing
        // chain immediately while retaining the real pending GPU ownership.
        this.menuFrames.suspend();
        this.suspendPlayback();
      }
    });
    const canvas = document.getElementById('world') as HTMLCanvasElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.fail(
        new Error(
          'The graphics context was lost. Reload to recover; reduce rendering quality if this repeats.',
        ),
      );
    });
    canvas.addEventListener('dblclick', () => {
      if (!this.festival && this.state === 'driving' && this.renderer?.mode === 'cockpit')
        void canvas
          .requestPointerLock()
          ?.catch((e) => this.ui.toast(`Mouse look unavailable: ${String(e)}`));
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.festival && document.pointerLockElement === canvas && this.renderer) {
        this.renderer.lookX = clamp(this.renderer.lookX - e.movementX * 0.002, -1.3, 1.3);
        this.renderer.lookY = clamp(this.renderer.lookY - e.movementY * 0.002, -0.45, 0.6);
      }
    });
    window.addEventListener('pagehide', this.pageHide);
    window.addEventListener('pageshow', this.pageShow);
    window.addEventListener('unhandledrejection', (e) => this.fail(e.reason));
    window.addEventListener('error', (e) => {
      if (e.error) this.fail(e.error);
    });
    void this.boot(canvas).catch((e) => this.fail(e));
  }
  private canvas: HTMLCanvasElement | null = null;
  private selectedMachinePreview() {
    return VEHICLES[this.showroomMachine]?.classId === 'motocross'
      ? motocrossMenuPreview(this.track, this.showroomMachine)
      : menuPreview(this.track, this.track.length - 32, this.showroomMachine);
  }
  private previewSelectedMachine(id: string, selectionChanged = false) {
    const changed = this.showroomMachine !== id;
    this.showroomMachine = id;
    // The interface deduplicates circuit + machine, so a same-machine callback
    // can still be an explicit circuit selection that needs a fresh preview.
    this.menuPreviewPending ||= changed || selectionChanged;
    if (this.state !== 'menu' || !this.renderer || this.savingSettings) return;
    if (!this.menuPreviewPending && this.menuMachineFrame) return;
    // One display-only pose supports each vehicle family while worker-owned
    // snapshots retain their pause receipts and transferable-buffer identity.
    this.menuMachineFrame = this.selectedMachinePreview();
    this.menuPreviewPending = false;
    this.menuPreviewReceipt.request('selection');
    this.renderer.reset();
    this.renderedState = null;
  }
  private resetMenuPresentation() {
    this.menuFrames.reset();
    this.menuPreviewReceipt.reset();
    this.menuPreviewSubmission = null;
    this.menuPresentationActive = false;
  }
  /** Build (or rebuild for another circuit) the complete presentation. */
  private async buildRenderer(
    canvas: HTMLCanvasElement,
    showroomOnly = false,
    gpGrid = false,
    carTemplates?: CarTemplateTransfer,
    build = ++this.rendererBuild,
  ) {
    const generation = this.generation,
      pageEpoch = this.pageEpoch,
      track = this.track,
      cancelled = () =>
        this.disposed ||
        this.pageSuspended ||
        this.errorStopped ||
        pageEpoch !== this.pageEpoch ||
        generation !== this.generation ||
        build !== this.rendererBuild;
    if (cancelled()) return false;
    this.resetMenuPresentation();
    this.canvas = canvas;
    let renderer: RacingRenderer | null;
    try {
      renderer = await RacingRenderer.create(
        canvas,
        track,
        (progress) => {
          if (!cancelled())
            this.ui.loading(`${Math.floor(progress.fraction * 100)}% · ${progress.label}…`);
        },
        cancelled,
        { quality: this.settings.quality, graphics: this.settings.graphics, gpGrid, carTemplates },
        showroomOnly,
      );
    } catch (error) {
      if (cancelled()) return false;
      throw error;
    }
    if (!renderer) return false;
    if (cancelled()) {
      // The factory can finish immediately before its owner is replaced.
      // Its private candidate must never overwrite or dispose the successor.
      try {
        if (renderer !== this.renderer) renderer.dispose();
      } catch (error) {
        console.warn('Obsolete circuit renderer cleanup failed:', error);
      }
      return false;
    }
    this.renderer = renderer;
    renderer.showroomWindow = this.showroomWindow;
    this.applyMotion(renderer, this.settings);
    renderer.colorblind = this.settings.colorblind;
    renderer.setLivery(this.team.livery);
    if (!this.liveSky.active && liveSkyPreferred()) this.liveSky.start(storedObserver());
    if (this.liveSky.active) renderer.lighting = this.liveSky.update() ?? 'day';
    this.audio.configureDriving(track, this.settings.drivingAudio);
    this.ui.setTrack(track);
    return true;
  }
  /** The player changed the LIGHT dial (or the driving academy's buttons): store
   * it, and show it on the dial. It applies when the next session loads. */
  private chooseLight(choice: LightChoice) {
    this.lightChoice = choice;
    writeLightChoice(choice);
    this.ui.setLightChoice(choice);
  }
  /** Apply the time of day to the loaded presentation before a session reads it:
   * the standing choice, or `advisory` (a Wildcard event run after dark) for this
   * session only. AUTO is the venue's own light. Lighting is visual only. */
  private applyLight(advisory: LightPreset | null = null, venueNight?: boolean) {
    const renderer = this.renderer;
    if (!renderer) return;
    const choice = sessionLight(this.lightChoice, advisory);
    if (choice === 'live') {
      if (!this.liveSky.active) this.liveSky.start(storedObserver());
      renderer.lighting = this.liveSky.update() ?? 'day';
      return;
    }
    if (this.liveSky.active) this.liveSky.stop();
    renderer.lighting = resolveLighting(
      choice,
      venueNight ?? !!this.track.circuit.catalogue?.night,
    );
  }
  /** Remember the entry just launched from the board (CONTINUE, kept in the save store). */
  private rememberEntry(entry: ContinueEntry) {
    this.ui.setContinue(entry);
    void this.store.write(CONTINUE_KEY, entry).catch(() => undefined);
  }
  /** Circuits own their venue geometry, so a change rebuilds the presentation
   * once, while loading; the simulation worker builds its own matching Track. */
  private async switchCircuit(id: CircuitId, gpGrid = false) {
    const build = ++this.rendererBuild,
      generation = this.generation,
      pageEpoch = this.pageEpoch,
      cancelled = () =>
        this.disposed ||
        this.pageSuspended ||
        this.errorStopped ||
        pageEpoch !== this.pageEpoch ||
        generation !== this.generation ||
        build !== this.rendererBuild;
    if (cancelled()) return false;
    if (!this.canvas) return true;
    if (this.track.circuit.id === id && this.renderer?.canPrepareGrid(gpGrid)) return true;
    const definition = circuitDefinition(id), kind = definition.offroad?.kind;
    this.ui.loading(`Building ${definition.name}…`);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    if (cancelled()) return false;
    // Dirt circuits retain the decoded models for later garage selections.
    // Give them the existing templates before disposing the old scene, so
    // entering either moto does not decode all five showroom exports again.
    const reuseTemplates = gpGrid || kind === 'motocross' || kind === 'supercross';
    const renderer = this.renderer;
    const carTemplates = reuseTemplates ? renderer?.releaseCarTemplates() : undefined;
    try {
      this.renderer = null;
      renderer?.dispose();
      if (cancelled()) return false;
      this.track = new Track('clear', false, undefined, definition);
      return await this.buildRenderer(this.canvas, false, gpGrid, carTemplates, build);
    } finally {
      // Before the new renderer takes ownership, cancellation or failure still releases every template.
      carTemplates?.dispose();
    }
  }
  /** Reduced motion removes camera vibration and motion blur (§21.5). */
  private applyMotion(renderer: RacingRenderer, settings: Settings) {
    // The system's own request counts as much as the in-game switch.
    const reduced = settings.reducedMotion || systemReducedMotion();
    renderer.shake = reduced ? 0 : settings.shake;
    renderer.reducedMotion = reduced;
    this.festival?.setReducedMotion(reduced, settings.shake);
    document.documentElement.dataset.reducedMotion = String(reduced);
  }
  /** Master volume, the per-class sliders and the (off by default) music switch. */
  private applyAudio(settings: Settings) {
    this.audio.volume = settings.volume;
    this.audio.setLevels(settings.audioLevels);
    this.audio.musicEnabled = settings.musicEnabled && MUSIC_AVAILABLE;
  }
  private applyCommunication(settings: Settings) {
    this.radio.options.engineer = settings.engineerRadio;
    this.radioCaption.enabled = settings.captions;
  }
  private async boot(canvas: HTMLCanvasElement) {
    let teamLoaded = false;
    try {
      const saved = await this.store.read('settings');
      if (saved) this.settings = validateSettings(saved);
    } catch (e) {
      this.ui.toast(
        t('Local preferences unavailable: {error}', {
          error: e instanceof Error ? e.message : String(e),
        }),
      );
    }
    try {
      const saved = await this.store.readRecovered('team:v1', (v) =>
        v && typeof v === 'object' ? validateTeam(v) : null,
      );
      if (saved.value) this.team = saved.value;
      teamLoaded = !!saved.value;
      if (saved.recovered)
        this.ui.toast(
          t('Team save was unreadable ({reason}); restored the previous copy.', {
            reason: saved.reason ?? '',
          }),
        );
    } catch (e) {
      this.ui.toast(
        `Team save unavailable: ${e instanceof Error ? e.message : String(e)}. Starting a temporary team.`,
      );
    }
    try {
      const saved = await this.store.readRecovered(CHAMPIONSHIP_KEY, validateChampionship);
      this.championship = saved.value;
      if (saved.recovered)
        this.ui.toast(t('Championship save was unreadable; restored the previous copy.'));
    } catch (e) {
      this.ui.toast(
        t('Championship save unavailable: {error}', {
          error: e instanceof Error ? e.message : String(e),
        }),
      );
    }
    // The career seeds itself from these saves the first time; it never rewrites them.
    await this.career.load({
      team: teamLoaded ? this.team : null,
      championship: this.championship,
      setup: this.settings.setup,
      vehicles: this.career.registry.vehicles,
    });
    if (this.disposed) return;
    try {
      this.ui.setContinue(validateContinue(await this.store.read(CONTINUE_KEY)));
    } catch {
      this.ui.setContinue(null); // No remembered entry is the same as no CONTINUE.
    }
    try {
      this.firstRunRecord = validateFirstRun(await this.store.read(FIRST_RUN_KEY));
    } catch {
      this.firstRunRecord = null; // Unreadable storage: the screen shows, and cannot be remembered.
    }
    this.ui.setLightChoice(this.lightChoice);
    this.ui.playerName = driverProfile(this.team).name;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.settings.shake = 0;
    this.input.settings = this.settings;
    this.ui.applyBindings(this.settings.bindings);
    this.ui.loading('Preparing your vehicle showroom…');
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    // A retained initial load waits for pageshow before creating GPU/worker
    // resources. A build revoked during navigation is retried only on return.
    for (;;) {
      if (!(await this.waitForPage())) return;
      const pageEpoch = this.pageEpoch;
      if (await this.buildRenderer(canvas, true)) break;
      if (pageEpoch === this.pageEpoch) return;
    }
    this.applyAudio(this.settings);
    document.documentElement.style.setProperty('--ui-scale', String(this.settings.uiScale));
    applyHudScale(document.documentElement, this.settings.hudScale);
    document.documentElement.dataset.colorblind = String(this.settings.colorblind);
    document.documentElement.dataset.highContrast = String(this.settings.highContrast);
    this.applyCommunication(this.settings);
    const preview = this.selectedMachinePreview();
    this.menuMachineFrame = preview;
    this.menuPreviewPending = false;
    this.menuPreviewReceipt.request('initial');
    this.current = preview;
    this.previous = preview;
    this.liveFrames.observe(preview, performance.now());
    this.state = 'menu';
    // The first menu frame must complete on the GPU before revealing controls.
    // Merely submitting it can leave the browser unable to paint the menu or
    // complete normal input actionability checks while that work is pending.
    this.revealMenu = true;
    this.scheduleFrame();
  }
  /** The first-launch record (src/ui/first-run.ts), null until the screen has been shown. */
  private firstRunRecord: FirstRunRecord | null = null;
  private firstRunOpen = false;
  /** FIRST LAUNCH: shown once, over the first menu. Written to the save store as it opens, so
   * any way out of it counts as seen. */
  private openFirstRun() {
    if (
      this.firstRunOpen ||
      !shouldShowFirstRun({
        record: this.firstRunRecord,
        automated: navigator.webdriver === true,
        search: location.search,
      })
    )
      return;
    this.firstRunOpen = true;
    const device = this.input.activePad() ? 'pad' : 'keys';
    this.ui.firstRun(device, this.settings.bindings, this.settings.language);
    this.writeFirstRun({ version: 1, at: Date.now(), device, discipline: null, drove: false });
  }
  /** The LANGUAGE dial on the first-launch screen: store the choice, let the screen show
   * again (the record written as it opened is dropped) and restart into the new language. */
  private async changeLanguage(code: string) {
    const settings = validateSettings({ ...this.settings, language: code });
    if (settings.language === this.settings.language) return;
    try {
      await this.store.write('settings', settings);
      if (this.firstRunOpen) await this.store.write(FIRST_RUN_KEY, null);
    } catch {
      this.ui.toast(t('Applied for this session, but saving failed: {error}', { error: '' }));
      return;
    }
    this.settings = settings;
    location.reload();
  }
  private writeFirstRun(record: FirstRunRecord) {
    this.firstRunRecord = record;
    void this.store.write(FIRST_RUN_KEY, record).catch(() => undefined);
  }
  /** SKIP, or DRIVE THE FIRST LAP: the choices are remembered, the lap is the Driving
   * Academy's programme with the full on-track guide. */
  private firstRunAction(name: string) {
    const root = this.ui.get('modalContent');
    if (!root.querySelector('.fr')) return;
    const { device, discipline } = this.ui.firstRunChoice();
    const at = this.firstRunRecord?.at ?? Date.now();
    if (name === 'firstrun:skip') {
      this.writeFirstRun({ version: 1, at, device, discipline: null, drove: false });
      this.ui.closeModal();
      return;
    }
    if (name !== 'firstrun:go') return;
    this.ui.closeModal();
    const options = this.ui.firstLapOptions(discipline);
    this.writeFirstRun({ version: 1, at, device, discipline, drove: !!options });
    if (!options) {
      this.ui.toast(
        t('The first lap could not be set up from this entry. Pick a session in the paddock.'),
      );
      return;
    }
    this.rememberEntry(this.ui.boardEntry()!);
    this.ui.toast(firstLapHint(device, this.settings.bindings));
    if ((options.mode as string) === 'festival') {
      void this.startFestival(options).catch((e) => this.fail(e));
      return;
    }
    this.championshipRound = -1;
    this.ui.championshipNote = '';
    if (this.renderer) this.renderer.guide.mode = 'full';
    void this.start(options, true).catch((e) => this.fail(e));
  }
  /** The next thing to do after a session, from the career's own plan (career/next-up.ts). */
  private resultsNext(save = this.career.save) {
    try {
      return nextFromPlan(seasonPlan(this.career.registry, save));
    } catch {
      return null; // The card is a suggestion: a plan that cannot be made hides it.
    }
  }
  /** The payment settles after the screen opens: the suggestion follows the saved career. */
  private refreshResultsNext(save: CareerSave) {
    if (this.state !== 'results') return;
    const node = document.querySelector('#modalContent .rs-next');
    if (!node) return;
    this.ui.resultsNext = this.resultsNext(save);
    node.outerHTML = nextHtml(this.ui.resultsNext);
  }
  /** SHARE CARD: the finished session as a 1200 x 630 PNG, drawn locally and saved by the browser. */
  private async shareResult() {
    const frame = this.current;
    if (this.state !== 'results' || !frame) return;
    const rows = resultRows(frame, (id) => (id === 0 ? this.ui.playerName : (DRIVERS[id] ?? `CAR ${id + 1}`)));
    const facts = resultFacts(rows);
    if (!facts) return;
    const o = this.options;
    const modes: Record<string, string> = {
      race: 'Grand Prix',
      practice: 'Free practice',
      'time-trial': 'Time trial',
      endurance: 'Endurance',
    };
    const circuit = circuitDefinition(o.circuit);
    const gaps: string[] = [];
    if (facts.toWinner !== null)
      gaps.push(facts.winner ? `+${facts.toWinner.toFixed(3)} s clear of 2nd` : `+${facts.toWinner.toFixed(3)} s to the winner`);
    if (facts.fastest?.you) gaps.push('Fastest lap');
    try {
      const blob = await renderShareCard({
        session: `${modes[o.mode] ?? 'Session'}${o.mode === 'race' || o.mode === 'endurance' ? ` · ${o.laps} ${o.laps === 1 ? 'lap' : 'laps'}` : ''}`,
        venue: circuit.name,
        machine: vehicleDefinition(o.vehicles?.[0] ?? 'apx01').name,
        weather: WEATHER_CATALOGUE[o.weather]?.tag ?? String(o.weather),
        player: this.ui.playerName,
        position: facts.position,
        field: facts.field,
        finished: facts.finished,
        raceTime: facts.finished ? clock(facts.raceTime) : '—',
        bestLap: clock(facts.bestLap),
        gaps,
        podium: rows.slice(0, 3).map((r) => ({
          place: r.position,
          name: r.name,
          time: r.finish > 0 ? clock(r.finish) : r.retired ? 'DNF' : 'RUNNING',
        })),
        path: circuitArt(circuit.id).d,
        date: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }),
      });
      downloadBlob(blob, shareCardFilename(circuit.id, facts.position, facts.finished));
      this.ui.toast(t('Result card saved as a PNG. Nothing was uploaded.'));
    } catch (error) {
      this.ui.toast(`Result card not saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  private revealMenu = false;
  private workerPause = new PauseHandshake();
  private post(message: ClientMessage, transfer: Transferable[] = []) {
    if (!this.worker) return;
    if (this.pageSuspended &&
      (message.type === 'init' || (message.type === 'pause' && !message.value))) return;
    if (message.type === 'pause') this.liveFrames.setPaused(message.value);
    this.worker.postMessage(
      message.type === 'pause' ? this.workerPause.request(message.value) : message,
      transfer,
    );
  }
  /** FESTIVAL (SESSION select): the open-world region on the same canvas
   * and GL context. The circuit presentation stays loaded and idle; the
   * festival module and its workers load on demand. */
  private async startFestival(
    options: SessionOptions,
    career: { travel: string | null; loaner: boolean } | null = null,
  ) {
    if (
      this.disposed ||
      this.pageSuspended ||
      this.pageMenuRecovery ||
      this.errorStopped ||
      this.festival ||
      this.festivalStarting ||
      this.circuitStartup ||
      this.savingSettings ||
      (this.state !== 'menu' && this.state !== 'results') ||
      !this.renderer ||
      !this.canvas
    )
      return;
    const locked = demoSessionLock({ circuit: options.circuit, mode: 'festival', vehicles: options.vehicles });
    if (locked) {
      this.ui.toast(t('{locked}. Wishlist the full game on Steam.', { locked }));
      return;
    }
    const renderer = this.renderer;
    const canvas = this.canvas;
    const circuitState = this.state;
    let restored = false;
    // Each festival session has its own identity: results carry run ids
    // under it, and the career pays each run once.
    const session = crypto.randomUUID();
    await this.festivalOwner.start({
      load: () => {
        // The owner is acquired synchronously, before the lazy module fetch.
        // Its circuit backdrop stays idle and cannot be replaced or prepared.
        this.state = 'loading';
        this.input.setEnabled(false);
        this.ui.showMode('loading');
        this.ui.loading('Building the Solvane festival region…');
        // The Festival now owns startup; retire any circuit CSV still in flight.
        this.exporter.cancel();
        // The festival opens in the player's LIGHT choice (AUTO is daylight there).
        this.applyLight(null, false);
        this.ui.loadingScene(options, {
          night: resolveLighting(this.lightChoice, false, renderer.lighting) === 'night',
        });
        this.career.beginFestival({
          career: !!career,
          loaner: career?.loaner ? (options.vehicles?.[0] ?? null) : null,
        });
        return import('./session/free-roam.ts');
      },
      create: ({ FestivalSession, FESTIVAL_SAVE_KEY }, startup) => {
        return FestivalSession.start(
          {
            canvas,
            renderer: renderer.renderer,
            element: document.getElementById('app')!,
            quality: this.settings.quality,
            graphics: this.settings.graphics,
            reducedMotion: this.settings.reducedMotion || systemReducedMotion(),
            shake: this.settings.shake,
            lighting: renderer.lighting,
            loading: startup.guard((text) => this.ui.loading(text)),
            loaded: startup.guard(() => {
              const screen = this.ui.get('loading');
              screen.hidden = true;
              screen.setAttribute('aria-busy', 'false');
              // The world is live: the mode must stop saying "loading" (Steam rich
              // presence and any observer read it from #app[data-mode]).
              this.ui.showMode('festival');
            }),
            toast: startup.guard((message) => this.ui.toast(message)),
            exit: startup.guard(() => this.exitFestival()),
            livery: () => startup.current() ? this.team.livery : null,
            // Driving input off while a festival menu is open (keyboard focus
            // reaches its buttons), as in the circuit pause.
            driving: startup.guard((on) => this.input.setEnabled(on && !this.pageSuspended)),
            contactFeedback: startup.guard((frame) => {
              if (!frame || this.pageSuspended || document.hidden) this.rumble.stop(null);
              else this.rumble.update(
                this.input.activePad(), rumbleFrom(frame, this.settings.rumble), performance.now(),
              );
            }),
            audio: {
              start: async () => {
                if (startup.current() && !this.pageSuspended) await this.audio.start();
              },
              stop: startup.guard(() => this.audio.stop()),
              update: startup.guard((frame, cockpit, playing, view, liveHuman) => {
                if (!this.pageSuspended)
                  this.audio.update(frame, cockpit, playing, view, liveHuman);
              }),
            },
            // Career hook: a typed FestivalResult per finished/abandoned event.
            onResult: startup.guard((result) =>
              window.dispatchEvent(new CustomEvent('festival-result', { detail: result }))),
            load: async () => startup.current() ? this.store.read(FESTIVAL_SAVE_KEY) : null,
            save: async (state) => {
              if (startup.current()) await this.store.write(FESTIVAL_SAVE_KEY, state);
            },
          },
          {
            signal: startup.signal,
            vehicle: options.vehicles?.[0],
            weather: options.weather,
            assist: options.assist,
            seed: options.seed,
            session,
            travel: career?.travel ?? undefined,
            // The career's loan is not the player's choice of festival machine.
            loaner: career?.loaner ?? false,
          },
        );
      },
      ready: (festival) => {
        const pageEpoch = this.pageEpoch;
        const current = () => !this.disposed && !this.errorStopped && !this.pageSuspended &&
          pageEpoch === this.pageEpoch && this.festival === festival;
        if (!current()) return;
        // Festival owns frame/input dispatch; retain the parked circuit's state.
        this.state = circuitState;
        this.input.setEnabled(festival.drivingInputEnabled);
        if (!current()) return;
        // The launch button may remain focused after its screen is hidden.
        // Widgets retain their keys, so release it only when driving takes over.
        if (festival.drivingInputEnabled) (document.activeElement as HTMLElement)?.blur();
        if (!current()) return;
        this.beginDemoClock();
        if (!current()) return;
        emitSessionStarted(options, 'festival');
      },
      failed: () => {
        this.exitFestival();
        restored = !this.disposed && !this.errorStopped;
      },
    }).catch((error: unknown) => {
      // A failed import/start is recoverable only after shared presentation was
      // restored. Failed cleanup and terminal host errors still reach fail().
      if (!restored || this.disposed || this.errorStopped) throw error;
      this.ui.toast(error instanceof Error ? error.message : String(error));
    });
  }
  /** Steam demo: the coast visit is timed (src/release/demo.ts). Nothing happens in the full game. */
  private beginDemoClock() {
    const policy = demoPolicy();
    if (!policy) return;
    this.demoClock = festivalClock(policy.festivalSeconds);
    this.demoClockAt = 0;
    this.demoClockShown = -1;
    const host = document.createElement('div');
    host.innerHTML = demoClockHtml(policy.festivalSeconds);
    this.demoChip = host.firstElementChild as HTMLElement;
    document.getElementById('app')?.append(this.demoChip);
    this.ui.toast(
      t('Demo: {minutes} minutes on the coast.', {
        minutes: Math.round(policy.festivalSeconds / 60),
      }),
    );
  }
  private endDemoClock() {
    this.demoClock = null;
    this.demoChip?.remove();
    this.demoChip = null;
  }
  /** Called each festival frame; counts only seconds spent driving, then ends the visit. */
  private tickDemoClock(time: number) {
    const clock = this.demoClock;
    if (!clock || !this.festival) return;
    const dt = this.demoClockAt ? (time - this.demoClockAt) / 1000 : 0;
    this.demoClockAt = time;
    if (clock.tick(dt, this.festival.drivingInputEnabled)) {
      const minutes = Math.round(clock.limit / 60);
      this.exitFestival();
      this.ui.modalContent(demoEndHtml(minutes));
      return;
    }
    const left = Math.ceil(clock.remaining);
    if (left !== this.demoClockShown && this.demoChip) {
      this.demoClockShown = left;
      const b = this.demoChip.querySelector('b');
      if (b) b.textContent = clockText(left);
      this.demoChip.dataset.low = String(left <= 60);
    }
  }
  /** RECORDS (paddock): local leaderboards, ghosts and Wildcard best laps; `records:tab:<tab>` switches the list. */
  private async recordsAction(name: string) {
    const [, command, tab] = name.split(':');
    if (command === 'tab' && this.recordsView) {
      this.ui.modalContent(
        recordsHtml(this.recordsView, tab === 'wildcard' ? 'wildcard' : 'time-trial'),
      );
      return;
    }
    if (this.state !== 'menu') return;
    try {
      this.recordsView = await loadRecords({
        store: this.store,
        career: this.career.save,
        boards: this.leaderboards?.snapshot ?? null,
        steam: this.leaderboards?.status() ?? null,
      });
    } catch (error) {
      this.ui.toast(`Records unavailable: ${String(error)}`);
      return;
    }
    const tabId: RecordsTab = 'time-trial';
    this.ui.modalContent(recordsHtml(this.recordsView, tabId));
  }
  /** `demo:…` actions: the FULL GAME plates' wishlist button. */
  private async demoAction(name: string) {
    const [, command, where] = name.split(':');
    if (command !== 'wishlist') return;
    const outcome = await openWishlist(where ?? 'demo');
    if (!outcome.ok) this.ui.toast(outcome.message);
  }
  private exitFestival() {
    this.festivalOwner.cancel();
    this.rumble.stop(null);
    this.endDemoClock();
    this.input.setEnabled(false);
    this.audio.stop();
    if (this.disposed || this.pageSuspended || this.errorStopped) return;
    this.career.endFestival();
    // The festival shared the GL context: restore the circuit presentation.
    this.renderer?.setQuality(this.settings.quality, this.settings.graphics);
    this.state = 'menu';
    this.menuMachineFrame = this.selectedMachinePreview();
    this.menuPreviewReceipt.request('return');
    this.renderedState = null;
    this.ui.ready();
    this.ui.showMode('menu');
  }
  private async start(
    options: SessionOptions,
    programme = false,
    holdOnGrid = false,
    career: CareerSession | null = null,
  ) {
    if (this.disposed || this.pageSuspended || this.pageMenuRecovery || this.errorStopped ||
      this.festival || this.festivalStarting) return;
    // Steam demo: whichever door the session came through (paddock form, CONTINUE, career,
    // Wildcard board, meeting), content outside the slice stops here.
    const locked = demoSessionLock(options, career?.event?.key ?? null);
    if (locked) {
      this.ui.toast(t('{locked}. Wishlist the full game on Steam.', { locked }));
      return;
    }
    if (this.savingSettings) {
      this.ui.toast(
        'Preferences are still being applied. Start the session after saving completes.',
      );
      return;
    }
    if (this.state === 'loading' && this.worker) return;
    // Revoke the previous start before any asynchronous preparation can resume.
    const generation = ++this.generation;
    this.circuitStartup?.close();
    clearTimeout(this.initTimeout);
    this.initTimeout = 0;
    const startup = new WorkerReadiness(generation);
    this.circuitStartup = startup;
    const cancelled = () =>
      this.errorStopped || this.disposed || generation !== this.generation;
    try {
      // Any session the meeting did not start itself ends the meeting.
      this.meetings.sessionStarting();
      this.gridClock.reset();
      this.gridAutomatic = false;
      this.gridBriefingOpen = false;
      this.dirtGateRelease = null;
      this.gridPanel?.hide();
      this.renderer?.gridPerformance.reset();
      this.ui.gridPresentationAvailable = false;
      if (this.renderer) {
        this.renderer.gridPresentationTime = null;
        this.renderer.gridPrepared = false;
      }
      if (programme) this.programme.start();
      else this.programme.stop();
      this.renderer?.setPhoto(null);
      this.photoStudio.close();
      this.frozenPhoto = null;
      this.captureRequested = false;
      this.sessionId = crypto.randomUUID();
      this.career.begin(career, this.sessionId);
      this.radio.reset();
      this.radioCaption.show(null);
      this.usedDemonstration = false;
      this.ui.closeModal();
      this.ui.telemetryModal.close();
      this.performanceCapture.interrupt('Session restarted');
      this.interruptReview('Session restarted');
      this.state = 'loading';
      this.ui.showMode('loading');
      this.ui.loading('Preparing grid, race timing and recording buffers…');
      this.ui.loadingSession(options);
      this.ui.loadingScene(options, {
        wildcard: career?.event?.key.startsWith('wildcard.')
          ? wildcardEntry(career.event.key.slice('wildcard.'.length))
          : undefined,
        night:
          resolveLighting(
            sessionLight(this.lightChoice, career?.light ?? null),
            !!circuitDefinition(options.circuit).catalogue?.night,
          ) === 'night',
      });
      this.input.setEnabled(false);
      // The inlined physics worker is its own chunk: only a session needs it, so
      // fetch it while audio and the circuit prepare (awaited before the worker starts).
      const physicsWorker = import('./workers/physics.worker.ts?worker&inline');
      physicsWorker.catch(() => undefined); // The await below reports a failure.
      this.audio.stop();
      try {
        await startup.lifetime.wait(this.audio.start());
        if (cancelled()) return;
        // The browser's autoplay policy holds the sound until a key press, click or tap; a
        // gamepad button does not count. Say so once instead of racing in silence.
        if (this.audio.locked)
          this.ui.toast(t('Sound starts after your next key press or click.'));
      } catch (e) {
        if (cancelled()) throw e;
        this.ui.toast(
          `Audio unavailable: ${e instanceof Error ? e.message : String(e)}. Racing remains available.`,
        );
      }
      if (cancelled()) return;
      const circuit = circuitDefinition(options.circuit).id;
      // The worker falls back to Formula for incomplete or unknown vehicle lists.
      const gpGrid = gpGridForVehicles(validateOptions(options).vehicles);
      if (!(await startup.lifetime.wait(this.switchCircuit(circuit, gpGrid))) || cancelled()) return;
      this.applyLight(career?.light ?? null);
      const { default: PhysicsWorker } = await startup.lifetime.wait(physicsWorker);
      if (cancelled()) return;
      this.options = {
        ...options,
        circuit,
        // Time Trial is a solo session: the worker validates the same rule.
        opponents: options.mode === 'time-trial' ? 0 : options.opponents,
        // A career session may race a saved per-vehicle preset (src/career/economy.ts).
        setup: { ...(this.career.sessionSetup() ?? this.settings.setup) },
      };
      this.menuMachineFrame = null;
      this.ui.options = this.options;
      this.auto = false;
      this.ers = 1;
      this.exporter.cancel();
      if (this.replay) void this.replay.dispose();
      this.replay = null;
      this.flashbacks = 0;
      this.flashbackMode = this.flashbackPending = false;
      this.liveSurface = null;
      this.recordingWarnings = [];
      this.telemetry = null;
      this.replayA = null;
      this.replayB = null;
      this.comparison = false;
      this.current = null;
      this.previous = null;
      this.liveFrames.reset();
      this.renderer?.reset();
      this.renderer?.circuit.gpSlipMarks?.clear();
      this.worker?.terminate();
      if (this.renderer) this.renderer.engineering = null;
      this.workerPause = new PauseHandshake();
      this.worker = new PhysicsWorker({ name: 'apex-physics' });
      this.worker.onerror = (e) => {
        if (!cancelled()) this.fail(new Error(`Physics worker: ${e.message}`));
      };
      this.worker.onmessageerror = () => {
        if (!cancelled()) this.fail(new Error('Physics worker message could not be decoded.'));
      };
      this.worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        if (cancelled()) return;
        const message = event.data;
        if (message.type === 'pauseState') {
          try {
            this.workerPause.accept(message, this.current?.[H.TICK]);
          } catch (error) {
            this.fail(error);
          }
          return;
        }
        if (message.type === 'engineering') {
          const engineeringWorker = this.worker;
          const ownsEngineering = () => !cancelled() && this.worker === engineeringWorker;
          try {
            if (
              !Number.isSafeInteger(message.epoch) ||
              message.epoch < 1 ||
              !Number.isSafeInteger(message.sequence) ||
              message.sequence < 1 ||
              !isEngineeringSample(message.sample)
            )
              throw new Error('Invalid engineering response');
            if (this.renderer) this.renderer.engineering = message.sample;
          } catch (error) {
            if (ownsEngineering()) this.fail(error);
          } finally {
            // The consumer can synchronously dispose or replace this session.
            // Return credit only to its original, still-active worker.
            if (ownsEngineering()) {
              try {
                engineeringWorker?.postMessage({
                  type: 'engineeringAck',
                  epoch: message.epoch,
                  sequence: message.sequence,
                } satisfies ClientMessage);
              } catch (error) {
                if (ownsEngineering()) this.fail(error);
              }
            }
          }
          return;
        }
        if (message.type === 'error') {
          this.fail(new Error(message.message));
          return;
        }
        if (message.type === 'telemetry') {
          this.telemetry?.appendBatch(new Float32Array(message.buffer), message.rows);
          this.post({ type: 'recycleTelemetry', buffer: message.buffer }, [message.buffer]);
          return;
        }
        if (message.type === 'recordingWarning') {
          this.recordingWarnings.push(message.message);
          this.ui.toast(message.message);
          return;
        }
        if (message.type === 'replayFrames') {
          const data = new Float32Array(message.buffer);
          if (this.replay) {
            const stride = this.replay.stride;
            if (
              !Number.isInteger(message.rows) ||
              message.rows < 0 ||
              message.rows * stride > data.length
            ) {
              this.fail(new Error('Invalid replay batch'));
            } else
              for (let i = 0; i < message.rows; i++)
                this.replay.append(data.subarray(i * stride, (i + 1) * stride));
          }
          this.post({ type: 'recycleReplay', buffer: message.buffer }, [message.buffer]);
          return;
        }
        if (message.type === 'surface') {
          const surfaceWorker = this.worker;
          const ownsSurface = () => !cancelled() && this.worker === surfaceWorker;
          try {
            this.liveSurface = {
              water: message.water,
              rubber: message.rubber,
              marbles: message.marbles,
              frozen: message.frozen,
              time: message.time,
            };
            this.replay?.recordSurface(
              message.water,
              message.rubber,
              message.time,
              message.marbles,
              message.frozen,
            );
            if (!ownsSurface()) return;
            if (this.state !== 'replay')
              this.renderer?.circuit.updateSurface(
                message.water,
                message.rubber,
                message.marbles,
                message.frozen,
              );
            if (!ownsSurface()) return;
            // Terrain venues: rut keyframes, kept for replays (WP41).
            this.renderer?.circuit.offroad?.record(
              message.terrain,
              message.time,
              this.state !== 'replay',
            );
            if (!ownsSurface()) return;
            if (message.captureGap) {
              const warning =
                'Surface capture gap: delayed delivery omitted replay surface keyframes. Live surfaces have resumed from the latest state.';
              this.recordingWarnings.push(warning);
              this.ui.toast(warning);
            }
            // Consumers can synchronously fail or replace the session. ACK
            // only after consumption, and never through this.post's newer worker.
            if (ownsSurface())
              surfaceWorker?.postMessage({
                type: 'surfaceAck',
                epoch: message.epoch,
                sequence: message.sequence,
              } satisfies ClientMessage);
          } catch (error) {
            if (ownsSurface()) this.fail(error);
          }
          return;
        }
        if (message.type === 'flashback') {
          this.completeFlashback(message.time);
          return;
        }
        try {
          this.accept(message.buffer, generation);
        } catch (error) {
          this.fail(error);
        }
      };
      // Count only time the main thread was free to receive the worker's first
      // snapshot: shader compilation on a slow GPU can block it for longer than
      // the worker needs, which is not a worker failure.
      let waited = 0,
        checked = performance.now();
      const checkWorker = () => {
        if (cancelled() || this.state !== 'loading' || !startup.pending) return;
        const now = performance.now();
        waited += Math.min(now - checked, 6000);
        checked = now;
        if (waited < 45000) this.initTimeout = window.setTimeout(checkWorker, 5000);
        else
          this.fail(
            new Error(
              'Physics worker did not initialize. Check that module workers are supported by the browser.',
            ),
          );
      };
      this.initTimeout = window.setTimeout(checkWorker, 5000);
      this.post({ type: 'init', options: this.options });
      startup.lifetime.check();
      this.post({ type: 'engineering', enabled: this.renderer?.debug ?? false });
      await startup.ready;
      if (cancelled()) return;
      clearTimeout(this.initTimeout);
      this.initTimeout = 0;
      if (!this.renderer || !this.current)
        throw new Error('Session initialization has no render state');
      const warmed = await startup.lifetime.wait(
        this.renderer.prepare(
          this.current,
          (message) => {
            if (!cancelled()) this.ui.loading(message);
          },
          cancelled,
          undefined,
          rulesetFor(this.options).service.pitStops,
        ),
      );
      if (!warmed || cancelled()) return;
      const cars = this.options.opponents + 1;
      this.replay = new SessionReplay(cars, undefined, (message) => {
        if (generation !== this.generation) return;
        this.recordingWarnings.push(message);
        this.ui.toast(message);
      });
      // The initial surface is retained even before the first full recording batch.
      const initialTrack = new Track(this.options.weather, false, undefined, this.track.circuit);
      const initialFrozen = initialTrack.cold ? initialTrack.frozen : undefined;
      this.liveSurface = {
        water: initialTrack.water,
        rubber: initialTrack.rubber,
        marbles: initialTrack.marbles,
        frozen: initialFrozen,
        time: 0,
      };
      this.replay.recordSurface(
        initialTrack.water,
        initialTrack.rubber,
        0,
        initialTrack.marbles,
        initialFrozen,
      );
      this.telemetry = new TelemetryRecorder();
      this.replayA = this.replay.makeFrame();
      this.replayB = this.replay.makeFrame();
      this.renderer.setLivery(this.team.livery);
      await startup.lifetime.wait(this.prepareTimeTrial(generation));
      if (cancelled()) return;
      this.state = 'driving';
      emitSessionStarted(
        options,
        'circuit',
        career?.event?.key.startsWith('wildcard.')
          ? career.event.key.slice('wildcard.'.length)
          : undefined,
      );
      // Public session subscribers can synchronously replace or close this start.
      if (cancelled()) return;
      const referenceCamera = this.referenceSession.beginSession(this.sessionId);
      if (referenceCamera) this.renderer.changeCamera(referenceCamera);
      this.ui.get('loading').hidden = true;
      this.ui.showMode('driving');
      // Retain the real paused grid snapshot before the worker is released.
      // A slow first rendered frame must not erase the start-light phase.
      this.observeSession();
      // A normal paddock action lets the player prepare cameras, controls and
      // recording before the real countdown. The initialized worker stays paused;
      // no elapsed race time, injected snapshot or alternate simulation is used.
      if (holdOnGrid || (racingSession(this.options.mode) && !this.settings.quickStart)) {
        this.pause();
        if (!holdOnGrid) this.openRaceBriefing();
        return;
      }
      this.input.setEnabled(true);
      (document.activeElement as HTMLElement)?.blur();
      if (cancelled()) return;
      this.post({ type: 'pause', value: false });
      this.inputPump.poll();
    } catch (error) {
      // Replaced or disposed starts may reject after their new owner is live.
      if (this.disposed || generation !== this.generation) return;
      this.fail(error);
      throw error;
    } finally {
      // A departed start must never clear its replacement's timer or gate.
      if (this.circuitStartup === startup) {
        this.circuitStartup = null;
        clearTimeout(this.initTimeout);
        this.initTimeout = 0;
      }
      startup.close();
    }
  }
  /** Load this circuit's saved personal-best ghost for a Time Trial session. */
  private async prepareTimeTrial(generation: number) {
    this.ui.timeTrial = null;
    this.renderer?.setGhost(null);
    const current = () =>
      !this.errorStopped && !this.disposed && generation === this.generation;
    await this.records.prepare(this.options, this.track, current);
    if (current()) this.ui.timeTrial = this.records.trial;
  }
  /** Pose the ghost at the presented lap time (same interpolation as the car). */
  private presentGhost(a: Float32Array, b: Float32Array, alpha: number) {
    if (!this.renderer) return;
    this.renderer.setGhost(
      this.state === 'driving' || this.state === 'paused'
        ? this.records.ghostAt(a, b, alpha)
        : null,
    );
  }
  private accept(buffer: ArrayBuffer, generation: number) {
    if (this.errorStopped || this.disposed || generation !== this.generation) return;
    const next = new Float32Array(buffer);
    if (this.current) {
      if (this.previous && this.previous !== this.current) {
        const old = this.previous.buffer as ArrayBuffer;
        this.post({ type: 'recycle', buffer: old }, [old]);
      }
      this.previous = this.current;
    } else this.previous = next;
    this.current = next;
    this.ui.observePractice(next, this.auto);
    this.liveFrames.observe(next, performance.now());
    if (this.state === 'driving') {
      this.renderer?.circuit.offroad?.recordWheelPassage(next);
      this.renderer?.circuit.gpSlipMarks?.record(next);
      this.radioCaption.show(this.radio.observe(next, this.options.laps));
      this.rumble.update(
        this.input.activePad(),
        rumbleFrom(next, this.settings.rumble),
        performance.now(),
      );
      this.programme.observe(next);
      this.career.observe(next, this.auto || this.usedDemonstration);
      this.records.observe(next, !this.auto, this.options, this.sessionId);
      this.observeSession();
      if (next[H.PHASE] === 3) this.finish(next);
      else {
        // A Wildcard time attack is a time trial: no chequered flag, so the career ends it.
        const attack = this.career.attackFinished(next);
        if (attack) this.finish(attack);
      }
    }
    if (this.state !== 'driving' && this.state !== 'paused') this.radioCaption.show(null);
    if (this.state !== 'driving') this.rumble.stop(this.input.activePad());
    this.circuitStartup?.accept(generation);
  }
  private observeSession() {
    // Evidence tooling costs nothing per frame until it is armed.
    if (!this.sessionReview.active) return;
    this.sessionReview.observe(performance.now(), {
      state: this.state,
      sessionId: this.sessionId,
      sessionMode: this.options.mode,
      autopilot: this.auto || this.usedDemonstration,
      camera: this.renderer?.mode ?? null,
      telemetryOpen: this.ui.telemetryModal.open,
      visible: !document.hidden,
      frame: this.current,
    });
  }
  private frame = (time: number) => {
    if (this.disposed || this.pageSuspended || this.errorStopped) return;
    this.scheduleFrame();
    const menuActive = this.state === 'menu' && !this.festival && !this.festivalStarting;
    if (!menuActive && this.menuPresentationActive) this.resetMenuPresentation();
    this.menuPresentationActive = menuActive;
    if (this.festival) {
      this.festival.frame(time);
      this.tickDemoClock(time);
      return;
    }
    this.observeSession();
    // LIVE sky: the moon and stars move every few seconds; the lighting
    // follows the real sun across sunrise and sunset.
    if (this.liveSky.active && this.renderer && time - this.liveSkyChecked >= 5000) {
      this.liveSkyChecked = time;
      const lighting = this.liveSky.update();
      if (lighting && lighting !== this.renderer.lighting) this.renderer.lighting = lighting;
    }
    if (
      this.errorStopped ||
      this.state === 'loading' ||
      !this.renderer ||
      !this.current ||
      !this.previous
    ) {
      this.menuFrames.suspend();
      return;
    }
    if (this.state === 'menu' && (document.hidden || this.festivalStarting)) {
      this.previousTime = time;
      this.menuFrames.suspend();
      return;
    }
    const previousTime = this.previousTime;
    const wallDelta = Math.max(0.001, (time - (previousTime || time - 16)) / 1000),
      dt = clamp(wallDelta, 0.001, 0.08);
    this.previousTime = time;
    // Editors hold their last completed background from the first callback.
    // Academy previews and real viewport resizes may each request one redraw,
    // not a continuous orbit. Never draw during a settings transaction.
    const previouslyCovered = this.menuCovered;
    this.menuCovered = this.state === 'menu' && this.ui.modal.open;
    if (this.menuCovered && !previouslyCovered) this.menuFrames.suspend();
    const academyPreview = this.menuCovered && !!this.ui.modal.querySelector('.driving-academy');
    const menuInvalidated = this.renderedState !== this.state;
    if (
      this.state === 'menu' &&
      academyPreview &&
      menuInvalidated &&
      !this.menuPreviewReceipt.needsSubmission
    )
      this.menuPreviewReceipt.request('academy');
    if (
      !shouldDrawMenu({
        covered: this.menuCovered,
        preview: academyPreview,
        invalidated: menuInvalidated,
        resizePending: this.viewportRedrawPending,
        settingsBusy: this.savingSettings,
      })
    ) {
      if (this.state === 'menu') this.menuFrames.suspend();
      return;
    }
    // Telemetry/settings own a replay's last presented frame immediately, even
    // on the first callback after opening. Paused replay redraws only for a seek
    // or explicit camera/resize invalidation; keep the wall clock current above.
    if (
      this.state === 'replay' &&
      !shouldDrawReplay({
        playing: this.replayClock.playing,
        seekPending: this.replayClock.seekPending,
        covered: this.ui.telemetryModal.open || this.ui.modal.open,
        invalidated: this.renderedState !== this.state,
      })
    )
      return;
    // Do not queue seconds of obsolete full-quality frames on a slow GPU.
    // Leave the worker/input pump independent, and retain elapsed presentation
    // time while a draw is deferred. Covered replay/menu returns above still
    // refresh the wall clock so closing a dialog cannot catch up hidden time.
    try {
      if (this.state === 'menu') {
        // An explicit selection, resize or Academy preview may bypass only
        // extra automatic-orbit recovery, never the actual GPU/base paint gate.
        const readiness = this.menuFrames.poll(
          this.renderer,
          this.menuPreviewReceipt.needsSubmission || this.viewportRedrawPending,
        );
        this.menuPreviewReceipt.observe(this.renderer, readiness, this.menuPreviewSubmission);
        if (readiness === 'completed') this.menuPreviewSubmission = null;
        if (readiness === 'completed' && this.revealMenu) {
          this.revealMenu = false;
          this.ui.ready();
          this.ui.showMode('menu');
          this.openFirstRun();
        }
        if (readiness !== 'ready') {
          if (readiness === 'busy') this.previousTime = previousTime;
          return;
        }
      } else if (!this.renderer.canSubmitFrame()) {
        if (this.state === 'replay') this.replayStall.gpuDeferred++;
        this.previousTime = previousTime;
        return;
      }
    } catch (error) {
      this.fail(error);
      return;
    }
    // Keep the race clock at zero until the first unobscured riding frame is
    // finished and the browser has had a paint opportunity. Inputs can already
    // be held at the gate. A slow first submission cannot cost the player a start.
    if (this.state === 'driving' && this.dirtGateRelease && this.dirtGateRelease !== 'released') {
      if (document.hidden) return;
      if (this.dirtGateRelease === 'gpu') {
        this.dirtGateRelease = 'paint';
        return;
      }
      if (this.dirtGateRelease === 'paint') {
        this.dirtGateRelease = 'released';
        this.post({ type: 'pause', value: false });
        return;
      }
    }
    // A motocross pause covers a still race image with a DOM dialog. Keep
    // polling the last real GPU fence, but let the compositor retain that image.
    // A fresh briefing, camera choice or resize can still request its own draw.
    if (
      this.state === 'paused' &&
      this.renderer.circuit.offroad &&
      (this.ui.pauseMenuOpen || (this.gridBriefingOpen && this.ui.modal.open)) &&
      (this.renderedState === 'paused' || this.renderedState === 'driving') &&
      !this.viewportRedrawPending
    )
      return;
    // Menus and paused telemetry do not need a continuously saturated GPU.
    // Input and worker clocks above remain independent of this presentation cap.
    const idle =
      this.state === 'menu' ||
      this.state === 'paused' ||
      this.state === 'results' ||
      this.state === 'photo' ||
      this.ui.telemetryModal.open;
    if (idle && this.renderedState === this.state && time - this.renderedAt < 1000 / 15) return;
    const live = this.liveFrames.sample(performance.now());
    let a = live?.a ?? this.current,
      b = live?.b ?? this.current,
      alpha = live?.alpha ?? 1;
    const revealHeldGate = this.dirtGateRelease === 'draw' && this.renderedState === 'paused';
    const holdLiveGate = this.dirtGateRelease === 'released' && this.renderedState === 'driving';
    if (
      this.state === 'driving' && (revealHeldGate || holdLiveGate) &&
      !this.viewportRedrawPending && this.renderer.canReuseDirtGate(a, b, alpha, revealHeldGate)
    ) {
      if (revealHeldGate) {
        // The briefing covered a completed tick-zero riding view with a DOM
        // dialog. Give its removal a paint before releasing the worker.
        this.renderedState = 'driving';
        this.dirtGateRelease = 'paint';
      }
      this.reusedDirtGateFrames++;
      this.previousTime = previousTime;
      return;
    }
    this.renderedAt = time;
    this.renderedState = this.state;
    if (this.state === 'menu' && this.menuMachineFrame) {
      a = b = this.menuMachineFrame;
      alpha = 0;
    }
    if (this.state === 'replay' && this.replay && this.replayA && this.replayB) {
      const targetTime = this.replayClock.target(
        wallDelta,
        this.replay.duration,
        !this.ui.telemetryModal.open && !this.ui.modal.open && !document.hidden,
      );
      const fraction = this.replay.sample(targetTime, this.replayA, this.replayB);
      const offroad = this.renderer.circuit.offroad;
      if (fraction === null || (offroad && !offroad.showReplayAt(
        lerp(this.replayA[H.TIME], this.replayB[H.TIME], fraction), this.replay))) {
        this.replayStall.buffering++;
        this.replayStall.lastBufferedTarget = targetTime;
        this.ui.setText('replayTime', this.replay.error ?? 'BUFFERING RECORDED LAP…');
        this.audio.stop();
        return;
      }
      this.replayClock.presented(targetTime, this.replay.duration);
      alpha = fraction;
      const surface = this.replay.surfaceState;
      if (surface.water.length && surface.time !== this.appliedReplaySurfaceTime) {
        this.renderer.circuit.updateSurface(
          surface.water,
          surface.rubber,
          surface.marbles,
          surface.frozen,
        );
        this.appliedReplaySurfaceTime = surface.time;
      }
      a = this.replayA;
      b = this.replayB;
      // Attribute writes mutate the DOM even when unchanged; write only changes.
      const seek = this.ui.get('replaySeek') as HTMLInputElement,
        seekMax = String(this.replay.duration),
        seekMin = String(this.replayFloor()),
        seekValue = String(this.replayClock.position);
      if (seek.max !== seekMax) seek.max = seekMax;
      if (seek.min !== seekMin) seek.min = seekMin;
      if (seek.value !== seekValue) seek.value = seekValue;
      this.ui.setText(
        'replayTime',
        `${shortTime(this.replayClock.position)} / ${shortTime(this.replay.duration)}`,
      );
      this.ui.setText('replayPlay', this.replayClock.playing ? 'PAUSE' : 'PLAY');
    }
    if (this.state === 'photo' && this.frozenPhoto) {
      a = this.frozenPhoto;
      b = this.frozenPhoto;
      alpha = 0;
    }
    if (this.state === 'pregame') {
      this.gridClock.advance(wallDelta, !document.hidden);
      this.renderer.gridPresentationTime = this.gridClock.time;
      this.gridPanel?.update(this.gridClock);
      this.gridPanel?.caption(this.renderer.gridShot.caption, this.track.circuit.name);
    }
    this.presentGhost(a, b, alpha);
    const scPhase = b[H.SC_PHASE];
    this.renderer.setSafetyCar(
      scPhase >= 2 && scPhase <= 3 && this.state !== 'menu'
        ? safetyCarPose(this.track, b[H.SC_S], b[H.SC_SPEED], this.safetyCarScratch)
        : null,
    );
    const previewRevision = this.menuPreviewReceipt.revision;
    this.renderer.draw(
      a,
      b,
      alpha,
      dt,
      this.state === 'menu',
      this.state === 'replay' || (this.state === 'photo' && this.photoReturn === 'replay'),
      wallDelta,
    );
    if (this.state === 'menu') {
      this.menuFrames.submittedFrame(this.renderer);
      this.menuPreviewView.circuit = this.track.circuit.id;
      this.menuPreviewView.width = this.canvas?.width ?? 0;
      this.menuPreviewView.height = this.canvas?.height ?? 0;
      this.menuPreviewSubmission = this.menuPreviewReceipt.submittedFrame(
        this.renderer,
        previewRevision,
        b,
        this.menuPreviewView,
      );
    }
    if (this.state === 'driving' && this.dirtGateRelease === 'draw') this.dirtGateRelease = 'gpu';
    // Consume only after a real submission; busy graphics and covered replay
    // keep the latest viewport request pending without creating extra frames.
    this.viewportRedrawPending = false;
    // Finish the visible clearance frame before handing input and timing back.
    if (this.state === 'pregame' && this.gridAutomatic && this.gridClock.complete)
      this.endGridPresentation(true);
    if (
      (this.state === 'driving' || this.state === 'replay') &&
      !document.hidden &&
      !this.ui.modal.open &&
      !this.ui.telemetryModal.open
    )
      this.referenceSession.sample(
        this.renderer,
        this.sessionId,
        this.state === 'replay',
        this.usedDemonstration || this.auto,
      );
    this.presentationFrames++;
    if (this.presentationReview.active) {
      if (this.state !== 'driving' || document.hidden)
        this.interruptReview('Capture left visible live driving');
      else {
        this.renderer.readReviewMetrics(this.reviewMetrics);
        this.presentationReview.record(performance.now(), this.reviewMetrics);
        this.reviewInputs.sample(performance.now(), () => navigator.getGamepads?.() ?? []);
        this.reviewVideo.frame();
        if (!this.presentationReview.active) {
          this.reviewVideo.stop();
          this.ui.toast(
            `Visual review ${this.presentationReview.state}. Pause → Full-lap visual review → Export evidence.`,
          );
        }
      }
    }
    // Read pixels in the same task as rendering; no permanent preserveDrawingBuffer cost.
    if (this.state === 'photo' && this.captureRequested) {
      this.captureRequested = false;
      this.capturingPhoto = true;
      // Freeze identity in the same task as the rendered pixels. Later async
      // encoding/digest work cannot attach a different frame or selected image.
      const referenceId = this.inspectedReference;
      const filename =
        referenceId === null
          ? `motobound-photo-${Date.now()}.png`
          : `motobound-reference-${String(referenceId).padStart(3, '0')}-${__APEX_SOURCE_FINGERPRINT__.slice(0, 12)}-${Date.now()}.png`;
      const captureMeta = {
        source: __APEX_SOURCE_FINGERPRINT__,
        imageFile: filename,
        capturedAt: new Date().toISOString(),
        simulationTime: this.renderer.presented.value[H.TIME],
        width: this.renderer.canvas.width,
        height: this.renderer.canvas.height,
        view: JSON.stringify({
          photo: this.renderer.photo,
          night: this.renderer.night,
          lighting: this.renderer.lighting,
          cloud: this.renderer.presented.value[H.CLOUD],
          rain: this.renderer.presented.value[H.RAIN],
          cameraPosition: this.renderer.camera.position.toArray(),
          cameraQuaternion: this.renderer.camera.quaternion.toArray(),
          replay: this.photoReturn === 'replay',
          sourceState: this.photoReturn,
        }),
      };
      void this.renderer
        .capturePhoto()
        .then(async (blob) => {
          downloadBlob(blob, filename);
          if (referenceId === null)
            emitGameEvent({ type: 'photo.taken', context: this.photoReturn });
          if (referenceId !== null) {
            this.referenceEvidence.capture(
              referenceId,
              await referenceCapture(blob, referenceId, captureMeta),
            );
            this.photoStudio.status(
              this.referenceEvidence.persistenceError ??
                `PNG exported and hashed for reference ${referenceId}. Visual acceptance remains a separate comparison.`,
            );
          } else this.photoStudio.status('PNG exported from the rendered scene.');
        })
        .catch((error) => this.photoStudio.status(`Export failed: ${String(error)}`))
        .finally(() => {
          this.capturingPhoto = false;
          this.photoStudio.captureBusy(false);
        });
    }
    // The motorcycle's physical dashboard and HUD must describe the same
    // presented pose, including interpolation and a slow graphics submission.
    const shown =
      this.state === 'replay' ||
      vehicleAt(Math.round(b[carBase(0) + RACE_BASE + R.VEHICLE])).dynamicsKind === 'bike'
        ? this.renderer.presented.value
        : b;
    if (this.state !== 'menu' && this.state !== 'photo')
      this.ui.update(shown, this.renderer, this.auto, this.ers);
    this.renderer.setBroadcastFollow(
      this.state === 'replay' && this.renderer.mode === 'trackside'
        ? this.replayDirector.follow(shown, shown[H.TIME], this.track.length)
        : null,
    );
    this.replayHud.update(
      shown,
      { active: this.state === 'replay', ...this.renderer.broadcastShot },
      shown[H.TIME],
    );
    // Write HUD nodes only when their content changes: an unchanged write still
    // costs a DOM mutation, and progress() copies every attempt.
    const programmeText = this.programme.running
      ? programmeHud(this.programme.progress(), this.state === 'replay')
      : this.state === 'replay'
        ? ''
        : this.career.hudText();
    const programmeNode = this.ui.get('programmeHud');
    if (programmeNode.hidden !== !programmeText) programmeNode.hidden = !programmeText;
    this.ui.setText('programmeHud', programmeText);
    const guide = this.renderer.guide;
    const guideNode = this.ui.get('guideReadout');
    const guideHidden = guide.mesh.count === 0 || this.state === 'photo';
    if (guideNode.hidden !== guideHidden) guideNode.hidden = guideHidden;
    if (!guideHidden || guideNode.textContent === '')
      this.ui.setText(
        'guideReadout',
        `ADVISORY · ${guide.cue.toUpperCase()} · ${Math.round(guide.targetSpeed * 3.6)} KM/H`,
      );
    this.audio.update(
      this.renderer.presented.value,
      this.renderer.mode === 'cockpit',
      !this.ui.telemetryModal.open &&
        !this.ui.modal.open &&
        !document.hidden &&
        (this.state === 'driving' || (this.state === 'replay' && this.replayClock.playing)),
      this.renderer.audioView.value,
      this.state === 'driving' && !this.auto,
    );
    if (this.ui.telemetryModal.open && this.telemetry) {
      this.graphClock += dt;
      if (this.graphClock > 0.2) {
        this.telemetry.draw(
          this.ui.graph,
          this.comparison,
          this.ui.telemetryView,
          this.track.length,
        );
        this.graphClock = 0;
      }
    }
    if (this.performanceCapture.active) {
      if (this.state !== 'driving' || document.hidden) {
        this.performanceCapture.interrupt('Capture left visible live driving');
        this.interruptReview('Capture left visible live driving');
      } else {
        this.renderer.readPerformanceMetrics(this.profileMetrics);
        this.profileMetrics.physicsMs = b[H.STEP_MS];
        this.performanceCapture.record(performance.now(), this.profileMetrics);
        if (this.performanceCapture.state === 'complete')
          this.ui.toast('Performance capture complete. Pause → Performance capture → Export JSON.');
      }
    }
  };
  /** A RAF belongs to the page visit that requested it. Cancelling a callback
   * does not make an already queued delivery safe after the next pageshow. */
  private scheduleFrame() {
    if (this.disposed || this.errorStopped || this.pageSuspended || this.timer !== null) return;
    const pageEpoch = this.pageEpoch;
    this.timer = requestAnimationFrame((time) => {
      if (this.disposed || this.pageSuspended || pageEpoch !== this.pageEpoch) return;
      this.timer = null;
      this.frame(time);
    });
  }
  private async waitForPage() {
    while (this.pageSuspended && !this.disposed && !this.errorStopped)
      await new Promise<void>((resolve) => this.pageWaiters.add(resolve));
    return !this.disposed && !this.errorStopped;
  }
  private readonly pageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) {
      this.dispose();
      return;
    }
    if (this.disposed || this.pageSuspended) return;
    this.pageSuspended = true;
    this.pageEpoch++;
    const timer = this.timer;
    this.timer = null;
    if (timer !== null) cancelAnimationFrame(timer);
    this.inputPump.dispose();
    this.uiSounds.suspend();
    this.menuFrames.suspend();
    // Only unfinished starts are replaced. An active circuit keeps its worker
    // generation so its final pause snapshot/receipt can still be consumed.
    const startup = this.circuitStartup;
    if (startup) {
      this.generation++;
      this.rendererBuild++;
      this.circuitStartup = null;
      startup.close();
      clearTimeout(this.initTimeout);
      this.initTimeout = 0;
      const worker = this.worker;
      this.worker = null;
      worker?.terminate();
      this.current = this.previous = null;
      this.liveFrames.reset();
      this.pageMenuRecovery = true;
    }
    if (this.festivalStarting) {
      this.festivalOwner.cancel();
      this.pageMenuRecovery = true;
    } else this.festival?.setPageSuspended(true);
    this.suspendPlayback();
    this.gridAutomatic = false;
    this.dirtGateRelease = null;
    this.drsPress = this.overtakePress = false;
    this.input.suspendForPage();
    this.post({ type: 'input', input: controls() });
    this.post({ type: 'pause', value: true });
    this.audio.stop();
    if (document.pointerLockElement) document.exitPointerLock();
  };
  private readonly pageShow = (event: PageTransitionEvent) => {
    if (!event.persisted || !this.pageSuspended || this.disposed) return;
    this.pageSuspended = false;
    for (const resolve of this.pageWaiters) resolve();
    this.pageWaiters.clear();
    if (this.errorStopped) return;
    // No wall time, queued input edge, preview sound or automatic grid/playback
    // permission crosses a retained navigation. Resume is a new player action.
    this.previousTime = this.renderedAt = this.demoClockAt = this.liveSkyChecked = 0;
    this.renderedState = null;
    this.viewportRedrawPending = true;
    this.input.suspendForPage();
    this.audio.stop();
    this.liveFrames.setPaused(true);
    this.renderer?.reset();
    this.festival?.setPageSuspended(false);
    if (this.state === 'menu') this.menuPreviewReceipt.request('return');
    this.inputPump.start();
    this.scheduleFrame();
    if (this.pageMenuRecovery) void this.restorePageMenu().catch((error) => this.fail(error));
  };
  private async restorePageMenu() {
    const pageEpoch = this.pageEpoch;
    const current = () => !this.disposed && !this.errorStopped && !this.pageSuspended &&
      pageEpoch === this.pageEpoch;
    if (!current()) return;
    if (!this.renderer && (!this.canvas || !(await this.buildRenderer(this.canvas, true)))) return;
    if (!current()) return;
    this.exitFestival();
    const preview = this.menuMachineFrame!;
    this.current = this.previous = preview;
    this.liveFrames.reset();
    this.liveFrames.observe(preview, performance.now());
    this.pageMenuRecovery = false;
  }
  private readonly suspendOnBlur = () => this.suspendPlayback();
  private suspendPlayback() {
    this.rumble.stop(null);
    // Input is disabled in menus and paused screens, but their audio previews
    // still own scheduled tones. A driving pause stops the same graph below.
    if (this.state !== 'driving') this.audio.stop();
    if (this.state === 'pregame') {
      this.gridClock.pause();
      this.gridPanel?.update(this.gridClock);
    }
    this.referenceSession.interrupt('Playback suspended.');
    if (this.state === 'driving') this.pause();
    else if (this.state === 'replay') {
      this.replayClock.playing = false;
      this.ui.setText('replayPlay', 'PLAY');
    }
  }
  private seekReplay(value: number) {
    if (this.state !== 'replay' || !this.replay || !Number.isFinite(value)) return;
    // Draw the requested position once before advancing, including after an
    // asynchronous page read. A seek is not a catch-up interval for effects.
    this.replayClock.seek(value, this.replayFloor(), this.replay.duration);
    this.replay.prepareSeek(this.replayClock.position);
    this.renderer?.circuit.offroad?.invalidateReplayRoost();
    this.renderer?.reset();
    this.audio.stop();
  }
  private async saveTeam(next: TeamState) {
    if (this.teamBusy) throw new Error('A team transaction is already saving.');
    this.teamBusy = true;
    try {
      await this.store.writeWithBackup('team:v1', next);
      this.team = next;
      this.renderer?.setLivery(next.livery);
      this.ui.playerName = driverProfile(next).name;
    } finally {
      this.teamBusy = false;
    }
  }
  private openMedia() {
    if (this.state === 'loading' || this.state === 'photo') return;
    this.suspendPlayback();
    this.mediaView?.dispose();
    this.mediaView = null;
    this.ui.modalContent('<div id="teamMediaMount"></div>');
    try {
      this.mediaView = new TeamMediaView(
        this.ui.get('modalContent').querySelector<HTMLElement>('#teamMediaMount')!,
        this.team,
        this.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches,
      );
    } catch (error) {
      this.ui.modalContent(
        `<section class="reference-event-config"><h2>Briefing unavailable</h2><p>${escapeHtml(error instanceof Error ? error.message : String(error))}</p><p>Your race and saved team have not changed.</p><button data-action="team">RETURN TO TEAM HQ</button></section>`,
      );
    }
  }
  private async saveChampionship(next: Championship) {
    await this.store.writeWithBackup(CHAMPIONSHIP_KEY, next);
    this.championship = next;
  }
  /** Qualifying for the next calendar round, with the championship field. */
  private startChampionshipRound() {
    const c = this.championship,
      round = c ? nextRound(c) : null;
    if (!c || !round) {
      this.ui.toast(t('No championship round remains. Start a new championship.'));
      return;
    }
    this.championshipRound = c.results.length;
    this.ui.championshipNote = `CHAMPIONSHIP · ROUND ${this.championshipRound + 1} OF ${c.rounds.length} · QUALIFYING SETS THE GRID`;
    void this.start({
      ...DEFAULT_OPTIONS,
      assist: this.ui.options.assist,
      compound: round.weather === 'rain' ? 'wet' : this.ui.options.compound,
      circuit: round.circuit,
      weather: round.weather,
      laps: round.laps,
      opponents: c.cars - 1,
      mode: 'qualifying',
      seed: 7919 * (this.championshipRound + 1),
    }).catch((e) => this.fail(e));
  }
  /** Race from the grid the qualifying session just classified. */
  private startWeekendRace() {
    if (this.state !== 'results' || this.options.mode !== 'qualifying' || !this.current) return;
    const grid = qualifyingGrid(this.current);
    if (this.championshipRound >= 0 && this.championship)
      this.ui.championshipNote = `CHAMPIONSHIP · ROUND ${this.championshipRound + 1} OF ${this.championship.rounds.length} · RACE FROM P${grid.indexOf(0) + 1}`;
    void this.start({ ...this.options, mode: 'race', grid }).catch((e) => this.fail(e));
  }
  /** Score a finished championship race from its actual classification. */
  private recordChampionshipRace(frame: Float32Array) {
    const c = this.championship;
    if (
      this.options.mode !== 'race' ||
      !c ||
      this.championshipRound < 0 ||
      this.championshipRound !== c.results.length ||
      nextRound(c)?.circuit !== this.options.circuit
    )
      return;
    const cars = Math.round(frame[H.CARS]);
    const grid = this.options.grid ?? Array.from({ length: cars }, (_, i) => i);
    let next: Championship;
    try {
      next = recordRound(c, raceResult(frame, grid, this.usedDemonstration, this.sessionId));
    } catch (error) {
      this.ui.toast(`Championship result not recorded: ${String(error)}`);
      return;
    }
    const before = standings(c).find((s) => s.id === 0)!.points;
    const table = standings(next);
    const mine = table.findIndex((s) => s.id === 0);
    this.ui.championshipNote = `CHAMPIONSHIP · ROUND ${next.results.length} OF ${next.rounds.length} · +${table[mine].points - before} PTS · P${mine + 1} IN STANDINGS${complete(next) ? ' · SEASON COMPLETE' : ''}`;
    this.championshipRound = -1;
    if (complete(next))
      emitGameEvent({
        type: 'championship.completed',
        position: mine + 1,
        rounds: next.rounds.length,
        entrants: table.length,
      });
    void this.saveChampionship(next).catch((error) =>
      this.ui.toast(`Championship not saved: ${String(error)}`),
    );
  }
  private openTeam(page: HubPage = this.teamPage) {
    if (this.state === 'loading' || this.state === 'photo') return;
    this.suspendPlayback();
    this.teamPage = page;
    this.ui.modalContent(teamHub(this.team, page));
  }
  private async teamAction(name: string) {
    const [, command, id, delta] = name.split(':');
    if (command === 'page') {
      if (['overview', 'engineering', 'personnel', 'finance'].includes(id))
        this.openTeam(id as HubPage);
      return;
    }
    if (this.teamBusy || !document.querySelector('.team-hub')) return;
    const root = document.querySelector<HTMLElement>('.team-hub')!;
    root.setAttribute('aria-busy', 'true');
    root
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach((button) => (button.disabled = true));
    const status = root.querySelector('#teamSaveStatus');
    if (status) status.textContent = 'SAVING TRANSACTION…';
    try {
      if (command === 'apply') {
        const setup = researchSetup(this.team, id as ResearchId, this.settings.setup);
        const settings = validateSettings({ ...this.settings, setup });
        await this.store.write('settings', settings);
        this.settings = settings;
        this.input.settings = settings;
        this.ui.toast('Study setup saved for the next session. Inspect it in Garage & Settings.');
      } else {
        let action: TeamAction;
        if (command === 'week') action = { type: 'week' };
        else if (command === 'staff')
          action = { type: 'staff', department: id as Department, delta: Number(delta) };
        else if (command === 'facility')
          action = { type: 'facility', department: id as Department };
        else if (command === 'driver') action = { type: 'driver', id: id as DriverId };
        else if (command === 'research') action = { type: 'research', id: id as ResearchId };
        else throw new Error('Unknown team action');
        await this.saveTeam(changeTeam(this.team, action));
      }
      if (root.isConnected) this.openTeam(this.teamPage);
    } catch (error) {
      if (root.isConnected) this.openTeam(this.teamPage);
      this.ui.toast(`Team unchanged: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  private async openPhoto() {
    if (!this.renderer || !this.current || this.state === 'loading' || this.state === 'photo')
      return;
    this.photoReturnHub = !!document.querySelector('.team-hub');
    if (this.renderer.showroomOnly) {
      // Photo mode exposes circuit viewpoints and reference inspections, so
      // it owns the same complete venue as a race before those controls open.
      const lighting = this.renderer.lighting;
      this.state = 'loading';
      this.ui.closeModal();
      this.ui.showMode('loading');
      if (!(await this.switchCircuit(this.track.circuit.id))) return;
      this.renderer.lighting = lighting;
      this.state = 'menu';
      const preview = this.selectedMachinePreview();
      this.menuMachineFrame = preview;
      this.current = this.previous = preview;
      this.liveFrames.observe(preview, performance.now());
      // The circuit load is complete. Retire its overlay and busy state
      // before Photo takes ownership; changing the mode alone leaves it up.
      this.ui.ready();
    }
    if (this.state === 'driving') this.pause();
    this.suspendPlayback();
    this.photoReturn = this.state;
    this.performanceCapture.interrupt('Photo studio opened');
    this.interruptReview('Photo studio opened');
    // Own a copy: queued worker snapshots and replay-page recycling cannot alter the held moment.
    const displayed = this.renderer.presented.value;
    this.frozenPhoto = new Float32Array(displayed[H.CARS] > 0 ? displayed : this.current);
    this.state = 'photo';
    this.ui.closeModal();
    this.ui.telemetryModal.close();
    this.input.setEnabled(false);
    this.audio.stop();
    this.post({ type: 'pause', value: true });
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.showMode('photo');
    const photoFrame = this.frozenPhoto;
    const roadBikeEntrants = Array.from({ length: photoFrame[H.CARS] }, (_, id) => {
      const definition = vehicleAt(Math.round(photoFrame[carBase(id) + RACE_BASE + R.VEHICLE]));
      return definition.dynamicsKind === 'bike' && !definition.bike?.offroad;
    });
    this.photoStudio.open(this.team.livery, photoFrame[H.CARS], roadBikeEntrants);
    this.photoStudio.reference(this.inspectedReference);
  }
  private closePhoto() {
    if (this.state !== 'photo') return;
    this.captureRequested = false;
    this.photoStudio.close();
    this.renderer?.setPhoto(null);
    this.renderer?.setLivery(this.team.livery);
    this.frozenPhoto = null;
    this.state = this.photoReturn;
    this.ui.showMode(this.state);
    if (this.state === 'paused') this.ui.pause();
    else if (this.state === 'results') this.showResults();
    else if (this.state === 'replay') {
      this.replayClock.playing = false;
      this.input.setEnabled(true);
      this.ui.setText('replayPlay', 'PLAY');
    }
    if (this.photoReturnHub) this.openTeam();
  }
  private pause() {
    if (this.state !== 'driving') return;
    this.rumble.stop(null);
    this.dirtGateRelease = null;
    this.referenceSession.interrupt('Session paused or focus lost.');
    this.performanceCapture.interrupt('Session paused or focus lost');
    this.interruptReview('Session paused or focus lost');
    this.state = 'paused';
    this.post({ type: 'pause', value: true });
    this.input.setEnabled(false);
    this.audio.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.showMode('paused');
    this.ui.gridPresentationAvailable =
      !!this.current && this.current[H.TICK] === 0 && racingSession(this.options.mode);
    this.ui.pause();
  }
  private openRaceBriefing() {
    if (this.state !== 'paused' || !this.current || this.current[H.TICK] !== 0) return;
    this.gridBriefingOpen = true;
    if (this.renderer?.circuit.offroad) this.renderedState = null;
    this.ui.modalContent(raceBriefing(this.options, this.current));
    const preference = this.ui.get('raceDayQuickStart') as HTMLInputElement;
    preference.checked = this.settings.quickStart;
    preference.addEventListener('change', () => {
      this.settings.quickStart = preference.checked;
      void this.store
        .write('settings', this.settings)
        .catch(() => this.ui.toast('Quick Start applies to this session; storage is unavailable.'));
    });
  }
  private beginGridPresentation(automatic = false) {
    if (
      this.state !== 'paused' ||
      !this.current ||
      this.current[H.TICK] !== 0 ||
      !racingSession(this.options.mode) ||
      !this.renderer
    )
      return;
    this.ui.closeModal();
    this.ui.telemetryModal.close();
    this.state = 'pregame';
    this.gridAutomatic = automatic;
    this.gridBriefingOpen = false;
    this.input.setEnabled(false);
    this.post({ type: 'pause', value: true });
    this.audio.stop();
    this.gridClock.reset();
    if (automatic) this.gridClock.play();
    this.renderer.gridPresentationTime = 0;
    this.renderer.gridPrepared = false;
    this.renderer.gridReducedMotion =
      this.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer.reset();
    this.gridPanel ??= new GridPresentationPanel(this.ui.element, {
      toggle: () => {
        if (this.state !== 'pregame') return;
        if (this.gridClock.complete) this.gridClock.reset();
        if (this.gridClock.playing) this.gridClock.pause();
        else this.gridClock.play();
        this.gridPanel?.update(this.gridClock);
      },
      seek: (time) => {
        if (this.state === 'pregame') {
          this.gridClock.seek(time);
          this.gridPanel?.update(this.gridClock);
        }
      },
      start: () => this.endGridPresentation(true),
      back: () => this.endGridPresentation(false),
    });
    this.ui.showMode('pregame');
    this.gridPanel.show(
      this.track.circuit.name,
      `${this.options.laps} LAPS / ${this.options.opponents + 1} CARS / ${this.options.weather.toUpperCase()} / ${this.options.compound.toUpperCase()}`,
      automatic,
    );
    this.gridPanel.update(this.gridClock);
  }
  private endGridPresentation(startRace: boolean) {
    if (this.state !== 'pregame' || !this.renderer) return;
    this.gridClock.pause();
    this.gridPanel?.hide();
    this.renderer.gridPresentationTime = null;
    // Prevent the legacy 1.8-second staff and blankets from reappearing after
    // they have already been carried away. No worker snapshot is edited.
    this.renderer.gridPrepared = startRace;
    if (startRace && this.current) this.renderer.gridPerformance.park(this.current);
    else this.renderer.gridPerformance.reset();
    this.renderer.reset();
    this.state = 'paused';
    this.ui.showMode('paused');
    if (startRace) this.resume();
    else if (this.gridAutomatic) this.openRaceBriefing();
    else this.ui.pause();
  }
  private resume() {
    if (this.disposed || this.pageSuspended || this.errorStopped || this.savingSettings ||
      this.state !== 'paused' || this.ui.telemetryModal.open) return;
    this.ui.closeModal();
    this.state = 'driving';
    this.gridBriefingOpen = false;
    this.ui.gridPresentationAvailable = false;
    this.ui.showMode('driving');
    // Retain the real paused grid snapshot before the worker is released.
    // A slow first rendered frame must not erase the start-light phase.
    this.observeSession();
    this.input.setEnabled(true);
    this.post({ type: 'input', input: controls() });
    this.reusedDirtGateFrames = 0;
    this.dirtGateRelease =
      this.renderer?.circuit.offroad &&
      this.current?.[H.TICK] === 0 &&
      racingSession(this.options.mode)
        ? 'draw'
        : null;
    if (!this.dirtGateRelease) this.post({ type: 'pause', value: false });
    (document.activeElement as HTMLElement)?.blur();
  }
  private finish(frame: Float32Array) {
    this.performanceCapture.interrupt('Session finished');
    this.interruptReview('Session finished');
    this.state = 'results';
    this.post({ type: 'pause', value: true });
    this.input.setEnabled(false);
    this.audio.stop();
    this.ui.showMode('results');
    this.recordChampionshipRace(frame);
    emitRaceFinished(this.options, frame, this.usedDemonstration);
    const meeting = this.meetings.record(frame, {
      mode: this.options.mode,
      grid: this.options.grid,
      demonstration: this.usedDemonstration,
      sessionId: this.sessionId,
      track: this.track,
    });
    // Career sessions are paid to the career wallet (itemised under the
    // classification); the team ledger pays every other racing session.
    const careerSession = this.career.finish(
      frame,
      this.options.grid,
      meeting.outcome ?? undefined,
    );
    this.ui.resultsNext = this.resultsNext();
    this.ui.results(frame);
    // A meeting session continues on the meeting screen (gate pick, next
    // moto, combined classification) instead of the plain results card.
    this.meetings.showResults();
    if (racingSession(this.options.mode) && !careerSession) {
      const next = rewardRace(this.team, {
        session: this.sessionId,
        position: Math.round(frame[carBase(0) + F.RANK]),
        cars: Math.round(frame[H.CARS]),
        classified: frame[carBase(0) + F.FINISH] > 0,
        demonstration: this.usedDemonstration,
        penalties: frame[carBase(0) + F.PENALTY],
      });
      if (next !== this.team)
        void this.saveTeam(next)
          .then(() => {
            const income = rewardIncome({
              position: Math.round(frame[carBase(0) + F.RANK]),
              cars: Math.round(frame[H.CARS]),
              penalties: frame[carBase(0) + F.PENALTY],
            });
            this.ui.toast(
              `Team HQ +${income.total.toLocaleString()}: ${income.lines
                .filter((line) => line.amount)
                .map((line) => `${line.label} ${line.amount.toLocaleString()}`)
                .join(' · ')}`,
            );
          })
          .catch((error) => this.ui.toast(`Race income not saved: ${String(error)}`));
    }
    const best = frame[carBase(0) + F.BEST_LAP];
    if (best > 0) {
      // Per-circuit key; Aurel keeps its original key so earlier bests remain.
      const circuit = circuitDefinition(this.options.circuit).short;
      const key = `best:${circuit}:${this.options.assist}:${this.options.compound}:${this.options.weather}`;
      void this.store
        .read(key)
        .then((old) => {
          if (typeof old !== 'number' || best < old) {
            if (!this.usedDemonstration) emitLapRecord(this.options, best, typeof old !== 'number');
            return this.store.write(key, best);
          }
        })
        .catch((e) => this.ui.toast(`Best lap could not be saved: ${String(e)}`));
    }
  }
  private enterReplay() {
    if (!this.replay || this.replay.duration < 1) {
      this.ui.toast(t('Drive for at least one second before opening replay.'));
      return;
    }
    if (this.state === 'replay') {
      this.exitReplay();
      return;
    }
    if (this.state === 'driving') this.pause();
    this.replayReturn = this.state;
    this.ui.closeModal();
    this.ui.telemetryModal.close();
    this.state = 'replay';
    this.appliedReplaySurfaceTime = -Infinity;
    this.replayClock.playing = true;
    this.seekReplay(0);
    // Set the real range before exposing the controls. The first GPU frame
    // may be deferred; the HTML default max=1 would clamp early seeks.
    const seek = this.ui.get('replaySeek') as HTMLInputElement;
    seek.max = String(this.replay.duration);
    seek.value = '0';
    this.ui.setText('replayPlay', 'PAUSE');
    this.ui.showMode('replay');
    this.input.setEnabled(true);
  }
  /** Earliest replay position: the flashback window while choosing a point. */
  private replayFloor() {
    return this.flashbackMode && this.replay
      ? Math.max(0, this.replay.duration - FLASHBACK.window)
      : 0;
  }
  /** D31: choose a point in the last 30 s to resume from (KeyX / gamepad action). */
  private openFlashback() {
    if (this.flashbackPending || this.state === 'replay') return;
    if (this.state !== 'driving' && this.state !== 'paused') return;
    if (!flashbackAllowed(this.options.mode, this.flashbacks)) {
      this.ui.toast(
        this.flashbacks >= FLASHBACK.perRace
          ? 'No flashbacks left this session.'
          : 'Flashback is available in races and free practice.',
      );
      return;
    }
    if (!this.replay || this.replay.duration < 1) return;
    this.enterReplay();
    if ((this.state as State) !== 'replay') return;
    this.flashbackMode = true;
    this.replayClock.playing = false;
    this.seekReplay(this.replay.duration);
    this.flashbackPanel.show(true, FLASHBACK.perRace - this.flashbacks);
  }
  /** RESUME FROM HERE: rewind the simulation to the shown replay frame. */
  private resumeFlashback() {
    if (!this.flashbackMode || this.flashbackPending || !this.replay || !this.replayA) return;
    const frame = this.replayA,
      tick = Math.round(frame[H.TICK]),
      time = frame[H.TIME];
    if (!this.replay.canTruncate(time)) {
      this.ui.toast(t('That moment is no longer held in memory. Choose a later point.'));
      return;
    }
    this.flashbackPending = true;
    this.flashbackResumeEpoch = this.pageEpoch;
    this.flashbackPanel.busy(true);
    this.post({ type: 'flashback', tick });
  }
  /** The worker stands at the flashback tick: cut the recordings and drive on. */
  private completeFlashback(time: number) {
    if (!this.flashbackPending) return;
    this.flashbackPending = false;
    this.flashbacks++;
    this.replay?.truncate(time);
    this.renderer?.circuit.gpSlipMarks?.truncate(time);
    this.telemetry?.truncate(time);
    this.flashbackMode = false;
    this.flashbackPanel.show(false);
    this.exitReplay();
    this.ui.toast(t('FLASHBACK · {n} LEFT', { n: FLASHBACK.perRace - this.flashbacks }));
    if (this.state === 'paused' && this.flashbackResumeEpoch === this.pageEpoch) this.resume();
  }
  private exitReplay() {
    if (this.state !== 'replay') return;
    if (this.flashbackMode && !this.flashbackPending) {
      this.flashbackMode = false;
      this.flashbackPanel.show(false);
    }
    this.replayClock.playing = false;
    this.audio.stop();
    this.state = this.replayReturn === 'results' ? 'results' : 'paused';
    if (this.liveSurface)
      this.renderer?.circuit.updateSurface(
        this.liveSurface.water,
        this.liveSurface.rubber,
        this.liveSurface.marbles,
        this.liveSurface.frozen,
      );
    this.renderer?.circuit.offroad?.returnToLive(this.replay);
    this.input.setEnabled(false);
    this.renderer?.reset();
    this.ui.showMode(this.state);
    if (this.state === 'results') this.showResults();
    else this.ui.pause();
  }
  private openAcademy(night?: boolean) {
    return this.prepareAcademy(night).catch((error) => this.fail(error));
  }
  private async prepareAcademy(night?: boolean) {
    if (!this.renderer || this.state === 'loading') return;
    this.suspendPlayback();
    if (this.renderer.showroomOnly) {
      // The Academy previews the actual guide and circuit lighting. The cheap
      // menu showroom deliberately forces studio daylight and has no venue,
      // so it cannot fulfil that preview even when its night flag is set.
      const lighting = this.renderer.lighting;
      this.state = 'loading';
      this.ui.closeModal();
      this.ui.showMode('loading');
      if (!(await this.switchCircuit(this.track.circuit.id))) return;
      this.renderer.lighting = lighting;
      this.state = 'menu';
      this.renderedState = null;
      // Keep the held simulation and selected-machine snapshot exactly as
      // they were. This operation upgrades presentation, never the session.
      this.ui.ready();
    }
    if (night !== undefined) {
      // A reference preview owns its fixed light, even for a player whose
      // standing choice is LIVE. Session entry reapplies that saved choice.
      this.liveSky.stop();
      this.renderer.night = night;
      this.renderer.reset();
    }
    this.ui.closeModal();
    this.ui.modalContent(
      drivingAcademy(
        this.programme.progress(),
        this.renderer?.guide.mode ?? 'off',
        this.renderer?.night ?? false,
        this.renderer?.lighting ?? 'day',
        this.liveSky.observer,
      ),
    );
  }
  private async inspectReference(id: number) {
    const entry = REFERENCES.find((item) => item.id === id);
    if (!entry) return;
    const route = referenceRoute(entry);
    if (!route) return;
    this.inspectedReference = id;
    if (route.night !== undefined && route.destination !== 'academy' && this.renderer) {
      this.liveSky.stop();
      this.renderer.night = route.night;
    }
    if (route.destination === 'media') this.openMedia();
    else if (route.destination === 'event') {
      this.suspendPlayback();
      this.ui.modalContent(
        referenceSessionPanel(id, this.state === 'paused' || this.state === 'replay'),
      );
    } else if (route.destination === 'gap') {
      this.suspendPlayback();
      this.ui.modalContent(
        `<section class="reference-event-config"><span class="eyebrow">REFERENCE ${id} / OPEN REQUIREMENT</span><h2>${escapeHtml(entry.title)}</h2><p>${escapeHtml(route.instruction)}</p><p>${escapeHtml(entry.gap)}</p><button data-action="references">RETURN TO ALL 100 FINDINGS</button></section>`,
      );
    } else if (route.destination === 'photo') {
      await this.openPhoto();
      if (this.state === 'photo') {
        this.photoStudio.compose(route.photo ?? {});
        this.photoStudio.status(
          `REFERENCE ${String(id).padStart(3, '0')} · ${entry.title}. ${route.instruction}`,
        );
      }
    } else if (route.destination === 'academy') await this.openAcademy(route.night);
    else if (route.destination === 'team') this.openTeam(route.hub);
    else {
      this.suspendPlayback();
      if (route.destination === 'settings') this.ui.settings(this.settings, this.setupContext());
      else this.ui.controls(this.settings.bindings);
    }
    this.ui.toast(`Reference ${String(id).padStart(3, '0')}: ${route.instruction}`);
  }
  /** `meeting:…` actions: a two-moto EVENTS card opens a meeting, the
   * meeting screen's own actions go to the meeting. */
  private meetingAction(name: string) {
    const [, command, arg] = name.split(':');
    if (command !== 'event') return this.meetings.action(name);
    const event = EVENTS[Number(arg)];
    if (!event || this.state !== 'menu') return;
    try {
      const race = eventSession(event, { ...DEFAULT_OPTIONS, setup: this.settings.setup });
      const meeting = meetingFromEvent(event, EVENTS);
      this.meetings.open(meeting.name, race, null, meeting.id, meeting.moto2Weather);
    } catch (error) {
      this.ui.toast(error instanceof Error ? error.message : String(error));
    }
  }
  /** Back on the results state after a modal, the replay, telemetry or the
   * photo studio closes: a meeting between its sessions owns that state
   * (its screen leads to the gate pick, the next moto and the combined
   * result), else the plain results card. */
  private showResults() {
    if (!this.current) return;
    if (!this.meetings.showResults()) this.ui.results(this.current);
  }
  /** The machine whose setup the garage shows: the session's own machine
   * while one runs, else (undefined) the menu's MACHINE choice. */
  private action(name: string) {
    if (this.disposed || this.pageSuspended || (this.pageMenuRecovery && name !== 'reload')) return;
    // The worker is terminated after a fatal graphics error. A native dialog
    // cancel or a queued resume must leave the recovery button accessible.
    if (this.errorStopped && name !== 'reload') return;
    if (name.startsWith('firstrun:')) {
      this.firstRunAction(name);
      return;
    }
    if (name.startsWith('language:')) {
      void this.changeLanguage(name.slice('language:'.length));
      return;
    }
    if (name.startsWith('demo:')) {
      void this.demoAction(name);
      return;
    }
    if (name === 'records' || name.startsWith('records:')) {
      void this.recordsAction(name);
      return;
    }
    if (this.festival?.action(name)) return;
    // Do not replace a renderer or resume simulation while it owns a graphics
    // transition. Closing the editor, muting, losing focus and reload remain
    // available; closing does not cancel an already submitted preference save.
    if (
      this.savingSettings &&
      !['modalClose', 'mute', 'blur', 'deviceLost', 'reload'].includes(name)
    ) {
      this.ui.toast(t('Applying preferences…'));
      return;
    }
    if (this.state === 'pregame') {
      if (name === 'pause' || name === 'blur' || name === 'deviceLost') {
        this.gridClock.pause();
        this.gridPanel?.update(this.gridClock);
      } else if (name === 'menu') {
        this.endGridPresentation(false);
        this.action('menu');
      }
      return;
    }
    if (name === 'raceDayPrepare') {
      this.beginGridPresentation(true);
      return;
    }
    if (name === 'raceDaySkip') {
      if (this.state === 'paused' && this.current?.[H.TICK] === 0 && this.renderer) {
        this.gridBriefingOpen = false;
        this.renderer.gridPrepared = true;
        this.renderer.gridPerformance.park(this.current);
        this.resume();
      }
      return;
    }
    if (name === 'gridPresentation') {
      this.beginGridPresentation();
      return;
    }
    // Modal-owned GPU scenes never outlive a navigation or native Escape.
    this.mediaView?.dispose();
    this.mediaView = null;
    // Names are application action identifiers, not typed widget contents.
    this.sessionReview.event(performance.now(), 'action', name);
    this.tabEvidence.observe('action', name);
    // The pause dialog covers the last dirt frame. Keep its identity so the
    // frame loop can hold it while that submission finishes on the GPU.
    const openingDirtPause = this.state === 'driving' && this.renderer?.circuit.offroad &&
      (name === 'pause' || name === 'blur' || name === 'deviceLost');
    const editingTeam = this.state === 'menu' && this.ui.modal.open &&
      (name.startsWith('team:') || name.startsWith('career:'));
    if (!openingDirtPause && !editingTeam)
      this.renderedState = null;
    if (this.state === 'photo') {
      if (name === 'pause') this.closePhoto();
      else if (name === 'deviceLost') this.ui.toast(this.input.deviceStatus);
      return;
    }
    if (name.startsWith('meeting:')) {
      this.meetingAction(name);
      return;
    }
    if (name.startsWith('event:') && this.state === 'menu') {
      const event = EVENTS[Number(name.slice(6))];
      if (!event) return;
      try {
        const options = eventSession(event, { ...DEFAULT_OPTIONS, setup: this.settings.setup });
        this.ui.closeModal();
        this.championshipRound = -1;
        this.ui.championshipNote = '';
        void this.start(options).catch((e) => this.fail(e));
      } catch (error) {
        this.ui.toast(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    if (name.startsWith('eventReview:')) {
      const [, command, rawId] = name.split(':');
      try {
        if (command === 'arm' && this.renderer) {
          const active = this.state === 'paused' || this.state === 'replay';
          const camera = this.referenceSession.arm(
            Number(rawId),
            active ? this.sessionId : null,
            this.state === 'replay',
          );
          this.renderer.changeCamera(camera);
          this.ui.closeModal();
          if (this.state === 'paused') this.resume();
          else if (this.state === 'replay') {
            this.replayClock.playing = true;
            this.input.setEnabled(true);
          } else
            this.ui.toast(
              'Reference watch armed for the next session. Choose its actual weather and opponents.',
            );
        } else if (command === 'image') this.referenceSession.exportImage();
        else if (command === 'export') this.referenceSession.exportReport();
        else if (command === 'close') this.referenceSession.clear();
      } catch (error) {
        this.ui.toast(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    if (name.startsWith('eventReference:')) {
      const id = Number(name.slice('eventReference:'.length));
      try {
        const panel = referenceSessionPanel(
          id,
          this.state === 'paused' || this.state === 'replay' || this.state === 'driving',
        );
        this.inspectedReference = id;
        this.suspendPlayback();
        this.ui.modalContent(panel);
      } catch (error) {
        this.ui.toast(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    if (name.startsWith('reference:')) {
      void this.inspectReference(Number(name.slice(10))).catch((error) => this.fail(error));
      return;
    }
    if (name.startsWith('guide:')) {
      const mode = name.slice(6);
      if (this.renderer && ['off', 'corners', 'full'].includes(mode)) {
        this.performanceCapture.interrupt('Driving guide changed');
        this.interruptReview('Driving guide changed');
        this.renderer.guide.mode = mode as GuideMode;
        this.openAcademy();
      }
      return;
    }
    if (name === 'lighting:live') {
      if (this.renderer) {
        this.performanceCapture.interrupt('Circuit lighting changed');
        this.interruptReview('Circuit lighting changed');
        this.chooseLight('live');
        // The device position may need the player's permission; until it
        // answers, the stored fix or the time zone stands in.
        this.renderer.lighting = this.liveSky.start(storedObserver());
        this.renderer.reset();
        this.openAcademy();
        void requestObserver().then((observer) => {
          if (!this.renderer || !this.liveSky.active || observer.source === 'timezone') return;
          this.renderer.lighting = this.liveSky.start(observer);
          if (this.state === 'menu') this.menuPreviewReceipt.request('academy');
          this.renderedState = null;
          // Refresh the academy's location line if it is still on screen.
          if (document.querySelector('.driving-academy [data-action="lighting:live"]'))
            this.openAcademy();
        });
      }
      return;
    }
    if (name === 'lighting:day' || name === 'lighting:sunset' || name === 'lighting:night') {
      if (this.renderer) {
        this.chooseLight(
          name === 'lighting:sunset' ? 'sunset' : name === 'lighting:night' ? 'night' : 'day',
        );
        this.liveSky.stop();
        this.performanceCapture.interrupt('Circuit lighting changed');
        this.interruptReview('Circuit lighting changed');
        this.renderer.lighting =
          name === 'lighting:sunset' ? 'sunset' : name === 'lighting:night' ? 'night' : 'day';
        this.renderer.reset();
        this.openAcademy();
      }
      return;
    }
    if (name.startsWith('team:')) {
      void this.teamAction(name);
      return;
    }
    if (name === 'career' || name.startsWith('career:')) {
      this.career.action(name);
      return;
    }
    // Native modal cancellation owns Escape. Background replay/drive actions
    // cannot also handle that same key and resume or dismiss the parent state.
    if (
      this.ui.telemetryModal.open &&
      ['pause', 'resume', 'replay', 'replayExit', 'replayPlay', 'camera'].includes(name)
    )
      return;
    switch (name) {
      case 'resultsShare':
        void this.shareResult();
        break;
      case 'academy':
        this.openAcademy();
        break;
      case 'academy:start':
        this.suspendPlayback();
        this.ui.modalContent(academyConfirmation());
        break;
      case 'academy:confirm':
        if (this.renderer) this.renderer.guide.mode = 'full';
        void this.start(
          {
            ...this.options,
            mode: 'practice',
            opponents: 0,
            weather: 'clear',
            compound: 'medium',
            laps: 5,
          },
          true,
        ).catch((error) => this.fail(error));
        break;
      case 'academy:stop':
        this.programme.stop();
        this.openAcademy();
        break;
      case 'teamMedia':
        this.openMedia();
        break;
      case 'team':
        this.openTeam();
        break;
      case 'events':
        if (this.state !== 'menu') break;
        this.ui.modalContent(eventHub(EVENTS));
        break;
      case 'championship':
        if (this.state === 'loading') break;
        this.suspendPlayback();
        this.ui.championship(this.championship);
        break;
      case 'championship:new':
        void this.saveChampionship(newChampionship(8))
          .then(() => this.ui.championship(this.championship))
          .catch((error) => this.ui.toast(`Championship not saved: ${String(error)}`));
        break;
      case 'championship:start':
        this.startChampionshipRound();
        break;
      case 'weekendRace':
        this.startWeekendRace();
        break;
      case 'references':
        this.suspendPlayback();
        this.ui.closeModal();
        this.ui.modalContent(
          referenceReview({ source: __APEX_SOURCE_FINGERPRINT__, store: this.referenceEvidence }),
        );
        bindReferenceReview(this.ui.get('modalContent'), {
          source: __APEX_SOURCE_FINGERPRINT__,
          store: this.referenceEvidence,
        });
        break;
      case 'workshop':
        void this.openPhoto()
          .then(() => {
            if (!this.photoStudio.element.hidden)
              this.photoStudio.compose({
                backdrop: 'headquarters',
                azimuth: 28,
                elevation: 17,
                distance: 17,
                focalLength: 30,
              });
          })
          .catch((error) => this.fail(error));
        break;
      case 'photo':
        void this.openPhoto().catch((error) => this.fail(error));
        break;
      case 'pause':
        if (this.state === 'driving') this.pause();
        else if (this.state === 'paused') this.resume();
        else if (this.state === 'replay') this.exitReplay();
        break;
      case 'deviceLost':
        this.suspendPlayback();
        this.ui.toast(this.input.deviceStatus);
        break;
      case 'blur':
        this.suspendPlayback();
        break;
      case 'resume':
        this.resume();
        break;
      case 'menu':
        this.meetings.end();
        this.gridBriefingOpen = false;
        this.gridAutomatic = false;
        this.renderer?.gridPerformance.reset();
        this.referenceSession.interrupt('Returned to the paddock.');
        this.performanceCapture.interrupt('Returned to paddock');
        this.interruptReview('Returned to paddock');
        this.ui.closeModal();
        this.ui.telemetryModal.close();
        this.state = 'menu';
        // A circuit change replaces the Track. Rebuild the selected showroom
        // pose against this venue instead of retaining coordinates from the last one.
        this.menuMachineFrame = this.selectedMachinePreview();
        this.menuPreviewReceipt.request('return');
        this.programme.stop();
        this.post({ type: 'pause', value: true });
        this.input.setEnabled(false);
        this.audio.stop();
        this.ui.showMode('menu');
        this.renderer?.reset();
        this.renderer?.setLivery(this.team.livery);
        this.previewSelectedMachine((this.ui.get('vehicle') as HTMLSelectElement).value);
        break;
      case 'restart':
        // A meeting's running session reruns as that session of the meeting;
        // a session the meeting already recorded returns to its screen.
        if (this.meetings.restart() === 'meeting') break;
        void this.start(this.options, false, false, this.career.restartContext())
          .catch((e) => this.fail(e))
          .finally(() => this.meetings.sessionStarted());
        break;
      case 'settings':
        if (this.state === 'driving') this.pause();
        this.ui.settings(this.settings, this.setupContext());
        break;
      case 'controls':
        this.ui.controls(this.settings.bindings);
        break;
      case 'credits':
        this.ui.credits();
        break;
      // Escape on the pause menu itself resumes; a sub-dialog returns to it
      // (src/core/dialog-close.ts).
      case 'modalClose': {
        const closing = dialogCloseOutcome({
          state: this.state,
          pauseMenuOpen: this.ui.pauseMenuOpen,
          briefingOpen: this.gridBriefingOpen,
        });
        this.gridBriefingOpen = false;
        this.ui.closeModal();
        if (closing === 'results') this.showResults();
        else if (closing === 'resume') this.resume();
        else if (closing === 'pause-menu') this.ui.pause();
        break;
      }
      case 'camera':
        this.referenceSession.interrupt('Camera changed.');
        this.performanceCapture.interrupt('Camera changed');
        this.interruptReview('Camera changed');
        this.renderer?.changeCamera();
        if (this.state === 'paused' && this.renderer?.circuit.offroad) this.renderedState = null;
        break;
      case 'pit':
        if (this.state === 'driving') {
          this.post({ type: 'pit', compound: selectedPitCompound(this.ui.hud) });
          this.ui.toast(
            'Pit request toggled. Pit assist drives to the box, services the car, then returns control after the exit.',
          );
        }
        break;
      case 'ers':
        this.performanceCapture.interrupt('Deployment mode changed');
        this.ers = ((this.ers + 1) % 3) as 0 | 1 | 2;
        break;
      case 'drs':
        if (this.state === 'driving') this.drsPress = true;
        break;
      case 'overtake':
        if (this.state === 'driving') {
          this.performanceCapture.interrupt('Deployment mode changed');
          this.overtakePress = true;
        }
        break;
      case 'mute':
        this.performanceCapture.interrupt('Audio workload changed');
        this.interruptReview('Audio workload changed');
        this.audio.muted = !this.audio.muted;
        this.ui.toast(this.audio.muted ? t('Audio muted.') : t('Audio enabled.'));
        break;
      case 'debug':
        this.performanceCapture.interrupt('Debug workload changed');
        this.interruptReview('Debug workload changed');
        if (this.renderer) {
          this.renderer.debug = !this.renderer.debug;
          this.renderer.engineering = null;
          this.post({ type: 'engineering', enabled: this.renderer.debug });
        }
        break;
      case 'autopilot':
        this.performanceCapture.interrupt('Driver changed');
        this.interruptReview('Driver changed');
        if (this.state === 'driving' || this.state === 'paused') {
          this.auto = !this.auto;
          this.ui.setPracticeDriver(this.auto);
          this.usedDemonstration ||= this.auto;
          this.post({ type: 'autopilot', value: this.auto });
          this.ui.toast(
            this.auto ? 'AI demonstration enabled. Press G to take control.' : 'You have control.',
          );
        }
        break;
      case 'replay':
        this.enterReplay();
        break;
      case 'replayExit':
        if (this.flashbackPending) break;
        this.exitReplay();
        break;
      case 'flashback':
        this.openFlashback();
        break;
      case 'flashbackResume':
        this.resumeFlashback();
        break;
      case 'replayPlay': {
        if (this.state !== 'replay' || !this.replay) break;
        const restarting =
          !this.replayClock.playing && this.replayClock.position >= this.replay.duration;
        const playing = this.replayClock.toggle(this.replayFloor(), this.replay.duration);
        // Pausing a pending end seek must keep that point. A real restart also
        // prepares its pages and resets the renderer and audio at the retained floor.
        if (playing && restarting) this.seekReplay(this.replayClock.position);
        if (!playing) this.audio.stop();
        break;
      }
      case 'telemetry':
        if (this.ui.telemetryModal.open) break;
        if (!this.telemetry) {
          this.ui.toast(t('Start a session to record telemetry.'));
          return;
        }
        this.suspendPlayback();
        this.telemetryReturn = this.state;
        this.ui.closeModal();
        this.input.setEnabled(false);
        this.audio.stop();
        this.ui.telemetryModal.showModal();
        this.telemetry.draw(
          this.ui.graph,
          this.comparison,
          this.ui.telemetryView,
          this.track.length,
        );
        break;
      case 'telemetryClose':
        if (!this.ui.telemetryModal.open) break;
        this.ui.telemetryModal.close();
        if (this.telemetryReturn === 'results') this.showResults();
        else if (this.telemetryReturn === 'replay') {
          this.input.setEnabled(true);
          (document.activeElement as HTMLElement)?.blur();
        } else this.ui.pause();
        break;
      case 'compare':
        this.comparison = !this.comparison;
        this.telemetry?.draw(
          this.ui.graph,
          this.comparison,
          this.ui.telemetryView,
          this.track.length,
        );
        break;
      case 'csv':
        void this.exportTelemetry();
        break;
      case 'sessionReview':
        if (this.state === 'driving') this.pause();
        this.ui.sessionReview(
          `${this.sessionReview.state.toUpperCase()} · ${this.sessionReview.count} worker snapshots · ${this.sessionReview.reason}`,
          this.sessionReview.active,
          this.state === 'menu',
          !!this.sessionReview.report(),
        );
        this.tabEvidence.mount(this.ui.get('modalContent'));
        break;
      case 'sessionReviewStart':
        try {
          this.sessionReview.start(
            {
              source: __APEX_SOURCE_FINGERPRINT__,
              machine: (this.ui.get('sessionReviewMachine') as HTMLInputElement).value.trim(),
              reviewer: (this.ui.get('sessionReviewer') as HTMLInputElement).value.trim(),
              startedAt: new Date().toISOString(),
            },
            performance.now(),
            this.state,
          );
          this.ui.closeModal();
          this.ui.toast(
            'Session evidence armed. Choose a race and drive. This does not record startup or certify Section 146.',
          );
        } catch (error) {
          this.ui.toast(error instanceof Error ? error.message : String(error));
        }
        break;
      case 'sessionReviewStop':
        this.sessionReview.stop('Reviewer stopped observations');
        this.action('sessionReview');
        break;
      case 'sessionReviewExport': {
        const report = this.sessionReview.report();
        if (report)
          downloadBlob(
            new Blob([JSON.stringify(report) + '\n'], { type: 'application/json' }),
            `motobound-session146-${report.identity.source.slice(0, 12)}.json`,
          );
        break;
      }
      case 'visualReview':
        if (this.state === 'driving') this.pause();
        if (this.state !== 'paused') break;
        this.ui.presentationReview(
          `${this.presentationReview.state.toUpperCase()} · ${this.presentationReview.count} frames · ${Math.round(this.presentationReview.progressM)} m${this.presentationReview.reason ? ` · ${this.presentationReview.reason}` : ''} · VIDEO ${this.reviewVideo.state}${this.reviewVideo.reason ? ` · ${this.reviewVideo.reason}` : ''}`,
          this.profileMachine,
          !this.presentationReview.active && this.presentationReview.count > 0,
          !!this.reviewVideo.blob,
        );
        break;
      case 'reviewStart':
        this.startPresentationReview();
        break;
      case 'reviewExport': {
        const report = this.presentationReview.report();
        if (report)
          downloadBlob(
            new Blob(
              [
                JSON.stringify({
                  ...report,
                  budget: reviewBudget(report),
                  video: this.reviewVideo.diagnostics(),
                  hardware: this.reviewMachineEvidence,
                  inputObservations: this.reviewInputs.report(),
                }) + '\n',
              ],
              { type: 'application/json' },
            ),
            `motobound-review-${report.context.workload}-${report.context.camera}-${report.context.source.slice(0, 12)}.json`,
          );
        break;
      }
      case 'reviewVideoExport':
        if (this.reviewVideo.blob)
          downloadBlob(
            this.reviewVideo.blob,
            `motobound-review-${__APEX_SOURCE_FINGERPRINT__.slice(0, 12)}.webm`,
          );
        break;
      case 'performance':
        if (this.state === 'driving') this.pause();
        if (this.state !== 'paused') break;
        this.ui.performance(
          `${this.performanceCapture.state.toUpperCase()} · ${this.performanceCapture.count} measured frames${this.performanceCapture.reason ? ` · ${this.performanceCapture.reason}` : ''}`,
          this.profileMachine,
          this.profileWorkload,
          !!this.performanceCapture.report(),
        );
        break;
      case 'profileStart':
        this.startPerformanceCapture();
        break;
      case 'profileExport': {
        const report = this.performanceCapture.report();
        if (report)
          downloadBlob(
            new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' }),
            'motobound-performance.json',
          );
        break;
      }
      case 'reload':
        location.reload();
        break;
    }
  }
  private readonly reviewKeyboard = (event: KeyboardEvent) => {
    if (this.presentationReview.active && this.state === 'driving' && !this.ui.modal.open)
      this.reviewInputs.keyboard(event.isTrusted);
  };
  private interruptReview(reason: string) {
    this.presentationReview.interrupt(reason);
    this.reviewVideo.stop();
  }
  private startPresentationReview() {
    if (this.state !== 'paused' || !this.renderer) return;
    try {
      if (this.reviewVideo.state === 'stopping')
        throw new Error('Video is finalizing; refresh its status before starting another review');
      const machine = (this.ui.get('reviewMachine') as HTMLInputElement).value.trim();
      const workload = (this.ui.get('reviewWorkload') as HTMLSelectElement).value as ReviewWorkload;
      const mode = (this.ui.get('reviewMode') as HTMLSelectElement).value as
        | 'full-lap'
        | 'timed-scene';
      const videoRequested = (this.ui.get('reviewVideo') as HTMLInputElement).checked;
      const audioRequested = (this.ui.get('reviewAudio') as HTMLInputElement).checked;
      if (audioRequested && !videoRequested) throw new Error('Enable video to include game audio');
      const stats = this.renderer.stats(),
        frame = this.renderer.presented.value;
      if (!matchesReviewWeather(workload, frame[H.RAIN], frame[H.CLOUD], this.renderer.lighting))
        throw new Error('The workload label does not match the current weather/night state');
      const followedCar = this.renderer.reviewCar(),
        b = carBase(followedCar);
      this.renderer.readReviewMetrics(this.reviewMetrics);
      this.reviewInputs.clear();
      this.reviewMachineEvidence = this.renderer.reviewHardware();
      this.presentationReview.start(
        {
          source: __APEX_SOURCE_FINGERPRINT__,
          machine,
          browser: navigator.userAgent,
          workload,
          mode,
          videoRequested,
          racingEvidence: 1,
          camera: this.renderer.mode,
          trackLength: this.track.length,
          startS: frame[b + F.S],
          startLaps: frame[b + F.LAPS],
          startTime: frame[H.TIME],
          followedCar,
          configuration: JSON.stringify({
            session: this.options,
            auto: this.auto,
            ers: this.ers,
            graphics: stats.graphics,
            width: stats.renderWidth,
            height: stats.renderHeight,
            pixelRatio: devicePixelRatio,
            night: this.renderer.night,
            lighting: this.renderer.lighting,
            shake: this.settings.shake,
            debug: this.renderer.debug,
            guide: stats.guide,
            sound: { volume: this.settings.volume, muted: this.audio.muted },
            gpuTiming: stats.gpuTimerSupported,
            videoRequested,
            audioRequested,
          }),
        },
        performance.now(),
        this.reviewMetrics.gpuSequence,
      );
      this.performanceCapture.interrupt('Presentation review started; separate benchmark required');
      this.reviewVideo.dispose();
      if (videoRequested)
        this.reviewVideo.start(
          this.renderer.canvas,
          audioRequested ? this.audio.captureOutput() : undefined,
        );
      this.profileMachine = machine;
      this.resume();
      this.ui.toast(
        this.reviewVideo.reason ??
          'Review recording: complete the traversal and selected racing event; timed scenes run for at least 30 seconds.',
      );
    } catch (error) {
      this.interruptReview('Review setup failed');
      this.ui.toast(error instanceof Error ? error.message : String(error));
    }
  }
  private startPerformanceCapture() {
    if (this.state !== 'paused' || !this.renderer) return;
    const machine =
      (document.getElementById('profileMachine') as HTMLInputElement | null)?.value.trim() ?? '';
    const workload =
      (document.getElementById('profileWorkload') as HTMLInputElement | null)?.value.trim() ?? '';
    const stats = this.renderer.stats();
    try {
      this.interruptReview('Independent performance benchmark started');
      this.performanceCapture.start(
        {
          machine,
          workload,
          source: __APEX_SOURCE_FINGERPRINT__,
          browser: navigator.userAgent,
          configuration: JSON.stringify({
            session: this.options,
            camera: stats.camera,
            auto: this.auto,
            ers: this.ers,
            graphics: stats.graphics,
            width: stats.renderWidth,
            height: stats.renderHeight,
            pixelRatio: devicePixelRatio,
            debug: this.renderer.debug,
            sound: { volume: this.settings.volume, muted: this.audio.muted },
            shake: this.settings.shake,
            uiScale: this.settings.uiScale,
            gpuTiming: stats.gpuTimerSupported,
          }),
        },
        performance.now(),
      );
      this.profileMachine = machine;
      this.profileWorkload = workload;
      this.resume();
      this.ui.toast('Performance warm-up: 5 seconds, followed by 30 seconds of measured driving.');
    } catch (error) {
      this.ui.toast(error instanceof Error ? error.message : String(error));
    }
  }
  private async exportTelemetry() {
    const telemetry = this.telemetry,
      generation = this.generation;
    const current = () =>
      !this.disposed &&
      !this.errorStopped &&
      !this.festivalStarting &&
      !this.festival &&
      generation === this.generation &&
      telemetry === this.telemetry;
    if (!telemetry || this.exporting || !current()) return;
    this.exporting = true;
    const button = document.querySelector<HTMLButtonElement>('[data-action="csv"]');
    if (button) {
      button.disabled = true;
      button.textContent = 'EXPORTING…';
    }
    try {
      const blob = await this.exporter.export(telemetry.snapshot(), telemetry.count);
      if (current()) downloadBlob(blob, 'motobound-telemetry.csv');
    } catch (error) {
      if (current()) this.ui.toast(`Export failed: ${String(error)}`);
    } finally {
      this.exporting = false;
      if (button) {
        button.disabled = false;
        button.textContent = 'EXPORT CSV';
      }
    }
  }
  /** What GARAGE & SETTINGS edits: the player's entry of the session on track
   * (the Formula car when the session lists no vehicles) and the career
   * garage preset it races, or (null) the MACHINE menu choice. */
  private setupContext() {
    const inSession =
      this.state === 'driving' ||
      this.state === 'paused' ||
      this.state === 'results' ||
      this.state === 'replay' ||
      this.state === 'pregame';
    return setupContext(inSession, this.options.vehicles, this.career.sessionSetup());
  }
  private async applySettings(settings: Settings) {
    if (
      this.savingSettings ||
      this.disposed ||
      this.pageSuspended ||
      this.pageMenuRecovery ||
      this.errorStopped ||
      this.circuitStartup ||
      this.state === 'loading' ||
      this.festival ||
      this.festivalStarting
    )
      return;
    const form = document.querySelector<HTMLFormElement>('#settingsForm');
    const submit = form?.querySelector<HTMLButtonElement>('[type="submit"]');
    const renderer = this.renderer;
    const generation = this.generation;
    const pageEpoch = this.pageEpoch;
    const cancelled = () =>
      this.disposed ||
      this.pageSuspended ||
      this.errorStopped ||
      pageEpoch !== this.pageEpoch ||
      this.generation !== generation ||
      this.renderer !== renderer;
    const graphicsChanged = graphicsSettingsChanged(this.settings, settings);
    this.savingSettings = true;
    form?.setAttribute('aria-busy', 'true');
    if (submit) {
      submit.disabled = true;
      submit.textContent = t('SAVING…');
    }
    this.performanceCapture.interrupt('Settings changed');
    this.interruptReview('Settings changed');
    try {
      const outcome = await runSettingsChange({
        cancelled,
        phase: (phase) => {
          this.settingsPhase = phase;
        },
        prepare: async () =>
          !renderer ||
          !graphicsChanged ||
          renderer.prepareQuality(
            settings.quality, settings.graphics, cancelled, yieldBrowserTask,
            this.state === 'paused' || this.state === 'replay' ? this.state : undefined,
          ),
        apply: () => {
          this.settings = settings;
          this.input.settings = settings;
          this.ui.applyBindings(settings.bindings);
          if (this.state === 'menu') this.menuPreviewReceipt.request('settings');
          this.renderedState = null;
          if (renderer) {
            this.applyMotion(renderer, settings);
            renderer.colorblind = settings.colorblind;
          }
          this.applyAudio(settings);
          this.audio.configureDriving(this.track, settings.drivingAudio);
          document.documentElement.style.setProperty('--ui-scale', String(settings.uiScale));
          applyHudScale(document.documentElement, settings.hudScale);
          document.documentElement.dataset.colorblind = String(settings.colorblind);
          document.documentElement.dataset.highContrast = String(settings.highContrast);
          this.applyCommunication(settings);
        },
        save: () => this.store.write('settings', settings),
      });
      if (!outcome || cancelled()) return;
      // The transaction, not a successful put request, is the durable completion
      // signal. Never close a replacement editor or another application's view.
      if (form?.isConnected && document.querySelector('#settingsForm') === form)
        this.action('modalClose');
      this.ui.toast(
        outcome.saved
          ? t('Preferences saved. Vehicle setup applies to the next session.')
          : t('Applied for this session, but saving failed: {error}', { error: outcome.error }),
      );
      // A new language rebuilds every screen: it takes effect with a restart, at once when
      // nothing would be lost (the paddock), otherwise at the next start.
      if (outcome.saved && resolveLocale(settings.language, navigator.languages) !== currentLocale()) {
        if (this.state === 'menu') window.setTimeout(() => {
          if (!cancelled()) location.reload();
        }, 700);
        else this.ui.toast(t('The language changes the next time the game starts.'));
      }
    } catch (error) {
      // A partially applied graphics failure cannot safely be labeled "saved".
      // Use the existing recoverable fatal panel instead of resuming bad GPU state.
      if (!cancelled()) this.fail(error);
    } finally {
      this.savingSettings = false;
      // A machine selection made while graphics preparation held the old
      // showroom can now publish its deferred display-only pose.
      if (!cancelled()) this.previewSelectedMachine(this.showroomMachine);
      form?.removeAttribute('aria-busy');
      if (submit) {
        submit.disabled = false;
        submit.textContent = t('APPLY & SAVE');
      }
      if (this.settingsResizePending) {
        this.settingsResizePending = false;
        if (!cancelled()) {
          try {
            renderer?.resize();
          } catch (error) {
            this.fail(error);
          }
        }
      }
    }
  }
  private async importSetup(file: File) {
    try {
      if (file.size > 100000) throw new Error('Setup file is too large.');
      const value = JSON.parse(await file.text()) as { version: unknown; setup: unknown };
      if (value.version !== 1) throw new Error('Unsupported setup version.');
      this.settings.setup = validateSetup(value.setup);
      this.ui.settings(this.settings, this.setupContext());
      this.ui.toast(t('Setup imported. Apply & Save to retain it.'));
    } catch (e) {
      this.ui.toast(`Import rejected: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  private fail(error: unknown) {
    if (this.errorStopped || this.disposed) return;
    this.errorStopped = true;
    const startup = this.circuitStartup;
    this.circuitStartup = null;
    const worker = this.worker;
    this.worker = null;
    const initTimeout = this.initTimeout;
    this.initTimeout = 0;
    // Revoke owners before callbacks can reenter. Cleanup failures must neither
    // strand unrelated resources nor replace the error that stopped the host.
    const release = (cleanup: () => void) => {
      try {
        cleanup();
      } catch {
        // The originating error is reported after all releases are attempted.
      }
    };
    release(() => startup?.close(error instanceof Error ? error : new Error(String(error))));
    release(() => {
      for (const resolve of this.pageWaiters) resolve();
      this.pageWaiters.clear();
    });
    release(() => clearTimeout(initTimeout));
    release(() => this.exporter.cancel());
    release(() => this.referenceSession?.interrupt('Application error.'));
    release(() => this.sessionReview.stop('Application error', true));
    release(() =>
      this.tabEvidence.observe(
        'application-error',
        error instanceof Error ? error.message : String(error),
      ),
    );
    release(() => this.performanceCapture.interrupt('Application error'));
    release(() => this.interruptReview('Application error'));
    release(() => this.festivalOwner.cancel());
    release(() => this.endDemoClock());
    release(() => worker?.terminate());
    release(() => this.input.setEnabled(false));
    release(() => this.rumble.stop(null));
    release(() => this.audio.stop());
    release(() => console.error(error));
    release(() => this.ui.error(error instanceof Error ? error.message : String(error)));
  }
  diagnostics(visual = false) {
    const menuPreview = this.state === 'menu' ? this.menuPreviewReceipt.report() : null;
    return {
      buildIdentity: { commit: __APEX_SOURCE_COMMIT__, fingerprint: __APEX_SOURCE_FINGERPRINT__ },
      state: this.state,
      pageLifecycle: { suspended: this.pageSuspended, epoch: this.pageEpoch },
      festival: {
        starting: this.festivalStarting,
        active: !!this.festival,
        renderer: this.festival?.diagnostics() ?? null,
      },
      gridPresentation: {
        time: this.gridClock.time,
        playing: this.gridClock.playing,
        complete: this.gridClock.complete,
        automatic: this.gridAutomatic,
        briefing: this.gridBriefingOpen,
        dirtGateRelease: this.dirtGateRelease,
        reusedDirtGateFrames: this.reusedDirtGateFrames,
      },
      workerPause: this.workerPause.status(),
      team: structuredClone(this.team),
      photoTime: this.frozenPhoto?.[H.TIME] ?? null,
      teamBusy: this.teamBusy,
      settingsTransition: { busy: this.savingSettings, phase: this.settingsPhase },
      usedDemonstration: this.usedDemonstration,
      flashback: {
        used: this.flashbacks,
        choosing: this.flashbackMode,
        pending: this.flashbackPending,
      },
      practiceProgramme: this.programme.progress(),
      menuShowroom: this.state === 'menu' ? (this.renderer?.showroomPlacement ?? null) : null,
      showroomWindow: this.showroomWindow,
      inspectedReference: this.inspectedReference,
      audio: this.audio.diagnostics(),
      engineering: this.renderer?.engineering ?? null,
      presentation: this.renderer
        ? {
            renderedState: this.renderedState,
            time: this.renderer.presented.value[H.TIME] ?? 0,
            // The player's car in the frame being DRAWN (a replay draws a recorded frame, not
            // `frame` below): the store screenshot director picks a lean or a jump from it.
            car: presentedCar(this.renderer.presented.value),
            frames: this.presentationFrames,
            menuCovered: this.menuCovered,
            engineeringVisible: this.renderer.engineeringView.group.visible,
            elapsed: this.renderer.effectPlayback.elapsed,
            resets: this.renderer.effectPlayback.resets,
            boundedCatchups: this.renderer.effectPlayback.boundedCatchups,
            omittedSeconds: this.renderer.effectPlayback.omittedSeconds,
            listener: { ...this.renderer.audioView.value },
            particles: this.renderer.effects.diagnostics(),
          }
        : null,
      sessionReview: {
        state: this.sessionReview.state,
        snapshots: this.sessionReview.count,
        reason: this.sessionReview.reason,
      },
      tabEvidence: this.tabEvidence.report(),
      referenceEvent: this.referenceSession.watch.report(),
      presentationReview: {
        racing: this.presentationReview.racing,
        state: this.presentationReview.state,
        frames: this.presentationReview.count,
        progressM: this.presentationReview.progressM,
        reason: this.presentationReview.reason,
        video: this.reviewVideo.diagnostics(),
      },
      performanceCapture: {
        state: this.performanceCapture.state,
        frames: this.performanceCapture.count,
        elapsedMs: this.performanceCapture.elapsedMs,
        reason: this.performanceCapture.reason,
      },
      auto: this.auto,
      menuPreview: menuPreview?.completed
        ? {
            machine: menuPreview.completed.machine,
            time: menuPreview.completed.time,
            cars: menuPreview.completed.cars,
            current: menuPreview.current,
            requestedRevision: menuPreview.requested.revision,
            completedRevision: menuPreview.completed.revision,
          }
        : null,
      menuPreviewPresentation: menuPreview,
      timeTrial: {
        ghostLap: this.records.player?.lap.lapTime ?? 0,
        ghostVisible: this.renderer?.ghostVisible() ?? false,
        delta: this.ui.timeTrial?.delta ?? null,
      },
      options: this.options,
      frame: this.current ? Array.from(this.current) : null,
      renderer: this.renderer?.stats(),
      visual: visual ? this.renderer?.visualDiagnostics() : null,
      replaySeconds: this.replay?.duration ?? 0,
      replayStart: this.replay?.start ?? 0,
      replaySamples: this.replay?.count ?? 0,
      replayResidentBytes: this.replay?.bytes ?? 0,
      replayError: this.replay?.error ?? null,
      replayPosition: this.replayClock.position,
      replayPlaying: this.replayClock.playing,
      replaySeekPending: this.replayClock.seekPending,
      replayStall: { ...this.replayStall },
      replayPages: this.replay?.diagnostics() ?? null,
      replaySurfaceTime: this.replay?.surfaceState.time ?? -1,
      telemetryOpen: this.ui.telemetryModal.open,
      recordingWarnings: [...this.recordingWarnings],
      telemetrySamples: this.telemetry?.count ?? 0,
      inputPolls: this.inputPump.ticks,
    };
  }
  dispose() {
    if (this.disposed) return;
    // Revoke host ownership before child callbacks can reenter or complete a
    // pending start. One failed owner must not strand unrelated live resources.
    this.disposed = true;
    this.generation++;
    const startup = this.circuitStartup;
    this.circuitStartup = null;
    startup?.close();
    const failures: unknown[] = [];
    const release = (cleanup: () => void) => {
      try {
        cleanup();
      } catch (error) {
        failures.push(error);
      }
    };
    release(() => window.removeEventListener('keydown', this.reviewKeyboard));
    release(() => window.removeEventListener('blur', this.suspendOnBlur));
    release(() => window.removeEventListener('pagehide', this.pageHide));
    release(() => window.removeEventListener('pageshow', this.pageShow));
    release(() => {
      for (const resolve of this.pageWaiters) resolve();
      this.pageWaiters.clear();
    });
    release(() => this.sessionReview.stop('Application disposed', true));
    release(() => this.tabEvidence.dispose());
    release(() => this.performanceCapture.interrupt('Application disposed'));
    release(() => this.interruptReview('Application disposed'));
    release(() => this.reviewVideo.dispose());
    release(() => this.exporter.cancel());
    release(() => {
      if (this.replay)
        void this.replay.dispose().catch((e) => console.warn('Replay cleanup:', e));
    });
    release(() => this.inputPump.dispose());
    release(() => this.ui.dispose());
    release(() => this.festivalOwner.cancel());
    release(() => this.endDemoClock());
    release(() => {
      const timer = this.timer;
      this.timer = null;
      if (timer !== null) cancelAnimationFrame(timer);
    });
    release(() => {
      clearTimeout(this.initTimeout);
      this.initTimeout = 0;
    });
    release(() => this.worker?.terminate());
    release(() => this.mediaView?.dispose());
    release(() => this.referenceSession.dispose());
    release(() => this.rumble.stop(null));
    release(() => this.input.dispose());
    release(() => this.menuFrames.dispose());
    release(() => this.menuPreviewReceipt.dispose());
    release(() => this.renderer?.dispose());
    release(() => this.uiSounds.dispose());
    release(() => {
      void this.audio.dispose().catch((e) => console.warn('Audio cleanup:', e));
    });
    if (failures.length) throw failures[0];
  }
}
// The language is chosen before the interface exists: the saved setting (or the browser's
// ranking for `auto`) is read first and its dictionary loaded, so every screen is built in
// that language from the first paint. Unreadable storage means `auto`.
await startupLocale(saveStore);
const app = new GameApp();
// Read-only diagnostics are useful to automated browser tests and hardware profiling.
Object.defineProperty(window, 'apexDiagnostics', {
  value: (visual = false) => app.diagnostics(visual),
  writable: false,
});
declare global {
  interface Window {
    apexDiagnostics: (visual?: boolean) => ReturnType<GameApp['diagnostics']>;
  }
}
