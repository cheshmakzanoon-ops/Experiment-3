import { FormulaCourse } from './formula-course.ts';
import { TERRAIN_SIZE, terrainSegments, terrainSurface } from './terrain-surface.ts';
import { GpClassification } from './venue-kit/gp-classification.ts';
import { GpPitBoards } from './venue-kit/gp-pit-boards.ts';
import { buildGpFarmsteads } from './venue-kit/gp-farmsteads.ts';
import { buildGpGarageEquipment } from './venue-kit/gp-garage-equipment.ts';
import { SecondaryGrandstands } from './secondary-grandstands.ts';
import type { AurelQuarryKit } from './aurel-quarry.ts';
import type { AurelVegetationKit } from './aurel-vegetation.ts';
import { PhotoPlanting } from './vegetation/planting.ts';
import type { VegetationLibrary } from './vegetation/library.ts';
import { disposeCircuitPlanting, type CircuitPlanting } from './vegetation/ownership.ts';
import { SPECIES } from './vegetation/species.ts';
import { skyPaletteFor } from './assets/sky-catalogue.ts';
import type { TrackSignalHardwareKit } from './track-signal-hardware.ts';
import type { TrackBoardsKit } from './track-boards.ts';
import type { BroadcastCamerasKit } from './broadcast-cameras.ts';
import { infrastructureIdentity } from './track-infrastructure-diagnostics.ts';
import type { ConcreteBarrierKit } from './concrete-barriers.ts';
import { guardrailRole, type SteelGuardrailKit } from './steel-guardrails.ts';
import type { CatchFenceKit } from './catch-fence.ts';
import { impactBarrierRole, type ImpactBarriersKit } from './impact-barriers.ts';
import type { RecoveryGatesKit } from './recovery-gates.ts';
import type { MarshalPostsKit } from './marshal-posts.ts';
import type { StartGantryKit } from './start-gantry.ts';
import { StartFinishVenue } from './start-finish-venue.ts';
import { type PitBuildingFrontage } from './pit-building-frontage.ts';
import { buildPitTimingDesks, timingDeskLivery } from './pit-timing-desks.ts';
import { buildGalleryObservers } from './gallery-observers.ts';
import { PitWallStation, pitWallPlacement } from './pit-wall-station.ts';
import { HERO_GARAGE, type HeroGarage } from './hero-garage.ts';
import type { TyreBlanketSet } from './tyre-blankets.ts';
import { StaticTransformGroup } from './static-transform-group.ts';
import { VENUE_LAMP_RADIUS } from './light-footprint.ts';
import { buildGantrySolids, buildControlTowerSolids } from './race-structures.ts';
import { MarshalStaffView } from './marshal-staff.ts';
import { districtPlan, buildDistricts } from './venue-districts.ts';
import { BroadcastSightlines } from './broadcast-sightlines.ts';
import { serviceSitePlan } from './venue-service-plan.ts';
import { buildServiceAreas } from './venue-service.ts';
import type { CrowdCluster } from './crowd.ts';
import { apronWithSkirt } from './studio/apron-skirt.ts';
import { splitTerrainGrid } from './studio/terrain-tiles.ts';
import { buildHillsideVillage } from './studio/hillside-village.ts';
import { installTerrainFinish, terrainTrackDistance } from './studio/terrain-finish.ts';
import { barrierMaterials, buildBarrierChunk } from './circuit-barriers.ts';
import { installCircuitFinish } from './circuit-finish.ts';
import { standMaterials, buildGrandstand } from './grandstand.ts';
import { kerbStyleAt, runoffStyleAt, venuePlan } from './venue-plan.ts';
import { terrainFor } from './terrain.ts';
import { buildSea, installShoreline, shoreWeight } from './sea.ts';
import { WetRoadReflection, reflectInWetRoad } from './wet-reflection.ts';
import { buildGarageBay, paddockMaterials } from './paddock-detail.ts';
import { buildVegetation } from './landscape.ts';
import { TyreMarkPresentation } from './tyre-marks.ts';
import { GridPaintPresentation } from './grid-paint.ts';
import {
  buildTrackInfrastructure,
  trackInfrastructurePlan as makeTrackInfrastructurePlan,
  updateSafetyPanel,
  type TrackInfrastructurePlan,
} from './track-infrastructure.ts';
import { surfaceMaterial } from './surface-detail.ts';
import {
  installScannedAsphalt,
  installScannedGravel,
  installScannedKerb,
  installScannedTerrain,
  installScannedTurf,
} from './ground/scanned-ground.ts';
import { installGravelFinish } from './studio/grass-gravel-finish.ts';
import * as T from 'three';
import { BuildQueue } from './build-queue.ts';
import { sphereDetail, stripDetail, trunkDetail, type ProbeDetail } from './probe-detail.ts';
import { installWetRoad } from './materials.ts';
import {
  apexLineAt,
  gpLaunchGridFor,
  installRoadDetail,
  surfaceGridFor,
} from './studio/road-detail.ts';
import { installWetDetail } from './studio/wet-detail.ts';
import { installGpKerbDetail } from './gp-kerb-detail.ts';
import { kerbHeight } from '../simulation/contact.ts';
import { apronWidth, GP_KERB_WIDTH } from '../simulation/gp-course-edges.ts';
import { Track, CELL_ROWS, CELL_COLS, SURFACE, trackPoint } from '../simulation/track.ts';
import { ROAD_COVER_FULL_SCALE_MM } from './weather-presentation.ts';
import { H } from '../simulation/protocol.ts';
import { allFinite, clamp } from '../core/math.ts';
import { buildTracksideBranding, type BrandingBuild } from './studio/trackside-branding.ts';
import { installKerbFinish, installRunoffFinish, kerbUsage } from './studio/kerb-runoff-finish.ts';
import { installVergeFinish } from './studio/track-edge-wear.ts';
import { installCarGrounding } from './studio/car-grounding.ts';
import { installLightPools } from './studio/light-pools.ts';
import { buildForestBelts } from './studio/forest-belts.ts';
import { venueKitFor, type VenueKit } from './venue-kit/index.ts';
import {
  gpCornerPaint,
  gpEdgeDesign,
  gpPitPavingLateral,
  gpPitStripeLateral,
} from './venue-kit/gp-edge-design.ts';
import { buildGpGridGantry } from './venue-kit/gp-grid-gantry.ts';
import type { GpWindSleeve } from './venue-kit/gp-windsock.ts';
import { buildGpSpectatorBank } from './venue-kit/gp-spectator-banks.ts';
import type { GpRailUmbrellas } from './venue-kit/gp-rail-umbrellas.ts';
import { gpSpectatorBankPlan, type GpBankProfile } from './venue-kit/gp-spectator-bank-sites.ts';
import { isGpCourse } from '../simulation/gp-corner-shape.ts';
import { batchScene, box, canvasTexture, label, mesh, unprintedBack } from './geometry.ts';
import { offroadSceneFor, type OffroadScene } from './offroad/index.ts';
import { MxFieldCover } from './offroad/mx-field-cover.ts';
import { isMotocrossVenue } from './offroad/mx-boundary.ts';
import { MX_FURNITURE_LIMITS } from './offroad/mx-trackside-furniture.ts';
/** Lit start lamp emission (D28: bright enough to bloom at night and in daylight). */
export const START_LAMP_EMISSIVE = 25;
const STRIPE_COLOURS = [new T.Color(0xdc553b), new T.Color(0xe8e3cf)] as const;
/** Same pit-lane membership as TrackContactMesh and Track.sample, including
 * left-side pit lanes. Rendering must never show a kerb across a flat merge. */
