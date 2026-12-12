import { CircuitChaseClearance } from './circuit-chase-clearance.ts';
import { FORMULA_CHASE, FormulaChaseSightline, formulaBoomLoad } from './formula-chase.ts';
import { isGpCourse } from '../simulation/gp-corner-shape.ts';
import { loadLazyData } from '../core/lazy-data.ts';
import { loadAurelQuarry } from './aurel-quarry.ts';
import { loadAurelVegetation } from './aurel-vegetation.ts';
import { loadVenueVegetation, photoVegetationEnabled } from './vegetation/index.ts';
import { disposeCircuitPlanting, type CircuitPlanting } from './vegetation/ownership.ts';
import { loadTrackSignalHardware } from './track-signal-hardware.ts';
import { loadTrackBoards } from './track-boards.ts';
import { loadBroadcastCameras } from './broadcast-cameras.ts';
import { loadConcreteBarriers } from './concrete-barriers.ts';
import { loadSteelGuardrails } from './steel-guardrails.ts';
import { loadCatchFence } from './catch-fence.ts';
import { loadImpactBarriers } from './impact-barriers.ts';
import { loadRecoveryGates } from './recovery-gates.ts';
import { loadMarshalPosts } from './marshal-posts.ts';
import { loadStartGantry } from './start-gantry.ts';
import { loadRivalLevels, type RivalLevels } from './a61-rival.ts';
import { GridPresentationView } from './grid-presentation-view.ts';
import { gridBroadcastShot, gridShot } from './grid-broadcast.ts';
import { cockpitEye, cockpitDirection, cockpitFov, tcamFov } from './cockpit-framing.ts';
import { loadPitJacks } from './a32-pit-jacks.ts';
import { measurePitJackFits } from './a32-jack-contact.ts';
import { loadWheelGuns, WheelGunStorage } from './wheel-gun.ts';
import { measureWheelGunFits } from './wheel-gun-contact.ts';
import { loadPitBuildingFrontage } from './pit-building-frontage.ts';
import {
  loadTyreEquipment,
  installTyreEquipment,
  type TyreEquipmentKit,
} from './tyre-trolleys-racks.ts';
import { loadPitWallStation } from './pit-wall-station.ts';
import { loadHeroGarage } from './hero-garage.ts';
import { loadTyreBlankets } from './tyre-blankets.ts';
import { compileSceneTarget, PreparationTrace, warmRoadGridColour } from './preparation.ts';
import { warmPitMaterials } from './pit-material-warmup.ts';
import { frontToBackOpaque } from './opaque-order.ts';
import type { SuppliedPlayerAsset } from './supplied-player.ts';
import { detailDistance, feedDetailDistance, formulaRivalDistance } from './view-detail.ts';
import { readRaceReviewFrame } from './race-review.ts';
import { GhostCar } from './ghost-car.ts';
import { SafetyCarView } from './studio/safety-car.ts';
import type { LightPools } from './studio/light-pools.ts';
import { setBrandLedLighting } from './studio/trackside-branding.ts';
import { REAR_LAMP, REAR_LAMP_PHYSICAL_GAIN } from './rear-signal.ts';
import { AERIAL_PERSPECTIVE } from './studio/aerial-perspective.ts';
import {
  adjustDaylight,
  bindWeatherAtmosphere,
  newWeatherAtmosphere,
  tintLights,
  weatherAtmosphere,
} from './weather-atmosphere.ts';
import {
  BIKE_SHOWROOM,
  MENU_CAR_DATUM,
  MENU_CLOUD_COVER,
  SHOWROOM,
  showroomFor,
  showroomRadius,
  showroomShift,
  showroomSpan,
  type ShowroomBox,
  type ShowroomWindow,
} from './menu-preview.ts';
import { measureShowroomBox } from './showroom-bounds.ts';
import { focusOnSubject, subjectLens, type SubjectLens } from './studio/subject-focus.ts';
import { reflectInWetRoad } from './wet-reflection.ts';
import { ghostPose, type GhostPose } from '../core/ghost-lap.ts';
import { WeatherPresentation, sceneryCover } from './weather-presentation.ts';
import { applyCircuitLightPalette, applySurfaceBounce } from './lighting-coherence.ts';
import { iblUniforms, installSpecularIBL, setIblEnergy } from './studio/ibl-energy.ts';
import { PEOPLE_ASSET } from './people-asset.ts';
import { loadDriverAsset, type DriverAsset } from './driver-asset.ts';
import { loadHeroShells, type HeroShells } from './hero-shells.ts';
import { AdaptiveExposurePass } from './adaptive-exposure.ts';
import { METER_KEY } from './exposure-meter.ts';
import { LensBloomPass } from './lens-bloom.ts';
import { postLensFrame } from './studio/lens-effects.ts';
import { LocalAtmosphere } from './local-atmosphere.ts';
import { RaceComposition } from './race-composition.ts';
import { captureRenderedCanvas } from './frame-capture.ts';
import { reviewHardware } from '../ui/review-hardware.ts';
import type { ReviewFrame } from './presentation-review.ts';
import { photoSubject } from './photo-subject.ts';
import { HeadquartersStage } from './headquarters-stage.ts';
import { DepthOfFieldPass } from './studio/dof-pass.ts';
import { GeometrySurvey } from './geometry-survey.ts';
import { DrivingGuide } from './driving-guide.ts';
import { GridPreparationView } from './grid-preparation.ts';
import { PhotoStage, ScenePresentationScope } from './photo-stage.ts';
import { buildVenueLighting, type VenueLighting } from './venue-lighting.ts';
import {
  photoGrade,
  photoLens,
  photoFov,
  photoOffset,
  validatePhoto,
  type PhotoSettings,
} from './photo-camera.ts';
import { validateLivery, type Livery } from '../storage/livery.ts';
import {
  configureSky,
  circuitLightState,
  shadowAnchor,
  SkyEnvironment,
  SUN_OFFSET,
  bindSkyCelestial,
  lightingDirection,
  lightingMode,
  urbanFogColor,
  type LightingMode,
} from './daylight.ts';
import { prewarmSky, skySunKey } from './sky-light.ts';
import { PhotoSky } from './assets/photo-sky.ts';
import { disposeTextureLoaders } from './assets/texture-loader.ts';
import { disposeSceneTexture } from './assets/texture-source-ownership.ts';
import { scannedGround } from './ground/scan-store.ts';
import { setMxQuality } from './offroad/mx-quality.ts';
import { isMotocrossVenue } from './offroad/mx-boundary.ts';
import type { MxMeadowTransition } from './offroad/mx-meadow.ts';
import {
  MX_ARENA_GRADE,
  MX_ARENA_PHOTOGRAPHIC,
  MX_PHOTOGRAPHIC,
  mxArenaActive,
  mxPhotographicActive,
} from './offroad/mx-photographic-light.ts';
import { skyPaletteFor } from './assets/sky-catalogue.ts';
import { aerialFogColor } from './studio/aerial-perspective.ts';
import { SKY_CLOUDS, SkyClouds } from './studio/sky-clouds.ts';
import { EngineeringView } from './engineering-view.ts';
import type { EngineeringSample } from '../workers/diagnostics.ts';
import * as T from 'three';
import { formulaGridForFrame } from './formula-grid-marks.ts';
import { gpGridForFrame } from '../simulation/gp-grid.ts';
import type { FrameMetrics } from '../core/performance.ts';
import type { BuildProgress } from './build-queue.ts';
import { prepareVenueGround } from './venue-kit/preparation.ts';
import { FORMULA_TELEPHOTO, TracksideDirector } from './trackside.ts';
import { advanceChaseSpring } from './chase-spring.ts';
import { CameraClock, InertialCamera, ViewOrientation } from './camera-dynamics.ts';
import { MotocrossChaseCamera } from './offroad/chase-camera.ts';
import { mxStationaryProbeHolds, ReflectionSystem } from './reflections.ts';
import { ShadowProxies } from './shadow-proxies.ts';
import { FarShadow } from './far-shadow.ts';
import { sunPenumbraScale } from './studio/shadow-filter.ts';
import { DebrisView } from './debris.ts';
import { PitCrewView, serviceWheelOffset } from './pit-crew.ts';
import { MotionBlur } from './motion-blur.ts';
import { GpuTimer } from './gpu-timer.ts';
import { acquireGpuFrameGate, type GpuFrameLease } from './shared-gpu-frame-gate.ts';
import { createWebGLRenderer } from './webgl-renderer.ts';
import { TextureBudget } from './texture-budget.ts';
import {
  graphicsPreset,
  validateGraphics,
  bufferSize,
  detailTier,
  type GraphicsOptions,
  type Quality,
  type QualityPreset,
} from './options.ts';
import { TONE_MAPPING, UltraPipeline } from './ultra/pipeline.ts';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { SceneAmbientPass, type LateLayer } from './scene-ambient-pass.ts';
import { HeatHaze } from './heat-haze.ts';
import { BroadcastGradePass, GRADE_PROFILES } from './broadcast-grade.ts';
import {
  GP_PHOTOGRAPHIC,
  applyGpDaylight,
  gpGradeProfile,
  gpPhotographicActive,
  gpProceduralDayCover,
  gpSunShadowSpread,
  tintGpSun,
  type GpPhotographicLook,
} from './gp-photographic-light.ts';
import {
  GP_CHASE,
  GP_SHUTTER,
  GP_TELEPHOTO,
  GpChaseDynamics,
  gpChase,
  gpMotionWheels,
  gpSubjectLens,
} from './gp-photographic-camera.ts';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FormulaCar } from './car.ts';
import { RoadBikeHost } from './road-bike-host.ts';
import { prepareFlankTexture } from './car-livery.ts';
import { carLod } from './lod.ts';
import { attachDrawLedger, type DrawLedger } from './draw-ledger.ts';
import { installSpecularAntialiasing } from './specular-aa.ts';
import { renderCensus, cubeCensusCameras, mergeCensus } from './render-census.ts';
import { CircuitScene } from './circuit.ts';
import { Effects } from './effects.ts';
import { GpContactEffects } from './gp-contact-effects.ts';
import { PresentedFrame } from './frame-state.ts';
import { StudioFrame, studioUniforms } from './studio/studio-frame.ts';
import { EffectPlayback } from './effect-playback.ts';
import { AudioViewTracker } from '../audio/spatial.ts';
import { Track, trackPoint, surfaceSample } from '../simulation/track.ts';
import {
  CAR_STRIDE,
  B,
  BIKE_BASE,
  F,
  H,
  O,
  OFFROAD_BASE,
  R,
  RACE_BASE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
  carBase,
} from '../simulation/protocol.ts';
import { frameLiquidRain } from '../simulation/weather.ts';
import { vehicleAt } from '../simulation/vehicles.ts';
import { clamp } from '../core/math.ts';
import { VehicleBodies } from './vehicle-bodies/index.ts';
import { cabinDetailDistance } from './vehicle-bodies/interior.ts';
import {
  cabinDirection,
  cabinEye,
  cabinFor,
  cabinFov,
  mountEye,
  mountFov,
  type CabinLayout,
} from './vehicle-bodies/cabin.ts';
import { bikeFirstPersonView } from './bike-cockpit.ts';
import { BIKE_CHASE_ROLL, BikeShells, bikeOnboardFov } from './bike.ts';
import { MotorcycleRoadPreview, motorcycleChase } from './motorcycle-camera.ts';
export type CameraMode = 'chase' | 'cockpit' | 'pod' | 'trackside';
/** Chase rig in metres, m/s and vertical-FOV degrees. */
// P5 retuned to its own target (KPI 10 iteration): 1.65 m / 4.9 m framed the
// car at 31 % of the width, low in the frame. PSQ036 (the primary reference)
// needs a 1.3 m eye 4.5 m back, pitched about 4 degrees down: rear tyres at
// ~41 % of the width, the rear wing top at y ~0.59 and the horizon at ~0.42.
// At speed only the P5 +4 degree lens widens (the 0.0065 s pull-back left the
// car at 34.9 % of the width at 265 km/h, shots/qa-signoff-medium KPI 10).
export const CHASE = Object.freeze({
  height: 1.3,
  heightPerMS: 0.002,
  distance: 4.5,
  distancePerMS: 0,
  lookAhead: 10,
  lookLift: -0.25,
  fov: 50,
  fovGain: 4,
});
/** Existing MX/SM menu framing keeps the standing rider and raised bars
 * within the original showroom lens. Road motorcycles use BIKE_SHOWROOM. */
const MOTOCROSS_SHOWROOM = Object.freeze({
  ...SHOWROOM,
  radius: 4.7,
  height: 1.25,
  aim: 0.95,
  shift: 0.72,
});
/** Chase rig while the followed car stands in its pit box (pit phases 2-5, or
 * 1 and 6 below `speed` m/s): raised and pulled back over the crew, moved to
 * the lane side by `yawDeg` so the gaze crosses the car toward the garage (a
 * three-quarter pit-box view, pitched ~14 degrees down), eased in and out
 * with a `ease` s time constant of presented time. The normal chase put the
 * lens 0.8 m behind the rear-jack operator's helmet. */
export const CHASE_PIT = Object.freeze({
  height: 2.6,
  distance: 7.5,
  yawDeg: 18,
  lookAhead: 1.5,
  lookLift: 0.4,
  speed: 2,
  ease: 0.45,
});
/** T-cam lift above the authored pod socket and its downward gaze slope (P7). */
export const TCAM_LIFT_M = 0.09;
export const TCAM_PITCH = -0.075;
/** Metres of planting, stands and buildings around the track in the far sun shadow. */
export const FAR_SHADOW_MARGIN_M = 150;
/** Local-probe cube faces rendered per frame by a periodic refresh. */
export const PROBE_FACES_PER_FRAME = 1;
export type { Quality } from './options.ts';
/** G15: true only in an owner build (MOTOBOUND_SUPPLIED_PLAYER=1); see src/build-flags.d.ts. */
const OWNER_BUILD = typeof __SUPPLIED_PLAYER__ !== 'undefined' && __SUPPLIED_PLAYER__ === true;

/** Each car and driver owns its instance geometry. Their decoded templates
 * can move between the showroom and motorcycle circuits for later car previews. */
export class CarTemplateTransfer {
  constructor(
    private assets: {
      shells: HeroShells | null;
      rivals: RivalLevels | null;
      driver: DriverAsset | null;
    } | null,
  ) {}

  take() {
    const assets = this.assets;
    this.assets = null;
    return assets;
  }

  dispose() {
    const assets = this.take();
    assets?.shells?.dispose();
    assets?.rivals?.forEach((level) => level.dispose());
    assets?.driver?.dispose();
  }
}

export class RacingRenderer {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(58, 1, 0.045, 7000);
  readonly circuit: CircuitScene;
  readonly cars: (FormulaCar | RoadBikeHost)[] = [];
  private teamLivery?: Livery;
  get playerPaintColour() {
    const paint = this.playerCar?.paint.color;
    return paint ? '#' + paint.getHexString() : this.teamLivery?.primary;
  }
  /** An assembled Formula player, including its showroom representation. */
  get playerCar() {
    const player = this.cars[0];
    return player instanceof RoadBikeHost ? undefined : player;
  }
  /** Formula-only tooling (wheel guns, pit jacks and detailed cockpit probes)
   * asks explicitly for an assembled car at its selected slot. */
  formulaCar(id: number) {
    const car = this.cars[id];
    if (!car || car instanceof RoadBikeHost) throw new Error('No Formula body in grid slot ' + id);
    return car;
  }