export function circuitKerbHeight(track: Track, s: number, lateral: number, across: number) {
  return track.inPitLane(s, lateral)
    ? 0
    : kerbHeight(s, across, track.gpEdges?.at(s, lateral) ?? 1);
}
interface RibbonOptions {
  start?: number;
  end?: number;
  step?: number;
  offset: (s: number, t: number) => number;
  height?: (s: number, l: number, t: number) => number;
  stripes?: boolean;
  /** Run-off ribbon: per-vertex `runoffStyle` (D15). */
  runoff?: boolean;
  columns?: number;
  road?: boolean;
  include?: (s: number, lateral: number) => boolean;
  /** Extra per-vertex float attributes by name (GP gravel cover). */
  attributes?: Readonly<Record<string, (s: number, lateral: number) => number>>;
}
/** All surfaces are constructed from the same metre-valued track queries as physics. */
export class CircuitScene {
  quarry: AurelQuarryKit | null = null;
  vegetation: AurelVegetationKit | null = null;
  /** Photographic trees, shrubs and grass. LOW/MEDIUM and failed loads keep
   * procedural planting; prepareQuality replaces a complete planting tier. */
  photoLibrary: VegetationLibrary | null = null;
  photoPlanting: PhotoPlanting | null = null;
  private activePlanting: CircuitPlanting | null = null;
  concreteBarriers: ConcreteBarrierKit | null = null;
  steelGuardrails: SteelGuardrailKit | null = null;
  catchFence: CatchFenceKit | null = null;
  impactBarriers: ImpactBarriersKit | null = null;
  recoveryGates: RecoveryGatesKit | null = null;
  /** Trackside sponsor vinyl and bridges (D13), once built. */
  branding: BrandingBuild | null = null;
  marshalPosts: MarshalPostsKit | null = null;
  startGantry: StartGantryKit | null = null;
  signalHardware: TrackSignalHardwareKit | null = null;
  trackBoards: TrackBoardsKit | null = null;
  broadcastCameras: BroadcastCamerasKit | null = null;
  heroGarage: HeroGarage | null = null;
  tyreBlankets: TyreBlanketSet | null = null;
  pitBuildingFrontage: PitBuildingFrontage | null = null;
  pitWallStation: PitWallStation | null = null;
  readonly group = new T.Group();
  readonly crowd = new T.Group();
  readonly startFinish: StartFinishVenue;
  readonly secondaryStands: SecondaryGrandstands;
  readonly crowdClusters: CrowdCluster[] = [];
  gpWindSleeve?: GpWindSleeve;
  readonly gpRailUmbrellas: GpRailUmbrellas[] = [];
  private gpBankGround?: T.Group;
  private readonly gpBankProfiles: GpBankProfile[] = [];
  readonly staff: MarshalStaffView;
  readonly props = new StaticTransformGroup();
  readonly surfaces = new StaticTransformGroup();
  readonly sightlines = new BroadcastSightlines();
  readonly vegetationGroup = new StaticTransformGroup();
  /** Static scenery the local reflection probe may omit when, seen from the
   * probe, it cannot cover one cube-face texel (see probe-detail.ts). */
  readonly probeDetail: ProbeDetail[] = [];
  /** Widest ribbon recorded as a strip (painted lines and kerbs). */
  static readonly STRIP_WIDTH = 1.5;
  readonly stateTexture: T.DataTexture;
  /** Planar reflection sampled by the wet road and pit lane film. */
  readonly formulaCourse: FormulaCourse | null;
  readonly wetReflection = new WetRoadReflection();
  readonly roadMaterial: T.MeshStandardMaterial;
  private readonly motorcycleSurface = { value: 0 };
  gpPitBoards: GpPitBoards | null = null;
  gpClassification: GpClassification | null = null;
  private gpGarageEquipment: T.Group | null = null;
  private readonly gpSurface = { value: 0 };
  private readonly tyreRubber: TyreMarkPresentation;
  private gridPaint?: GridPaintPresentation;
  private readonly grandPrixGrid = { value: 0 };
  private formulaGrid = false;
  readonly stateBytes = new Uint8Array(CELL_ROWS * CELL_COLS * 4);
  readonly startLamps: T.MeshStandardMaterial[] = [];
  readonly trackInfrastructure: TrackInfrastructurePlan;
  readonly serviceSites: ReturnType<typeof serviceSitePlan>;
  readonly districts: ReturnType<typeof districtPlan>;
  /** Procedural dressing for catalogue venues (WP30); null for Aurel/Vellamar. */
  readonly venueKit: VenueKit | null;
  /** Terrain venues (WP41): deformable soil, start gate, stadium, roost. */
  readonly offroad: OffroadScene | null;
  readonly safetyPanel = new T.MeshStandardMaterial({
    color: 0x2a5636,
    emissive: 0x2a5636,
    emissiveIntensity: 0.18,
    roughness: 0.38,
    metalness: 0.12,
  });
  /** Palettes also own templates for branches that produce no scene mesh. */
  private readonly surfaceMaterials = new Set<T.Material>();
  private temp = trackPoint();
  readonly construction = new BuildQueue();
  constructor(
    readonly track: Track,
    deferred = false,
  ) {
    this.surfaceMaterials.add(this.safetyPanel);
    this.group.name = 'Aurel circuit';
    this.trackInfrastructure = makeTrackInfrastructurePlan(track);
    this.startFinish = new StartFinishVenue(track);
    this.secondaryStands = new SecondaryGrandstands(track);
    this.serviceSites = serviceSitePlan(track);
    this.districts = districtPlan(track, this.serviceSites);
    this.venueKit = venueKitFor(track);
    if (isGpCourse(track)) {
      this.construction.add('GP pit wall team boards', 1, () => {
        this.gpPitBoards = new GpPitBoards(track);
        this.gpClassification = new GpClassification(track, this.gpPitBoards.glyphs);
        this.group.add(this.gpPitBoards.root, this.gpClassification.root);
      });
      this.construction.add('GP garage stands and spare wheels', 1, () => {
        this.gpGarageEquipment = buildGpGarageEquipment(track);
        if (this.gpGarageEquipment) {
          this.gpGarageEquipment.visible = this.grandPrixGrid.value !== 0;
          this.group.add(this.gpGarageEquipment);
        }
      });
    }
    this.group.add(this.props, this.crowd, this.vegetationGroup, this.surfaces);
    if (this.venueKit) this.group.add(this.venueKit.root);
    // A terrain venue's course is soil, not a paved ribbon with kerbs.
    this.offroad = offroadSceneFor(track, this.construction);
    const paved = !this.offroad;
    this.formulaCourse = paved && track.circuit.drsZones.length ? new FormulaCourse(track) : null;
    const formula = this.formulaCourse;
    if (formula) this.construction.add('Formula timing stations', 2, () => {
      formula.build();
      this.group.add(formula.root);
    });
    const mx = isMotocrossVenue(track);
    if (mx && this.offroad) {
      // The dirt venues supply their own platforms and safe, ground-level
      // footings during course construction. The same officials relay the
      // recorded local flags when the camera is in range.
      this.trackInfrastructure.marshalPosts = [];
      this.staff = new MarshalStaffView(
        this.offroad.marshalLocations,
        'individual',
        MX_FURNITURE_LIMITS.marshalPosts,
      );
    } else {
      this.staff = new MarshalStaffView(this.trackInfrastructure.marshalPosts);
    }
    if (this.offroad) this.group.add(this.offroad.group);
    this.surfaces.name = 'Immutable circuit surfaces and barriers';
    this.vegetationGroup.name = 'Planting, groves and treelines';
    this.crowd.name = 'Spectators and marshal staff';
    this.props.name = 'Venue props and structures';
    // Dynamic trackside staff geometry exists immediately, but it must enter the
    // scene through the same cooperative construction queue as every other
    // circuit mesh. This keeps a deferred CircuitScene genuinely empty until
    // construction starts while preserving identical final synchronous output.
    this.construction.add('Trackside marshal staff', 1, () =>
      (mx ? this.props : this.crowd).add(this.staff.root),
    );
    this.stateTexture = new T.DataTexture(this.stateBytes, CELL_COLS, CELL_ROWS, T.RGBAFormat);
    this.stateTexture.magFilter = T.LinearFilter;
    this.stateTexture.minFilter = T.LinearFilter;
    this.updateSurface(
      track.water,
      track.rubber,
      track.marbles,
      track.cold ? track.frozen : undefined,
    );
    this.tyreRubber = new TyreMarkPresentation(track, this.stateTexture);
    this.roadMaterial = surfaceMaterial('asphalt', undefined, true);
    installWetRoad(
      this.roadMaterial,
      this.stateTexture,
      true,
      VENUE_LAMP_RADIUS,
      this.wetReflection.uniforms,
    );
    // Rubbered racing line, edge dust, small repairs and crack sealant.
    installRoadDetail(
      this.roadMaterial,
      track.length,
      this.motorcycleSurface,
      surfaceGridFor(track),
      this.gpSurface,
      gpLaunchGridFor(track, this.grandPrixGrid),
      // GP venues: permanent polish band and dusty off-line tarmac.
      isGpCourse(track),
    );
    // Sub-cell puddles and an emerging dry line (D22).
    installWetDetail(this.roadMaterial);
    const fieldCover = track.circuit.id === 'valley-ridge-mx' ? new MxFieldCover(track) : null;
    const grass = surfaceMaterial('grass');
    const runOff = surfaceMaterial('asphalt', 'paint');
    // GP venues have a coherent palette and road-shaped aprons; other venue
    // families retain their authored bands, chevrons and artificial turf.
    installRunoffFinish(runOff, track.length, gpEdgeDesign(track), formula?.edges ? formula.active : undefined);
    const gravel = surfaceMaterial('gravel');
    for (const material of [this.roadMaterial, grass, runOff, gravel])
      this.surfaceMaterials.add(material);
    // D19: Voronoi pebbles, cavities and raked furrows (#8f8470).
    installGravelFinish(gravel);
    // Sky and sun light under the cars (D08): the ground they stand on.
    for (const m of [this.roadMaterial, grass, runOff, gravel]) installCarGrounding(m);
    // D28: night floodlight pools on every track ribbon (lap-space lamp rows).
    for (const m of [this.roadMaterial, grass, runOff, gravel]) installLightPools(m);
    // Photographed ground (Medium and above, once resident; ground/scan-store.ts).
    installScannedAsphalt(this.roadMaterial, isGpCourse(track));
    installScannedAsphalt(runOff);
    installScannedTurf(grass);
    installVergeFinish(grass);
    fieldCover?.install(grass);
    if (this.venueKit) fieldCover?.install(this.venueKit.context.materials.ground);
    installScannedGravel(gravel);
    // The grass apron plus D17's skirt onto the terrain, both sides, as one
    // ribbon (D32: the skirt shares the apron's chunks, 0 extra draws).
    const ground = terrainFor(track);
    // Catalogue venues: the kit lays verges, run-off and skirts from data.
    if (!this.venueKit)
      this.queueRibbon(
        grass,
        apronWithSkirt(
          track,
          (x, z) => ground.height(x, z),
          (s) => track.at(s, this.temp).width,
        ),
      );
    if (!this.venueKit)
      this.queueRibbon(gravel, {
        offset: (s, t) => {
          track.at(s, this.temp);
          return (t * 2 - 1) * (this.temp.width + 10);
        },
        height: () => -0.027,
        columns: 12,
        include: (s, lateral) => {
          track.at(s, this.temp);
          return Math.abs(lateral) > this.temp.width + 4 && this.temp.curvature * lateral < -0.009;
        },
      });
    if (paved)
      this.queueRibbon(runOff, {
        offset: (s, t) => {
          track.at(s, this.temp);
          if (!track.gpEdges) return (t * 2 - 1) * (this.temp.width + 4);
          const left = this.temp.width + apronWidth(track.gpEdges.at(s, -1));
          const right = this.temp.width + apronWidth(track.gpEdges.at(s, 1));
          return -left + t * (left + right);
        },
        height: () => -0.008,
        columns: 4,
        runoff: true,
      });
    if (paved)
      this.queueRibbon(this.roadMaterial, {
        offset: (s, t) => {
          track.at(s, this.temp);
          return (t * 2 - 1) * this.temp.width;
        },
        columns: 14,
        road: true,
        step: 1.8,
      });
    // Line paint is an off-white with a little sheen, never pure white.
    const white = new T.MeshStandardMaterial({
      color: 0xe9e7e0,
      roughness: 0.55,
    });
    installCircuitFinish(white, 'paint');
    const kerb = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
    });
    installCircuitFinish(kerb, 'kerb');
    installKerbFinish(kerb, track.length, gpEdgeDesign(track), formula?.edges ? formula.active : undefined);
    for (const m of [white, kerb]) {
      this.surfaceMaterials.add(m);
      installCarGrounding(m);
      installLightPools(m);
    }
    installScannedKerb(kerb);
    for (const side of paved ? [-1, 1] : []) {
      for (const [start, end] of track.gpEdges?.runs(side) ?? [[0, track.length]]) {
        this.queueRibbon(kerb, {
          start,
          end,
          offset: (s, t) => {
            track.at(s, this.temp);
            return side * (this.temp.width + t * GP_KERB_WIDTH * (track.gpEdges?.at(s, side) ?? 1));
          },
          height: (s, l, t) =>
            circuitKerbHeight(track, s, l, t * GP_KERB_WIDTH * (track.gpEdges?.at(s, side) ?? 1)),
          include: track.gpEdges ? (s, l) => !track.inPitLane(s, l) : undefined,
          step: 0.16,
          stripes: true,
          columns: 6,
        });
      }
      this.queueRibbon(white, {
        offset: (s, t) => {
          track.at(s, this.temp);
          return side * (this.temp.width - 0.17 + t * 0.14);
        },
        include: track.gpEdges ? (s, l) => !track.inPitLane(s, l) : undefined,
        height: () => 0.006,
        step: 2,
      });
    }
    // Paved venues retain their physical pit asphalt and edge paint. The
    // dirt formats use a mechanics-area template without paved pit service;
    // its inherited ribbons otherwise cross neighboring MX/SX riding lanes.
    if (paved) {
      const pitMat = surfaceMaterial('asphalt', undefined, true);
      pitMat.name = 'Paved circuit pit asphalt';
      this.surfaceMaterials.add(pitMat);
      installWetRoad(
        pitMat,
        this.stateTexture,
        false,
        VENUE_LAMP_RADIUS,
        this.wetReflection.uniforms,
      );
      installCarGrounding(pitMat);
      installScannedAsphalt(pitMat);
      for (const [start, end] of [
        [track.length - track.pit.divergeStart, track.length],
        [0, track.pit.mergeEnd],
      ]) {
        this.queueRibbon(pitMat, {
          start,
          end,
          offset: (s, t) =>
            track.gpEdges
              ? gpPitPavingLateral(
                  track.pitOffset(s),
                  track.pit.side,
                  track.at(s, this.temp).width,
                  t,
                )
              : track.pitOffset(s) + (t * 2 - 1) * 3.6,
          height: () => 0.003,
          columns: 4,
          step: 1,
        });
        for (const side of [-1, 1])
          this.queueRibbon(white, {
            start,
            end,
            offset: (s, t) =>
              track.gpEdges
                ? gpPitStripeLateral(track.pitOffset(s), side, t)
                : track.pitOffset(s) + side * (3.35 + t * 0.12),
            height: () => 0.008,
            step: 1,
          });
      }
    }
    // Surface colour below the horizon: track ribbons cover the actual collision elevation.
    this.construction.add('Distant terrain', 3, () => {
      const model = terrainFor(track);
      // 34 m cells resolve the ridged range's crests at horizon distance; the
      // coastal venue's embankments and cuttings need 21 m cells near the road.
      // Aurel 160 -> 320 segments (17 m cells): the canopy carpet's ridgelines (D17).
      const gpGround = isGpCourse(track) ? terrainSurface(model) : undefined;
      const segments = terrainSegments(model);
      const terrain = new T.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
      terrain.rotateX(-Math.PI / 2);
      const pos = terrain.getAttribute('position'),
        terrainUV = terrain.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i);
        pos.setY(
          i,
          gpGround
            ? gpGround.vertex(i % (segments + 1), Math.floor(i / (segments + 1)))
            : model.height(x, z),
        );
        // Match the apron's metre-scaled original grass and world-space finish,
        // instead of a flat beige horizon with a hard material boundary.
        terrainUV.setXY(i, x / 5, z / 5);
      }
      terrain.computeVertexNormals();
      // Same original grass texels, plus slope/elevation landform shading.
      const land = surfaceMaterial('grass', 'terrain');
      this.surfaceMaterials.add(land);
      // D17: forest carpet, strata rock and dry meadows by distance to the circuit.
      terrainTrackDistance(track, terrain);
      const village = buildHillsideVillage(track);
      installTerrainFinish(land, isGpCourse(track), this.venueKit?.context.style, village);
      if (model.seaLevel !== null && model.coastZ) {
        const shore = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++)
          shore[i] = shoreWeight(pos.getZ(i), model.coastZ(pos.getX(i)));
        terrain.setAttribute('shore', new T.BufferAttribute(shore, 1));
        installShoreline(land, model.seaLevel);
      }
      installScannedTerrain(land);
      fieldCover?.install(land);
      // D32: culled per tile (same vertices), not one always-visible plane.
      for (const tile of splitTerrainGrid(terrain, segments))
        reflectInWetRoad(mesh(this.surfaces, tile, land));
      terrain.dispose();
      if (village) this.surfaces.add(village);
      if (model.seaLevel !== null) {
        const sea = buildSea(model.seaLevel);
        reflectInWetRoad(sea);
        this.surfaces.add(sea);
      }
    });
    const barriers = barrierMaterials();
    const spans = this.venueKit ? 0 : Math.ceil(track.length / 80);
    this.venueKit?.enqueue(this);
    for (let i = 0; i < spans; i++)
      this.construction.add('Profiled barriers and filtered catch fencing', 2, () => {
        const before = this.surfaces.children.length;
        buildBarrierChunk(
          track,
          this.surfaces,
          (track.length * i) / spans,
          (track.length * (i + 1)) / spans,
          barriers,
          this.concreteBarriers,
          this.steelGuardrails,
          this.catchFence,
          this.impactBarriers,
          this.recoveryGates,
        );
        // Barriers line the water's edge: they belong in the wet reflection.
        for (const child of this.surfaces.children.slice(before)) reflectInWetRoad(child);
      });
    // Fictional sponsor vinyl on every concrete run, and banner bridges (D13).
    this.construction.add('Trackside sponsor branding', 3, () => {
      if (this.venueKit) return;
      this.branding = buildTracksideBranding(
        track,
        this.surfaces,
        (s, side) =>
          !!(
            (this.steelGuardrails && guardrailRole(s, side)) ||
            (this.impactBarriers && impactBarrierRole(s, side)) ||
            this.recoveryGates?.role(s, side)
          ),
      );
    });
    this.infrastructure();
    if (track.gpEdges)
      this.construction.add('GP rural architecture', 3, () => buildGpFarmsteads(track, this.props));
    this.construction.add('Drainage, marshal and replay-camera infrastructure', 3, () =>
      buildTrackInfrastructure(
        track,
        this.props,
        this.safetyPanel,
        this.trackInfrastructure,
        this.marshalPosts,
        this.signalHardware,
        this.broadcastCameras,
      ),
    );
    this.construction.add('Authored service areas', 2, () => {
      buildServiceAreas(this.props, this.serviceSites, this.sightlines, !!this.recoveryGates);
      // A05 was attached by boundary construction. Use the SAME owner for
      // its closed service gates and approach roads; never reparent the kit.
      this.recoveryGates?.buildAccessGates(track, this.surfaces);
    });
    this.construction.add('Four authored Aurel districts', 3, () =>
      buildDistricts(this.props, this.districts, this.sightlines, (x, z) =>
        terrainFor(track).height(x, z),
      ),
    );
    if (paved)
      this.construction.add('Laid tyre rubber', 1, () => this.tyreRubber.build(this.surfaces));
    this.construction.add('Rule-placed layered foliage', 3, () => {
      const library = this.photoLibrary,
        authored = this.vegetation;
      this.photoLibrary = null;
      this.vegetation = null;
      // The construction queue surveys all static meshes after batching.
      this.installPlanting(this.buildPlanting(library, authored), false);
    });
    this.construction.add('Grid and finish markings', 0, () => this.grid());
    this.construction.add('Spatial geometry batches', 4, () =>
      batchScene(
        this.props,
        new Set(
          [
            this.marshalPosts?.root,
            this.gpBankGround,
            this.startGantry?.root,
            this.signalHardware?.root,
            ...(this.signalHardware?.displays.meshes ?? []),
            this.trackBoards?.root,
            this.broadcastCameras?.root,
            this.quarry?.root,
            this.heroGarage?.root,
            this.tyreBlankets?.root,
            this.pitWallStation?.root,
            this.pitBuildingFrontage?.root,
            this.gridPaint?.root,
            ...this.startFinish.roots,
            ...this.secondaryStands.roots,
          ].filter((o) => o !== undefined),
        ),
      ),
    );
    this.construction.add('Seal static venue transforms', 6, () => {
      // Layers are not inherited. Tag all append-only boundary batches after
      // construction, before any colour, mirror or shadow survey uses them.
      for (const kit of [
        this.concreteBarriers,
        this.steelGuardrails,
        this.catchFence,
        this.impactBarriers,
        this.recoveryGates,
      ])
        if (kit) reflectInWetRoad(kit.root);
      if (this.concreteBarriers) barriers.concrete.dispose();
      if (this.catchFence) barriers.steel.dispose();
      this.props.sealTransforms();
      this.surfaces.sealTransforms();
      this.vegetationGroup.sealTransforms();
    });
    this.construction.add('Probe detail survey', 7, () => this.surveyProbeDetail());
    if (!deferred) this.construction.runSynchronously();
  }
  get planting() {
    return this.activePlanting;
  }
  /** Build away from the visible circuit. Asset ownership transfers to the
   * returned tier (including cleanup if construction throws). */
  buildPlanting(library: VegetationLibrary | null, authored: AurelVegetationKit | null) {
    const planting: CircuitPlanting = {
      root: new StaticTransformGroup(),
      library,
      authored,
      photo: null,
      disposed: false,
    };
    const { track } = this;
    const excluded = (x: number, z: number, padding: number) =>
      (this.recoveryGates?.blocksVegetation(x, z, padding) ?? false) ||
      (this.quarry?.blocksPlanting(track, x, z, padding) ?? false) ||
      (this.venueKit?.blocks(x, z, padding) ?? false);
    const style = this.venueKit?.context.style;
    try {
      if (library) {
        planting.photo = new PhotoPlanting(
          {
            track,
            library,
            palette: skyPaletteFor(track.circuit),
            services: this.serviceSites,
            exclusion: excluded,
            aurel: track.circuit.id === 'aurel',
            planting: !style || !!style.planting,
            forestBelts: !style || style.forestBelts,
            grass: !style || style.ground === 'grass',
            kit: this.venueKit?.context ?? null,
            shrubs: this.venueKit?.context.photoShrubs ?? [],
            spectatorBanks: this.gpBankProfiles,
          },
          planting.root,
        );
      } else if (!style || style.planting) {
        if (authored) authored.build(track, planting.root, this.serviceSites, excluded);
        else buildVegetation(track, planting.root, this.serviceSites, excluded);
        if (!style || style.forestBelts)
          buildForestBelts(track, planting.root, this.serviceSites, excluded);
      }
      planting.root.sealTransforms();
      return planting;
    } catch (error) {
      disposeCircuitPlanting(planting);
      throw error;
    }
  }
  /** Swap only the planting, preserving the stable outer group and all race,
   * camera, replay and venue state. The caller owns the detached previous tier. */
  installPlanting(planting: CircuitPlanting | null, refreshProbes = true) {
    if (planting?.disposed) throw new Error('Cannot install disposed circuit planting');
    const previous = this.activePlanting;
    this.vegetationGroup.clear();
    if (planting) this.vegetationGroup.add(planting.root);
    this.vegetationGroup.userData = { ...planting?.root.userData };
    this.activePlanting = planting;
    this.photoLibrary = planting?.library ?? null;
    this.photoPlanting = planting?.photo ?? null;
    this.vegetation = planting?.authored ?? null;
    this.venueKit?.context.setPhotoShrubs(!!planting?.library?.get(SPECIES.shrub));
    if (refreshProbes) this.surveyProbeDetail();
    return previous;
  }
  disposePlanting() {
    if (this.activePlanting) disposeCircuitPlanting(this.activePlanting);
    else {
      // A cancelled initial load may own assets before the build queue runs.
      this.photoPlanting?.dispose();
      this.photoLibrary?.dispose();
      this.vegetation?.dispose();
    }
    this.activePlanting = null;
    this.photoLibrary = null;
    this.photoPlanting = null;
    this.vegetation = null;
  }
  /** Include unused road/kit palette entries in the renderer's ordinary
   * material disposer. Terrain venues omit several of their meshes, but the
   * palettes still own textures and scanned-ground registrations. */
  disposalMaterials() {
    const materials = new Set(this.surfaceMaterials);
    if (this.venueKit)
      for (const value of Object.values(this.venueKit.context.materials))
        for (const material of Array.isArray(value) ? value : [value]) materials.add(material);
    return materials;
  }
  /** Follow the actual snapshot's vehicle family. A uniform changes road
   * deposits immediately; the bounded mark cache switches once per transition,
   * so menu/replay changes never append another copy of the surface geometry. */
  get gpSlipMarks() { return this.tyreRubber.passage; }
  setMotorcyclePresentation(enabled: boolean, grandPrix = false) {
    const changed = this.tyreRubber.setMotorcycle(enabled, grandPrix);
    if (!changed) return;
    this.motorcycleSurface.value = enabled ? 1 : 0;
    this.gpSurface.value = enabled && grandPrix ? 1 : 0;
    this.surfaces.invalidateTransforms();
  }
  /** Grid layout belongs to the complete session field, independently of the
   * followed vehicle's road-material family. Remember selection before build. */
  setGrandPrixGrid(enabled: boolean, formula = false) {
    this.formulaGrid = formula;
    this.grandPrixGrid.value = enabled ? 1 : 0;
    if (this.gpGarageEquipment) this.gpGarageEquipment.visible = enabled;
    if (this.gridPaint?.setGrandPrix(enabled, formula)) this.props.invalidateTransforms();
  }
  startingGridDiagnostics() {
    return this.gridPaint?.diagnostics() ?? null;
  }
  /** Read-only identity of constructed groups, not planned sites or an art approval.
   * Groups survive static batching; no mesh traversal or GPU readback is needed. */
  infrastructureDiagnostics() {
    return {
      concreteBarriers: this.concreteBarriers?.diagnostics() ?? null,
      steelGuardrails: this.steelGuardrails?.diagnostics() ?? null,
      catchFence: this.catchFence?.diagnostics() ?? null,
      impactBarriers: this.impactBarriers?.diagnostics() ?? null,
      recoveryGates: this.recoveryGates?.diagnostics() ?? null,
      marshalPosts: this.marshalPosts?.diagnostics() ?? null,
      startGantry: this.startGantry?.diagnostics() ?? null,
      signalHardware: this.signalHardware?.diagnostics() ?? null,
      trackBoards: this.trackBoards?.diagnostics() ?? null,
      broadcastCameras: this.broadcastCameras?.diagnostics() ?? null,
    };
  }
  environmentDiagnostics() {
    const districts = this.props.children
      .filter((group) => group.userData.architecture !== undefined)
      .map((group) => ({
        name: group.name,
        kind: String(group.userData.architecture.kind),
        revision: String(group.userData.architecture.revision),
        position: group.position.toArray(),
        finalArtApproved: false,
      }));
    return {
      source: 'constructed-runtime-groups',
      tyreRubber: this.tyreRubber.diagnostics(),
      freshMxTyreSegments: this.offroad?.tyreTraces?.visibleSegments ?? 0,
      recordedMxTyreSegments: this.offroad?.tyreTraces?.recordedSegments ?? 0,
      gridPaint: this.gridPaint?.diagnostics() ?? null,
      quarry: this.quarry?.diagnostics() ?? null,
      startFinish: this.startFinish.diagnostics(),
      secondaryStands: this.secondaryStands.diagnostics(),
      concreteBarriers: infrastructureIdentity(this.concreteBarriers?.diagnostics() ?? null),
      steelGuardrails: infrastructureIdentity(this.steelGuardrails?.diagnostics() ?? null),
      catchFence: infrastructureIdentity(this.catchFence?.diagnostics() ?? null),
      impactBarriers: infrastructureIdentity(this.impactBarriers?.diagnostics() ?? null),
      recoveryGates: infrastructureIdentity(this.recoveryGates?.diagnostics() ?? null),
      marshalPosts: infrastructureIdentity(this.marshalPosts?.diagnostics() ?? null),
      startGantry: infrastructureIdentity(this.startGantry?.diagnostics() ?? null),
      signalHardware: infrastructureIdentity(this.signalHardware?.diagnostics() ?? null),
      trackBoards: infrastructureIdentity(this.trackBoards?.diagnostics() ?? null),
      broadcastCameras: infrastructureIdentity(this.broadcastCameras?.diagnostics() ?? null),

      districts,
      garage: this.heroGarage?.diagnostics() ?? null,
      tyreBlankets: this.tyreBlankets?.diagnostics() ?? null,
      pitWall: this.pitWallStation?.diagnostics() ?? null,
      frontage: this.pitBuildingFrontage?.diagnostics() ?? null,
      finalArtApproved: false,
    };
  }
  private queueRibbon(material: T.Material, options: RibbonOptions) {
    const start = options.start ?? 0;
    const end = options.end ?? this.track.length;
    const count = Math.ceil((end - start) / 80);
    const priority = options.road || options.stripes || options.start !== undefined ? 0 : 2;
    for (let i = 0; i < count; i++) {
      const part = {
        ...options,
        start: start + ((end - start) * i) / count,
        end: start + ((end - start) * (i + 1)) / count,
      };
      this.construction.add(
        options.road
          ? 'Circuit asphalt'
          : options.stripes
            ? 'Physical kerb geometry'
            : 'Track surface',
        priority,
        () => this.ribbon(material, part),
      );
    }
  }
  ribbon(material: T.Material, options: RibbonOptions): T.Mesh {
    const begin = options.start ?? 0,
      finish = options.end ?? this.track.length;
    if (finish - begin > 80) {
      let first: T.Mesh | undefined;
      const pieces = Math.ceil((finish - begin) / 80);
      for (let i = 0; i < pieces; i++) {
        const part = this.ribbon(material, {
          ...options,
          start: begin + ((finish - begin) * i) / pieces,
          end: begin + ((finish - begin) * (i + 1)) / pieces,
        });
        first ??= part;
      }
      return first!;
    }
    const start = options.start ?? 0,
      end = options.end ?? this.track.length,
      rows = Math.ceil((end - start) / (options.step ?? 2)),
      cols = options.columns ?? 1;
    const vertexCount = (rows + 1) * (cols + 1);
    const vertices: number[] = [],
      uv: number[] = [],
      state: number[] = [],
      edge: number[] = [],
      colors = options.stripes ? new Float32Array(vertexCount * 3) : null,
      apex = options.road ? new Float32Array(vertexCount * 2) : null,
      bikeBrake = options.road ? new Float32Array(vertexCount) : null,
      kerbStyle = options.stripes ? new Float32Array(vertexCount) : null,
      runoffStyle = options.runoff ? new Float32Array(vertexCount) : null,
      usage = options.stripes || options.runoff ? new Float32Array(vertexCount) : null,
      edgeProfile = usage ? this.formulaCourse?.edges : null,
      formulaCorner = edgeProfile ? new Float32Array(vertexCount) : null,
      gpRunoff = options.runoff && gpEdgeDesign(this.track),
      gpPaint = gpRunoff ? new Float32Array(vertexCount) : null,
      gpGravel = gpRunoff ? new Float32Array(vertexCount) : null,
      gpKerb = gpRunoff ? new Float32Array(vertexCount) : null,
      custom = Object.entries(options.attributes ?? {}).map(
        ([name, value]) => [name, value, [] as number[]] as const,
      ),
      indices: number[] = [];
    const p = trackPoint(),
      line: [number, number] = [0, 0];
    for (let i = 0; i <= rows; i++) {
      const s = start + ((end - start) * i) / rows;
      this.track.at(s, p);
      // One cross-section shares its line offset, brake load and paint scheme.
      // Sample the two verges separately so asymmetric corners and pit merges survive.
      const motorcycleBrake = bikeBrake ? apexLineAt(this.track, s, 0, line, true)[1] : 0;
      if (apex || usage) apexLineAt(this.track, s, 0, line);
      const leftFormula = edgeProfile?.at(s, -1) ?? 0;
      const rightFormula = edgeProfile?.at(s, 1) ?? 0;
      const leftUse = usage ? kerbUsage(Math.abs(-p.width + line[0])) : 0;
      const rightUse = usage ? kerbUsage(Math.abs(p.width + line[0])) : 0;
      const stripe = STRIPE_COLOURS[Math.floor(s / 3) % 2 === 0 ? 0 : 1];
      const kerbScheme = kerbStyle ? kerbStyleAt(this.track, s) : 0;
      const apronScheme = runoffStyle ? runoffStyleAt(this.track, s) : 0;
      const leftPaint = gpPaint ? gpCornerPaint(this.track, s, -1) : 0;
      const rightPaint = gpPaint ? gpCornerPaint(this.track, s, 1) : 0;
      const leftKerb = gpKerb ? (this.track.gpEdges?.at(s, -1) ?? 1) : 0;
      const rightKerb = gpKerb ? (this.track.gpEdges?.at(s, 1) ?? 1) : 0;
      const leftGravel =
        gpGravel && this.track.runoffSurface(p, -p.width - 5.5) === SURFACE.GRAVEL ? 1 : 0;
      const rightGravel =
        gpGravel && this.track.runoffSurface(p, p.width + 5.5) === SURFACE.GRAVEL ? 1 : 0;
      for (let j = 0; j <= cols; j++) {
        const index = i * (cols + 1) + j,
          t = j / cols,
          l = options.offset(s, t),
          extra = options.height?.(s, l, t) ?? 0;
        vertices.push(p.x + p.nx * l, p.y + p.bank * clamp(l, -12, 12) + extra, p.z + p.nz * l);
        uv.push(l / 5, s / 5);
        state.push(clamp((l / p.width) * 0.5 + 0.5, 0, 1), s / this.track.length);
        // Signed metres beyond the asphalt edge (negative on the road), shared
        // by the kerb, verge and terrain shaders.
        edge.push(Math.abs(l) - p.width);
        for (const [, value, out] of custom) out.push(value(s, l));
        if (apex) {
          apex[index * 2] = l + line[0];
          apex[index * 2 + 1] = line[1];
        }
        if (bikeBrake) bikeBrake[index] = motorcycleBrake;
        if (colors) stripe.toArray(colors, index * 3);
        if (kerbStyle) kerbStyle[index] = kerbScheme;
        if (runoffStyle) runoffStyle[index] = apronScheme;
        if (usage) usage[index] = l < 0 ? leftUse : rightUse;
        if (formulaCorner) formulaCorner[index] = l < 0 ? leftFormula : rightFormula;
        if (gpPaint) gpPaint[index] = l === 0 ? 0 : l < 0 ? leftPaint : rightPaint;
        if (gpKerb) gpKerb[index] = l < 0 ? leftKerb : rightKerb;
        if (gpGravel) gpGravel[index] = l < 0 ? leftGravel : rightGravel;
      }
    }
    const ascending = options.offset(start, 1) >= options.offset(start, 0);
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const centreS = start + ((end - start) * (i + 0.5)) / rows;
        if (options.include && !options.include(centreS, options.offset(centreS, (j + 0.5) / cols)))
          continue;
        const a = i * (cols + 1) + j,
          b = a + cols + 1;
        if (ascending) indices.push(a, b, a + 1, b, b + 1, a + 1);
        else indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('trackUV', new T.Float32BufferAttribute(state, 2));
    g.setAttribute('edgeMetres', new T.Float32BufferAttribute(edge, 1));
    for (const [name, , out] of custom) g.setAttribute(name, new T.Float32BufferAttribute(out, 1));
    if (apex) g.setAttribute('apexLine', new T.BufferAttribute(apex, 2));
    if (bikeBrake) g.setAttribute('apexBikeBrake', new T.BufferAttribute(bikeBrake, 1));
    if (colors) g.setAttribute('color', new T.BufferAttribute(colors, 3));
    if (kerbStyle) g.setAttribute('kerbStyle', new T.BufferAttribute(kerbStyle, 1));
    if (runoffStyle) g.setAttribute('runoffStyle', new T.BufferAttribute(runoffStyle, 1));
    if (usage) g.setAttribute('kerbUsage', new T.BufferAttribute(usage, 1));
    if (formulaCorner) g.setAttribute('formulaCorner', new T.BufferAttribute(formulaCorner, 1));
    if (gpKerb) g.setAttribute('gpKerbAmount', new T.BufferAttribute(gpKerb, 1));
    if (gpPaint) g.setAttribute('gpCornerPaint', new T.BufferAttribute(gpPaint, 1));
    if (gpGravel) g.setAttribute('gpVergeGravel', new T.BufferAttribute(gpGravel, 1));
    g.setIndex(indices);
    g.computeVertexNormals();
    const o = mesh(this.surfaces, g, material);
    o.castShadow = false;
    if (options.stripes && (this.track.gpEdges || this.formulaCourse?.edges))
      installGpKerbDetail(o, indices, rows, cols, ascending, this.track.gpEdges ? undefined : this.formulaCourse!.active);
    // Narrow ribbons (painted lines, kerbs) record their measured width and a
    // centreline sampled about every 4 m for the probe detail survey.
    let width = 0;
    const centreline: T.Vector3[] = [];
    for (let i = 0; i <= rows; i++) {
      const a = i * (cols + 1) * 3,
        b = a + cols * 3;
      width = Math.max(
        width,
        Math.hypot(vertices[b] - vertices[a], vertices[b + 2] - vertices[a + 2]),
      );
      if (i % Math.max(1, Math.round(4 / ((end - start) / rows))) === 0 || i === rows)
        centreline.push(
          new T.Vector3(
            (vertices[a] + vertices[b]) / 2,
            (vertices[a + 1] + vertices[b + 1]) / 2,
            (vertices[a + 2] + vertices[b + 2]) / 2,
          ),
        );
    }
    if (width <= CircuitScene.STRIP_WIDTH) o.userData.strip = { centreline, width };
    return o;
  }
  /** Register static drawables once construction is sealed: narrow ribbons
   * as strips, tree trunks by instance, everything else by bounding sphere. */
  private surveyProbeDetail() {
    // The same array is shared with the local reflection probe. Rebuild in
    // place after a quality swap so no disposed meshes remain in its survey.
    this.probeDetail.length = 0;
    for (const root of [this.props, this.surfaces, this.vegetationGroup])
      root.traverse((o) => {
        // A mesh drawn without frustum culling has no trustworthy bounds.
        if (!(o instanceof T.Mesh) || !o.frustumCulled) return;
        const strip = o.userData.strip as { centreline: T.Vector3[]; width: number } | undefined;
        if (strip) {
          o.updateWorldMatrix(true, false);
          const centreline = strip.centreline.map((p) => p.clone().applyMatrix4(o.matrixWorld));
          this.probeDetail.push(stripDetail(o, centreline, strip.width));
        } else
          this.probeDetail.push(
            o instanceof T.InstancedMesh &&
              root === this.vegetationGroup &&
              /branches/i.test(o.name)
              ? trunkDetail(o)
              : sphereDetail(o),
          );
      });
  }
  /** Mean snow / ice cover of the last surface keyframe (mm water equivalent):
   * the scenery's whitening follows it, so a replay shows the cover the
   * recorded session had. 0 in every warm preset. */
  meanFrozen = 0;
  updateSurface(
    water: Float32Array,
    rubber: Float32Array,
    marbles: Float32Array,
    frozen?: Float32Array,
  ) {
    const count = CELL_ROWS * CELL_COLS;
    if (
      water.length !== count ||
      rubber.length !== count ||
      marbles.length !== count ||
      (frozen !== undefined && frozen.length !== count) ||
      !allFinite(water) ||
      !allFinite(rubber) ||
      !allFinite(marbles) ||
      (frozen !== undefined && !allFinite(frozen))
    )
      throw new Error('Invalid rendered track surface');
    // Alpha carries the cover: 255 = FROZEN_FULL_SCALE_MM of water equivalent.
    // Warm presets send none, so alpha is 0 and the road shader sees no snow.
    let cover = 0;
    for (let i = 0; i < water.length; i++) {
      this.stateBytes[i * 4] = clamp((water[i] / 2) * 255, 0, 255);
      this.stateBytes[i * 4 + 1] = Math.round(clamp(rubber[i], 0, 1) * 255);
      this.stateBytes[i * 4 + 2] = Math.round(clamp(marbles[i], 0, 1) * 255);
      const f = frozen ? frozen[i] : 0;
      this.stateBytes[i * 4 + 3] = Math.round(clamp(f / ROAD_COVER_FULL_SCALE_MM, 0, 1) * 255);
      cover += f;
    }
    this.meanFrozen = cover / water.length;
    this.stateTexture.needsUpdate = true;
  }
  at(s: number, l: number, y = 0) {
    const p = this.track.at(s, trackPoint());
    return new T.Vector3(p.x + p.nx * l, p.y + p.bank * clamp(l, -12, 12) + y, p.z + p.nz * l);
  }
  private sign(text: string, s: number, l: number, width = 7, height = 1.5) {
    const p = this.track.at(s, trackPoint()),
      g = new T.Group();
    g.position.copy(this.at(s, l, 2.2));
    g.rotation.y = Math.atan2(p.tx, p.tz) + (l < 0 ? Math.PI / 2 : -Math.PI / 2);
    this.props.add(g);
    const m = unprintedBack(
      new T.MeshStandardMaterial({
        map: label(text),
        roughness: 0.72,
        side: T.DoubleSide,
      }),
    );
    mesh(g, new T.PlaneGeometry(width, height), m);
    const metal = new T.MeshStandardMaterial({ color: 0x586463 });
    box(g, metal, -width * 0.35, -1.1, 0.02, 0.08, 2.5, 0.08);
    box(g, metal, width * 0.35, -1.1, 0.02, 0.08, 2.5, 0.08);
  }
  private infrastructure() {
    const paddock = paddockMaterials();
    const { concrete, steel: dark, cladding: roof, glass } = paddock;
    // Pit-box markings are lit road paint (one shared material for the 12
    // boxes): they take the car's shadow and contact occlusion and get wet
    // with the pit road. Light pools stay off, as on the pit asphalt under
    // them (box UVs are not lap metres).
    const boxPaint = new T.MeshStandardMaterial({
      color: 0xd2b04a,
      roughness: 0.6,
    });
    installCircuitFinish(boxPaint, 'paint');
    installCarGrounding(boxPaint);
    // Paddock follows the main straight. Each garage has a separate bay and service box.
    // Catalogue venues build their own paddock on the venue's pit side.
    for (let i = 0; i < (this.venueKit ? 0 : 12); i++) {
      this.construction.add(`Garage ${i + 1} / 12`, 2, () => {
        const s = 70 + i * 9,
          p = this.track.at(s, trackPoint()),
          g = new T.Group();
        g.position.copy(this.at(s, 35, 0));
        g.rotation.y = Math.atan2(p.tx, p.tz);
        this.props.add(g);
        const authored = this.heroGarage && i === HERO_GARAGE.bayIndex;
        if (authored) {
          g.name = `Authored garage bay ${i + 1}`;
          g.add(this.heroGarage!.root);
          if (this.tyreBlankets) g.add(this.tyreBlankets.root);
        } else buildGarageBay(g, paddock, i);
        const boxS = this.track.boxS(i),
          mark = this.track.at(boxS, trackPoint());
        const painting = new T.Group();
        painting.position.copy(this.at(boxS, this.track.boxLateral(), 0.016));
        painting.rotation.y = Math.atan2(mark.tx, mark.tz);
        this.props.add(painting);
        for (const x of [-1.4, 1.4]) box(painting, boxPaint, x, 0, 0, 0.08, 0.012, 5);
        box(painting, boxPaint, 0, 0, 2.5, 2.9, 0.012, 0.08);
      });
    }
    this.construction.add('A21 hero pit-building frontage', 2, () => {
      if ((!this.venueKit && this.pitBuildingFrontage) || isGpCourse(this.track))
        this.crowd.add(buildGalleryObservers(this.track));
      if (!this.pitBuildingFrontage || this.venueKit) return;
      this.props.add(this.pitBuildingFrontage.root);
      this.pitBuildingFrontage.place(this.track, this.sightlines);
    });
    if (!this.venueKit)
      this.construction.add('Pit timing stations', 1, () => {
        this.props.add(buildPitTimingDesks(this.track, paddock, timingDeskLivery(this.track)));
      });
    this.construction.add('A24 pit-wall command station', 2, () => {
      if (!this.pitWallStation || this.venueKit) return;
      const site = pitWallPlacement(this.track);
      const root = this.pitWallStation.root;
      root.position.set(site.x, site.y, site.z);
      root.rotation.y = site.yaw;
      root.userData.placement = site;
      this.props.add(root);
    });
    const stands = standMaterials(this.track);
    const kit = this.venueKit?.context;
    if (kit && isGpCourse(this.track))
      this.construction.add('GP general-admission viewing banks', 2, () => {
        // Static prop batching discards custom turf attributes and clones the
        // wind sleeve's animated vertex buffer. Keep these two small banks
        // intact under the same weather/reflection and transform ownership.
        const ground = (this.gpBankGround = new T.Group());
        ground.name = 'GP spectator terrain and weather masts';
        this.props.add(ground);
        for (const [index, bank] of gpSpectatorBankPlan(this.track).entries()) {
          const { sleeve, umbrellas, profile } = buildGpSpectatorBank(this.track, bank, ground, this.crowd, this.crowdClusters,
            kit.materials.ground, stands.people, kit.materials.steel, index === 0);
          this.gpBankProfiles.push(profile);
          if (sleeve) this.gpWindSleeve = sleeve;
          if (umbrellas) this.gpRailUmbrellas.push(umbrellas);
        }
      });
    // The indoor bowl already supplies stands, aisles, crowd and roof.
    for (const site of this.track.circuit.offroad?.kind === 'supercross'
      ? []
      : venuePlan(this.track).grandstands)
      this.construction.add(`Detailed grandstand at ${site.s} m`, 3, () =>
        buildGrandstand(
          this.track,
          this.props,
          this.crowd,
          site,
          stands,
          this.crowdClusters,
          this.sightlines,
          this.startFinish,
          this.secondaryStands,
        ),
      );
    this.construction.add('A18 live race-information board', 3, () =>
      this.startFinish.buildScreen(this.props, this.sightlines),
    );
    this.construction.add('Signs, gantry and control tower', 2, () => {
      // MX uses its physical drop gate, paired course markers and holeshot
      // arch. Formula light gantries are unrelated to that start sequence.
      if (isMotocrossVenue(this.track)) return;
      const plan = venuePlan(this.track);
      for (const sign of plan.signs)
        this.sign(sign.text, sign.s, sign.lateral, sign.width, sign.height);
      // Terrain venues have no braking-distance boards.
      const boards = this.offroad ? [] : plan.brakingBoards;
      if (this.trackBoards && !this.offroad) this.trackBoards.build(this.track, this.props);
      else
        for (const corner of boards)
          for (const distance of [50, 100, 150])
            this.sign(String(distance), corner - distance, -18, 1, 0.9);
      const p = this.track.at(0, trackPoint()),
        gantry = new T.Group();
      gantry.position.copy(this.at(0, 0));
      gantry.rotation.y = Math.atan2(p.tx, p.tz);
      this.props.add(gantry);
      if (kit && isGpCourse(this.track)) {
        buildGpGridGantry(this.track, gantry, this.sightlines, kit.materials, this.startLamps);
        return;
      }
      if (this.startGantry) this.startGantry.build(this.track, gantry, this.sightlines);
      else buildGantrySolids(gantry, dark, concrete, this.sightlines);
      const banner = mesh(
        gantry,
        new T.PlaneGeometry(14, 1),
        unprintedBack(
          new T.MeshStandardMaterial({
            map: label(plan.gantryLabel),
            side: T.DoubleSide,
          }),
        ),
        0,
        6,
        -0.27,
      );
      banner.rotation.y = Math.PI;
      for (let i = 0; i < 5; i++) {
        const mat = new T.MeshStandardMaterial({
          color: 0x1a0e0c,
          emissive: 0xff210c,
          emissiveIntensity: 0,
        });
        this.startLamps.push(mat);
        const lamp = mesh(
          gantry,
          new T.CylinderGeometry(0.16, 0.16, 0.08, 20),
          mat,
          (i - 2) * 0.45,
          4.95,
          -0.3,
        );
        lamp.rotation.x = Math.PI / 2;
      }
      if (this.venueKit) return;
      const tower = new T.Group();
      const site = this.track.at(235, trackPoint());
      tower.position.copy(this.at(235, 38));
      tower.rotation.y = Math.atan2(site.tx, site.tz);
      this.props.add(tower);
      buildControlTowerSolids(tower, concrete, glass, roof, this.sightlines);
    });
  }
  private grid() {
    // Dirt races use the mechanical gate and the venue's timing equipment.
    // A paved finish overlay would hover above ruts or cut into the start hill.
    if (isMotocrossVenue(this.track)) return;
    // Grid boxes use the same lit, slightly worn line paint as the edges.
    const paint = new T.MeshStandardMaterial({
      color: 0xe9e7e0,
      roughness: 0.55,
    });
    installCircuitFinish(paint, 'paint');
    this.gridPaint = new GridPaintPresentation(this.track, paint);
    this.gridPaint.setGrandPrix(this.grandPrixGrid.value > 0, this.formulaGrid);
    this.gridPaint.build(this.props);
    this.gridPaint.prepareFormula();
    const finish = canvasTexture(128, 32, (c) => {
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 16; x++) {
          c.fillStyle = (x + y) % 2 ? '#e8e5da' : '#242b29';
          c.fillRect(x * 8, y * 16, 8, 16);
        }
    });
    const p = this.track.at(0, trackPoint()),
      line = mesh(
        this.props,
        new T.PlaneGeometry(p.width * 2, 1.2),
        new T.MeshStandardMaterial({ map: finish, roughness: 0.8 }),
      );
    line.position.copy(this.at(0, 0, 0.015));
    line.rotation.set(-Math.PI / 2, 0, -Math.atan2(p.tx, p.tz));
  }
  update(frame: Float32Array, presented = frame) {
    this.offroad?.update(presented, frame);
    for (let i = 0; i < this.startLamps.length; i++)
      this.startLamps[i].emissiveIntensity = i < frame[H.LIGHTS] ? START_LAMP_EMISSIVE : 0;
    updateSafetyPanel(this.safetyPanel, frame);
    this.signalHardware?.displays.update(frame);
  }
}