  private readonly pendingFormulaPitFits = new Set<number>();
  private readonly deferredFormulaArt = new Set<number>();
  readonly audioView = new AudioViewTracker();
  readonly effects = new Effects();
  readonly presented = new PresentedFrame();
  /** Procedural exteriors of non-Formula definitions (WP30). */
  readonly vehicleBodies = new VehicleBodies();
  /** Motorcycle entrants (WP34): procedural bikes and riders over the snapshot pose. */
  readonly bikeShells: BikeShells;
  private readonly formulaSightline = new FormulaChaseSightline();
  private readonly gpRoadPreview = new MotorcycleRoadPreview();
  /** Accessibility master switch: no motion blur (camera vibration is set by the app). */
  reducedMotion = false;
  /** W1: the GP photographic light/grade (gp-photographic-light.ts), used only
   * while a GP prototype is followed on a live circuit view. */
  gpLook: Readonly<GpPhotographicLook> = GP_PHOTOGRAPHIC;
  /** W1: the GP chase rig, lens and shutter (gp-photographic-camera.ts) for a
   * followed GP prototype; false restores the shared bike camera (evidence). */
  gpCamera = true;
  private readonly gpChaseDynamics = new GpChaseDynamics();
  readonly studioFrame = new StudioFrame();
  /** Exhaust heat haze (High and Ultra), fed to the scene composite. */
  private readonly heatHaze = new HeatHaze();
  /** Time Trial ghost, built on first use; posed from setGhost() each frame. */
  private ghost: GhostCar | null = null;
  private ghostPose: GhostPose = ghostPose();
  private ghostActive = false;
  private safetyCar: SafetyCarView | null = null;
  private safetyCarPose: GhostPose = ghostPose();
  private safetyCarActive = false;
  private readonly wetPlanePoint = trackPoint();
  readonly effectPlayback = new EffectPlayback(this.effects);
  private readonly fragmentSurface = surfaceSample();
  readonly debris = new DebrisView(
    (id, kind) => {
      const catalogue = this.vehicleBodies.detachableFor(id, kind);
      if (catalogue) return catalogue;
      const car = this.cars[id];
      if (car instanceof FormulaCar) return kind === 1 ? car.frontWing : car.rearWing;
    },
    (x, y, z, normal) => {
      this.circuit.track.sample(x, z, this.fragmentSurface, y);
      normal.copy(this.fragmentSurface.normal);
      return this.fragmentSurface.height;
    },
  );
  readonly pitCrew = new PitCrewView();
  readonly gridPreparation = new GridPreparationView();
  readonly gridPerformance = new GridPresentationView();
  gridPresentationTime: number | null = null;
  gridReducedMotion = false;
  /** Live pre-race broadcast shot (camera, lens and lower-third caption). */
  readonly gridShot = gridShot();
  private readonly gridFocus = new T.Vector3();
  private gridShotIndex = -1;
  gridPrepared = false;
  readonly photoStage = new PhotoStage();
  private headquarters: HeadquartersStage | null = null;
  private scenePresentation = new ScenePresentationScope(this.scene);
  private nightFog = new T.Color(0x111b2c);
  readonly guide: DrivingGuide;
  readonly venueLighting: VenueLighting;
  /** D28: lap-space floodlight pools and their visible pole rows. */
  readonly lightPools: LightPools;
  private lightingMode: LightingMode = 'day';
  private readonly weatherAir = newWeatherAtmosphere();
  get lighting(): LightingMode {
    return this.lightingMode;
  }
  set lighting(value: LightingMode) {
    this.lightingMode = lightingMode(value);
  }
  // Legacy inspection routes retain their boolean day/night contract.
  get night() {
    return this.lightingMode === 'night';
  }
  set night(value: boolean) {
    this.lightingMode = lightingMode(value);
  }
  colorblind = false;
  readonly sun = new T.DirectionalLight(0xfff0dc, 3.9);
  private hemisphere = new T.HemisphereLight(0x8fb6ea, 0x4a4237, 0.14);
  private sky = new Sky();
  private composer: EffectComposer;
  /** ULTRA modules (SSR, temporal AO, sharpening, shafts, cascades, replay lens). */
  readonly ultra: UltraPipeline;
  private exposure = new AdaptiveExposurePass();
  private atmosphere: LocalAtmosphere;
  private weatherPresentation = new WeatherPresentation();
  private composition = new RaceComposition();
  private bloom: LensBloomPass;
  private readonly outputPass = new OutputPass();
  private scenePass: SceneAmbientPass;
  private grade = new BroadcastGradePass();
  private photoFocus: DepthOfFieldPass | null = null;
  /** Trackside broadcast telephoto: a thin-lens pass (studio/subject-focus.ts). */
  private broadcastFocus: DepthOfFieldPass | null = null;
  private geometrySurvey: GeometrySurvey | null = null;
  private motionBlur: MotionBlur;
  private fxaa = new ShaderPass(FXAAShader);
  private textures = new TextureBudget();
  private drawLedger: DrawLedger;
  graphics: GraphicsOptions = graphicsPreset('medium');
  private renderWidth = 1;
  private renderHeight = 1;
  private environment: SkyEnvironment;
  /** Outdoor MX and Formula can use a compact photographed sky on Low. */
  readonly photoSky: PhotoSky;
  private readonly outdoorMxSky: boolean;
  private disposed = false;
  private heroShells: HeroShells | null = null;
  private rivalLevels: RivalLevels | null = null;
  private driverAsset: DriverAsset | null = null;
  private suppliedPlayerAsset: SuppliedPlayerAsset | null = null;
  tyreEquipment: TyreEquipmentKit | null = null;
  wheelGunStorage: WheelGunStorage | null = null;
  private target = new T.Vector3();
  private desired = new T.Vector3();
  private velocity = new T.Vector3();
  private gaze = new T.Vector3();
  private direction = new T.Vector3();
  private bikeViewUp = new T.Vector3();
  private orbitTime = 0;
  /** The part of the canvas the paddock menu leaves free for the showroom machine (the interface
   * measures it from the real layout). Null keeps the authored composition. */
  showroomWindow: ShowroomWindow | null = null;
  /** Where the showroom camera put the machine on the last menu frame (diagnostics). */
  showroomPlacement: {
    radius: number;
    shift: number;
    left: number;
    right: number;
    /** The extent the camera fitted (metres, machine frame) and the collision half extents it replaces. */
    box: ShowroomBox;
    collision: { halfWidth: number; halfLength: number };
  } | null = null;
  private showroomFit = { key: '', radius: 0 };
  private showroomMeasure: { key: string; box: ShowroomBox } = {
    key: '',
    box: { minX: -1, maxX: 1, minZ: -2.5, maxZ: 2.5 },
  };
  private initialized = false;
  private trackside: TracksideDirector;
  mode: CameraMode = 'chase';
  photo: PhotoSettings | null = null;
  /** Detail tier of the preset (ULTRA draws High-tier scenery). */
  quality: Quality = 'medium';
  preset: QualityPreset = 'medium';
  shake = 0.35;
  lookX = 0;
  lookY = 0;
  fps = 60;
  frameMs = 16.7;
  renderMs = 0;
  private lastRenderCPUms = 0;
  debug = false;
  private follow = 0;
  private cameraClock = new CameraClock();
  private inertia = new InertialCamera();
  private viewOrientation = new ViewOrientation();
  private motocrossCamera = new MotocrossChaseCamera();
  private reflection = Object.assign(new ReflectionSystem(), {
    // Periodic probe refreshes render one cube face per frame (six frames
    // per refresh) instead of all six in one frame.
    probeFacesPerFrame: PROBE_FACES_PER_FRAME,
  });
  /** Rivals shown coarser for the current mirror pass, and each rival's last
   * mirror level (for hysteresis). */
  private mirrorDetailShown: FormulaCar[] = [];
  private mirrorLevels = new WeakMap<FormulaCar, number>();
  /** Merged depth-only casters for the cars' rigid parts (sun shadow pass). */
  private shadowProxies = new ShadowProxies();
  /** Static sun shadow map of the whole circuit, beyond the car-following one. */
  private farShadow = new FarShadow();
  private farShadowBounds = new T.Box3();
  /** Lighting (and LIVE sun key) the far shadow was baked for. */
  private farShadowBaked: string | null = null;
  /** Inputs of the baked far map besides the lighting: size and planting. */
  private farShadowInputs = '';
  private gpuTimer: GpuTimer;
  private gpuFrames: GpuFrameLease;
  private readonly previousBoom = new T.Vector3();
  private readonly ribbonClearance = new CircuitChaseClearance();
  private previousAnchor = new T.Vector3();
  private temporary = new T.Vector3();
  private chaseBasis = new T.Quaternion();
  /** 0..1 blend of the chase rig toward CHASE_PIT (eased in presented time). */
  private pitView = 0;
  private readonly pitPoint = trackPoint();
  private readonly pitSide = new T.Vector3();
  private chaseEuler = new T.Euler();
  private eyeLocal = new T.Vector3();
  private reflectionMaterials: T.MeshStandardMaterial[][] = [];
  private reflectionFollow = -1;
  /** Rear-view surfaces bound to the mirror feeds, and the root that orients
   * them (the followed catalogue body's own mirrors, else the Formula car's). */
  private mirrorSurfaces: readonly T.Mesh[] = [];
  private readonly vehicleProbeMaterials: T.MeshStandardMaterial[] = [];
  private readonly noMirrorSurfaces: readonly T.Mesh[] = [];
  private mirrorRoot: T.Object3D | null = null;
  /** The followed machine's cabin (null: the Formula car or a motorcycle). */
  private cabin: CabinLayout | null = null;
  private probeHidden: T.Object3D[] = [];
  private mirrorHidden: T.Object3D[] = [];
  readonly engineeringView = new EngineeringView();
  engineering: EngineeringSample | null = null;
  replayView = false;
  // Requested mode changes on input; diagnostics describe a completed rendered
  // frame, so camera/listener data cannot claim two different views.
  private renderedMode: CameraMode | null = null;
  private presentedBackdrop: 'studio' | 'circuit' | null = null;
  private frameSamples = new Float32Array(300);
  private sampleIndex = 0;
  private sampleCount = 0;
  constructor(
    readonly canvas: HTMLCanvasElement,
    track: Track,
    deferred = false,
    /** The menu owns a full-detail vehicle and its studio. Circuit geometry
     * stays deferred until a race or circuit inspection is requested. */
    readonly showroomOnly = false,
    /** The selected prototype field uses the bike rigs' own front and rear
     * paddock stands. A later car session builds its authored jack equipment. */
    private readonly gpPitStandsOnly = false,
  ) {
    // Before any material program compiles (idempotent, shared chunk).
    installSpecularAntialiasing();
    const { renderer, context } = createWebGLRenderer(canvas);
    this.renderer = renderer;
    this.gpuTimer = new GpuTimer(context);
    this.drawLedger = attachDrawLedger(this.renderer);
    this.bikeShells = new BikeShells(track);
    this.atmosphere = new LocalAtmosphere(track);
    this.guide = new DrivingGuide(track);
    const lighting = buildVenueLighting(track);
    this.venueLighting = lighting.venueLighting;
    this.lightPools = lighting.lightPools;
    this.scene.add(
      this.lightPools.root,
      this.guide.mesh,
      this.gridPreparation.root,
      this.gridPerformance.root,
      this.photoStage.root,
      this.venueLighting.root,
    );
    this.scene.add(this.debris.mesh, this.pitCrew.root, this.vehicleBodies.root);
    this.scene.add(this.bikeShells.root);
    // Catalogue bodies and bikes get the same material installers as the Formula cars.
    this.vehicleBodies.onBuild = this.bikeShells.install = (root) => {
      this.textures.register(root);
      reflectInWetRoad(root);
      this.weatherPresentation.install(root);
      this.atmosphere.install(root);
      installSpecularIBL(root);
    };
    this.bikeShells.uninstall = (root) => this.textures.unregister(root);
    this.textures.register(this.pitCrew.root);
    this.renderer.info.autoReset = false;
    this.renderer.setOpaqueSort(frontToBackOpaque);
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.shadowProxies.install(this.renderer);
    this.shadowProxies.shadowSubstitutes = () => [
      ...this.circuit.crowdClusters.flatMap((c) => c.shadowSubstitutes()),
      ...this.circuit.startFinish.shadowSubstitutes(),
      ...this.vehicleBodies.shadowSubstitutes(),
    ];
    this.reflection.mirrorDetail = {
      before: (camera, height) => this.showMirrorDetail(camera, height),
      after: () => this.restoreMirrorDetail(),
    };
    this.sky.scale.setScalar(450000);
    this.sky.userData.excludeMotionBlur = true;
    configureSky(this.sky);
    const clouds = SkyClouds.forSky(this.sky.material, lightingDirection);
    this.photoSky = new PhotoSky(skyPaletteFor(track.circuit));
    this.outdoorMxSky = !showroomOnly && track.circuit.offroad?.kind === 'motocross';
    if (this.outdoorMxSky) this.photoSky.clearDay = MX_PHOTOGRAPHIC.clearSky;
    this.photoSky.setQuality(this.preset, this.outdoorMxSky);
    this.environment = new SkyEnvironment(this.sky, clouds, this.photoSky, this.outdoorMxSky);
    this.scene.add(this.sky);
    this.scene.environmentIntensity = 0.7;
    this.scene.fog = new T.FogExp2(0xb9c7c1, 0.00044);
    this.scene.add(this.hemisphere, this.sun, this.sun.target);
    // After the sun: shader patches read the far map as directional shadow 1.
    this.scene.add(this.farShadow.light, this.farShadow.light.target);
    // Three culls lights by camera layer too: the wet reflection needs them.
    for (const light of [this.hemisphere, this.sun, this.farShadow.light]) reflectInWetRoad(light);
    this.sun.position.copy(SUN_OFFSET);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -38,
      right: 38,
      top: 38,
      bottom: -38,
      near: 20,
      far: 500,
    });
    this.sun.shadow.bias = -0.000015;
    this.sun.shadow.normalBias = 0.008;
    // PCSS for the sun's 0.53° disc (studio/shadow-filter.ts reads it as radius).
    this.sun.shadow.radius = sunPenumbraScale(this.sun.shadow.camera);
    this.circuit = new CircuitScene(track, true);
    if (track.circuit.id === 'arena-nord-sx') {
      const before = this.scene.onBeforeRender;
      this.scene.onBeforeRender = (...args) => {
        before.apply(this.scene, args);
        this.circuit.offroad?.stadium?.chairSections.present(args[2]);
      };
    }
    // Catalogue tunnels are sheltered: no rain is born under a roof (WP30).
    const kit = this.circuit.venueKit;
    if (kit) this.effects.sheltered = (x, z) => kit.covers(x, z);
    // Circuit GP tyres use their two projected road contacts. The callbacks
    // retain fixed CPU scratch and leave all other vehicle emitters unchanged.
    const gpContacts = new GpContactEffects();
    this.effects.contactEnabled = gpContacts.contactEnabled;
    this.effects.contactOffset = gpContacts.contactOffset;
    this.effects.diffuserEnabled = gpContacts.diffuserEnabled;
    this.effects.smokeSliding = gpContacts.smokeSliding;
    this.effects.sprayProfile = gpContacts.sprayProfile;
    this.reflection.probeDetail = this.circuit.probeDetail;
    // The far map covers the circuit and the planting and stands around it.
    const point = trackPoint();
    for (let s = 0; s < track.length; s += 10) {
      track.at(s, point);
      this.farShadowBounds.expandByPoint(this.temporary.set(point.x, point.y, point.z));
    }
    this.farShadowBounds.min.y -= 20;
    this.farShadowBounds.max.y += 60;
    this.farShadowBounds.expandByVector(
      this.temporary.set(FAR_SHADOW_MARGIN_M, 0, FAR_SHADOW_MARGIN_M),
    );
    this.configureFarShadow();
    // Baked behind the loading screen, after every scenery task, so the first
    // menu or race frames never pay for it.
    this.circuit.construction.add('Far sun shadow', 9, () => this.bakeFarShadow(this.lighting));
    this.circuit.construction.add('Event hall broadcast bounds', 1, () =>
      this.venueLighting.registerSightlines(this.circuit.sightlines),
    );
    this.circuit.construction.add('Environment lighting', 1, () => {
      // Bake the atmosphere and the exact showroom cloud/PMREM bins here;
      // warming a cloudless sky leaves cold captures for the first menu draw.
      prewarmSky(this.lighting);
      if (this.outdoorMxSky)
        this.photoSky.bind(this.sky.material, MENU_CLOUD_COVER, this.lighting, false);
      this.environment.update(this.renderer, this.scene, MENU_CLOUD_COVER, this.lighting);
    });
    // Bind after every static venue task and spatial batching; early binding
    // misses the district, grandstand, foliage and infrastructure materials.
    this.circuit.construction.add('Local weather materials', 5, () => {
      this.weatherPresentation.install(this.scene);
      this.atmosphere.install(this.scene);
      installSpecularIBL(this.scene);
    });
    this.trackside = new TracksideDirector(track, (from, to) =>
      this.circuit.sightlines.blocked(from, to),
    );
    this.scene.add(this.circuit.group, this.effects.group, this.engineeringView.group);

    this.composer = new EffectComposer(this.renderer);
    // One multisampled scene draw with a float depth attachment feeds contact
    // obscurance; it replaces RenderPass without a second geometry pass.
    this.scenePass = new SceneAmbientPass(this.scene, this.camera, this.graphics.msaa);
    this.composer.addPass(this.scenePass);
    this.composer.addPass(this.exposure);
    // Motion blur and sun contact shadows run in the scene pass composite (no extra draw).
    this.motionBlur = new MotionBlur(this.renderer.extensions.has('EXT_color_buffer_float'));
    this.scenePass.attach(this.motionBlur, this.sun);
    // Linear-HDR threshold above sunlit white paint and smoke: only speculars,
    // lamps and the sun disc bloom, never road markings or diffuse volumes.
    // Single-pixel fireflies are limited before the round-filtered pyramid.
    this.bloom = new LensBloomPass();
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.outputPass);
    this.composer.addPass(this.fxaa);
    this.composer.addPass(this.grade);
    this.ultra = new UltraPipeline({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      composer: this.composer,
      scenePass: this.scenePass,
      bloom: this.bloom,
      grade: this.grade,
      sun: this.sun,
      farShadow: this.farShadow,
      wetReflection: this.circuit.wetReflection,
      roadMaterial: this.circuit.roadMaterial,
    });
    if (!deferred) {
      this.circuit.construction.runSynchronously();
      this.textures.register(this.circuit.group);
    }
    this.resize();
    // Construction failures must not retain a context-wide ownership lease.
    this.gpuFrames = acquireGpuFrameGate(context);
  }
  /** A new car field needs its own jack kit before the pit crew caches any poses. */
  canPrepareGrid(gpGrid: boolean) {
    return !this.showroomOnly && (!this.gpPitStandsOnly || gpGrid);
  }
  releaseCarTemplates() {
    const transfer = new CarTemplateTransfer({
      shells: this.heroShells,
      rivals: this.rivalLevels,
      driver: this.driverAsset,
    });
    this.heroShells = null;
    this.rivalLevels = null;
    this.driverAsset = null;
    return transfer;
  }
  /** The factory owns partial resources until the complete scene is ready.
   * Cancellation disposes the partial scene; a failed job is never hidden. */
  static async create(
    canvas: HTMLCanvasElement,
    track: Track,
    progress: (value: BuildProgress) => void,
    cancelled: () => boolean,
    initial?: {
      quality: QualityPreset;
      graphics?: GraphicsOptions;
      gpGrid?: boolean;
      carTemplates?: CarTemplateTransfer;
    },
    showroomOnly = false,
  ): Promise<RacingRenderer | null> {
    // The showroom builds the pit and grid crew; a circuit also reads crowd,
    // venue and course tables. The production bundle serves these authored
    // tables from separate chunks (src/core/lazy-data.ts) that must be
    // resident before anything below constructs them.
    progress({
      completed: 0,
      total: 1,
      fraction: 0,
      label: 'Loading authored venue and crew data',
    });
    await (showroomOnly ? loadLazyData('showroom') : loadLazyData());
    if (cancelled()) return null;
    // Catalogue scene constructors share this raster for terrain, furniture
    // and planting. Finish it cooperatively before any constructor can turn
    // the first ground sample into one large synchronous raster task.
    if (!showroomOnly && !(await prepareVenueGround(track, progress, cancelled))) return null;
    if (cancelled()) return null;
    const gpPitStandsOnly = !showroomOnly && !!initial?.gpGrid && isGpCourse(track);
    const renderer = new RacingRenderer(canvas, track, true, showroomOnly, gpPitStandsOnly);
    // Night venues open floodlit (a live sky, if enabled, still overrides).
    if (track.circuit.catalogue?.night) renderer.lighting = 'night';
    // The initial studio preview uses daylight even when its selected venue is night.
    const initialSkyLighting: LightingMode = showroomOnly ? 'day' : renderer.lighting;
    // The starting settings decide the far shadow map baked while loading;
    // applied later, a different map size would discard it and bake again on
    // the first rendered frame.
    if (initial) renderer.setQuality(initial.quality, initial.graphics);
    else scannedGround.attach(renderer.renderer, renderer.preset);
    renderer.circuit.construction.add('Player car and live instruments', 1, () =>
      renderer.setCars(1),
    );
    const prepareReflections = !showroomOnly && renderer.graphics.reflections === 'local';
    const releasePartial = () => {
      try {
        renderer.dispose();
      } catch (cleanupError) {
        // Teardown still attempts every owner. Its failure must not replace
        // the construction error or turn cancellation into a new failure.
        console.warn('Circuit renderer cleanup failed:', cleanupError);
      }
    };
    try {
      if (prepareReflections) {
        progress({ completed: 0, total: 1, fraction: 0, label: 'Preparing reflections' });
        renderer.reflection.beginProbePreparation(renderer.renderer, renderer.composer.readBuffer);
      }
      // Load the photographs sampled by the same weather used in the showroom.
      progress({ completed: 0, total: 1, fraction: 0, label: 'Loading photographed sky' });
      await renderer.photoSky.ready(MENU_CLOUD_COVER, initialSkyLighting, 15000);
      if (cancelled()) {
        releasePartial();
        return null;
      }
      if (prepareReflections) {
        progress({ completed: 0, total: 1, fraction: 0, label: 'Preparing reflections' });
        renderer.reflection.completeProbePreparation();
      }
      // Photographed track, verge and terrain surfaces (Medium and above).
      progress({ completed: 0, total: 1, fraction: 0, label: 'Loading photographed ground' });
      if (!showroomOnly) await scannedGround.ready(20000);
      progress({ completed: 0, total: 1, fraction: 0, label: 'Loading Blender-authored bodywork' });
      const retained = initial?.carTemplates?.take();
      // Adopt all three before awaiting any missing export so a failed preparation releases them together.
      if (retained) {
        renderer.heroShells = retained.shells;
        renderer.rivalLevels = retained.rivals;
        renderer.driverAsset = retained.driver;
      }
      renderer.heroShells ??= await loadHeroShells(cancelled);
      // Rival bodywork dresses opponents (FormulaCar id > 0) and, in a product
      // build, the player's own APX-01. Only an owner build's showroom (which
      // shows the supplied player car alone) skips the three decoded exports.
      if (!showroomOnly || !OWNER_BUILD) renderer.rivalLevels ??= await loadRivalLevels(cancelled);
      renderer.driverAsset ??= await loadDriverAsset(cancelled);
      // G15: the owner-supplied real-brand player model is only fetched by an
      // owner build (MOTOBOUND_SUPPLIED_PLAYER=1). Product builds drive the
      // original APX-01 (hero shells + driver asset loaded above).
      if (OWNER_BUILD) {
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading owner-supplied player model',
        });
        const { loadSuppliedPlayer } = await import('./supplied-player.ts');
        renderer.suppliedPlayerAsset = await loadSuppliedPlayer(cancelled);
      }
      if (showroomOnly) {
        if (cancelled()) {
          releasePartial();
          return null;
        }
        // Keep the real subject, selected detail/texture budget and GPU
        // completion gate. A choice of discipline must not require building
        // an unrelated complete Aurel circuit, its pit kits and far shadow.
        progress({ completed: 0, total: 1, fraction: 0, label: 'Preparing vehicle showroom' });
        renderer.setCars(1);
        prewarmSky(initialSkyLighting);
        renderer.environment.update(
          renderer.renderer,
          renderer.scene,
          MENU_CLOUD_COVER,
          initialSkyLighting,
        );
        return renderer;
      }
      // MX and SX have their own mechanics area, service vans and gate.
      // Loading Aurel's detached garages here retains the decoded models;
      // installing the tyre trolleys also draws them against a dirt layout.
      // The four GP venues build permanent open bays and their own pit wall.
      // Detached Aurel assets never enter those scenes or a reflection pass.
      if (!isMotocrossVenue(track) && !isGpCourse(track)) {
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading authored Aurel working garage',
        });
        renderer.circuit.heroGarage = await loadHeroGarage(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading A34 tyre blankets and controllers',
        });
        renderer.circuit.tyreBlankets = await loadTyreBlankets(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading Aurel pit-wall command station',
        });
        renderer.circuit.pitWallStation = await loadPitWallStation(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading Aurel pit-building frontage',
        });
        renderer.circuit.pitBuildingFrontage = await loadPitBuildingFrontage(cancelled);
      }
      if (!isMotocrossVenue(track)) {
        // A dedicated GP grid has its own stands and spare wheels. Hosting
        // cars later constructs a car-capable renderer through canPrepareGrid.
        if (!gpPitStandsOnly) {
          progress({ completed: 0, total: 1, fraction: 0, label: 'Loading Aurel tyre logistics' });
          renderer.tyreEquipment = await loadTyreEquipment(cancelled);
          installTyreEquipment(renderer.tyreEquipment, track);
          renderer.circuit.group.add(renderer.tyreEquipment.root);
        }
        // Both the car and the two motorcycle axle crews use the authored wheel gun.
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A31 authored wheel guns' });
        renderer.pitCrew.installWheelGuns(await loadWheelGuns(cancelled));
        if (!gpPitStandsOnly) {
          progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A32 front and rear jacks' });
          renderer.pitCrew.installPitJacks(await loadPitJacks(cancelled));
        }
        renderer.textures.register(renderer.pitCrew.root);
        if (renderer.circuit.heroGarage)
          renderer.wheelGunStorage = new WheelGunStorage(
            renderer.pitCrew.wheelGuns!.prototype,
            renderer.circuit.heroGarage.root,
          );
      }
      // Photographic trees, shrubs and grass for HIGH/ULTRA.
      progress({
        completed: 0,
        total: 1,
        fraction: 0,
        label: 'Loading photographed trees and grass',
      });
      renderer.circuit.photoLibrary = await loadVenueVegetation(
        renderer.renderer,
        track,
        renderer.preset,
      );
      if (cancelled()) {
        releasePartial();
        return null;
      }
      // This original kit is terrain/route-validated for Aurel. Vellamar keeps
      // its own retained infrastructure until separately authored and reviewed.
      if (track.circuit.id === 'aurel') {
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A01 concrete barriers' });
        renderer.circuit.concreteBarriers = await loadConcreteBarriers(cancelled);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A02 steel guardrails' });
        renderer.circuit.steelGuardrails = await loadSteelGuardrails(cancelled);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A03 catch fence' });
        renderer.circuit.catchFence = await loadCatchFence(cancelled);
        renderer.circuit.catchFence.setGateSites(renderer.circuit.trackInfrastructure.marshalPosts);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A04 impact barriers' });
        renderer.circuit.impactBarriers = await loadImpactBarriers(cancelled);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A05 recovery gates' });
        renderer.circuit.recoveryGates = await loadRecoveryGates(cancelled);
        renderer.circuit.recoveryGates.setSites(track, renderer.circuit.serviceSites);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A06 marshal posts' });
        renderer.circuit.marshalPosts = await loadMarshalPosts(cancelled);
        progress({ completed: 0, total: 1, fraction: 0, label: 'Loading A07 start gantry' });
        renderer.circuit.startGantry = await loadStartGantry(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading A08 trackside signal hardware',
        });
        renderer.circuit.signalHardware = await loadTrackSignalHardware(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading A09 braking and sector boards',
        });
        renderer.circuit.trackBoards = await loadTrackBoards(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading A10 broadcast camera installations',
        });
        renderer.circuit.broadcastCameras = await loadBroadcastCameras(cancelled);
        progress({
          completed: 0,
          total: 1,
          fraction: 0,
          label: 'Loading A51-A54 authored planting',
        });
        if (!renderer.circuit.photoLibrary)
          renderer.circuit.vegetation = await loadAurelVegetation(cancelled);
        renderer.circuit.quarry = await loadAurelQuarry(cancelled);
        renderer.circuit.quarry.enqueue(
          track,
          renderer.circuit.props,
          renderer.circuit.serviceSites,
          renderer.circuit.construction,
          (x, z, padding) =>
            renderer.circuit.recoveryGates?.blocksVegetation(x, z, padding) ?? false,
        );
      }
      if (cancelled()) {
        releasePartial();
        return null;
      }
      if (!(await renderer.circuit.construction.run(progress, cancelled))) {
        releasePartial();
        return null;
      }
      renderer.textures.register(renderer.circuit.group);
      // Sets first requested by construction tasks (the far terrain's rock).
      await scannedGround.ready(10000);
      if (cancelled()) {
        releasePartial();
        return null;
      }
      // Large, bright or near-edge scenery mirrors in standing water; small
      // props, people, planting and the road ribbons themselves do not.
      reflectInWetRoad(renderer.circuit.props);
      return renderer;
    } catch (error) {
      releasePartial();
      if (cancelled()) return null;
      throw error;
    }
  }
  /** Show the saved personal-best lap at this pose, or hide it (null). */
  setGhost(pose: GhostPose | null) {
    this.ghostActive = !!pose;
    if (!pose) return;
    Object.assign(this.ghostPose, pose);
    if (!this.ghost) {
      this.ghost = new GhostCar(this.heroShells ?? undefined);
      this.scene.add(this.ghost.root);
      this.textures.register(this.ghost.root);
    }
  }
  /** D30 replay director: follow this car on the broadcast cameras (null: the photo subject or the player). */
  setBroadcastFollow(id: number | null) {
    const next = id ?? this.photo?.target ?? 0;
    if (next === this.follow || !Number.isInteger(next) || next < 0 || next >= this.cars.length)
      return;
    this.follow = next;
    this.trackside.reset();
  }
  /** The presented broadcast shot (camera, trackside rig, followed car) for the replay HUD. */
  get broadcastShot() {
    return {
      camera: this.mode as string,
      rig: this.mode === 'trackside' ? this.trackside.activeId : -1,
      follow: this.follow,
    };
  }
  ghostVisible() {
    return this.ghost?.visible ?? false;
  }
  /** Pose the presentation-only safety car (D27), or hide it (null). */
  setSafetyCar(pose: GhostPose | null) {
    this.safetyCarActive = !!pose;
    if (!pose) return;
    Object.assign(this.safetyCarPose, pose);
    if (!this.safetyCar) {
      this.safetyCar = new SafetyCarView(this.heroShells ?? undefined);
      this.scene.add(this.safetyCar.root);
      this.textures.register(this.safetyCar.root);
    }
  }
  private installFormulaArt(car: FormulaCar) {
    for (const material of car.reflectivePaint) prepareFlankTexture(material);
    reflectInWetRoad(car.root);
    this.textures.register(car.root);
    this.weatherPresentation.install(car.root);
    this.atmosphere.install(car.root);
    installSpecularIBL(car.root);
    // Build the merged, depth-only shadow geometry after material installation.
    this.shadowProxies.add(...car.shadowFrames());
  }
  setCars(n: number, frame?: Float32Array) {
    const formulaCourse = this.circuit.formulaCourse;
    if (frame && formulaCourse && formulaCourse.select(frame, n))
      this.photoSky?.setQuality(this.preset, this.outdoorMxSky || formulaCourse.root.visible);
    // The unlabelled first slot on a dirt circuit is created during venue
    // construction. The next real snapshot determines which body it needs.
    const mxVenue = isMotocrossVenue(this.circuit.track);
    const unassignedDirtSlot = !frame && mxVenue;
    const unassignedGpSlot = !frame && !this.showroomOnly && isGpCourse(this.circuit.track);
    // Motorcycle rivals supply all their own geometry. A replay can replace that
    // entrant with a car, so promote the slot on the first actual car frame.
    for (let id = 0; id < n; id++) {
      const prior = this.cars[id];
      if (prior && !(prior instanceof RoadBikeHost)) continue;
      const definition = frame
        ? vehicleAt(Math.round(frame[carBase(id) + RACE_BASE + R.VEHICLE]))
        : undefined;
      const dirtFrame =
        definition?.classId === 'motocross' || (mxVenue && definition?.classId === 'supermoto');
      const motorcycleFrame =
        definition?.dynamicsKind === 'bike' && (!definition.bike?.offroad || dirtFrame);
      if (prior && (!definition || motorcycleFrame)) continue;
      // A motorcycle grid's camera follows the pose of its own articulated
      // model. A later car snapshot still assembles its Formula body on demand.
      const motorcyclePlayer =
        id === 0 &&
        !this.showroomOnly &&
        (unassignedGpSlot ||
          definition?.classId === 'gp-bike' ||
          unassignedDirtSlot ||
          (mxVenue && dirtFrame));
      if ((id > 0 && motorcycleFrame) || motorcyclePlayer) {
        const host = new RoadBikeHost(id, unassignedDirtSlot || dirtFrame ? 'Motocross' : 'Road');
        this.cars[id] = host;
        this.scene.add(host.root);
        this.reflectionMaterials[id] = [this.circuit.roadMaterial];
        continue;
      }
      const deferFormulaArt = unassignedDirtSlot || definition?.dynamicsKind === 'bike';
      const car = new FormulaCar(
        id,
        this.heroShells ?? undefined,
        this.driverAsset ?? undefined,
        id === 0 ? (this.suppliedPlayerAsset ?? undefined) : undefined,
        this.rivalLevels ?? undefined,
        deferFormulaArt,
      );
      if (prior) prior.root.removeFromParent();
      if (id === 0 && this.teamLivery) car.setLivery(this.teamLivery);
      this.cars[id] = car;
      this.pendingFormulaPitFits.add(car.id);
      this.scene.add(car.root);
      if (deferFormulaArt) this.deferredFormulaArt.add(car.id);
      else this.installFormulaArt(car);
      this.reflectionMaterials[id] = [...car.reflectivePaint, this.circuit.roadMaterial];
      if (car.id === 0) {
        this.reflection.attachMirrors(car.mirrors);
        this.mirrorSurfaces = car.mirrors;
        this.reflection.quality(this.graphics.mirrorQuality);
        this.reflectionFollow = 0;
      }
    }
    this.cars.forEach((car, id) => {
      car.root.visible = id < n;
      if (car instanceof FormulaCar) car.catalogueBodiesAvailable = !!this.vehicleBodies;
      if (car instanceof RoadBikeHost || !car.root.visible || !this.pendingFormulaPitFits.has(id)) return;
      // Keep the fit pending for a motorcycle host. If a replay or later
      // race puts a Formula car in this slot, measure its own wheels once.
      const definition = frame
        ? vehicleAt(Math.round(frame[carBase(id) + RACE_BASE + R.VEHICLE]))
        : undefined;
      if (unassignedDirtSlot || definition?.dynamicsKind === 'bike') return;
      if (this.deferredFormulaArt.has(id)) {
        this.installFormulaArt(car);
        this.deferredFormulaArt.delete(id);
      }
      this.pitCrew.setWheelGunFits(id, measureWheelGunFits(car));
      if (this.pitCrew.pitJacks) this.pitCrew.setPitJackFits(id, measurePitJackFits(car));
      this.pendingFormulaPitFits.delete(id);
    });
  }
  readonly preparation = new PreparationTrace();
  warmupFrames = 0;
  warmupPitPasses = 0;
  private warmupRoadColour: ReturnType<typeof warmRoadGridColour> | null = null;
  private warmupDirtCockpitColour: ReturnType<typeof warmRoadGridColour> | null = null;
  private warmupGPCockpitColour: ReturnType<typeof warmRoadGridColour> | null = null;
  private warmupFormulaCockpitColour: ReturnType<typeof warmRoadGridColour> | null = null;
  private preparedDirtProbeStarts: number | null = null;
  private preparedGPProbeStarts: number | null = null;
  preparationTimeoutMs = 90000;
  async waitForPreparedFrame(cancelled: () => boolean, yieldFrame: () => Promise<void>) {
    const timeoutMs = this.preparationTimeoutMs ?? 45000;
    const deadline = performance.now() + timeoutMs;
    while (!this.disposed && !cancelled() && !this.gpuFrames.ready()) {
      // A timeout is not completion. Releasing targets or applying a new
      // quality while this fence is unfinished would violate GPU ownership.
      if (performance.now() >= deadline)
        throw new Error(`GPU preparation did not complete within ${timeoutMs}ms`);
      await yieldFrame();
    }
  }
  async warmPitPresentation(
    frame: Float32Array,
    cancelled: () => boolean,
    yieldFrame: () => Promise<void>,
  ) {
    this.warmupPitPasses += await warmPitMaterials({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      crew: this.pitCrew,
      frame,
      submitted: () => this.gpuFrames.submittedFrame(),
      ready: () => this.gpuFrames.ready(),
      cancelled: () => this.disposed || cancelled(),
      yieldFrame,
    });
  }
  /** Build the grid and warm real GPU paths while the physics worker is paused.
   * Yield between car construction and shader stages so progress can repaint.
   * No recording sample or race time is invented during loading. */
  async prepare(
    frame: Float32Array,
    progress: (message: string) => void,
    cancelled: () => boolean,
    yieldFrame: () => Promise<void> = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve())),
    // The live session supplies its ruleset capability. Inspection/replay
    // callers without session rules retain the complete service warmup.
    pitService = true,
  ) {
    const stopped = () => this.disposed || cancelled();
    if (stopped()) return false;
    const report = (label: string) => {
      if (!stopped()) progress(label);
    };
    return this.preparation.run(report, async (progress) => {
      this.preparedDirtProbeStarts = null;
      this.preparedGPProbeStarts = null;
      this.warmupRoadColour = null;
      this.warmupDirtCockpitColour = null;
      this.warmupGPCockpitColour = null;
      this.warmupFormulaCockpitColour = null;
      if (this.showroomOnly) throw new Error('Build the selected circuit before preparing a race');
      const total = frame[H.CARS];
      if (!Number.isInteger(total) || total < 1 || total > 12)
        throw new Error('Invalid warmup grid');
      this.bikeShells.prefitDirtService = pitService || !this.circuit.offroad;
      for (let n = this.cars.length + 1; n <= total; n++) {
        if (stopped()) return false;
        const label = BikeShells.isBike(frame, n - 1) ? 'Preparing motorcycle' : 'Building original Formula car';
        progress(`${label} ${n} / ${total}…`);
        this.setCars(n, frame);
        await yieldFrame();
      }
      if (stopped()) return false;
      this.setCars(total, frame);
      for (let i = 0; i < total; i++)
        this.cars[i].update(frame, frame, carBase(i), 1, 1 / 120, frame[H.TIME], false);
      const gpGrid = gpGridForFrame(frame);
      const formulaGrid = !gpGrid && formulaGridForFrame(frame);
      this.circuit.setGrandPrixGrid(gpGrid, formulaGrid);
      if (this.tyreEquipment && isGpCourse(this.circuit.track))
        this.tyreEquipment.root.visible = !gpGrid;
      // Construct the actual motorcycle materials before compileAsync. Building
      // them for the first time inside the chase draw put cold shader linking
      // and uploads on the first GPU fence instead of the compilation stage.
      // The same models, LOD policy, warmup views and completion gate remain.
      const roadField = this.cars.every((_, id) => {
        if (id >= total) return true;
        const vehicle = vehicleAt(Math.round(frame[carBase(id) + RACE_BASE + R.VEHICLE]));
        return vehicle.dynamicsKind === 'bike' && !vehicle.bike?.offroad;
      });
      if ((roadField || this.circuit.offroad) && total > 1) {
        for (let id = 0; id < this.cars.length; id++) {
          if (id < total) {
            progress(`Building ${this.circuit.offroad ? 'motocross' : 'GP'} grid ${id + 1} / ${total}…`);
            await yieldFrame();
            if (stopped()) return false;
          }
          this.bikeShells.arenaGrid = this.circuit.offroad?.stadium?.lampGrid;
          this.bikeShells.update(
            frame,
            frame,
            1,
            this.cars,
            this.camera,
            this.quality,
            this.follow,
            id,
          );
        }
        if (this.circuit.offroad) {
          progress('Preparing motocross rider detail for race cameras…');
          const ready = await this.bikeShells.prepareDirtField(
            stopped,
            yieldFrame,
            (id, level) => progress(`Preparing motocross rider ${id + 1} / ${total} · ${level} detail…`),
            this.quality,
          );
          if (!ready || stopped()) return false;
        }
      } else {
        this.bikeShells.update(frame, frame, 1, this.cars, this.camera, this.quality, this.follow);
      }
      // Formula hosts supply each motorcycle's pose, but their hidden bodies
      // never render. Three's compiler traverses invisible subtrees, so exclude
      // those hosts for MX and mixed fields too, independently of GP grid rules.
      // The compilation helper still retains a host if it becomes visible;
      // bike LODs, riders, service parts and the original scene lighting remain.
      const motorcycleHosts = this.cars
        .filter((_, id) => id < total && BikeShells.isBike(frame, id))
        .map((car) => car.root);
      const hiddenHosts = motorcycleHosts.length ? motorcycleHosts : undefined;
      this.circuit.setMotorcyclePresentation(
        BikeShells.isBike(frame, this.follow),
        vehicleAt(Math.round(frame[carBase(this.follow) + RACE_BASE + R.VEHICLE])).classId ===
          'gp-bike',
      );
      // Warm the sky the riding camera and its reflection will sample.
      if (this.photoSky) {
        const look = gpGrid ? this.gpLook : this.outdoorMxSky ? MX_PHOTOGRAPHIC : null;
        this.photoSky.clearDay = this.lighting === 'day' ? (look?.clearSky ?? null) : null;
      }
      if (this.photoSky?.enabled) {
        progress('Loading the photographed sky…');
        await this.photoSky.ready(frame[H.CLOUD], this.lighting);
        if (stopped()) return false;
      }
      if (scannedGround.enabled) {
        progress('Loading photographed ground…');
        await scannedGround.ready();
        if (stopped()) return false;
      }
      // Three keys lit programs by the visible light count, even when their
      // intensity is zero. Bind the same venue slots as the first draw before
      // compiling: a new daylight venue otherwise warms four-point-light
      // variants and immediately replaces them with zero-point-light ones.
      const illumination = this.photo && this.photo.backdrop !== 'circuit' ? 'day' : this.lighting;
      this.venueLighting.update(
        illumination !== 'day',
        this.cars[this.follow].root.position,
        illumination === 'sunset' ? 0.18 : 1,
      );
      progress('Compiling circuit and vehicle materials…');
      await yieldFrame();
      if (stopped()) return false;
      await this.bikeShells.warmFieldDetails(() =>
        compileSceneTarget(
          this.renderer,
          this.scene,
          this.camera,
          this.composer.readBuffer,
          hiddenHosts,
          {
            cancelled: stopped,
            beforeMetadata: () => progress('Preparing circuit and vehicle materials…'),
          },
        ),
      );
      if (stopped()) return false;
      progress('Compiling shadow casters around the circuit…');
      await yieldFrame();
      if (stopped()) return false;
      const localFormula = formulaGrid && this.graphics?.reflections === 'local';
      const boundedDepth = roadField || isMotocrossVenue(this.circuit.track) || localFormula;
      const shadowPass = this.warmShadowCasters(boundedDepth);
      if (boundedDepth && shadowPass) {
        // The whole-circuit map exists only to link depth variants. Let its
        // submission retire before the first real shadows and reflections.
        this.gpuFrames.submittedFrame();
        await this.waitForPreparedFrame(stopped, yieldFrame);
        if (stopped()) return false;
      }
      const camera = this.mode;
      const splitGridViews = boundedDepth && this.graphics?.reflections === 'local';
      const splitShadows = splitGridViews && this.renderer.shadowMap?.enabled;
      const gridName = roadField ? 'GP' : formulaGrid ? 'Formula' : 'motocross';
      // Road-racing cockpits can warm their fragment programs on a tile. Full-frame
      // history consumers keep their complete first cockpit image.
      const tileRoadCockpit = (gpGrid || formulaGrid) && !this.graphics?.temporalAA &&
        !this.graphics?.aoTemporal && !this.graphics?.ssr;
      let retainGridProbe = false;
      try {
        for (const mode of ['chase', 'cockpit'] as const) {
          progress(
            mode === 'chase'
              ? 'Warming shadows and scene reflections…'
              : 'Warming cockpit, mirrors and post-processing…',
          );
          await yieldFrame();
          if (stopped()) return false;
          this.changeCamera(mode);
          if (mode === 'chase' && splitGridViews) {
            // The held starting grid needs one complete cubemap. Retire its six
            // scenery views before submitting near shadows and the colour image.
            progress(`Capturing ${gridName} venue reflections…`);
            do {
              this.draw(frame, frame, 1, 1 / 120, false, true, 1 / 120, 'venue-probe');
              this.gpuFrames.submittedFrame();
              await this.waitForPreparedFrame(stopped, yieldFrame);
              if (stopped()) return false;
            } while (!roadField && this.reflection.gridCapturePending);
          }
          if (splitShadows) {
            progress(`Rendering ${gridName} ${mode} shadow maps…`);
            this.draw(frame, frame, 1, 1 / 120, false, true, 1 / 120, 'venue-shadows');
            this.gpuFrames.submittedFrame();
            await this.waitForPreparedFrame(stopped, yieldFrame);
            if (stopped()) return false;
          }
          const drawGrid = () => this.draw(
            frame, frame, 1, 1 / 120, false, true, 1 / 120,
            splitShadows ? 'held-colour' : 'scene',
          );
          // These offscreen views link the real materials against the production
          // colour and MSAA attachments. The first visible grid is drawn
          // after preparation restores the camera and the full target scissor.
          if (splitShadows && (mode === 'chase' || (!roadField && !formulaGrid) || tileRoadCockpit)) {
            const tile = warmRoadGridColour(this.scenePass.target, drawGrid);
            if (mode === 'chase') this.warmupRoadColour = tile;
            else if (roadField) this.warmupGPCockpitColour = tile;
            else if (formulaGrid) this.warmupFormulaCockpitColour = tile;
            else this.warmupDirtCockpitColour = tile;
          } else {
            drawGrid();
          }
          this.warmupFrames++;
          if (mode === 'chase' && pitService) {
            if ((roadField || formulaGrid) && splitGridViews) {
              // Finish the chase colour submission before the separate crew
              // upload replaces its fence.
              progress(`Finishing the ${gridName} starting-grid view…`);
              await this.waitForPreparedFrame(stopped, yieldFrame);
              if (stopped()) return false;
            }
            progress('Warming offscreen pit-service materials…');
            await this.warmPitPresentation(frame, stopped, yieldFrame);
            if (stopped()) return false;
          }
          await compileSceneTarget(
            this.renderer,
            this.scene,
            this.camera,
            this.composer.readBuffer,
            hiddenHosts,
            { cancelled: stopped },
          );
          if (stopped()) return false;
          // Shader linking alone does not finish GPU uploads or the warmup draw.
          // Keep the worker paused until its actual submission has completed.
          progress(`Waiting for completed ${mode} GPU work…`);
          await this.waitForPreparedFrame(stopped, yieldFrame);
          if (stopped()) return false;
        }
        // The grid capture excludes the bikes and crew. A mirrorless rider's
        // cockpit and chase views sample the same six world-space faces.
        if (splitGridViews && frame[H.TICK] === 0 && this.follow === 0 &&
            (gpGrid || !roadField) && this.reflection.localProbeActive) {
          const probe = this.reflection.probeDiagnostics;
          if (probe.capturedAt === frame[H.TIME]) {
            if (formulaGrid) {
              // Venue radiance belongs to the car position. Both grid lenses
              // have sampled this same complete cubemap at the paused tick.
              retainGridProbe = true;
            } else if (gpGrid && this.bikeShells.gpPresentation(0)?.rearViews.length === 0) {
              this.preparedGPProbeStarts = probe.starts.immediate;
              retainGridProbe = true;
            } else if (!roadField && this.bikeShells.motocrossPresentation(0)) {
              this.preparedDirtProbeStarts = probe.starts.immediate;
              retainGridProbe = true;
            }
          }
        }
      } finally {
        if (!stopped()) {
          this.changeCamera(camera);
          if (retainGridProbe) this.resetPresentationState();
          else this.reset();
        }
      }
      return true;
    });
  }
  /** The application excludes normal frames during a settings edit. Drain the
   * preceding submission before releasing its textures and targets. A held
   * GP session can then validate the new rendering path on its displayed pose. */
  async prepareQuality(
    quality: QualityPreset,
    graphics: GraphicsOptions,
    cancelled: () => boolean,
    yieldControl: () => Promise<void>,
    heldView?: 'paused' | 'replay',
  ): Promise<boolean> {
    if (this.disposed || cancelled()) return false;
    const gpField = !this.showroomOnly && isGpCourse(this.circuit.track) &&
      gpGridForFrame(this.presented.value);
    const warmGpSurfaces = gpField && quality !== 'low';
    const lostGpContext = () => gpField && this.renderer.getContext().isContextLost();
    const stopped = () => this.disposed || cancelled() || lostGpContext();
    if (lostGpContext()) return false;
    await this.waitForPreparedFrame(stopped, yieldControl);
    if (stopped()) return false;
    const previousQuality = this.preset,
      previousGraphics = this.graphics;
    let next: CircuitPlanting | null = null,
      previous: CircuitPlanting | null = null;
    let meadowChange: MxMeadowTransition | null | false = null;
    let installed = false,
      applied = false,
      complete = false;
    const prepareReflections = !this.showroomOnly && graphics.reflections === 'local';
    try {
      if (prepareReflections)
        this.reflection.beginProbePreparation(this.renderer, this.composer.readBuffer);
      next = await this.preparePlanting(quality, stopped);
      if (stopped()) return false;
      if (prepareReflections) this.reflection.completeProbePreparation();
      meadowChange =
        (await this.circuit.offroad?.prepareQuality(quality, stopped, yieldControl)) ?? null;
      if (meadowChange === false || stopped()) return false;
      if (next) {
        this.textures.register(next.root);
        this.weatherPresentation.install(next.root);
        this.atmosphere.install(next.root);
        installSpecularIBL(next.root);
        previous = this.circuit.planting;
        installed = true;
        this.circuit.installPlanting(next);
        this.invalidatePlanting();
      }
      if (meadowChange) {
        if (meadowChange.root) {
          this.weatherPresentation.install(meadowChange.root);
          this.atmosphere.install(meadowChange.root);
          installSpecularIBL(meadowChange.root);
        }
        if (!meadowChange.apply()) return false;
        this.reflection.invalidate();
        this.scenePass.temporal.reset();
      }
      applied = true;
      this.setQuality(quality, graphics);
      if (this.circuit.offroad && detailTier(previousQuality) === 'low' && this.quality !== 'low') {
        if (!(await this.bikeShells.prepareDirtField(stopped, yieldControl, undefined, this.quality)))
          return false;
      }
      this.circuit.vegetation?.update(this.camera, this.quality);
      this.circuit.photoPlanting?.update(this.camera, quality, this.graphics.vegetationDensity, this.renderHeight);
      await yieldControl();
      if (stopped()) return false;
      // Changing preset can replace the sky and soil photographs. Warm the new
      // assets while the race is paused, before compiling the first riding view.
      if (warmGpSurfaces || this.outdoorMxSky) {
        if (this.photoSky.enabled)
          await this.photoSky.ready(this.presented.value[H.CLOUD], this.lighting);
        if (stopped()) return false;
        if (scannedGround.enabled) await scannedGround.ready();
        if (stopped()) return false;
      }
      await this.bikeShells.warmFieldDetails(() =>
        compileSceneTarget(
          this.renderer,
          this.scene,
          this.camera,
          this.composer.readBuffer,
          undefined,
          { cancelled: stopped, requireLinkedPrograms: gpField },
        ),
      );
      if (gpField && !stopped()) {
        this.gpuFrames.submittedFrame();
        await this.waitForPreparedFrame(stopped, yieldControl);
        if (heldView && !stopped()) {
          // Linking leaves shadows, material first use and post-processing until the
          // first full draw. Exercise those paths before the preference is written.
          // Both inputs contain exactly the same recorded pose and time.
          const frame = this.presented.value.slice();
          this.draw(frame, frame, 1, 0, false, heldView === 'replay', 0);
          await this.waitForPreparedFrame(stopped, yieldControl);
        }
      }
      complete = !stopped();
      return complete;
    } catch (error) {
      if (stopped()) return false;
      throw error;
    } finally {
      if (meadowChange) meadowChange.finish(complete);
      if (complete) {
        if (previous) this.releasePlanting(previous);
      } else {
        // Teardown owns the installed tier, but not the detached old one.
        // Otherwise restore exactly the paused scene that preceded this edit.
        if (this.disposed) {
          if (previous) this.releasePlanting(previous);
        } else {
          if (installed) this.circuit.installPlanting(previous);
          if (applied) {
            if (lostGpContext()) {
              // Preserve the last working selection without uploading to a lost device.
              this.preset = previousQuality;
              this.quality = detailTier(previousQuality);
              this.graphics = previousGraphics;
            } else {
              this.setQuality(previousQuality, previousGraphics);
            }
          }
          if (installed) this.invalidatePlanting();
        }
        if (next) this.releasePlanting(next);
      }
    }
  }
  /** Load only across the photographic/procedural boundary. The old tier
   * remains visible and owned until compilation of the replacement succeeds. */
  private async preparePlanting(preset: QualityPreset, cancelled: () => boolean) {
    if (this.showroomOnly || photoVegetationEnabled(preset) === !!this.circuit.photoLibrary)
      return null;
    if (photoVegetationEnabled(preset)) {
      const library = await loadVenueVegetation(this.renderer, this.circuit.track, preset);
      // Missing optional photographs retain the existing complete fallback.
      if (!library) return null;
      if (cancelled()) {
        library.dispose();
        return null;
      }
      return this.circuit.buildPlanting(library, null);
    }
    const authored =
      this.circuit.track.circuit.id === 'aurel' ? await loadAurelVegetation(cancelled) : null;
    if (cancelled()) {
      authored?.dispose();
      return null;
    }
    return this.circuit.buildPlanting(null, authored);
  }
  private releasePlanting(planting: CircuitPlanting) {
    if (planting.disposed) return;
    let failed = false;
    let failure: unknown;
    try {
      this.textures.unregister(planting.root);
    } catch (error) {
      failed = true;
      failure = error;
    }
    // Unregister restores map sources before reporting listener failures.
    // The detached tier still needs its own independent release attempt.
    try {
      disposeCircuitPlanting(planting);
    } catch (error) {
      if (!failed) throw error;
    }
    if (failed) throw failure;
  }
  private invalidatePlanting() {
    this.farShadowBaked = null;
    this.reflection.invalidate();
    this.scenePass.temporal.reset();
  }
  /** Apply synchronous rendering budgets. Live settings use prepareQuality so
   * quality-dependent assets are ready before these budgets are committed. */
  setQuality(preset: QualityPreset, options: GraphicsOptions = graphicsPreset(preset)) {
    this.preset = preset;
    const q = detailTier(preset);
    this.quality = q;
    this.graphics = this.ultra.deviceGraphics(validateGraphics(options, preset));
    const g = this.graphics;
    this.atmosphere.setEnabled(g.localFog);
    this.reflection.quality(g.mirrorQuality);
    this.circuit.wetReflection.setQuality(g.reflections === 'local' ? q : 'low');
    this.environment.highDetail = g.reflections === 'local';
    this.photoSky?.setQuality(
      preset,
      this.outdoorMxSky || this.circuit.formulaCourse?.root.visible === true,
    );
    scannedGround.attach(this.renderer, preset);
    setMxQuality(preset);
    this.renderer.shadowMap.enabled = g.shadowSize > 0;
    this.configureFarShadow();
    if (this.sun.shadow.mapSize.x !== g.shadowSize && g.shadowSize > 0) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapPass?.dispose();
      this.sun.shadow.mapPass = null;
      this.sun.shadow.mapSize.set(g.shadowSize, g.shadowSize);
      this.sun.shadow.needsUpdate = true;
    }
    this.bloom.enabled = g.bloom;
    this.motionBlur.setStrength(g.motionBlur);
    this.scenePass.setSamples(Math.min(g.msaa, this.renderer.capabilities.maxSamples));
    // FXAA only substitutes for missing multisampling. Applying it on top of
    // resolved MSAA blurs texture detail, which then invites artificial sharpening.
    this.fxaa.enabled = g.antialias && this.scenePass.samples === 0;
    this.scenePass.ambientOcclusion = g.ambientOcclusion;
    this.grade.enabled = g.filmGrade;
    this.scenePass.temporal.enabled = g.temporalAA;
    // Heat haze is a High-tier detail (ULTRA draws High-tier detail too).
    this.scenePass.setHeatHaze(q === 'high' ? this.heatHaze : null);
    // Stored only: lensEffects (post-lens), cockpitFov (camera-cockpit).
    this.circuit.crowd.visible = g.crowd;
    this.applyVegetationDensity();
    this.effects.enabled = g.particleDensity > 0;
    this.effects.density = g.particleDensity;
    this.textures.configure(
      g.textureSize,
      Math.min(g.anisotropy, this.renderer.capabilities.getMaxAnisotropy()),
    );
    this.ultra.configure(preset, g);
    this.resize();
  }
  resize() {
    this.exposure.reset();
    this.studioFrame.reset();
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    const size = bufferSize(
      w,
      h,
      Math.min(devicePixelRatio, 1.5) * this.graphics.resolutionScale,
      this.renderer.capabilities.maxTextureSize,
    );
    const ratio = Math.min(size.width / w, size.height / h);
    // Assigning a canvas size, even an unchanged one, discards its drawing
    // buffer and waits for queued GPU work; most settings changes resize with
    // the window and resolution unchanged.
    const current = this.renderer.getSize(new T.Vector2());
    if (current.x !== w || current.y !== h || this.renderer.getPixelRatio() !== ratio)
      this.renderer.setDrawingBufferSize(w, h, ratio);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    const actual = this.renderer.getDrawingBufferSize(new T.Vector2());
    this.renderWidth = actual.x;
    this.renderHeight = actual.y;
    this.fxaa.uniforms.resolution.value.set(1 / actual.x, 1 / actual.y);
  }
  setLivery(livery: Livery) {
    // Catalogue bodies take the edit too (entrant 0, once it differs from the
    // default identity); the Formula car below keeps its own flank skins.
    this.teamLivery = validateLivery(livery);
    this.vehicleBodies.setPlayerLivery(this.teamLivery);
    const car = this.playerCar;
    if (!car) return;
    car.setLivery(this.teamLivery);
    for (const material of car.reflectivePaint)
      if (material.map) this.textures.refresh(material.map);
    // The Formula livery still belongs to its car when a motorcycle is using
    // the slot. That hidden paint is excluded from the bike's venue capture.
    if (!this.bikeShells.motocrossPresentation(0) &&
        this.bikeShells.gpPresentation(0)?.definition.classId !== 'gp-bike')
      this.reflection.invalidate();
  }
  setPhoto(value: PhotoSettings | null, cars = this.cars.length) {
    const previous = this.photo;
    this.photo = value ? validatePhoto(value, cars) : null;
    if (previous?.view !== this.photo?.view || previous?.target !== this.photo?.target) {
      this.trackside.reset();
      this.composition.reset();
      this.exposure.reset();
    }
    if (this.photo?.backdrop === 'headquarters' && !this.headquarters) {
      this.headquarters = new HeadquartersStage();
      this.scene.add(this.headquarters.root);
      this.textures.register(this.headquarters.root);
      this.textures.configure(
        this.graphics.textureSize,
        Math.min(this.graphics.anisotropy, this.renderer.capabilities.getMaxAnisotropy()),
      );
    }
    if (this.photo?.depthOfField && !this.photoFocus) {
      // Gathers the scene pass's depth: no second scene render (D09).
      this.photoFocus = new DepthOfFieldPass(
        this.camera,
        photoLens(this.photo, this.photo.distance),
        this.scenePass.target.depthTexture!,
      );
      this.composer.insertPass(this.photoFocus, 1);
    }
    if (this.photoFocus) this.photoFocus.enabled = !!this.photo?.depthOfField;
    if (this.photo && this.photo.survey !== 'off') {
      this.geometrySurvey ??= new GeometrySurvey();
      if (!previous || previous.survey === 'off' || previous.target !== this.photo.target)
        this.geometrySurvey.dirty = true;
    }
    this.follow = this.photo?.target ?? 0;
    this.initialized = false;
    this.motionBlur.reset();
    this.audioView.reset();
    this.reflection.invalidate();
  }
  /** The briefing covers a completed riding view. Its removal can reveal that
   * exact image even before the first reliable GPU timing sample. After release,
   * only a slow GPU holds the gate while the first advancing packet arrives. */
  canReuseDirtGate(a: Float32Array, b: Float32Array, alpha: number, revealBriefing = false): boolean {
    const shown = this.presented.value;
    if (shown[H.TIME] !== 0 || (!revealBriefing && this.gpuFrames.completionLatencyMs < 250)) return false;
    if (
      this.follow !== 0 || this.mode !== this.renderedMode || this.presentedBackdrop !== 'circuit' ||
      this.lookX !== 0 || this.lookY !== 0 || !isMotocrossVenue(this.circuit.track)
    ) return false;
    if (!(alpha >= 0 && alpha <= 1) || a.length !== b.length || a[H.CARS] !== b[H.CARS]) return false;
    const gate = alpha === 1 ? b : a;
    if (gate[H.TICK] !== 0 || gate[H.TIME] !== 0 || gate.length !== shown.length) return false;
    if (alpha > 0 && alpha < 1) {
      // A Float32 packet stamped 1/30 s exceeds the double-precision display
      // delay by 1.7 ns. Resolve that round-off to the held endpoint.
      const span = b[H.TIME] - a[H.TIME];
      if (!(span > 0 && span * alpha <= 1e-8)) return false;
    }
    for (let i = 0; i < gate.length; i++) if (!Object.is(gate[i], shown[i])) return false;
    return true;
  }
  /** Called by the application's RAF loop before mutating presentation state. */
  canSubmitFrame(): boolean {
    return this.gpuFrames.ready();
  }
  /** Draw a transparent layer (dust, spray, smoke) after the scene draw, into the
   * scene target, with this frame's resolved depth sampleable through
   * `softParticleUniforms` (soft-particles.ts). The layer is called with
   * autoClear and the shadow-map update off and the same camera; returns the
   * unregister function. Low (no multisampling) gets hard edges. */
  addLateLayer(layer: LateLayer) {
    return this.scenePass.addLateLayer(layer);
  }
  /** Called immediately after draw; preserveDrawingBuffer is not required. */
  capturePhoto(): Promise<Blob> {
    // Called in the same presentation task: own the pixels before async PNG encoding.
    return captureRenderedCanvas(this.canvas);
  }
  changeCamera(mode?: CameraMode) {
    // The meter invalidates old-view reads while preserving adapted brightness.
    this.composition.reset();
    this.motionBlur.reset();
    this.audioView.reset();
    this.cameraClock.reset();
    const modes: CameraMode[] = ['chase', 'cockpit', 'pod', 'trackside'];
    this.mode = mode ?? modes[(modes.indexOf(this.mode) + 1) % modes.length];
    this.initialized = false;
    this.inertia.reset();
    this.viewOrientation.reset();
    this.motocrossCamera.reset();
    this.gpChaseDynamics.reset();
    this.trackside.reset();
    this.lookX = 0;
    this.lookY = 0;
    return this.mode;
  }
  reset() {
    this.reflection.invalidate();
    this.resetPresentationState();
  }
  private resetPresentationState() {
    this.circuit.startFinish.reset();
    this.exposure.reset();
    this.studioFrame.reset();
    this.composition.reset();
    this.motionBlur.reset();
    this.audioView.reset();
    this.cameraClock.reset();
    this.initialized = false;
    this.inertia.reset();
    this.viewOrientation.reset();
    this.motocrossCamera.reset();
    this.gpChaseDynamics.reset();
    this.trackside.reset();
    this.effectPlayback.reset();
    this.sampleCount = 0;
    this.sampleIndex = 0;
    this.follow = 0;
  }
  draw(
    a: Float32Array,
    b: Float32Array,
    alpha: number,
    dt: number,
    menu = false,
    replay = false,
    wallDelta = dt,
    pass: 'scene' | 'venue-probe' | 'venue-shadows' | 'held-colour' = 'scene',
  ) {
    const pregame = this.gridPresentationTime !== null && this.gridPresentationTime !== undefined;
    const cameraMode: CameraMode = pregame
      ? 'chase'
      : this.photo && this.photo.view !== 'orbit'
        ? this.photo.view
        : this.mode;
    const start = performance.now();
    dt = clamp(dt, 1 / 300, 0.08);
    this.frameMs = this.frameMs * 0.95 + wallDelta * 1000 * 0.05;
    this.fps = 1000 / this.frameMs;
    this.frameSamples[this.sampleIndex++ % 300] = wallDelta * 1000;
    this.sampleCount = Math.min(300, this.sampleCount + 1);
    const presented = this.presented.sample(a, b, alpha);
    this.setCars(b[H.CARS], presented);
    this.orbitTime += dt;
    const cameraDt = this.cameraClock.step(presented[H.TIME], menu && !this.photo);
    if (this.cameraClock.discontinuous) {
      // Exposure owns its own simulation clock and camera-cut generation.
      this.composition.reset();
      this.inertia.reset();
      this.viewOrientation.reset();
      this.motocrossCamera.reset();
      this.gpChaseDynamics.reset();
      this.trackside.reset();
      this.audioView.reset();
      this.initialized = false;
    }
    const time = presented[H.TIME],
      o = carBase(this.follow);
    const car = this.cars[this.follow],
      speed = presented[o + F.SPEED];
    const bikeFollow = !!this.bikeShells && BikeShells.isBike(presented, this.follow);
    const followedDefinition = vehicleAt(Math.round(presented[o + RACE_BASE + R.VEHICLE])),
      motocrossFollow =
        bikeFollow &&
        followedDefinition.classId === 'motocross' &&
        !!followedDefinition.bike?.offroad;
    this.circuit.setMotorcyclePresentation(bikeFollow, followedDefinition.classId === 'gp-bike');
    const gpGrid = gpGridForFrame(presented);
    const formulaGrid = !gpGrid && formulaGridForFrame(presented);
    this.circuit.setGrandPrixGrid(gpGrid, formulaGrid);
    if (this.circuit.formulaCourse?.root.visible)
      this.circuit.formulaCourse.gridCamera?.update(presented, this.follow);
    this.circuit.gpPitBoards?.update(presented);
    this.circuit.gpClassification?.update(presented);
    if (this.tyreEquipment && isGpCourse(this.circuit.track))
      this.tyreEquipment.root.visible = !gpGrid;
    // W1: a followed GP prototype gets the GP chase rig, lens and shutter.
    const gpFollow =
      bikeFollow && !motocrossFollow && followedDefinition.classId === 'gp-bike' && this.gpCamera;
    const bikeView =
      bikeFollow && !motocrossFollow
        ? (gpFollow ? gpChase : motorcycleChase)(
            presented[o + F.SPEED],
            presented[o + F.BRAKE],
            presented[o + BIKE_BASE + B.LEAN],
            this.reducedMotion,
          )
        : null;
    const chase = bikeView ?? (followedDefinition.drs ? FORMULA_CHASE : CHASE);
    // The followed car always uses the near mesh. Its articulated subject is
    // needed to solve this frame's camera; every car is posed exactly once.
    const roadBikeSubject = bikeFollow && !followedDefinition.bike?.offroad;
    if (!bikeFollow && !(car instanceof RoadBikeHost)) car.setLod(0, this.quality, true, !!this.photo);
    car.update(
      a,
      b,
      o,
      alpha,
      dt,
      time,
      (!this.photo || this.photo.view === 'cockpit') &&
        (!menu || !!this.photo) &&
        cameraMode === 'cockpit',
    );
    // Pose the subject before solving a first-frame or rewound photo. The
    // followed bike always selects the near LOD, regardless of camera range.
    const mxHelmetView = motocrossFollow && isMotocrossVenue(this.circuit.track) &&
      cameraMode === 'cockpit' && !this.reducedMotion && !pregame && !menu &&
      (!this.photo || this.photo.backdrop === 'circuit');
    if (mxHelmetView) {
      this.bikeShells.motocrossGround = this.circuit.offroad?.terrain ?? undefined;
      this.bikeShells.arenaGrid = this.circuit.offroad?.stadium?.lampGrid;
    }
    const subjectPosed = roadBikeSubject || mxHelmetView;
    if (subjectPosed)
      this.bikeShells.update(
        a,
        b,
        alpha,
        this.cars,
        this.camera,
        this.quality,
        this.follow,
        this.follow,
      );
    const followedBike = roadBikeSubject ? this.bikeShells.gpPresentation(this.follow) : null;
    const paint = followedBike && this.bikeShells.gpProbePaint(this.follow);
    let reflectionMaterials = this.reflectionMaterials[this.follow];
    if (paint) {
      this.vehicleProbeMaterials.length = 0;
      this.vehicleProbeMaterials.push(...paint, this.circuit.roadMaterial);
      reflectionMaterials = this.vehicleProbeMaterials;
    }
    if (this.reflectionFollow !== this.follow) {
      this.reflection.invalidate();
      this.reflectionFollow = this.follow;
    }
    // Per-vehicle cabin (cars loose ends 1): a catalogue machine's own eye,
    // onboard mount and lenses; the Formula car keeps its supplied cockpit.
    if (bikeFollow) this.bikeViewUp.set(0, 1, 0).applyQuaternion(car.root.quaternion);
    const cabin = (this.cabin = bikeFollow ? null : cabinFor(followedDefinition));
    // A returned dirt paddock retains its race renderer. Stage the selected
    // motorcycle exactly as on cold entry while the circuit stays available.
    const mxPaddock =
      menu && !this.photo && motocrossFollow && isMotocrossVenue(this.circuit.track);
    const studio =
      mxPaddock ||
      (menu && this.showroomOnly) ||
      (!!this.photo && this.photo.backdrop !== 'circuit');
    const illumination: LightingMode = studio ? 'day' : this.lighting;
    // W1: GP sessions get their own sky, air, key, display transform and grade
    // (gp-photographic-light.ts); every other session keeps the shared light.
    // Motocross on a terrain venue has its own daylight balance and grade
    // through the same terms (offroad/mx-photographic-light.ts).
    const gpDaylight = gpPhotographicActive(followedDefinition.classId, studio, illumination);
    const gpLook = gpDaylight
      ? this.gpLook
      : mxPhotographicActive(
            followedDefinition.classId,
            studio,
            illumination,
            !!this.circuit.offroad,
          )
        ? MX_PHOTOGRAPHIC
        : mxArenaActive(
              followedDefinition.classId,
              studio,
              illumination,
              // Only a supercross venue builds the stadium bowl.
              !!this.circuit.offroad?.stadium,
            )
          ? MX_ARENA_PHOTOGRAPHIC
          : null;
    if (this.photoSky) this.photoSky.clearDay = gpLook?.clearSky ?? null;
    const liquidRain = frameLiquidRain(presented);
    const weatherCover = clamp(presented[H.CLOUD], 0, 1);
    const sunSpread = gpDaylight ? gpSunShadowSpread(weatherCover, liquidRain) : 1;
    this.sun.shadow.radius = sunPenumbraScale(this.sun.shadow.camera, sunSpread);
    // A resident photograph supplies its own cloud distribution and horizon.
    const photoPalette =
      illumination === 'night' || studio
        ? null
        : (this.photoSky?.fogPalette(weatherCover, illumination) ?? null);
    const openDaySky = gpLook?.clearSky && illumination === 'day' && !photoPalette;
    const daylight = circuitLightState(
      openDaySky ? gpProceduralDayCover(weatherCover) : weatherCover,
      liquidRain,
      illumination,
    );
    if (photoPalette)
      [daylight.fogRed, daylight.fogGreen, daylight.fogBlue] = aerialFogColor(
        daylight.cover,
        liquidRain,
        illumination,
        photoPalette,
      );
    // Fog, dust and thunderstorm (weather-atmosphere.ts): scale and tint the
    // daylight for the obscuring air; clear air leaves it untouched.
    const air = weatherAtmosphere(
      presented,
      this.weatherAir,
      sceneryCover(this.circuit.meanFrozen),
    );
    if (!studio) adjustDaylight(daylight, air, illumination === 'night', illumination === 'sunset');
    if (this.night && !studio)
      this.nightFog.setRGB(daylight.fogRed, daylight.fogGreen, daylight.fogBlue);
    if (studio) {
      daylight.sun = 1.4;
      daylight.fill = 0.25;
      daylight.environment = 0.3;
    }
    if (gpLook) applyGpDaylight(daylight, gpLook);
    this.venueLighting.update(
      illumination !== 'day',
      car.root.position,
      illumination === 'sunset' ? 0.18 : 1,
      studio ? undefined : { extinctionPerKm: air.extinctionPerKm, dust: air.dust, snow: air.snow },
    );
    this.lightPools.update(studio ? 'day' : illumination, this.bloom.energyConserving);
    REAR_LAMP.gain = this.bloom.energyConserving ? REAR_LAMP_PHYSICAL_GAIN : 1;
    setBrandLedLighting(studio ? 'day' : illumination);
    applyCircuitLightPalette(this.sun, this.hemisphere, daylight.cover, illumination);
    if (!studio) tintLights(this.sun, this.hemisphere, air, illumination === 'sunset');
    if (gpLook) tintGpSun(this.sun.color, gpLook);
    this.sun.intensity = daylight.sun;
    this.hemisphere.intensity = daylight.fill;
    if (!studio && illumination !== 'night')
      applySurfaceBounce(
        this.hemisphere, this.sun, lightingDirection(illumination),
        this.circuit.offroad ? 'earth' : 'asphalt', presented[H.WATER], daylight.environment,
      );
    this.scene.environmentIntensity = daylight.environment;
    // Sky fallback and already-lit local radiance have different gains.
    const specularIBL = setIblEnergy(daylight.environment, illumination, undefined, !studio);
    // A photographed dome keeps the physical sky's diffuse colour balance.
    const photoSaturation = studio
      ? null
      : (this.photoSky?.irradianceSaturation(
          daylight.cover,
          illumination,
          iblUniforms.apexSkyIrradianceSaturation.value,
        ) ?? null);
    if (photoSaturation !== null) iblUniforms.apexSkyIrradianceSaturation.value = photoSaturation;
    this.renderer.toneMappingExposure = daylight.exposure * 2 ** (this.photo?.exposure ?? 0);
    const fog = this.scene.fog as T.FogExp2;
    fog.density = daylight.fogDensity;
    // The local atmosphere's extinction: the sky's own air plus rain.
    fog.color.setRGB(daylight.fogRed, daylight.fogGreen, daylight.fogBlue);
    bindWeatherAtmosphere(air, {
      haze: daylight.haze,
      studio,
      fog,
      sky: this.sky.material,
      baseScaleHeight: AERIAL_PERSPECTIVE.scaleHeight,
    });
    // Catalogue night cities: urban skyglow on the dome and in the haze.
    const urban = illumination === 'night' && !studio && !!this.circuit.venueKit?.urban;
    this.sky.material.uniforms.urbanGlow.value = urban ? 1 : 0;
    if (urban) {
      urbanFogColor(fog.color);
      urbanFogColor(this.nightFog);
    }
    this.sky.material.uniforms.cloudCover.value = daylight.cover;
    this.sky.material.uniforms.skyRadiance.value = daylight.skyRadiance;
    this.sky.material.uniforms.nightAmount.value = illumination === 'night' ? 1 : 0;
    this.sky.material.uniforms.sunsetAmount.value = illumination === 'sunset' ? 1 : 0;
    this.sky.material.uniforms.sunPosition.value.copy(lightingDirection(illumination));
    // Moon, stars and twilight: the live ephemeris or the preset's fixed sky.
    bindSkyCelestial(this.sky.material, illumination);
    // The photographed sky over the dome (procedural where none is resident).
    this.photoSky?.bind(this.sky.material, weatherCover, illumination, false);
    // Clouds drift with presented simulation time: held by pause and replay.
    this.sky.material.uniforms.cloudDrift.value =
      (presented[H.TIME] * SKY_CLOUDS.driftPerSecond) % 1;
    this.target.copy(car.root.position);
    this.direction.set(0, 0, 1).applyQuaternion(car.root.quaternion);
    if (pregame) {
      const shot = gridBroadcastShot(
        this.gridPresentationTime!,
        this.gridReducedMotion,
        this.gridShot,
      );
      // Hard cut between shots: no motion-blur smear across the edit.
      if (shot.index !== this.gridShotIndex) this.motionBlur.reset();
      this.gridShotIndex = shot.index;
      this.camera.fov = shot.fov;
      this.desired.copy(shot.eye).applyQuaternion(car.root.quaternion).add(car.root.position);
      this.gaze.copy(shot.target).applyQuaternion(car.root.quaternion).add(car.root.position);
      this.gridFocus.copy(shot.focus).applyQuaternion(car.root.quaternion).add(car.root.position);
    } else if (this.photo?.view === 'orbit') {
      const offset = photoOffset(this.photo);
      // Read actual articulated world transforms after this snapshot's car update.
      // A close helmet photograph must orbit the helmet, not the chassis centre.
      if (followedBike) followedBike.photoAnchor(this.photo.focusSubject, this.gaze);
      else if (car instanceof RoadBikeHost) this.gaze.copy(car.root.position);
      else photoSubject(car, this.photo.focusSubject, this.gaze);
      this.desired
        .set(offset[0], offset[1] - 0.15, offset[2])
        .applyQuaternion(car.root.quaternion)
        .add(this.gaze);
      this.camera.fov = photoFov(this.photo.focalLength);
    } else if (menu && !this.photo) {
      // D29 showroom: low eye, long lens, slow orbit; the car sits right of the menu.
      // Dirt bikes retain their taller rider framing; road bikes use the
      // R2 motorcycle composition and cars retain the original showroom.
      const dirtBikeMenu = bikeFollow && !!followedDefinition.bike?.offroad,
        showroom = dirtBikeMenu
          ? MOTOCROSS_SHOWROOM
          : bikeFollow
            ? BIKE_SHOWROOM
            : showroomFor(followedDefinition.halfExtents[2] * 2),
        angle = showroom.angle + Math.sin(this.orbitTime * showroom.rate) * showroom.sway;
      // The machine sits in the middle of the strip the menu leaves free, and the camera backs
      // off just far enough that its whole length fits there (never closer than authored).
      // The drawn meshes' own extent, measured now and again every two seconds of orbit (the machine's
      // model can finish loading after its first frame); the collision box until then.
      // (A motorcycle is not the FormulaCar that holds its slot: measure the model that is drawn.)
      const drawn = bikeFollow ? (this.bikeShells?.drawnRoot(this.follow) ?? null) : car.root;
      const measureKey = `${drawn?.uuid ?? 'collision'}|${Math.floor(this.orbitTime / 2)}`;
      const collision = {
        halfWidth: followedDefinition.halfExtents[0],
        halfLength: followedDefinition.halfExtents[2],
      };
      if (this.showroomMeasure.key !== measureKey)
        this.showroomMeasure = {
          key: measureKey,
          box: drawn
            ? measureShowroomBox(drawn, collision)
            : {
                minX: -collision.halfWidth,
                maxX: collision.halfWidth,
                minZ: -collision.halfLength,
                maxZ: collision.halfLength,
              },
        };
      const box = this.showroomMeasure.box;
      // (The fit only changes with the lens, the machine, the aspect or the strip: cache it.)
      const fitKey = `${showroom.radius}|${showroom.fov}|${box.minX}|${box.maxX}|${box.minZ}|${box.maxZ}|${this.camera.aspect}|${this.showroomWindow?.left}|${this.showroomWindow?.right}`;
      if (this.showroomFit.key !== fitKey)
        this.showroomFit = {
          key: fitKey,
          radius: showroomRadius(showroom, box, this.camera.aspect, this.showroomWindow),
        };
      const radius = this.showroomFit.radius,
        shift = this.showroomWindow
          ? showroomShift(showroom, box, this.camera.aspect, this.showroomWindow, radius, angle)
          : showroom.shift;
      const span = showroomSpan(box, angle, radius, shift, showroom.fov, this.camera.aspect);
      this.showroomPlacement = {
        radius,
        shift,
        left: (span.left + 1) / 2,
        right: (span.right + 1) / 2,
        box,
        collision,
      };
      this.desired
        .set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)
        .applyQuaternion(car.root.quaternion)
        .add(this.target);
      const road =
        car.root.position.y - (bikeFollow ? followedDefinition.bike!.cgHeight : MENU_CAR_DATUM);
      this.desired.y = road + showroom.height;
      this.gaze.copy(this.target);
      this.gaze.y = road + showroom.aim;
      // Across-view direction (to the camera's right) from the view azimuth.
      this.temporary.subVectors(this.gaze, this.desired).setY(0).normalize();
      this.gaze.x += this.temporary.z * shift;
      this.gaze.z -= this.temporary.x * shift;
      this.camera.fov = showroom.fov;
    } else if (cameraMode === 'trackside') {
      // A GP motorcycle is framed as itself on a long lens, not as a car sphere.
      const composition = this.composition.update(
        presented,
        this.follow,
        gpFollow ? GP_TELEPHOTO.subjectRadius : undefined,
        followedDefinition.drs,
      );
      this.trackside.update(
        presented[o + F.S],
        composition.target,
        composition.velocity,
        cameraDt,
        this.camera.aspect,
        composition.radius,
        true,
        composition.visibility,
        gpFollow ? GP_TELEPHOTO : followedDefinition.drs ? FORMULA_TELEPHOTO : undefined,
      );
      this.desired.copy(this.trackside.position);
      this.gaze.copy(this.trackside.gaze);
      this.camera.fov = this.trackside.fov;
    } else {
      const seated = cameraMode === 'cockpit' || cameraMode === 'pod';
      if (seated) {
        // The eyes and chassis share the same presentation time. Sampling the
        // newer raw snapshot here made recoil precede the visible braking or
        // contact. A zero-time call only establishes the force baseline after
        // reset, so the first moving frame has a measured ramp to integrate.
        this.inertia.step(
          cameraDt,
          presented[o + F.G_LAT],
          presented[o + F.G_LONG],
          presented[o + F.G_VERT],
          presented[o + F.IMPACT],
          this.shake,
        );
        if (cabin) {
          if (cameraMode === 'cockpit') cabinEye(cabin, this.inertia.offset, this.desired);
          else mountEye(cabin, this.inertia.offset, this.desired);
          this.desired.applyQuaternion(car.root.quaternion).add(car.root.position);
        } else if (car.suppliedPlayer) {
          if (cameraMode === 'cockpit')
            cockpitEye(car.suppliedPlayer.eye, this.inertia.offset, this.desired);
          // T-cam: sit slightly above the authored airbox socket so the
          // helmet crown occupies the lower edge rather than the lower fifth.
          else
            this.desired
              .copy(car.suppliedPlayer.pod)
              .add(this.temporary.set(0, TCAM_LIFT_M, 0));
          this.desired.applyQuaternion(car.root.quaternion).add(car.root.position);
        } else {
          this.inertia.eye(
            car.root.position,
            car.root.quaternion,
            cameraMode === 'pod',
            this.desired,
          );
        }
        const orientation =
          cameraMode === 'pod' && !cabin && !bikeFollow
            ? car.root.quaternion
            : this.viewOrientation.update(car.root.quaternion, cameraDt);
        if (cabin)
          cabinDirection(cameraMode === 'cockpit' ? cabin.cockpit : cabin.mount, this.direction);
        else if (cameraMode === 'cockpit' && car.suppliedPlayer) cockpitDirection(this.direction);
        else this.direction.set(0, cameraMode === 'pod' ? TCAM_PITCH : -0.035, 1);
        this.direction.applyQuaternion(orientation).normalize();
        this.gaze.copy(this.desired).addScaledVector(this.direction, 40);
        // Resolve the instrument socket and helmet horizon from this presented bike.
        if (bikeFollow) {
          this.bikeShells.onboard(
            car.root,
            this.desired,
            this.direction,
            cameraMode === 'pod',
            followedDefinition,
            this.bikeViewUp,
            this.reducedMotion,
            presented,
            this.follow,
            mxHelmetView ? this.bikeShells.motocrossPresentation(this.follow) : undefined,
          );
          this.gaze.copy(this.desired).addScaledVector(this.direction, 40);
        }
      } else if (motocrossFollow) {
        if (!this.initialized) this.motocrossCamera.reset();
        const offroad = o + OFFROAD_BASE;
        this.motocrossCamera.update(cameraDt, this.circuit.track, {
          anchor: this.target,
          heading: Math.atan2(this.direction.x, this.direction.z),
          velocityX: presented[o + F.VX],
          velocityZ: presented[o + F.VZ],
          s: presented[o + F.S],
          speed: presented[o + F.SPEED],
          cgHeight: followedDefinition.bike!.cgHeight,
          lean: presented[o + BIKE_BASE + B.LEAN],
          airborne: presented[offroad + O.AIRBORNE] > 0.5,
          airTime: presented[offroad + O.AIR_TIME],
          landingSpeed: presented[offroad + O.LANDING_SPEED],
          bottom: presented[offroad + O.BOTTOM],
          motion: this.shake,
        });
        this.desired.copy(this.motocrossCamera.eye);
        this.gaze.copy(this.motocrossCamera.gaze);
      } else {
        // Close, low chase framing: the car fills more of the lower centre and
        // the horizon sits nearer mid-frame, as in modern broadcast-style games.
        // The rig follows heading and a bounded pitch but never roll, so a
        // spinning or overturned car cannot swing the camera under the road.
        const roadPreview =
          followedDefinition.classId === 'gp-bike' &&
          presented[o + BIKE_BASE + B.STATE] === 0 &&
          !presented[o + F.IN_PIT]
            ? this.gpRoadPreview.read(
                this.circuit.track,
                presented[o + F.S],
                presented[o + F.LATERAL],
                speed,
                Math.atan2(this.direction.x, this.direction.z),
                this.reducedMotion,
              )
            : null;
        const pitch = roadPreview?.pitch ?? Math.asin(clamp(this.direction.y, -0.4, 0.4));
        if (bikeView && roadPreview)
          bikeView.yaw = T.MathUtils.lerp(bikeView.yaw, roadPreview.yaw, 0.7);
        this.chaseBasis.setFromEuler(
          this.chaseEuler.set(-pitch, Math.atan2(this.direction.x, this.direction.z), 0, 'YXZ'),
        );
        // In the pit box the rig rises over the crew into a three-quarter view.
        const phase = presented[o + F.PIT_PHASE];
        const boxed =
          !bikeFollow &&
          ((phase >= 2 && phase <= 5) ||
            ((phase === 1 || phase === 6) && Math.abs(speed) < CHASE_PIT.speed));
        if (!this.initialized || menu || this.photo || pregame) this.pitView = boxed ? 1 : 0;
        else if (cameraDt > 0)
          this.pitView +=
            ((boxed ? 1 : 0) - this.pitView) * -Math.expm1(-cameraDt / CHASE_PIT.ease);
        const pit = this.pitView * this.pitView * (3 - 2 * this.pitView);
        // Garage side in the chase frame (+1: the car's local +X).
        let garage = 0;
        if (pit > 0) {
          const track = this.circuit.track;
          track.nearest(this.target.x, this.target.z, this.pitPoint);
          this.pitSide.set(1, 0, 0).applyQuaternion(this.chaseBasis);
          garage =
            Math.sign(track.boxLateral()) *
              Math.sign(this.pitPoint.nx * this.pitSide.x + this.pitPoint.nz * this.pitSide.z) || 1;
        }
        const yaw = (pit * CHASE_PIT.yawDeg * Math.PI) / 180,
          height = T.MathUtils.lerp(
            chase.height + speed * chase.heightPerMS,
            CHASE_PIT.height,
            pit,
          ),
          distance = T.MathUtils.lerp(
            chase.distance + speed * chase.distancePerMS,
            CHASE_PIT.distance,
            pit,
          );
        this.desired
          .set(-garage * distance * Math.sin(yaw), height, -distance * Math.cos(yaw))
          .applyQuaternion(this.chaseBasis)
          .add(this.target);
        this.direction
          .set(Math.sin(bikeView?.yaw ?? 0), 0, Math.cos(bikeView?.yaw ?? 0))
          .applyQuaternion(this.chaseBasis);
        this.gaze
          .copy(this.target)
          .addScaledVector(
            this.direction,
            T.MathUtils.lerp(chase.lookAhead, CHASE_PIT.lookAhead, pit),
          );
        this.gaze.y += T.MathUtils.lerp(chase.lookLift, CHASE_PIT.lookLift, pit);
        if (followedDefinition.drs && !this.reducedMotion && !menu && !this.pitView && !boxed) {
          this.formulaSightline.apply(
            this.circuit.track, presented[o + F.S], presented[o + F.LATERAL], speed, this.direction, this.gaze,
          );
          if (!this.photo && !pregame) {
            formulaBoomLoad(
              this.temporary, speed, presented[o + F.G_LAT], presented[o + F.G_LONG], this.shake,
            );
            this.desired.add(this.temporary.applyQuaternion(this.chaseBasis));
          }
        }
        if (gpFollow && !menu && !this.photo && !pregame) {
          // Bounded load response (pull-back on drive, close-in and forward
          // pitch on braking) and fine high-speed vibration, in the rig frame.
          const d = this.gpChaseDynamics.update(
            cameraDt,
            presented[o + F.G_LONG],
            speed,
            time,
            this.shake,
            this.reducedMotion,
          );
          this.desired.add(
            this.temporary.set(d.eyeX, d.eyeY, -d.distance).applyQuaternion(this.chaseBasis),
          );
          this.gaze.add(
            this.temporary
              .set(d.gazeX, d.gazeY - d.pitch * chase.lookAhead, 0)
              .applyQuaternion(this.chaseBasis),
          );
        }
      }
      if (this.lookX || this.lookY) {
        this.direction
          .set(Math.sin(this.lookX), this.lookY, Math.cos(this.lookX))
          .applyQuaternion(car.root.quaternion);
        this.gaze.copy(this.desired).addScaledVector(this.direction, 30);
      }
      this.camera.fov =
        bikeFollow && seated
          ? bikeOnboardFov(
              speed, followedDefinition, cameraMode === 'pod', this.camera.aspect,
            )
          : cabin && seated
            ? cameraMode === 'cockpit'
              ? cabinFov(cabin, this.graphics.cockpitFov)
              : mountFov(cabin, speed)
            : cameraMode === 'cockpit'
              ? // The Graphics "Cockpit field of view" setting belongs to the player's cockpit, the
                // original APX-01's procedural one (a product build) as much as the owner-supplied
                // model's; only the T-cam keeps its own lens.
                cockpitFov(this.graphics.cockpitFov)
              : cameraMode === 'chase'
                ? motocrossFollow
                  ? this.motocrossCamera.fov
                  : chase.fov + Math.min(chase.fovGain, Math.abs(speed) * 0.06)
                : tcamFov(speed);
    }
    this.ribbonClearance.restore(this.camera.position);
    if (!this.initialized || cameraMode !== 'chase' || menu || this.photo || pregame) {
      this.camera.position.copy(this.desired);
      this.velocity.set(0, 0, 0);
      this.initialized = true;
    } else {
      advanceChaseSpring(
        this.camera.position, this.velocity, this.desired, 15, cameraDt,
        this.temporary.subVectors(this.target, this.previousAnchor), this.previousBoom,
      );
    }
    if (cameraMode === 'chase') this.previousBoom.copy(this.desired);
    if (
      motocrossFollow &&
      cameraMode === 'chase' &&
      this.photo?.view !== 'orbit' &&
      !menu &&
      !pregame
    ) {
      // The horizontal orbit uses the world spring. The MX rig owns the
      // vertical channel so raw chassis heave cannot shake the lens a second time.
      this.velocity.y = 0;
      this.motocrossCamera.settleEye(
        this.camera.position,
        this.target,
        this.circuit.track,
        followedDefinition.bike!.cgHeight,
        cameraDt,
      );
    }
    this.previousAnchor.copy(this.target);
    this.camera.up.set(0, 1, 0);
    if (
      (!this.photo || this.photo.view !== 'orbit') &&
      (!menu || !!this.photo) &&
      (cameraMode === 'cockpit' || cameraMode === 'pod')
    ) {
      this.temporary.set(0, 1, 0).applyQuaternion(car.root.quaternion);
      this.camera.up.lerp(this.temporary, 0.2).normalize();
    }
    if (bikeFollow && (!menu || !!this.photo) && (!this.photo || this.photo.view !== 'orbit')) {
      // Chase and helmet mounts use their own roll response.
      this.temporary.set(0, 1, 0).applyQuaternion(car.root.quaternion);
      if (cameraMode === 'chase') {
        if (motocrossFollow && !pregame) this.camera.up.copy(this.motocrossCamera.up);
        else
          this.camera.up
            .lerp(
              this.temporary,
              this.reducedMotion ? 0 : gpFollow ? GP_CHASE.roll : BIKE_CHASE_ROLL,
            )
            .normalize();
      } else if (cameraMode === 'cockpit' || cameraMode === 'pod')
        this.camera.up.copy(this.bikeViewUp);
    }
    if (
      cameraMode === 'chase' && !this.circuit.track.circuit.offroad &&
      !menu && !pregame && !this.photo && !presented[o + F.IN_PIT] &&
      !this.lookX && !this.lookY
    ) {
      this.ribbonClearance.constrain(
        this.circuit.track, presented[o + F.S], this.target,
        this.camera.position, this.gaze, this.camera.up,
      );
    }
    this.camera.lookAt(this.gaze);
    if (this.photo) this.camera.rotateZ((this.photo.roll * Math.PI) / 180);
    this.camera.updateProjectionMatrix();
    this.circuit.concreteBarriers?.update(this.camera, this.quality);
    this.circuit.steelGuardrails?.update(this.camera, this.quality);
    this.circuit.catchFence?.update(this.camera, this.quality);
    this.circuit.impactBarriers?.update(this.camera, this.quality);
    this.circuit.recoveryGates?.update(this.camera, this.quality);
    this.circuit.marshalPosts?.update(this.camera, this.quality);
    this.circuit.startGantry?.update(this.camera, this.quality);
    this.circuit.signalHardware?.update(this.camera, this.quality);
    this.circuit.trackBoards?.update(this.camera, this.quality);
    this.circuit.broadcastCameras?.update(this.camera, this.quality);
    this.circuit.venueKit?.update(this.camera, this.night, this.bloom.energyConserving);
    this.circuit.vegetation?.update(this.camera, this.quality);
    this.circuit.photoPlanting?.update(this.camera, this.preset, this.graphics.vegetationDensity, this.scenePass.target.height);
    this.circuit.quarry?.update(this.camera, this.quality);
    this.circuit.heroGarage?.update(this.camera, this.quality, illumination);
    if (this.tyreEquipment?.root.visible) this.tyreEquipment.update(this.camera, this.quality);
    this.wheelGunStorage?.update(this.camera);
    this.circuit.tyreBlankets?.update(this.camera, this.quality, illumination);
    if (this.circuit.heroGarage)
      this.circuit.tyreBlankets?.alignGarageWheels(this.circuit.heroGarage.spareWheelStorage);
    this.circuit.pitBuildingFrontage?.update(this.camera, this.quality, illumination);
    this.circuit.pitWallStation?.update(
      this.camera,
      this.quality,
      illumination,
      presented,
      this.photo ? 'HELD' : replay ? 'REPLAY' : menu ? 'STANDBY' : 'LIVE',
      !studio,
    );
    // A replay cut, follow change or photo lens must use the NEW view, not
    // last frame's camera. Choose the representation before posing it, since
    // reduced cars update only their active wheel/suspension representation.
    for (let id = 0; id < b[H.CARS]; id++) {
      if (id === this.follow) continue;
      const base = carBase(id);
      const distance = this.temporary
        .set(presented[base + F.X], presented[base + F.Y], presented[base + F.Z])
        .distanceTo(this.camera.position);
      const definition = vehicleAt(Math.round(presented[base + RACE_BASE + R.VEHICLE]));
      const slot = this.cars[id];
      if (definition.dynamicsKind !== 'bike' && !(slot instanceof RoadBikeHost))
        slot.setLod(
          definition.drs
            ? formulaRivalDistance(
                distance,
                this.camera.fov,
                this.camera.aspect,
                this.scenePass.target.height,
              )
            : detailDistance(distance, this.camera.fov, this.camera.aspect),
          this.quality,
          false,
        );
      this.cars[id].update(a, b, base, alpha, dt, time, false);
    }
    // Non-Formula definitions are drawn by their own procedural bodies;
    // motorcycles by their bike and rider shells.
    this.vehicleBodies?.update(a, b, alpha, this.cars, illumination !== 'day', {
      follow: this.follow,
      cockpit:
        (!this.photo || this.photo.view === 'cockpit') &&
        (!menu || !!this.photo) &&
        cameraMode === 'cockpit',
      camera: this.camera.position,
      detailDistance: cabinDetailDistance(this.quality),
    });
    const formulaBody = followedDefinition.drs
      ? this.vehicleBodies?.formulaProbeFor(this.follow)
      : null;
    if (formulaBody) {
      const { paint, accent } = formulaBody.materials;
      this.vehicleProbeMaterials.length = 0;
      this.vehicleProbeMaterials.push(paint, accent, this.circuit.roadMaterial);
      reflectionMaterials = this.vehicleProbeMaterials;
    }
    this.reflection.setSkyIntensity(reflectionMaterials, daylight.environment, specularIBL);
    // Select the followed model's real glass. Racing motorcycles have no
    // road mirrors. The showroom host can still carry Formula glass underneath.
    const bodyMirrors = this.vehicleBodies?.mirrorsFor(this.follow) ?? null;
    const bikeMirrors = followedBike?.rearViews;
    const surfaces = roadBikeSubject || motocrossFollow
      ? (bikeMirrors?.length === 2 ? bikeMirrors : this.noMirrorSurfaces)
      : (bodyMirrors?.surfaces ?? car.mirrors);
    if (surfaces !== this.mirrorSurfaces) {
      this.reflection.attachMirrors(surfaces);
      this.reflection.invalidate();
      this.mirrorSurfaces = surfaces;
    }
    this.mirrorRoot = followedBike?.root ?? bodyMirrors?.root ?? car.root;
    if (this.bikeShells) {
      this.bikeShells.motocrossGround = studio
        ? undefined
        : (this.circuit.offroad?.terrain ?? undefined);
      this.bikeShells.arenaGrid = studio ? undefined : this.circuit.offroad?.stadium?.lampGrid;
    }
    this.bikeShells?.update(
      a,
      b,
      alpha,
      this.cars,
      this.camera,
      this.quality,
      this.follow,
      undefined,
      subjectPosed ? this.follow : undefined,
      this.circuit.offroad || (roadBikeSubject && followedDefinition.classId === 'gp-bike')
        ? this.renderHeight : undefined,
    );
    this.bikeShells?.setFirstPerson(
      bikeFirstPersonView(cameraMode, menu, pregame, this.photo?.view) ? this.follow : -1,
    );
    this.ghost?.update(
      this.ghostActive && !replay && !menu && !this.photo ? this.ghostPose : null,
      this.camera,
      this.quality,
      time,
      dt,
    );
    this.safetyCar?.update(
      this.safetyCarActive && !menu ? this.safetyCarPose : null,
      this.camera,
      this.quality,
      time,
      dt,
    );
    shadowAnchor(
      this.target,
      this.sun.shadow.mapSize.x,
      this.sun.shadow.camera.right,
      this.sun.target.position,
      illumination,
    );
    this.sun.position.copy(this.sun.target.position).add(lightingDirection(illumination));
    this.sun.target.updateMatrixWorld();
    // Course officials read the worker state. Tyre shadows, dirt and gate
    // motion use the same continuous chassis time as the visible motorcycles.
    this.circuit.update(b, presented);
    this.circuit.offroad?.stadium?.audience.update(this.camera);
    this.circuit.startFinish.update(presented, this.camera, this.night, this.scenePass.target.height);
    this.atmosphere.update(presented, this.graphics.localFog && !studio);
    this.weatherPresentation.update(presented, !studio, this.circuit.meanFrozen);
    this.circuit.staff.update(
      presented,
      this.camera.position,
      (this.circuit.staff.placement === 'individual' || this.circuit.crowd.visible) &&
        !studio &&
        !menu,
    );
    if (!mxPaddock && this.circuit.crowd.visible)
      for (const cluster of this.circuit.crowdClusters)
        cluster.update(
          presented[H.TIME],
          this.camera.position,
          frameLiquidRain(presented),
          presented,
          this.camera.fov,
          this.camera.aspect,
          gpGrid,
          this.scenePass.target.height,
          formulaGrid,
        );
    this.circuit.gpSlipMarks?.show(presented[H.TIME], !menu && !studio);
    this.effectPlayback.update(presented, !menu, !replay);
    this.effects.setSignalLights(presented, !studio);
    this.debris.update(presented);
    this.pitCrew.update(
      presented,
      this.camera.position,
      !menu && !studio,
      this.camera.fov,
      this.camera.aspect,
    );
    this.gridPreparation.update(
      presented,
      this.camera.position,
      (!menu || !!this.photo) && !studio && !pregame && !this.gridPrepared,
      this.circuit.track,
    );
    this.gridPerformance?.update(
      presented,
      this.camera.position,
      pregame ? this.gridPresentationTime : null,
      this.circuit.track,
    );
    this.guide.update(presented, !menu && !this.photo && !pregame, this.colorblind);
    this.replayView = replay;
    this.engineeringView.update(this.engineering, b[H.TIME], this.debug, replay);
    // A GP prototype has no rear-view glass. Switching to its cockpit cannot
    // reveal a mirror feed or move the venue cubemap off the followed bike.
    const racingMotorcycle = motocrossFollow || followedDefinition.classId === 'gp-bike';
    this.reflection.beginFrame(
      menu ? this.orbitTime : presented[H.TIME],
      (!racingMotorcycle || surfaces.length > 0) &&
        (!this.photo || this.photo.view === 'cockpit') &&
        (!menu || !!this.photo) &&
        cameraMode === 'cockpit',
      // A delayed live Formula frame still follows the same car. Let the
      // staged cubemap finish while its previous complete map stays bound.
      (racingMotorcycle || followedDefinition.drs) && !menu && !this.photo && !replay,
      formulaGrid && !menu && !this.photo,
    );
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const studioView = `${cameraMode}:${this.follow}:${this.trackside.activeId}:${menu}:${pregame}`;
    this.studioFrame.update(presented, this.camera, this.sun, studioView);
    this.circuit.gpWindSleeve?.presentWorld(this.studioFrame.uniforms.studioWind.value);
    this.circuit.formulaCourse?.presentWind(this.studioFrame.uniforms.studioWind.value);
    for (const bank of this.circuit.gpRailUmbrellas)
      bank.presentWorld(liquidRain, this.studioFrame.uniforms.studioWind.value);
    this.audioView.update(
      this.camera,
      this.presented.value[H.TIME],
      cameraMode === 'trackside' ? this.trackside.activeId + 1 : 0,
      !menu && (cameraMode === 'cockpit' || cameraMode === 'pod'),
      this.follow,
    );
    this.eyeLocal.copy(this.camera.position);
    car.root.worldToLocal(this.eyeLocal);
    this.renderer.info.reset();
    this.drawLedger.begin();
    this.gpuTimer.begin();
    const originalOverride = this.scene.overrideMaterial;
    const updateShadows = this.renderer.shadowMap.autoUpdate;
    // World matrices were solved once above for this frame. Every pass below
    // (shadow, mirror, probe, wet plane, scene) would otherwise re-walk and
    // recompose the entire graph inside renderer.render(). Passes that move
    // something (stages, probe and reflection cameras) update it themselves.
    this.scene.matrixWorldAutoUpdate = false;
    try {
      if (studio) {
        const road = this.circuit.track.at(presented[o + F.S], { ...this.circuit.track.points[0] });
        const stage =
          this.photo?.backdrop === 'headquarters' ? this.headquarters! : this.photoStage;
        stage.position(car.root, road.y);
        this.scenePresentation.begin(stage.background, true);
        this.scenePresentation.visibilityFor(stage.root, true);
        for (const group of [
          this.circuit.group,
          this.sky,
          this.venueLighting.root,
          this.effects.group,
          this.debris.mesh,
          this.gridPreparation.root,
          this.gridPerformance.root,
          this.pitCrew.root,
          this.engineeringView.group,
        ])
          this.scenePresentation.visibilityFor(group, false);
        for (const other of this.cars)
          if (other !== car) this.scenePresentation.visibilityFor(other.root, false);
      } else if (this.night) {
        this.scenePresentation.begin(this.venueLighting.nightBackground, false, this.nightFog);
        // Retain the real skydome and its recorded-cloud night shader.
      }
      // The wet-road reflection is re-rendered for this camera below; until then
      // the environment, probe and mirror passes must not sample last frame's.
      this.circuit.wetReflection.suspend();
      // Include weather-driven environment captures in real GPU/draw metrics.
      this.drawLedger.mark('environment');
      if (
        !mxPaddock &&
        this.circuit.construction.ready &&
        this.farShadowBaked !== `${illumination}${skySunKey()}`
      )
        this.bakeFarShadow(illumination);
      this.environment.update(this.renderer, this.scene, daylight.cover, illumination);
      let wheelWater = 0;
      for (let wheel = 0; wheel < 4; wheel++)
        wheelWater = Math.max(wheelWater, b[o + WHEEL_BASE + wheel * WHEEL_STRIDE + W.WATER]);
      const wetReflection = wheelWater > 0.04 || frameLiquidRain(b) > 0.01;
      const mxModel = motocrossFollow ? this.bikeShells.motocrossPresentation(this.follow) : undefined;
      if (mxModel) {
        this.vehicleProbeMaterials.length = 0;
        this.vehicleProbeMaterials.push(...mxModel.probeSurfaces, this.circuit.roadMaterial);
        reflectionMaterials = this.vehicleProbeMaterials;
      }
      this.refreshReflectionExclusions(car, !!followedBike || !!mxModel, followedDefinition.drs);
      this.drawLedger.mark('probe');
      this.reflection.updateProbe(
        this.renderer,
        this.scene,
        mxModel?.root ?? followedBike?.root ?? formulaBody?.root ?? car.root,
        reflectionMaterials,
        this.graphics.reflections === 'local' && !menu && !studio,
        wetReflection ? 0.55 : 1.5,
        this.sky.material.uniforms.probeSkyIntensity,
        motocrossFollow && !menu && !this.photo && !replay && !wetReflection
          ? mxStationaryProbeHolds(this.gpuFrames.completionLatencyMs) : 0,
        pass === 'venue-probe' && (formulaGrid || (motocrossFollow && isMotocrossVenue(this.circuit.track))),
      );
      if (pass === 'venue-probe') return;
      if (pass === 'venue-shadows') {
        this.farShadow.renderHeldShadows(this.renderer, this.scene, this.camera);
        return;
      }
      this.drawLedger.mark('mirrors');
      this.reflection.renderMirrors(
        this.renderer,
        this.scene,
        this.mirrorRoot ?? car.root,
        dt,
        this.camera.position,
      );
      this.drawLedger.mark('wet');
      // Planar reflection about the road under the followed car, only while the
      // track carries water; the film's own masks decide where it shows.
      const roadPoint = this.circuit.track.at(presented[o + F.S], this.wetPlanePoint);
      this.circuit.wetReflection.update(
        this.renderer,
        this.scene,
        this.camera,
        roadPoint.y + roadPoint.bank * presented[o + F.LATERAL],
        !menu && !studio && (presented[H.WATER] > 0.02 || wetReflection) ? 1 : 0,
        gpGrid && this.circuit.track.gpEdges ? roadPoint : undefined,
      );
      this.drawLedger.mark('other');
      this.motionBlur.setStrength(
        this.reducedMotion ? 0 : this.graphics.motionBlur * (gpFollow ? GP_SHUTTER : 1),
        !this.photo && !menu,
      );
      // W1: the nearest GP wheels spin-blur with the shutter (velocity.ts).
      this.motionBlur.field.wheelCount = gpFollow
        ? gpMotionWheels(
            presented,
            this.camera.position.x,
            this.camera.position.y,
            this.camera.position.z,
            this.motionBlur.field.wheels,
          )
        : 0;
      this.motionBlur.prepareFrame(presented, this.camera, this.follow, cameraMode, replay);
      if (this.scenePass.heatHaze && !this.reducedMotion && !studio && !menu)
        this.heatHaze.update(
          presented,
          this.camera,
          studioUniforms.studioCarNow.value,
          studioUniforms.studioCarCount.value,
          presented[H.TIME],
          this.scenePass.target.height,
          gpFollow ? this.circuit.track : undefined,
          presented[o + F.S],
          illumination === 'day',
        );
      else this.heatHaze.clear();
      // D29/D30: depth of field on the subject car (showroom, broadcast telephoto).
      const lens: SubjectLens | null =
        pregame && this.gridShot.maxblur > 0
          ? this.gridShot
          : gpFollow && !menu && !this.photo
            ? gpSubjectLens(cameraMode, this.camera.fov)
            : subjectLens(menu, !!this.photo, cameraMode, this.camera.fov);
      if (lens?.thinLens) {
        this.broadcastFocus ??= new DepthOfFieldPass(
          this.camera,
          { focus: 10, aperture: 0, maxblur: lens.maxblur },
          this.scenePass.target.depthTexture!,
          { thinLens: true },
        );
        if (!this.composer.passes.includes(this.broadcastFocus))
          this.composer.insertPass(this.broadcastFocus, 1);
        focusOnSubject(this.broadcastFocus, this.camera, this.target, lens, this.temporary);
        if (this.photoFocus && !this.photo?.depthOfField) this.photoFocus.enabled = false;
      } else if (lens) {
        this.photoFocus ??= new DepthOfFieldPass(
          this.camera,
          { focus: 10, ...lens },
          this.scenePass.target.depthTexture!,
        );
        if (!this.composer.passes.includes(this.photoFocus))
          this.composer.insertPass(this.photoFocus, 1);
        focusOnSubject(
          this.photoFocus,
          this.camera,
          pregame ? this.gridFocus : this.target,
          lens,
          this.temporary,
        );
      } else if (this.photoFocus && !this.photo?.depthOfField) this.photoFocus.enabled = false;
      if (this.broadcastFocus && !lens?.thinLens) this.broadcastFocus.enabled = false;
      if (this.photoFocus?.enabled && this.photo) {
        // Optical-axis depth, rather than Euclidean distance, matches the depth shader.
        this.camera.updateMatrixWorld();
        const depth = -this.temporary.copy(this.gaze).applyMatrix4(this.camera.matrixWorldInverse)
          .z;
        const lens = photoLens(this.photo, depth);
        for (const key of ['focus', 'aperture', 'maxblur'] as const)
          this.photoFocus.materialBokeh.uniforms[key].value = lens[key];
      }
      // The meter sees linear scene pixels; only the final output exposure adapts.
      // Photo exposure and studio lighting remain manual and exactly held.
      this.renderer.toneMappingExposure = this.exposure.prepare(
        presented[H.TIME],
        `${illumination}:${cameraMode}:${cameraMode === 'trackside' ? this.trackside.activeId : -1}:${this.follow}`,
        daylight.exposure * 2 ** (this.photo?.exposure ?? 0),
        this.graphics.autoExposure && !this.photo && !menu,
        METER_KEY[illumination],
      );
      // Grade + LUT, P11 bloom and lens effects (studio/lens-effects.ts).
      const lensOn = this.graphics.lensEffects && !menu && !studio && !this.photo;
      // D30: the photo studio's filter, vignette, grain and saturation (photo only).
      this.grade.photoOverride = this.photo
        ? photoGrade(GRADE_PROFILES[studio ? 'studio' : illumination], this.photo)
        : null;
      this.grade.sessionOverride =
        gpLook === MX_ARENA_PHOTOGRAPHIC
          ? MX_ARENA_GRADE
          : gpLook
            ? gpGradeProfile(illumination, gpLook)
            : null;
      // GP frames may use their own display transform (OutputPass reads it;
      // nothing else draws to the screen). Every other frame keeps the preset's.
      const toneMapper = gpLook?.toneMapper ?? this.graphics.toneMapper;
      this.renderer.toneMapping = TONE_MAPPING[toneMapper];
      this.grade.filmic = toneMapper !== 'aces';
      this.bloom.gpFloodlights =
        followedDefinition.classId === 'gp-bike' && illumination === 'night' && !studio;
      postLensFrame(
        this.grade,
        this.bloom,
        presented,
        studio ? 'studio' : illumination,
        lensOn,
        this.camera,
        cameraMode,
        speed,
        undefined,
        followedDefinition.drs ? o : undefined,
      );
      this.ultra.prepareFrame({
        presented,
        cars: this.cars,
        subject: this.target,
        cameraMode,
        lighting: illumination,
        studio,
        menu,
        sunSpread,
        photo: !!this.photo,
        replay,
        otherDof: !!this.photoFocus?.enabled || !!this.broadcastFocus?.enabled,
        cut: this.cameraClock.discontinuous,
      });
      this.drawLedger.mark('composer');
      // The camera and every rider are still at the identical gate snapshot.
      // Its preceding, completed depth submission owns this colour frame's maps.
      if (pass === 'held-colour') this.renderer.shadowMap.autoUpdate = false;
      const dressing = this.circuit.offroad?.dressing;
      const finishCamera = this.circuit.formulaCourse?.gridCamera;
      if (dressing) dressing.inCameraView(this.camera, () => this.composer.render());
      else if (
        finishCamera && cameraMode === 'trackside' && this.trackside.activeId === 0 && followedDefinition.drs
      )
        finishCamera.expose(this.camera.position, () => this.composer.render());
      else this.composer.render();
      this.ultra.afterFrame();
      this.drawLedger.mark('other');
      if (this.photo && this.photo.survey !== 'off' && this.geometrySurvey) {
        if (this.geometrySurvey.dirty)
          this.geometrySurvey.rebuild(
            [this.circuit.group, ...this.cars.filter((c) => c.root.visible).map((c) => c.root)],
            car.root.position,
          );
        this.geometrySurvey.render(
          this.renderer,
          this.camera,
          this.photo.survey === 'points' ? 1 : this.photo.split,
        );
      }
    } finally {
      // BokehPass temporarily installs a depth override; restore even on GPU failure.
      this.scene.overrideMaterial = originalOverride;
      this.renderer.shadowMap.autoUpdate = updateShadows;
      this.scene.matrixWorldAutoUpdate = true;
      this.scenePresentation.restore();
      this.gpuTimer.end();
      this.drawLedger.end();
    }
    this.gpuFrames.submittedFrame();
    this.renderedMode = cameraMode;
    this.presentedBackdrop = studio ? 'studio' : 'circuit';
    this.lastRenderCPUms = performance.now() - start;
    this.renderMs = this.renderMs * 0.9 + this.lastRenderCPUms * 0.1;
  }
  /** Rebuilt in place each frame (no allocation): the car set, follow target
   * and lazily loaded pit kits can change between frames. */
  /** Map size and planting density decide the far map; bake again only
   * when they change. */
  private configureFarShadow() {
    const g = this.graphics,
      size = Math.max(1024, g.shadowSize),
      inputs = `${g.shadowSize > 0}|${size}|${g.vegetationDensity}`;
    this.farShadow.setEnabled(g.shadowSize > 0, size);
    if (inputs !== this.farShadowInputs) this.farShadowBaked = null;
    this.farShadowInputs = inputs;
  }
  /** Compile every shadow caster's depth program while loading (see
   * FarShadow.warmCasters). */
  private warmShadowCasters(boundedDepth: boolean) {
    return this.farShadow.warmCasters(
      this.renderer,
      this.scene,
      this.sun,
      lightingDirection(this.lighting),
      this.farShadowBounds,
      boundedDepth,
    );
  }
  /** Bake the static far sun shadow for this lighting: no cars, people,
   * particles or moving equipment; groves and treelines cast into it only. */
  private applyVegetationDensity() {
    this.circuit.vegetationGroup.traverse((object) => {
      if (object instanceof T.InstancedMesh)
        object.count = Math.floor(object.userData.fullCount * this.graphics.vegetationDensity);
    });
  }
  private bakeFarShadow(illumination: LightingMode) {
    // Planting built after the last quality change still has its full count;
    // the map must hold the density its inputs say it does.
    this.applyVegetationDensity();
    const farCasters: T.Object3D[] = [];
    this.circuit.vegetationGroup.traverse((object) => {
      // Crown occlusion is already a projected ground term, never geometry
      // that blocks sunlight. Exclude it before submission: an unconditional
      // discard shader has no active colour output and is invalid for this
      // colour-backed WebGL2 shadow framebuffer on ANGLE.
      if (
        object instanceof T.InstancedMesh &&
        !object.castShadow &&
        object.userData.photoVegetation !== 'contact'
      )
        farCasters.push(object);
    });
    const movingMx: T.Object3D[] = [];
    if (this.circuit.offroad && isMotocrossVenue(this.circuit.track)) {
      this.circuit.offroad.appendCaptureExclusions(movingMx, 'static-shadow');
    }
    this.farShadow.bake(this.renderer, this.scene, {
      direction: lightingDirection(illumination),
      bounds: this.farShadowBounds,
      hidden: [
        ...movingMx,
        // Road motorcycles and their riders also live outside the car hosts.
        // Only the moving near map should project them as they leave the grid.
        this.bikeShells?.root,
        ...this.cars.map((car) => car.root),
        this.ghost?.root,
        this.pitCrew.root,
        this.gridPreparation.root,
        this.gridPerformance.root,
        this.debris.mesh,
        this.guide.mesh,
        this.engineeringView.group,
        this.effects.group,
        this.circuit.crowd,
        this.circuit.staff.root,
        this.circuit.tyreBlankets?.root,
        // GP fields replace the car racks. Their nearby dynamic shadow follows
        // their current visibility on a retained circuit after a field change.
        this.tyreEquipment && isGpCourse(this.circuit.track) ? this.tyreEquipment.root : undefined,
        ...this.circuit.crowdClusters.map((cluster) => cluster.root),
      ],
      farCasters,
      sun: this.sun,
    });
    this.farShadowBaked = `${illumination}${skySunKey()}`;
  }
  /** A rival 30 m behind fills a few dozen pixels of a 512 x 192 mirror, yet
   * the main view's LOD drew it at full detail (93 draws) in every pass. Each
   * mirror pass shows a rival at the detail its size in that feed calls for,
   * never more than the main view's, and the main view's LOD is restored. */
  private showMirrorDetail(camera: T.PerspectiveCamera, height: number) {
    this.circuit.startFinish.showFeedDetail(camera, height);
    for (const car of this.cars) {
      if (car instanceof RoadBikeHost || car.suppliedPlayer || !car.root.visible) continue;
      const distance = feedDetailDistance(
        car.root.position.distanceTo(camera.position),
        camera.fov,
        camera.aspect,
        height,
        this.renderHeight,
      );
      const previous = this.mirrorLevels.get(car) ?? car.lodLevel;
      const level = Math.max(car.lodLevel, carLod(distance, previous, this.quality, false));
      this.mirrorLevels.set(car, level);
      if (level === car.lodLevel) continue;
      car.showDetail(level);
      this.mirrorDetailShown.push(car);
    }
    // Catalogue bodies (their host representation is hidden) take the same
    // per-feed detail, and draw no cabin detail in a feed.
    this.vehicleBodies?.showFeedDetail((position, previous) =>
      carLod(
        feedDetailDistance(
          position.distanceTo(camera.position),
          camera.fov,
          camera.aspect,
          height,
          this.renderHeight,
        ),
        previous,
        this.quality,
        false,
      ),
    );
  }
  private restoreMirrorDetail() {
    this.circuit.startFinish.restoreFeedDetail();
    for (const car of this.mirrorDetailShown) car.showDetail(car.lodLevel);
    this.mirrorDetailShown.length = 0;
    this.vehicleBodies?.restoreFeedDetail();
  }
  private refreshReflectionExclusions(
    subject: FormulaCar | RoadBikeHost, motorcycleSubject = false, formulaSubject = false,
  ) {
    const smallDetail = [
      this.pitCrew.root,
      this.gridPreparation.root,
      this.gridPerformance.root,
      this.debris.mesh,
      this.guide.mesh,
      this.engineeringView.group,
      this.circuit.crowd,
      this.tyreEquipment?.root,
      this.circuit.tyreBlankets?.root,
      this.wheelGunStorage?.root,
    ];
    const probe = this.probeHidden,
      mirror = this.mirrorHidden;
    probe.length = 0;
    mirror.length = 0;
    for (const root of smallDetail)
      if (root) {
        probe.push(root);
        mirror.push(root);
      }
    // Mirrors keep rival cars and spray; the probe (paint/wet-road reflection
    // at 128 px) keeps static scenery only. The subject car is hidden by the probe itself.
    probe.push(this.effects.group);
    if (motorcycleSubject) probe.push(this.bikeShells.root);
    // The probe is a scene-only capture. Catalogue Formula cars sit under a
    // separate scene root from the APX hosts. Mirrors still draw the rivals.
    if (formulaSubject && this.vehicleBodies) probe.push(this.vehicleBodies.root);
    this.circuit.offroad?.appendCaptureExclusions(probe, 'probe');
    for (const other of this.cars) if (other !== subject) probe.push(other.root);
    if (this.ghost) {
      probe.push(this.ghost.root);
      mirror.push(this.ghost.root);
    }
    this.reflection.probeExclusions = probe;
    this.reflection.mirrorExclusions = mirror;
  }
  reviewHardware() {
    return reviewHardware(this.renderer.getContext());
  }
  visualDiagnostics() {
    const car = this.cars[this.follow];
    const wheel = new T.Vector3(0, 0.01, -0.025);
    if (car.suppliedPlayer) car.suppliedPlayer.screenWorld(wheel);
    else if (car instanceof RoadBikeHost) car.root.localToWorld(wheel);
    else car.steering.localToWorld(wheel);
    const distance = wheel.distanceTo(this.camera.position);
    const ray = new T.Raycaster(
      this.camera.position,
      wheel.clone().sub(this.camera.position).normalize(),
      0.001,
      distance + 0.005,
    );
    const visibleHit = ray
      .intersectObject(car.suppliedPlayer?.root ?? car.root, true)
      .find((hit) => {
        for (let object: T.Object3D | null = hit.object; object; object = object.parent)
          if (!object.visible) return false;
        return true;
      });
    const screenVisible = !!visibleHit && visibleHit.distance >= distance - 0.008;
    wheel.project(this.camera);
    const halo = new T.Vector3(0, 0.35, 0.64);
    car.root.localToWorld(halo);
    halo.project(this.camera);
    return {
      screenVisible,
      wheelProjection: wheel.toArray(),
      driver: car instanceof RoadBikeHost ? null : car.driver.diagnostics(),
      authoredBodywork: this.heroShells?.diagnostics() ?? null,
      rivalBodywork: this.rivalLevels?.map((asset) => asset.diagnostics()) ?? null,
      rivalCars: this.cars.map((car) => ({
        id: car.id,
        representation: car instanceof RoadBikeHost ? 'motorcycle-frame' : 'formula-body',
        level: car instanceof RoadBikeHost ? this.bikeShells.detailLevel(car.id) : car.lodLevel,
        supplied: !!car.suppliedPlayer,
        a61: car.root.userData.a61 !== null && car.root.userData.a61 !== undefined,
      })),
      authoredDriver: this.driverAsset?.diagnostics() ?? null,
      suppliedPlayer: car.suppliedPlayer?.diagnostics() ?? null,
      // Bounded CPU summary; no texture readback or per-person geometry walk.
      pitPersonnel: this.pitCrew.summary(),
      crowdPersonnel: {
        ...PEOPLE_ASSET,
        clusters: this.circuit.crowdClusters.length,
        population: this.circuit.crowdClusters.reduce((n, c) => n + c.levels[0].instanceMatrix.count, 0),
        // LOD selections, not a claim that off-frustum instances were drawn.
        selectedByLevel: [0, 1, 2, 3].map((level) =>
          this.circuit.crowdClusters.reduce(
            (n, c) => n + (c.levels[level].visible ? c.levels[level].count : 0),
            0,
          ),
        ),
      },
      pitCrews: this.pitCrew.activeCrews,
      // Draw-submission estimates by owner group for the main view, the local
      // probe's six faces and the two mirror cameras (profiling aid).
      census: (() => {
        const roots = [this.circuit.group, this.circuit.props, this.circuit.surfaces];
        const probeCameras = cubeCensusCameras(
          car.root.position.clone().add(new T.Vector3(0, 1.5, 0)),
          1600,
          this.reflection.probeLayers,
        );
        return {
          main: renderCensus(this.scene, [this.camera], roots).slice(0, 24),
          probe: renderCensus(this.scene, probeCameras, roots).slice(0, 24),
          // Pose the mirror cameras on the car first: they are only oriented
          // when a feed renders, and can lag far behind on slow frames.
          // Each feed with the detail its passes show.
          mirrors: mergeCensus(
            this.reflection.poseMirrorCameras(this.mirrorRoot ?? car.root, this.camera.position).map((camera) => {
              this.showMirrorDetail(camera as T.PerspectiveCamera, this.reflection.mirrorHeight);
              try {
                return renderCensus(this.scene, [camera], roots);
              } finally {
                this.restoreMirrorDetail();
              }
            }),
          ).slice(0, 24),
          // Casters inside the sun's shadow camera as of the last shadow pass.
          shadow: this.shadowProxies
            .withCasters(() => renderCensus(this.scene, [this.sun.shadow.camera], roots, true))
            .slice(0, 24),
        };
      })(),
      haloProjection: halo.toArray(),
      mirrors: this.reflection.diagnostics(this.renderer),
      particles: this.effects.diagnostics(),
    };
  }
  /** Copy unaveraged counters without allocating/sorting a debug snapshot. */
  readPerformanceMetrics(target: FrameMetrics) {
    target.renderCPUms = this.lastRenderCPUms;
    target.drawCalls = this.renderer.info.render.calls;
    target.triangles = this.renderer.info.render.triangles;
    target.gpuMs = this.gpuTimer.milliseconds;
    target.gpuSequence = this.gpuTimer.sampleSequence;
  }
  /** Cheap opt-in review counters. Frame identity comes from the SAME presented
   * snapshot/camera used by audio, car lights, spray and replay presentation. */
  readReviewMetrics(target: ReviewFrame) {
    this.readPerformanceMetrics(target);
    const frame = this.presented.value,
      b = carBase(this.follow);
    target.physicsMs = frame[H.STEP_MS];
    target.time = frame[H.TIME];
    target.s = frame[b + F.S];
    target.laps = frame[b + F.LAPS];
    target.x = this.camera.position.x;
    target.y = this.camera.position.y;
    target.z = this.camera.position.z;
    target.qx = this.camera.quaternion.x;
    target.qy = this.camera.quaternion.y;
    target.qz = this.camera.quaternion.z;
    target.qw = this.camera.quaternion.w;
    target.fov = this.camera.fov;
    target.rig = this.mode === 'trackside' ? this.trackside.activeId : -1;
    target.exposure = this.renderer.toneMappingExposure;
    target.textures = this.renderer.info.memory.textures;
    target.geometries = this.renderer.info.memory.geometries;
    target.programs = this.renderer.info.programs?.length ?? 0;
    target.nearCars = target.midCars = target.farCars = 0;
    for (const car of this.cars) {
      const bikeLevel = this.bikeShells.detailLevel(car.id);
      if (!car.root.visible && bikeLevel < 0) continue;
      const level = bikeLevel >= 0 ? bikeLevel : car instanceof RoadBikeHost ? -1 : car.lodLevel;
      if (level === 0) target.nearCars++;
      else if (level === 1) target.midCars++;
      else target.farCars++;
    }
    target.rain = frame[H.RAIN];
    target.cloud = frame[H.CLOUD];
    target.water = frame[H.WATER];
    target.mirrors = this.reflection.mirrorUpdates;
    target.probes = this.reflection.probeUpdates;
    readRaceReviewFrame(frame, this.follow, 0, this.pitCrew.actorCountFor(this.follow), target);
    target.sprayParticles = this.effects.activeSprayCountFor(target.leader);
  }
  reviewCar() {
    return this.follow;
  }
  stats() {
    const followedSlot = this.cars[this.follow];
    const player = this.playerCar;
    const info = this.renderer.info.render;
    const sorted = Array.from(this.frameSamples.subarray(0, this.sampleCount)).sort(
      (a, b) => a - b,
    );
    const slowCount = Math.ceil(sorted.length * 0.01);
    let slowTotal = 0;
    for (let i = sorted.length - slowCount; i < sorted.length; i++) slowTotal += sorted[i];
    return {
      presentationPurpose: this.showroomOnly ? 'showroom' : 'circuit',
      presentedBackdrop: this.presentedBackdrop,
      authoredBodywork: this.heroShells?.diagnostics() ?? null,
      rivalBodywork: this.rivalLevels?.map((asset) => asset.diagnostics()) ?? null,
      rivalCars: this.cars.map((car) => ({
        id: car.id,
        representation: car instanceof RoadBikeHost ? 'motorcycle-frame' : 'formula-body',
        level: car instanceof RoadBikeHost ? this.bikeShells.detailLevel(car.id) : car.lodLevel,
        supplied: !!car.suppliedPlayer,
        a61: car.root.userData.a61 !== null && car.root.userData.a61 !== undefined,
      })),
      authoredDriver: this.driverAsset?.diagnostics() ?? null,
      suppliedPlayer: this.cars[0]?.suppliedPlayer?.diagnostics() ?? null,
      // Bounded CPU summary; no texture readback or per-person geometry walk.
      pitPersonnel: this.pitCrew.summary(),
      crowdPersonnel: {
        ...PEOPLE_ASSET,
        clusters: this.circuit.crowdClusters.length,
        population: this.circuit.crowdClusters.reduce((n, c) => n + c.levels[0].instanceMatrix.count, 0),
        // LOD selections, not a claim that off-frustum instances were drawn.
        selectedByLevel: [0, 1, 2, 3].map((level) =>
          this.circuit.crowdClusters.reduce(
            (n, c) => n + (c.levels[level].visible ? c.levels[level].count : 0),
            0,
          ),
        ),
      },
      // Read-only presented state, not the newer live-worker frame during replay.
      pitState: {
        car: this.follow,
        time: this.presented.value[H.TIME],
        phase: this.presented.value[carBase(this.follow) + F.PIT_PHASE],
        clock: this.presented.value[carBase(this.follow) + F.PIT_CLOCK],
        speed: this.presented.value[carBase(this.follow) + F.SPEED],
        inPit: this.presented.value[carBase(this.follow) + F.IN_PIT],
        jackHeight: this.presented.value[carBase(this.follow) + F.JACK_HEIGHT],
        // A renderer rebuilt for another circuit has presented nothing yet.
        wheelOffsets: [0, 1, 2, 3].map((wheel) =>
          this.presented.value.length < carBase(this.follow) + CAR_STRIDE
            ? 0
            : serviceWheelOffset(
                this.presented.value[carBase(this.follow) + F.PIT_PHASE],
                this.presented.value[carBase(this.follow) + F.PIT_CLOCK],
                this.presented.value[
                  carBase(this.follow) + WHEEL_BASE + wheel * WHEEL_STRIDE + W.LOAD
                ],
              ),
        ),
      },
      // CPU-only rig diagnostics. suppliedRig is the active R06 player skeleton;
      // arms retains the legacy AI format and is not player evidence when suppliedRig is present.
      // Neither path raycasts the car or synchronously reads mirror pixels.
      driverPose: {
        car: this.follow,
        time: this.presented.value[H.TIME],
        wheelRadians:
          this.cars[this.follow].suppliedPlayer?.driverPose().wheelRadians ??
          (followedSlot instanceof RoadBikeHost ? 0 : followedSlot.steering.rotation.z),
        arms: followedSlot instanceof RoadBikeHost ? null : followedSlot.driver.diagnostics(),
        suppliedRig: this.cars[this.follow].suppliedPlayer?.driverPose() ?? null,
      },
      photo: this.photo ? { ...this.photo } : null,
      geometrySurvey: {
        count: this.geometrySurvey?.count ?? 0,
        candidates: this.geometrySurvey?.candidates ?? 0,
        active: !!this.photo && this.photo.survey !== 'off',
        source: 'rendered geometry; not LiDAR',
      },
      photoFocus: {
        enabled: this.photoFocus?.enabled ?? false,
        focus: this.photoFocus?.materialBokeh.uniforms.focus.value ?? null,
        // Which lens owns the pass: photo mode's own settings, or the subject
        // lens outside photo mode (D29 showroom, D30 broadcast telephoto).
        source: !this.photoFocus?.enabled ? 'off' : this.photo?.depthOfField ? 'photo' : 'subject',
      },
      // Trackside broadcast telephoto: thin lens on a 2/3-inch gate.
      broadcastFocus: {
        enabled: this.broadcastFocus?.enabled ?? false,
        focus: this.broadcastFocus?.materialBokeh.uniforms.focus.value ?? null,
        backgroundBlur: this.broadcastFocus?.materialBokeh.uniforms.lensK?.value ?? null,
      },
      night: this.night,
      guide: this.guide.diagnostics(),
      gridPreparation: this.gridPreparation.diagnostics(),
      gridPerformance: this.gridPerformance?.diagnostics() ?? null,
      venueLighting: this.venueLighting.diagnostics(),
      studioFrame: this.studioFrame.diagnostics(),
      environmentAssets: {
        ...this.circuit.environmentDiagnostics(),
        tyreEquipment: this.tyreEquipment?.diagnostics() ?? null,
      },
      playerPaint: player
        ? {
            primary: `#${player.paint.color.getHexString()}`,
            accent: `#${player.accent.color.getHexString()}`,
            lookdev: player.suppliedLookdev,
            flankSizes: player.reflectivePaint
              .filter((m) => m.map && m.userData.liverySide !== undefined)
              .map((m) => {
                const image = m.map!.image as HTMLCanvasElement;
                const pixel = image.getContext('2d')?.getImageData(0, 0, 1, 1).data;
                return {
                  width: image.width,
                  height: image.height,
                  corner: pixel ? Array.from(pixel) : [],
                };
              }),
          }
        : null,
      warmupFrames: this.warmupFrames,
      warmupRoadColour: this.warmupRoadColour,
      warmupDirtCockpitColour: this.warmupDirtCockpitColour,
      warmupGPCockpitColour: this.warmupGPCockpitColour,
      warmupFormulaCockpitColour: this.warmupFormulaCockpitColour,
      preparedDirtProbeStarts: this.preparedDirtProbeStarts,
      preparedGPProbeStarts: this.preparedGPProbeStarts,
      warmupPitPasses: this.warmupPitPasses,
      preparation: this.preparation.snapshot(),
      graphics: { ...this.graphics },
      renderWidth: this.renderWidth,
      renderHeight: this.renderHeight,
      construction: { ...this.circuit.construction.statistics },
      carLods: this.cars.map((car) => car instanceof RoadBikeHost ? this.bikeShells.detailLevel(car.id) : car.lodLevel),
      camera: this.renderedMode,
      requestedCamera: this.mode,
      presentedCamera: this.renderedMode,
      tracksideRig: this.trackside.activeId,
      tracksideCuts: this.trackside.cuts,
      broadcastOccluded: this.trackside.occluded,
      broadcastVisibilityCuts: this.trackside.visibilityCuts,
      broadcastSolidOccluders: this.circuit.sightlines.count,
      broadcastSubjectRadius: this.trackside.subjectRadius,
      broadcastFov: this.trackside.fov,
      broadcastSubjectScreenFraction: this.trackside.subjectScreenFraction,
      broadcastFramingFits: this.trackside.framingFits,
      broadcastVisibleSubjectSamples: this.trackside.subjectVisibleSamples,
      broadcastSubjectSampleCount: this.trackside.subjectSampleCount,
      broadcastSubjectWithinRange: this.trackside.subjectWithinRange,
      cameraLocalPosition: this.eyeLocal.toArray(),
      mirrorUpdates: this.reflection.mirrorUpdates,
      mirrorWidth: this.reflection.mirrorWidth,
      reflectionProbeUpdates: this.reflection.probeUpdates,
      reflectionProbe: this.reflection.probeDiagnostics,
      reflectionProbeDetailOmitted: this.reflection.probeDetailOmitted,
      shadowCasters: this.shadowProxies.count,
      farShadow: this.farShadow.diagnostics(),
      shadowCasterBytes: this.shadowProxies.bytes,
      skyEnvironmentUpdates: this.environment.captures,
      photoSky: this.photoSky?.diagnostics() ?? null,
      scannedGround: scannedGround.diagnostics(),
      lighting: this.lighting,
      vegetationTrees: this.circuit.vegetationGroup.userData.treeCount,
      photoVegetation: this.circuit.photoPlanting?.diagnostics() ?? null,
      infrastructureDetail: this.circuit.infrastructureDiagnostics(),
      startingGrid: this.circuit.startingGridDiagnostics(),
      trackInfrastructure: {
        drains: this.circuit.trackInfrastructure.drains.length,
        marshalPosts: this.circuit.staff.posts.length,
        utilities: this.circuit.trackInfrastructure.utilities.length,
        cameras: this.circuit.trackInfrastructure.cameras.length,
      },
      localProbeActive: this.reflection.localProbeActive,
      reflectionSubject: this.reflectionFollow,
      cabin: this.cabin
        ? {
            vehicle: this.cabin.id,
            family: this.cabin.family,
            eye: this.cabin.eye,
            mount: this.cabin.mount.kind,
            cockpitFov: this.cabin.cockpit.fov,
          }
        : null,
      reflectionIntensity:
        this.vehicleBodies?.formulaProbeFor(this.follow)?.materials.paint.envMapIntensity ??
        this.reflectionMaterials[this.follow]?.[0]?.envMapIntensity ?? null,
      visibleSkyIntensity: this.sky.material.uniforms.probeSkyIntensity.value,
      motionBlur: this.motionBlur.diagnostics(),
      scenePass: this.scenePass.diagnostics(),
      grade: this.grade.enabled ? this.grade.profile : 'off',
      automaticExposure: this.exposure.diagnostics(),
      localAtmosphere: this.atmosphere.diagnostics(),
      weatherPresentation: this.weatherPresentation.diagnostics(),
      raceComposition: this.composition.diagnostics(),
      gpuFrameQueue: this.gpuFrames.diagnostics(),
      gpuMilliseconds: this.gpuTimer.milliseconds,
      gpuTimerSupported: this.gpuTimer.supported,
      fps: this.fps,
      frameMs: this.frameMs,
      p1FPS: slowTotal ? (1000 * slowCount) / slowTotal : 0,
      renderCPUms: this.renderMs,
      drawCalls: info.calls,
      triangles: info.triangles,
      // Per-phase attribution of the same completed frame's counters.
      drawBreakdown: this.drawLedger.snapshot(),
      // ULTRA modules: per-pass draws, fetch estimates and GPU timestamps.
      ultra: this.ultra.diagnostics(),
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
    };
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    // A failed owner must not strand the remaining targets on this terminal
    // renderer. Revoke ownership first, finish independent cleanup, then retain
    // the original failure (including a non-Error thrown value).
    let failed = false;
    let failure: unknown;
    const release = (dispose: () => void) => {
      try {
        dispose();
      } catch (error) {
        if (!failed) {
          failed = true;
          failure = error;
        }
      }
    };
    release(() => scannedGround.detach(this.renderer));
    // Stop new decoder work now; pending ground roles finish before their
    // worker pool is released, so resident sets survive a circuit switch.
    release(() => {
      void disposeTextureLoaders(this.renderer).catch((error) => {
        // The synchronous teardown cannot return a later decoder failure.
        // Keep it diagnostic instead of raising a global unhandled rejection.
        console.warn('Circuit texture loader cleanup failed:', error);
      });
    });
    // Restore immutable source images before any asset owner closes its bitmap.
    release(() => this.textures.dispose());
    release(() => this.bikeShells.disposeAll());
    release(() => this.gridPreparation.dispose());
    // Each kit removes its owned root before the generic scene disposer, so
    // source, cloned templates, atlas maps and all LODs are released once.
    release(() => this.circuit.concreteBarriers?.dispose());
    release(() => this.circuit.steelGuardrails?.dispose());
    release(() => this.circuit.catchFence?.dispose());
    release(() => this.circuit.impactBarriers?.dispose());
    release(() => this.circuit.recoveryGates?.dispose());
    release(() => this.circuit.marshalPosts?.dispose());
    release(() => this.circuit.startGantry?.dispose());
    release(() => this.circuit.signalHardware?.dispose());
    release(() => this.circuit.trackBoards?.dispose());
    release(() => this.circuit.broadcastCameras?.dispose());
    release(() => this.circuit.disposePlanting());
    // The venue owns queued/detached builds and quality listeners as well as
    // visible meshes. It detaches its roots before the generic scene traversal.
    release(() => this.circuit.offroad?.dispose());
    release(() => this.circuit.quarry?.dispose());
    release(() => this.circuit.secondaryStands.dispose());

    if (this.circuit.tyreBlankets && !this.circuit.tyreBlankets.root.parent)
      release(() => this.circuit.tyreBlankets?.dispose());
    release(() => this.releaseCarTemplates().dispose());
    release(() => this.suppliedPlayerAsset?.dispose());
    release(() => this.tyreEquipment?.dispose());
    if (this.circuit.heroGarage && !this.circuit.heroGarage.root.parent)
      release(() => this.circuit.heroGarage?.dispose());
    if (this.circuit.pitWallStation && !this.circuit.pitWallStation.root.parent)
      release(() => this.circuit.pitWallStation?.dispose());
    if (this.circuit.pitBuildingFrontage && !this.circuit.pitBuildingFrontage.root.parent)
      release(() => this.circuit.pitBuildingFrontage?.dispose());
    this.cars.forEach((car) => release(() => car.suppliedPlayer?.disposeAnimation()));
    release(() => this.circuit.wetReflection.dispose());
    release(() => this.ghost?.dispose());
    release(() => this.pitCrew.dispose());
    release(() => this.gridPerformance.dispose());
    release(() => this.reflection.dispose());
    release(() => this.shadowProxies.dispose());
    release(() => this.farShadow.dispose());
    // LightShadow owns these targets; WebGLRenderer.dispose() does not.
    release(() => this.sun.shadow.dispose());
    release(() => this.gpuTimer.dispose());
    release(() => this.gpuFrames.dispose());
    release(() => this.motionBlur.dispose());
    release(() => this.exposure.dispose());
    release(() => this.weatherPresentation.dispose());
    release(() => this.photoFocus?.dispose());
    release(() => this.broadcastFocus?.dispose());
    release(() => this.geometrySurvey?.dispose());
    release(() => this.bloom.dispose());
    // EffectComposer releases its own buffers, but not the registered passes.
    release(() => this.outputPass.dispose());
    release(() => this.fxaa.dispose());
    release(() => this.scenePass.dispose());
    release(() => this.grade.dispose());
    release(() => this.ultra.dispose());
    const geometries = new Set<T.BufferGeometry>(),
      textures = new Set<T.Texture>();
    release(() => this.debris.dispose());
    let materials = new Set<T.Material>();
    release(() => {
      materials = this.circuit.disposalMaterials();
    });
    const skeletons = new Set<T.Skeleton>();
    this.scene.traverse((o) => {
      if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
      // Instance attributes are owned by the object, not its shared geometry.
      // Release them before disposing the renderer's WebGL bookkeeping.
      if (o instanceof T.InstancedMesh) release(() => o.dispose());
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
        geometries.add(o.geometry);
        if (o instanceof T.Mesh) {
          if (o.customDepthMaterial) materials.add(o.customDepthMaterial);
          if (o.customDistanceMaterial) materials.add(o.customDistanceMaterial);
        }
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          materials.add(m);
        }
      }
    });
    for (const material of materials)
      for (const value of Object.values(material))
        if (value instanceof T.Texture) textures.add(value);
    for (const skeleton of skeletons) release(() => skeleton.dispose());
    for (const g of geometries) release(() => g.dispose());
    for (const m of materials) release(() => m.dispose());
    for (const t of textures) release(() => disposeSceneTexture(t));
    release(() => this.circuit.stateTexture.dispose());
    release(() => this.environment.dispose());
    release(() => this.photoSky?.dispose());
    release(() => this.composer.dispose());
    release(() => this.renderer.dispose());
    if (failed) throw failure;
  }
}
