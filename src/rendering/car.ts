import { GpOpticalRain } from './gp-optics-rain.ts';
import { mountFormulaCameraPod } from './formula-camera-pod.ts';
import { mountTailLamp, mountTailLampHousing } from './formula-tail-lamp.ts';
import { FormulaRearFlap } from './formula-rear-flap.ts';
import type { RivalLevels } from './a61-rival.ts';
import type { SuppliedPlayer, SuppliedPlayerAsset } from './supplied-player.ts';
import { mountAuthoredWing, mountAuthoredWheel, uprightSocketX } from './car-assembly.ts';
import type { DriverAsset } from './driver-asset.ts';
import type { HeroShells } from './hero-shells.ts';
import { installManufacturingFinish, ventilatedBrakeGeometry } from './manufacturing.ts';
import { formulaServiceValue } from './formula-service.ts';
import {
  beamOutletClearance,
  mountRearHardware,
  mountHaloFlanges,
  ExhaustRadiance,
} from './formula-detail.ts';
import {
  installEndplateSignals,
  mountEndplateDetails,
  mountFootplates,
  sweepFrontWing,
} from './formula-aero-trim.ts';
import { mountCarrierHardware, TIE_ARM, mountDriveFlange } from './formula-wheel-aero.ts';
import { selectorCapMaterial, shiftLensMaterial } from './formula-instruments.ts';
import { FormulaWingMotion } from './formula-wing-motion.ts';
import { FormulaDriveline } from './formula-driveline.ts';
import { mountLowerChassis, mountWingAdjusters } from './formula-keel.ts';
import { BrakeReflections, installRotorGlow, rotorGlowColour } from './car-brake-glow.ts';
import { installExhaustHeatTint } from './exhaust-heat-tint.ts';
import { addSafetyCell, addAirbox, buildWing } from './car-architecture.ts';
import { floorGeometry, floorFenceGeometry, wheelCoverGeometry } from './car-floor.ts';
import { rearLampIntensity } from './rear-signal.ts';
import {
  NOSE_SECTIONS,
  sidepodShell,
  sidepodPatch,
  ENGINE_SECTIONS,
  POD_OPENINGS,
  noseLiveryPatch,
  bodySurface,
  suspensionMount,
} from './car-surfaces.ts';
import {
  installPaintFinish,
  installPaintObservation,
  installRaceGrime,
  setPaintObservation,
} from './paint-finish.ts';
import {
  addTailMechanicalDetail,
  addWheelMechanicalDetail,
  buildHelmet,
  openFrontCap,
  addSidepodDuct,
} from './car-mechanical-detail.ts';
import { addMirrorHousing, apertureGeometry, CockpitControls } from './cockpit.ts';
import { sculptedLoft, wingElement } from './bodywork.ts';
import {
  flankLivery,
  fitSidepodGraphics,
  installTeamPaint,
  liveryScheme,
  playerSecondary,
  repaintFlank,
  setLiveryPattern,
} from './car-livery.ts';
import { drawWordmark, fitHeight } from './studio/brand-atlas.ts';
import { installGrazingCap } from './studio/grazing-cap.ts';
import { HeroLivery, installRivalBadges, installPrintFinish } from './apx01-livery.ts';
import { liveryCustomised, validateLivery, type Livery } from '../storage/livery.ts';
import { setSuppliedLivery, suppliedLookdevReport } from './studio/supplied-lookdev.ts';
import { TireCarcass } from './tire-carcass.ts';
import { anthraciteRimMaterial, wheelCoverMaterial } from './studio/wheel-blur.ts';
import { bindTireSurface, sampleFormulaTread } from './tire-finish.ts';
import { wheelPhase, wheelValue } from './wheel-pose.ts';
import {
  contactCylinderRadius,
  contactHubLength,
  sampleWheelContact,
  wheelContactPose,
} from './wheel-contact.ts';
import { sampleChassisPose, sampleValue, snapshotSource } from './snapshot-interpolation.ts';
import * as T from 'three';
import { MxPresentationRoot } from './offroad/mx-presentation-root.ts';
import { cornerGaze, DriverRig } from './driver.ts';
import { serviceWheelOffset } from './pit-crew.ts';
import { pitWheelLead } from './pit-footwork.ts';
import { drawSteeringDisplay, shiftLight, SteeringDisplayClock } from './steering-display.ts';
import { carbonMaterial, treadMaterial } from './materials.ts';
import { ReducedCar, carLod } from './lod.ts';
import { box, canvasTexture, cockpitShell, mergeStatic, mesh, rod } from './geometry.ts';
import { LIVERIES } from '../simulation/config.ts';
import { F, H, R, RACE_BASE, W, WHEEL_BASE, WHEEL_STRIDE } from '../simulation/protocol.ts';
import { frameLiquidRain } from '../simulation/weather.ts';
import { DEFAULT_VEHICLE_ID, vehicleAt } from '../simulation/vehicles.ts';
import { WHEEL_POSITIONS } from '../simulation/vehicle.ts';
import { clamp, lerp } from '../core/math.ts';
/** G15: true only in an owner build (MOTOBOUND_SUPPLIED_PLAYER=1); see src/build-flags.d.ts. */
const OWNER_BUILD = typeof __SUPPLIED_PLAYER__ !== 'undefined' && __SUPPLIED_PLAYER__ === true;
interface SuspensionLink {
  mesh: T.Object3D;
  anchor: T.Vector3;
  wheel: number;
  dx: number;
  dy: number;
  dz: number;
}
export class FormulaCar {
  private readonly contactPose = wheelContactPose();
  private readonly slotRoot = new MxPresentationRoot();
  readonly root: T.Group = this.slotRoot;
  readonly suppliedPlayer: SuppliedPlayer | null;
  readonly mirrors: T.Mesh[] = [];
  readonly staticBody = new T.Group();
  private highDetail = new T.Group();
  private reduced: ReducedCar[] = [];
  lodLevel = 0;
  /** A dedicated catalogue exterior can supply the visible Formula chassis. */
  catalogueBodiesAvailable = false;
  private followedInstruments = false;
  readonly frontWing = new T.Group();
  readonly rearWing = new T.Group();
  readonly rearFlap = new FormulaRearFlap();
  readonly wheelPivots: T.Group[] = [];
  readonly wheelSpins: T.Group[] = [];
  /** Steered, non-rotating wheel hardware (ducts, uprights, calipers). */
  readonly wheelCarriers: T.Group[] = [];
  readonly carcasses: TireCarcass[] = [];
  readonly discs: T.MeshStandardMaterial[] = [];
  readonly brakeRotors: T.Mesh[] = [];
  readonly treads: ReturnType<typeof treadMaterial>[] = [];
  /** The tread shader owns both the sidewall printing and the compound rings. */
  readonly rings: T.MeshStandardMaterial[] = [];
  readonly driveline = new FormulaDriveline();
  private readonly wingMotion = new FormulaWingMotion();
  readonly exhaust = new ExhaustRadiance();
  private readonly reflections: BrakeReflections[] = [];
  private readonly withdrawal = new Float64Array(4);
  private readonly approach = new Float64Array(4);
  /** One speed per corner. A locked wheel can be sharp while the other
   * three covers and their sidewall printing still show rotational blur. */
  private readonly covers: ReturnType<typeof wheelCoverMaterial>[] = [];
  get coverPaint() {
    return this.covers[0];
  }
  readonly links: SuspensionLink[] = [];
  private readonly toeLinks: SuspensionLink[] = [];
  private suspension: T.InstancedMesh;
  readonly steering = new T.Group();
  readonly cockpitControls: CockpitControls;
  readonly driver: DriverRig;
  readonly helmet = new T.Group();
  private readonly visorRain = new GpOpticalRain();
  readonly rainLight: T.MeshStandardMaterial;
  readonly rearSignal: T.Mesh;
  private readonly endplateSignal = { value: 0 };
  readonly display: T.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private displayClock = new SteeringDisplayClock();
  readonly shiftLeds: T.InstancedMesh;
  readonly wheelButtons: T.InstancedMesh;
  private indicatorColor = new T.Color();
  readonly paint: T.MeshPhysicalMaterial;
  readonly accent: T.MeshPhysicalMaterial;
  readonly identityTexture: T.CanvasTexture;
  readonly reflectivePaint: T.MeshPhysicalMaterial[] = [];
  /** The player's own aero livery and decals (APX-01 authored car only). */
  private readonly heroLivery: HeroLivery | null = null;
  private v = new T.Vector3();
  private linkChord = new T.Vector3();
  private linkThickness = new T.Vector3();
  private linkBasis = new T.Matrix4();
  setLivery(value: Livery) {
    const livery = validateLivery(value);
    this.paint.color.set(livery.primary);
    this.accent.color.set(livery.accent);
    const secondary = playerSecondary(livery.primary);
    setLiveryPattern(this.paint, { secondary, accent: livery.accent });
    this.heroLivery?.repaint({
      secondary,
      accent: livery.accent,
      title: livery.sponsor,
      number: livery.number,
      partners: liveryScheme(this.id).partners,
    });
    for (const material of this.reflectivePaint) repaintFlank(material, this.id, livery);
    for (const cover of this.covers) {
      cover.material.color.set(livery.primary);
      cover.uniforms.coverSecondary.value.set(secondary);
      cover.uniforms.coverAccent.value.set(livery.accent);
    }
    if (OWNER_BUILD && this.suppliedPlayer)
      setSuppliedLivery(this.suppliedPlayer.root, liveryCustomised(livery) ? livery : null);
    this.drawIdentity(
      `${livery.sponsor} / ${String(livery.number).padStart(2, '0')}`,
      secondary,
      livery.accent,
    );
  }
  /** The nose identity panel: path-drawn text (no system font), so every
   * machine paints the same pixels. */
  private drawIdentity(text: string, background: string, ink: string) {
    const canvas = this.identityTexture.image as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = ink;
    const style = { weight: 0.18, width: 0.96 };
    const height = fitHeight(text, canvas.width * 0.9, canvas.height * 0.56, style);
    drawWordmark(context, text, canvas.width / 2, canvas.height / 2, height, style);
    this.identityTexture.needsUpdate = true;
  }
  /** Supplied-car look-dev applied at load (de-branded sheets, overrides). */
  get suppliedLookdev() {
    return OWNER_BUILD && this.suppliedPlayer
      ? suppliedLookdevReport(this.suppliedPlayer.root)
      : null;
  }
  constructor(
    readonly id: number,
    hero?: HeroShells,
    driverAsset?: DriverAsset,
    suppliedAsset?: SuppliedPlayerAsset,
    rivals?: RivalLevels,
    deferFlankTextures = false,
  ) {
    // A61 bodywork dresses every car that is not the owner-supplied player: the
    // opponents, and (G15) the player's own APX-01 in a product build.
    const authored = rivals && (id > 0 || !suppliedAsset) ? rivals : undefined;
    if (authored) hero = authored[0];
    this.root.name = `Formula ${id + 1}`;
    this.root.userData.a61 = authored ? authored.map((asset) => asset.diagnostics()) : null;
    this.root.userData.authoredBodywork = hero?.diagnostics() ?? null;
    this.root.add(this.staticBody, this.frontWing, this.rearWing);
    const s = this.staticBody;
    const scheme = liveryScheme(id);
    // Team finish (gloss, metallic, satin or matte), flakes, orange peel and the
    // body livery pattern, before the flank skins clone it.
    this.paint = installTeamPaint(
      new T.MeshPhysicalMaterial({ color: LIVERIES[id % LIVERIES.length] }),
      id,
    );
    this.reflectivePaint.push(this.paint);
    installEndplateSignals(this.paint, this.endplateSignal);
    // The player's own APX-01 (the authored car) wears the hero aero livery: indigo endplates
    // with a volt rail and the fictional sponsors as decals (apx01-livery.ts).
    if (authored && id === 0) {
      this.heroLivery = new HeroLivery({
        secondary: scheme.secondary,
        accent: scheme.accent,
        title: scheme.title,
        partners: scheme.partners,
      });
      this.heroLivery.install(this.paint);
    }
    const carbon = carbonMaterial();
    // Raw satin carbon for the floor (one extra submission per near car).
    const floorCarbon = carbonMaterial('satin');
    // Exposed, unpainted prepreg scatters more light than the lacquered halo.
    floorCarbon.color.setHex(0x30343a);
    floorCarbon.roughness = 0.48;
    const dark = new T.MeshStandardMaterial({ color: 0x101416, roughness: 0.75 });
    // Turned alloy. The tailpipe's heat-tint oxide film lives inside this same
    // material (position-gated thin-film lobe), so the exhaust costs no draw.
    const metal = installExhaustHeatTint(
      installManufacturingFinish(
        new T.MeshPhysicalMaterial({ color: 0x7c8589, metalness: 0.88, roughness: 0.3 }),
        'turned-alloy',
      ),
    );
    const ivory = new T.MeshPhysicalMaterial({
      color: scheme.accent,
      roughness: 0.3,
      metalness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    });
    installPaintFinish(ivory);
    installGrazingCap(ivory);
    this.accent = ivory;
    // Venturi floor, sculpted monocoque, narrow nose and smoothly undercut sidepods.
    mesh(s, hero?.copy('floor') ?? floorGeometry(), floorCarbon);
    if (hero) mesh(s, hero.copy('floor_edges'), floorCarbon);
    mesh(s, hero?.copy('nose') ?? sculptedLoft(NOSE_SECTIONS, 0, 0.32), this.paint);
    mesh(s, hero?.copy('monocoque') ?? cockpitShell(), this.paint);
    if (hero) {
      mesh(s, hero.copy('seat_shell'), carbon);
      mesh(s, hero.copy('seat_padding'), dark);
    } else {
      box(s, dark, 0, -0.24, -0.14, 0.5, 0.08, 1.02);
      box(s, dark, 0, -0.02, -0.6, 0.44, 0.45, 0.09);
    }
    const flankMaterials: [T.MeshPhysicalMaterial, T.MeshPhysicalMaterial] = [
      flankLivery(this.paint, -1, id, deferFlankTextures),
      flankLivery(this.paint, 1, id, deferFlankTextures),
    ];
    // Brake dust, rubber spray and a dirtier rear end on raced bodywork.
    for (const material of [this.paint, ...flankMaterials]) {
      if (authored) installPrintFinish(material);
      installRaceGrime(material);
    }
    for (const sign of [-1, 1]) {
      const livery = flankMaterials[sign < 0 ? 0 : 1];
      this.reflectivePaint.push(livery);
      const pod = mesh(
        s,
        fitSidepodGraphics(hero?.copy('sidepod') ?? openFrontCap(sidepodShell()), sign),
        livery,
        sign * 0.53,
        0,
        0,
      );
      pod.rotation.z = sign * -0.08;
      addSidepodDuct(s, sign, { carbon, dark, metal, paint: this.paint });
      for (let j = 0; j < 4; j++) {
        const bolt = mesh(
          s,
          new T.CylinderGeometry(0.003, 0.003, 0.002, 6),
          metal,
          sign * (0.41 + j * 0.09),
          0.119,
          0.235,
        );
        bolt.rotation.x = 0.08;
      }
      // Actual holes in the livery shell, with recessed dark interior skins.
      // The inset shares the pod transform and is batched with existing carbon.
      for (const opening of POD_OPENINGS) {
        const recess = mesh(s, sidepodPatch(opening, -0.008), carbon, sign * 0.53, 0, 0);
        recess.rotation.z = sign * -0.08;
      }
      if (!hero) {
        mesh(s, floorFenceGeometry(sign * 0.97, 0, 5, 0.042), carbon);
        for (const across of [0.25, 0.5, 0.76])
          mesh(s, floorFenceGeometry(sign * across, 0, 2, 0.082), carbon);
      }
    }
    mesh(
      s,
      hero?.copy('engine') ?? openFrontCap(sculptedLoft(ENGINE_SECTIONS, 0, 0.18)),
      this.paint,
    );
    if (hero) {
      mesh(s, hero.copy('airbox_paint'), this.paint);
      mesh(s, hero.copy('airbox_carbon'), carbon);
      mesh(s, hero.copy('airbox_dark'), dark);
      // D18: a halo painted in the team primary (merges with the bodywork). The player's own
      // car (G15 hero) wears it in carbon instead: in the cockpit and chase views the halo is the
      // largest object in frame and a saturated livery colour made it read as a toy.
      mesh(s, hero.copy('safety'), id === 0 ? floorCarbon : this.paint);
    } else {
      addAirbox(s, this.paint, carbon, dark, 'high');
      addSafetyCell(s, carbon, 'high');
    }
    for (const sign of [-1, 1]) {
      rod(
        s,
        carbon,
        new T.Vector3(sign * 0.29, 0.13, 0.36),
        new T.Vector3(sign * 0.59, 0.29, 0.46),
        0.012,
      );
      const glass = addMirrorHousing(s, this.paint, carbon, sign, hero?.copy('mirror_shell'));
      // Batch the lit shell/bezel with the body, but keep the rear-camera feed
      // independently owned. attach preserves its housing-space placement.
      this.root.attach(glass);
      this.mirrors.push(glass);
    }
    mountHaloFlanges(s, floorCarbon, dark, metal);
    rod(s, metal, new T.Vector3(0.055, 0.13, 0.93), new T.Vector3(0.055, 0.52, 0.93), 0.004);
    if (hero) {
      // The authored wings' flap and main-plane elements are the assembly's 'alloy' role. Turned
      // aluminium mirrored the whole sky, and lacquered carbon the sun disc, at the tilt of a
      // flap: white stripes across the front wing in every showroom shot (vehicle art D8). Race
      // aero is raw satin carbon: a wide, low lobe with a third of the lacquer's specular, so both
      // roles use it. It is one more material submission per wing group, drawn in the same pass.
      const wingCarbon = carbonMaterial('satin');
      wingCarbon.specularIntensity = 0.3;
      wingCarbon.roughness = 0.62;
      const materials = { paint: this.paint, carbon: wingCarbon, metal: wingCarbon, dark };
      mountAuthoredWing(this.frontWing, hero, 'front', materials);
      mountAuthoredWing(this.rearWing, hero, 'rear', materials, this.rearFlap.skin);
      mesh(s, beamOutletClearance(hero.copy('beam')), floorCarbon);
      mountWingAdjusters(this.frontWing, wingCarbon, this.paint);
      mountFootplates(this.frontWing, wingCarbon, this.paint, 'high');
      mountRearHardware(s, metal, dark, ivory);
      this.exhaust.install(dark);
    } else {
      buildWing(this.frontWing, 'front', 'high', this.paint, carbon);
      buildWing(this.rearWing, 'rear', 'high', this.paint, carbon, this.rearFlap.skin);
      mountWingAdjusters(this.frontWing, carbon, this.paint);
      mesh(s, wingElement(1.41, 0.23, 0.018, 0.011, 0.015, 0.008), carbon, 0, -0.12, -2.06);
      mesh(
        s,
        beamOutletClearance(
          wingElement(1.36, 0.17, 0.018, 0.009, 0.02, 0.009).translate(0, -0.05, -2.18),
          0.1,
        ),
        carbon,
      );
    }
    mountEndplateDetails(this.rearWing, this.paint, carbon, 'high');
    mountLowerChassis(s, floorCarbon, dark, metal, 'high');
    this.root.add(...this.driveline.shafts);
    mountFormulaCameraPod(s, this.paint, carbon, dark, 'high');
    mountTailLampHousing(s, carbon);
    const tailLamp = mountTailLamp(this.root);
    this.rearSignal = tailLamp;
    this.rainLight = tailLamp.material;
    // Original car identity and livery: small, deliberate markings on bodywork.
    const logo = installPaintFinish(
      new T.MeshPhysicalMaterial({
        map: canvasTexture(512, 128, () => {}),
        roughness: 0.32,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
    );
    this.reflectivePaint.push(logo);
    this.identityTexture = logo.map as T.CanvasTexture;
    this.identityTexture.userData.dynamic = true;
    this.drawIdentity(
      `${scheme.title} / ${String(id + 7).padStart(2, '0')}`,
      scheme.secondary,
      scheme.accent,
    );
    if (authored && id > 0) installRivalBadges(this.paint, this.identityTexture);
    mesh(s, noseLiveryPatch({ z0: 0.7, z1: 0.815, u0: 0.365, u1: 0.635 }, Boolean(authored)), logo);
    for (const side of [-1, 1]) {
      const u = side < 0 ? 0.66 : 0.326;
      mesh(
        s,
        noseLiveryPatch({ z0: 0.44, z1: 1.42, u0: u, u1: u + 0.014 }, Boolean(authored)),
        ivory,
      );
    }
    // Wheels use articulated pivots; tire geometry follows load-compression telemetry.
    WHEEL_POSITIONS.forEach((p, i) => {
      const pivot = new T.Group(),
        spin = new T.Group();
      pivot.position.set(p[0], -0.183, p[2]);
      pivot.add(spin);
      this.root.add(pivot);
      this.wheelPivots.push(pivot);
      this.wheelSpins.push(spin);
      const half = i < 2 ? 0.155 : 0.19;
      const tread = treadMaterial(half);
      this.treads.push(tread);
      this.rings.push(tread.material);
      const coverPaint = wheelCoverMaterial(
        LIVERIES[id % LIVERIES.length],
        scheme.secondary,
        scheme.accent,
      );
      this.covers.push(coverPaint);
      const wheelCover = coverPaint.material;
      const bounce = new BrakeReflections();
      this.reflections.push(bounce);
      const rimAlloy = bounce.install(anthraciteRimMaterial(), 'rim');
      const caliper = bounce.install(
        new T.MeshStandardMaterial({
          name: 'Graphite brake caliper',
          color: 0x373a3c,
          metalness: 0.52,
          roughness: 0.54,
        }),
        'caliper',
      );
      if (!hero) {
        const wheel = mesh(
          spin,
          new T.CylinderGeometry(0.246, 0.246, half * 2 + 0.002, 40, 1, true),
          dark,
        );
        wheel.rotation.z = Math.PI / 2;
        for (const side of [-1, 1]) {
          const rim = mesh(
            spin,
            new T.TorusGeometry(0.24, 0.011, 8, 40),
            rimAlloy,
            side * (half + 0.002),
            0,
            0,
          );
          rim.rotation.y = Math.PI / 2;
          const hub = mesh(
            spin,
            new T.CylinderGeometry(0.046, 0.052, 0.027, 12),
            metal,
            side * (half + 0.008),
            0,
            0,
          );
          hub.rotation.z = Math.PI / 2;
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            rod(
              spin,
              metal,
              new T.Vector3(side * (half + 0.001), Math.sin(a) * 0.052, Math.cos(a) * 0.052),
              new T.Vector3(
                side * (half + 0.001),
                Math.sin(a + 0.13) * 0.23,
                Math.cos(a + 0.13) * 0.23,
              ),
              0.008,
            );
          }
        }
      }
      const discMaterial = installManufacturingFinish(
        new T.MeshStandardMaterial({
          color: 0x4b4a45,
          metalness: 0.05,
          roughness: 0.6,
          emissive: 0xff4d08,
        }),
        'carbon-ceramic',
      );
      this.discs.push(discMaterial);
      const carrierDetails = new T.Group();
      pivot.add(carrierDetails);
      this.wheelCarriers.push(carrierDetails);
      const rotorGeometry = hero?.copy('brake_rotor') ?? ventilatedBrakeGeometry();
      // The exported annulus splits both braking faces from the drilled
      // walls, but still averages their normals around the vents. Derive
      // true planar normals and the cavity walls from those existing splits.
      if (hero) rotorGeometry.computeVertexNormals();
      // Incandescence sits on the pads' friction band of this rotor (its own radius).
      rotorGeometry.computeBoundingBox();
      const rotorBox = rotorGeometry.boundingBox!;
      const rotorRadius = Math.max(
        -rotorBox.min.y,
        rotorBox.max.y,
        -rotorBox.min.z,
        rotorBox.max.z,
      );
      if (rotorRadius > 0.02 && rotorRadius <= 0.5) installRotorGlow(discMaterial, rotorRadius);
      const disc = mesh(pivot, rotorGeometry, discMaterial, 0, 0, 0);
      if (hero) {
        // The bell is rotor-owned: spins with the disc, never leaves with a
        // withdrawn rim during the real pit service state.
        const side = p[0] < 0 ? -1 : 1;
        const bell = new T.Group();
        mesh(bell, hero.copy(i < 2 ? 'front_hat' : 'rear_hat', side), metal);
        mountDriveFlange(bell, side, half, metal);
        mergeStatic(bell);
        disc.add(bell.children[0]);
      }
      this.brakeRotors.push(disc);
      if (!hero) box(carrierDetails, caliper, 0, 0.05, -0.19, 0.11, 0.14, 0.055);
      for (const dy of [-0.075, 0.055])
        for (const dz of [-0.3, 0.3]) {
          const anchor = suspensionMount(p[0], p[2], dy, dz),
            end = new T.Vector3(p[0], -0.183 + dy, p[2]);
          const link = new T.Object3D();
          link.position.copy(end);
          this.links.push({
            mesh: link,
            anchor,
            wheel: i,
            dy,
            dz: 0,
            dx: hero ? uprightSocketX(i < 2, p[0] < 0 ? -1 : 1) : 0,
          });
        }
      // Pushrods rise from the lower wishbone joints to the inboard rockers.
      // They share the wishbone draw and follow the same steered axle frame.
      const front = i < 2;
      const mount = bodySurface(
        front ? NOSE_SECTIONS : ENGINE_SECTIONS,
        p[2] + (front ? -0.42 : 0.28),
        p[0] > 0 ? 0.365 : 0.635,
        0,
        front ? 0.32 : 0.18,
        -0.003,
      );
      const pushrod = new T.Object3D();
      pushrod.scale.set(0.68, 1, 1.23);
      this.links.push({
        mesh: pushrod,
        anchor: mount,
        wheel: i,
        dy: -0.075,
        dz: 0,
        dx: hero ? uprightSocketX(front, p[0] < 0 ? -1 : 1) : 0,
      });
      // The opaque cover sits OUTSIDE the spoke envelope (8mm rod radius),
      // rather than intersecting it and exposing a false spoked-cover pattern.
      // Rigid aero cover and machined hub detail spin with the rim, never with
      // the deforming contact patch. The compound rings remain on the carcass.
      const outside = Math.sign(p[0]);
      if (hero) {
        const side = outside < 0 ? -1 : 1;
        mountCarrierHardware(carrierDetails, front, side, 'high', carbon, metal);
        const toe = new T.Object3D();
        toe.scale.set(0.52, 1, 0.72);
        const arm = front ? 1 : -1;
        this.toeLinks.push({
          mesh: toe,
          wheel: i,
          anchor: new T.Vector3(
            side * (front ? 0.09 : 0.104),
            front ? -0.137 : -0.184,
            p[2] + arm * TIE_ARM,
          ),
          dx: uprightSocketX(front, side),
          dy: arm * 0.014,
          dz: arm * TIE_ARM,
        });
        mountAuthoredWheel(
          carrierDetails,
          spin,
          hero,
          i < 2 ? 'front' : 'rear',
          outside < 0 ? -1 : 1,
          { carbon, dark: caliper, metal, paint: this.paint, rim: rimAlloy, cover: wheelCover },
        );
      } else {
        const cover = mesh(spin, wheelCoverGeometry(), wheelCover, outside * (half + 0.014), 0, 0);
        cover.rotation.y = (outside * Math.PI) / 2;
        const centreRing = mesh(
          spin,
          new T.TorusGeometry(0.049, 0.006, 8, 32),
          metal,
          outside * (half + 0.018),
          0,
          0,
        );
        centreRing.rotation.y = Math.PI / 2;
        for (let j = 0; j < 10; j++) {
          const angle = (j / 10) * Math.PI * 2;
          const fastener = mesh(
            spin,
            new T.CylinderGeometry(0.004, 0.004, 0.004, 6),
            metal,
            outside * (half + 0.021),
            Math.cos(angle) * 0.193,
            Math.sin(angle) * 0.193,
          );
          fastener.rotation.z = Math.PI / 2;
        }
        addWheelMechanicalDetail(carrierDetails, spin, outside, half, {
          carbon,
          dark,
          metal,
          paint: this.paint,
        });
      }
      mergeStatic(carrierDetails);
      // Batch only the rigid wheel. Rubber must remain independently deformable.
      mergeStatic(spin);
      const carcass = new TireCarcass(
        half,
        tread.material,
        undefined,
        hero?.copy(i < 2 ? 'tire_front' : 'tire_rear'),
      );
      this.carcasses.push(carcass);
      spin.add(carcass.root);
    });
    this.driveline.pose(this.wheelPivots, this.wheelSpins);
    this.suspension = new T.InstancedMesh(
      hero?.copy('suspension_link') ??
        new T.CylinderGeometry(0.013, 0.017, 1, 8).scale(1.8, 1, 0.45),
      carbon,
      this.links.length + this.toeLinks.length,
    );
    this.suspension.name = 'Shared articulated suspension';
    this.suspension.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.suspension.castShadow = true;
    this.root.add(this.suspension);
    // Driver and steering assembly; hands are attached to the rotating wheel.
    this.root.add(this.steering, this.helmet);
    this.steering.position.set(0, 0.115, 0.22);
    this.steering.rotation.x = 0.12;
    this.cockpitControls = new CockpitControls(this.steering, carbon);
    this.display = canvasTexture(512, 256, (c) => {
      c.fillStyle = '#0c1212';
      c.fillRect(0, 0, 512, 256);
    });
    this.display.userData.dynamic = true;
    this.canvas = this.display.image as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    const screen = mesh(
      this.steering,
      apertureGeometry(0.182, 0.09, 0.004),
      new T.MeshBasicMaterial({ map: this.display }),
      0,
      0.014,
      -0.028,
    );
    screen.rotation.y = Math.PI;
    // Identical controls share geometry/material submissions, not state. Each
    // LED retains its own linear-space colour and each button its exact pose.
    this.shiftLeds = new T.InstancedMesh(
      // Only the convex front projects from the opaque instrument binnacle.
      new T.SphereGeometry(1, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .scale(0.0053, 0.0033, 0.0021),
      shiftLensMaterial(),
      10,
    );
    this.shiftLeds.name = 'Individual RPM LEDs (one submission)';
    this.wheelButtons = new T.InstancedMesh(
      new T.LatheGeometry(
        [
          [0, -0.0046],
          [0.006, -0.0046],
          [0.0081, -0.0041],
          [0.009, -0.0027],
          [0.009, 0.003],
          [0.008, 0.0045],
          [0, 0.0045],
        ].map(([r, y]) => new T.Vector2(r, y)),
        18,
      ),
      selectorCapMaterial(),
      6,
    );
    this.wheelButtons.name = 'Original wheel buttons (one submission)';
    const indicator = new T.Object3D();
    for (let j = 0; j < 10; j++) {
      indicator.position.set(-0.071 + j * 0.016, 0.074, -0.018);
      indicator.updateMatrix();
      this.shiftLeds.setMatrixAt(j, indicator.matrix);
    }
    this.updateShiftLights(0);
    this.shiftLeds.instanceColor!.setUsage(T.DynamicDrawUsage);
    let button = 0;
    indicator.rotation.x = Math.PI / 2;
    for (const sign of [-1, 1])
      for (let k = 0; k < 3; k++) {
        indicator.position.set(sign * (0.117 + (k % 2) * 0.026), 0.037 - k * 0.028, -0.027);
        indicator.updateMatrix();
        this.wheelButtons.setMatrixAt(button, indicator.matrix);
        this.wheelButtons.setColorAt(
          button++,
          this.indicatorColor.setHex([0xe65739, 0x56b8a6, 0xe6c254][k]),
        );
      }
    for (const controls of [this.shiftLeds, this.wheelButtons]) {
      controls.castShadow = true;
      controls.receiveShadow = true;
      controls.computeBoundingBox();
      controls.computeBoundingSphere();
      this.steering.add(controls);
    }
    this.wheelButtons.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.wheelButtons.boundingBox!.expandByScalar(0.0035);
    this.wheelButtons.boundingSphere!.radius += 0.0035;
    // D16: the driver wears the team's kit and helmet.
    const kit = {
      primary: LIVERIES[id % LIVERIES.length],
      secondary: scheme.secondary,
      accent: scheme.accent,
    };
    this.driver = new DriverRig(this.steering, driverAsset, kit);
    this.root.add(this.driver.root);

    buildHelmet(this.helmet, { carbon, dark, metal, paint: ivory }, kit, this.visorRain);
    if (hero) {
      mesh(s, hero.copy('tail_carbon'), carbon);
      mesh(s, hero.copy('tail_alloy'), metal);
      mesh(s, hero.copy('tail_dark'), dark);
    } else addTailMechanicalDetail(s, { carbon, dark, metal, paint: this.paint });
    mergeStatic(s);
    mergeStatic(this.frontWing);
    if (hero) sweepFrontWing(this.frontWing);
    // Hard chrome hydraulic rod and clevis. The exhaust's turned-alloy
    // finish and iridescent oxide film belong on the chassis.
    const chrome = new T.MeshStandardMaterial({
      name: 'Flap actuator chrome',
      color: 0x939da1,
      roughness: 0.32,
      metalness: 0.81,
    });
    this.rearFlap.buildDrive(this.rearWing, carbon, chrome, 'high');
    mergeStatic(this.rearWing);
    this.rearFlap.mount(this.rearWing);
    const highChildren = [...this.root.children].filter(
      (child) => child !== this.suspension && child !== this.rearSignal,
    );
    this.root.add(this.highDetail);
    this.highDetail.add(...highChildren);
    for (const level of [1, 2] as const) {
      const reduced = new ReducedCar(
        level,
        this.paint,
        carbon,
        dark,
        flankMaterials,
        authored?.[level],
      );
      for (let i = 0; i < 4; i++) {
        bindTireSurface(reduced.tires[i].geometry, 'y');
        reduced.tires[i].material = this.treads[i].material;
        // The reduced rotor shares this wheel's disc (same radius and spin
        // axis), so a hot rotor keeps glowing across a level change instead of
        // popping dark at the mid-distance switch. Same draw, no new program.
        reduced.brakes[i].material = this.discs[i];
      }
      this.reduced.push(reduced);
      reduced.root.visible = false;
      this.root.add(reduced.root);
    }
    for (const material of [...this.reflectivePaint, this.accent])
      installPaintObservation(material);
    this.suppliedPlayer = id === 0 && suppliedAsset ? suppliedAsset.take(this.display) : null;
    if (this.suppliedPlayer) {
      for (const child of this.root.children) child.visible = false;
      this.root.add(this.suppliedPlayer.root);
      this.reflectivePaint.push(...this.suppliedPlayer.reflectivePaint);
      this.mirrors.splice(0, this.mirrors.length, ...this.suppliedPlayer.mirrors);
      this.root.userData.suppliedPlayer = this.suppliedPlayer.diagnostics();
    }
  }
  /** Groups whose own mesh and direct mesh children never move relative to
   * the group: batched bodywork, wings, wheel carriers, rims, brake rotors
   * (with their bells), the steering-wheel body, helmet and torso, at every
   * LOD. Shadow casters may merge each one. The supplied player car lists
   * its own glTF groups. */
  shadowFrames(): T.Object3D[] {
    if (this.suppliedPlayer) return this.suppliedPlayer.shadowFrames();
    return [
      this.staticBody,
      this.frontWing,
      this.rearWing,
      this.rearFlap.skin,
      ...this.wheelCarriers,
      ...this.wheelSpins,
      ...this.brakeRotors,
      this.cockpitControls.staticParts,
      this.helmet,
      this.driver.body,
      ...this.reduced.flatMap((car) => [
        car.body,
        car.front,
        car.rear,
        car.rearFlap.skin,
        ...car.spins,
      ]),
    ];
  }
  setLod(
    distance: number,
    quality: 'low' | 'medium' | 'high',
    player: boolean,
    exactClose = false,
  ) {
    this.followedInstruments = player;
    if (this.suppliedPlayer) {
      // Never let an old procedural LOD reappear in replay, menu or photo mode.
      this.lodLevel = carLod(distance, this.lodLevel, quality, player);
      this.suppliedPlayer.lods?.setLevel(this.lodLevel, quality, exactClose);
      this.highDetail.visible = false;
      this.reduced.forEach((car) => {
        car.root.visible = false;
      });
      this.suppliedPlayer.root.visible = true;
      return;
    }
    this.lodLevel = carLod(distance, this.lodLevel, quality, player);
    this.highDetail.visible = this.lodLevel === 0;
    this.reduced.forEach((car, index) => (car.root.visible = this.lodLevel === index + 1));
  }
  update(
    a: Float32Array,
    b: Float32Array,
    o: number,
    t: number,
    _dt: number,
    time: number,
    cockpit: boolean,
  ) {
    t = sampleChassisPose(a, b, o, t, this.root.position, this.root.quaternion);
    const source = snapshotSource(a, b, t);
    // Bikes and the three catalogue Formula cars supply their own articulated
    // model. Keep their APX host as a sampled camera and effects anchor.
    const definition = vehicleAt(Math.round(source[o + RACE_BASE + R.VEHICLE]));
    this.slotRoot.suspendWhenHidden =
      definition.dynamicsKind === 'bike' ||
      (this.catalogueBodiesAvailable && definition.drs && definition.id !== DEFAULT_VEHICLE_ID);
    if (this.slotRoot.suspendWhenHidden) return;
    time = sampleValue(a, b, H.TIME, t);
    if (this.suppliedPlayer) {
      if (this.displayClock.due(time, source[o + F.GEAR])) {
        drawSteeringDisplay(this.ctx, source, o);
        this.display.needsUpdate = true;
      }
      this.suppliedPlayer.update(a, b, o, t, cockpit);
      return;
    }
    let contactWater = 0;
    for (let i = 0; i < 4; i++) {
      const w = o + WHEEL_BASE + i * WHEEL_STRIDE;
      const load = sampleValue(a, b, w + W.LOAD, t);
      if (load > 20) contactWater += Math.max(0, sampleValue(a, b, w + W.WATER, t)) / 4;
    }
    const wetPaint = clamp(lerp(frameLiquidRain(a), frameLiquidRain(b), t) / 14, 0, 1);
    const airflow = sampleValue(a, b, o + F.SPEED, t);
    const spray = clamp((contactWater * Math.abs(airflow)) / 25, 0, 1);
    for (let i = 0; i <= this.reflectivePaint.length; i++)
      setPaintObservation(
        i === this.reflectivePaint.length ? this.accent : this.reflectivePaint[i],
        wetPaint,
        source[o + F.FRONT_HEALTH],
        source[o + F.REAR_HEALTH],
        time,
        airflow,
        spray,
      );
    // Update before the reduced-car return, using recorded interpolation rather
    // than a render timer. Pauses, seeks and hysteretic LOD handoffs stay in phase.
    this.rainLight.emissiveIntensity = rearLampIntensity(
      lerp(a[o + F.BRAKE], b[o + F.BRAKE], t),
      lerp(a[H.TIME], b[H.TIME], t),
    );
    this.endplateSignal.value = this.rainLight.emissiveIntensity;
    // Every visible representation shares this wheel's live material. Observe
    // snapshots before any LOD return; pit swaps and replay seeks cannot leave
    // reduced tyres clean/slick while the near representation is worn or wet.
    const compoundIndex = Math.round(source[o + F.COMPOUND]);
    const rain = frameLiquidRain(source);
    const tyreSpeed = sampleValue(a, b, o + F.SPEED, t);
    const phase = source[o + F.PIT_PHASE];
    const clock = formulaServiceValue(a, b, o, t, F.PIT_CLOCK);
    for (let i = 0; i < 4; i++) {
      const p = o + WHEEL_BASE + i * WHEEL_STRIDE;
      sampleFormulaTread(this.treads[i], a, b, o, p, t, compoundIndex, rain, tyreSpeed);
      this.covers[i].uniforms.coverBlur.value = this.treads[i].side.value.x;
      if (phase === 3 || phase === 4) {
        const load = Math.fround(wheelValue(a, b, o, p, W.LOAD, t));
        this.withdrawal[i] =
          Math.sign(WHEEL_POSITIONS[i][0]) * serviceWheelOffset(phase, clock, load);
        this.approach[i] = pitWheelLead(phase, clock, load);
      } else this.withdrawal[i] = this.approach[i] = 0;
      // The reduced wheels share these rotor materials, including during a replay seek.
      const discTemp = wheelValue(a, b, o, p, W.DISC_TEMP, t);
      this.discs[i].emissiveIntensity = clamp((discTemp - 500) / 450, 0, 2);
      // Blackbody hue: cherry red as the glow begins, orange at race heat.
      rotorGlowColour(discTemp, this.discs[i].emissive);
      this.reflections[i].sample(this.discs[i], this.withdrawal[i]);
    }
    this.wingMotion.sample(a, b, o, t);
    // Reduced representations a mirror may show (never more detailed than the
    // main view's) stay posed and damaged like the car.
    for (let level = Math.max(1, this.lodLevel); level <= this.reduced.length; level++)
      this.poseReduced(this.reduced[level - 1], a, b, o, t);
    // The shared suspension instances keep the last posed representation's
    // links; solve them once for it instead of once per representation.
    if (this.lodLevel > 0) {
      this.updateSuspension(this.reduced[this.reduced.length - 1].wheels);
      return;
    }
    this.poseDetailed(a, b, o, t, time, cockpit);
  }
  /** Show the representation for `level` without changing the chosen LOD:
   * a mirror pass shows small reflections coarser, then restores lodLevel. */
  showDetail(level: number) {
    if (this.suppliedPlayer) return;
    if (!Number.isInteger(level) || level < 0 || level > this.reduced.length)
      throw new Error('Invalid car detail level');
    this.highDetail.visible = level === 0;
    this.reduced.forEach((car, index) => (car.root.visible = level === index + 1));
  }
  private poseReduced(reduced: ReducedCar, a: Float32Array, b: Float32Array, o: number, t: number) {
    for (let i = 0; i < 4; i++) {
      const p = o + WHEEL_BASE + i * WHEEL_STRIDE;
      const contact = sampleWheelContact(a, b, o, i, t, this.contactPose);
      reduced.wheels[i].position.y = 0.05 - contactHubLength(contact, a, b, p, t);
      const radius =
        contactCylinderRadius(
          contact,
          wheelValue(a, b, o, p, W.RADIUS, t) || 0.335,
          0.245,
          i < 2 ? 0.155 : 0.19,
        ) / 0.335;
      // The reduced cylinder's axle is local Y; neither rim nor hub scales.
      reduced.tires[i].scale.set(radius, 1, radius);
      reduced.wheels[i].rotation.y = lerp(a[p + W.STEER], b[p + W.STEER], t);
      reduced.wheels[i].rotation.z = -lerp(a[p + W.CAMBER], b[p + W.CAMBER], t);
      reduced.spins[i].rotation.x = wheelPhase(a, b, o, p, t);
      reduced.spins[i].position.x = this.withdrawal[i];
      reduced.spins[i].position.z = this.approach[i];
      reduced.brakes[i].rotation.x = reduced.spins[i].rotation.x;
    }
    reduced.rearFlap.setTravel(sampleValue(a, b, o + RACE_BASE + R.DRS_FLAP, t));
    this.wingMotion.pose(reduced.front, reduced.rear);
  }
  private poseDetailed(
    a: Float32Array,
    b: Float32Array,
    o: number,
    t: number,
    time: number,
    cockpit: boolean,
  ) {
    const source = snapshotSource(a, b, t);
    const steer = sampleValue(a, b, o + F.STEER, t);
    this.steering.rotation.z = -steer * 2.2;
    const up = this.v.set(0, 1, 0).applyQuaternion(this.root.quaternion);
    const yawRate =
      up.x * sampleValue(a, b, o + F.WX, t) +
      up.y * sampleValue(a, b, o + F.WY, t) +
      up.z * sampleValue(a, b, o + F.WZ, t);
    this.driver.update(
      time,
      source[o + F.GEAR],
      source[o + F.ERS_MODE],
      lerp(a[o + F.G_LAT], b[o + F.G_LAT], t),
      lerp(a[o + F.G_LONG], b[o + F.G_LONG], t),
      lerp(a[o + F.G_VERT], b[o + F.G_VERT], t),
      cornerGaze(sampleValue(a, b, o + F.SPEED, t), steer, yawRate),
    );
    this.helmet.position.copy(this.driver.neck);
    this.helmet.rotation.set(this.driver.headPitch, this.driver.headYaw, this.driver.headRoll);
    this.visorRain.set(
      time,
      frameLiquidRain(source),
      sampleValue(a, b, o + F.SPEED, t),
      this.driver.headRoll,
      sampleValue(a, b, o + F.G_LAT, t),
    );
    this.cockpitControls.update(source, o);
    this.updateButtons(this.driver.actions.button);
    this.updateShiftLights(sampleValue(a, b, o + F.RPM, t));
    this.helmet.visible = !cockpit;
    for (let i = 0; i < 4; i++) {
      const p = o + WHEEL_BASE + i * WHEEL_STRIDE,
        pivot = this.wheelPivots[i];
      const contact = sampleWheelContact(a, b, o, i, t, this.contactPose);
      pivot.position.y = 0.05 - contactHubLength(contact, a, b, p, t);
      pivot.rotation.y = lerp(a[p + W.STEER], b[p + W.STEER], t);
      // Tire-force camber is signed about the rolling direction; the visual
      // axle uses the opposite local-Z rotation. Negative setup camber leans in.
      pivot.rotation.z = -lerp(a[p + W.CAMBER], b[p + W.CAMBER], t);
      this.wheelSpins[i].rotation.x = wheelPhase(a, b, o, p, t);
      this.wheelSpins[i].position.x = this.withdrawal[i];
      this.wheelSpins[i].position.z = this.approach[i];
      this.brakeRotors[i].rotation.x = this.wheelSpins[i].rotation.x;
      this.carcasses[i].update(
        this.wheelSpins[i].rotation.x,
        wheelValue(a, b, o, p, W.RADIUS, t),
        wheelValue(a, b, o, p, W.LOAD, t),
        wheelValue(a, b, o, p, W.PRESSURE, t),
        wheelValue(a, b, o, p, W.FLAT, t),
        contact,
      );
    }
    this.updateSuspension(this.wheelPivots);
    this.driveline.pose(this.wheelPivots, this.wheelSpins);
    this.exhaust.sample(sampleValue(a, b, o + F.RPM, t), sampleValue(a, b, o + F.ENGINE_TORQUE, t));
    this.rearFlap.setTravel(sampleValue(a, b, o + RACE_BASE + R.DRS_FLAP, t));
    this.wingMotion.pose(this.frontWing, this.rearWing);
    if (
      (this.id === 0 || cockpit || this.followedInstruments) &&
      this.displayClock.due(time, source[o + F.GEAR])
    ) {
      drawSteeringDisplay(this.ctx, source, o);
      this.display.needsUpdate = true;
    }
  }
  private lastPress = 0;
  private readonly buttonMatrix = new T.Matrix4();
  private updateButtons(press: number) {
    if (press === this.lastPress) return;
    this.lastPress = press;
    // The teal middle buttons share the thumb's travel, with 0.6 mm of
    // glove compression before the switch begins to move.
    for (let index = 1; index < 6; index += 3) {
      this.wheelButtons.getMatrixAt(index, this.buttonMatrix);
      this.buttonMatrix.elements[14] = -0.027 + Math.max(0, 0.0035 * press - 0.0006);
      this.wheelButtons.setMatrixAt(index, this.buttonMatrix);
    }
    this.wheelButtons.instanceMatrix.needsUpdate = true;
  }
  private lastLamps = -1;
  private updateShiftLights(rpm: number) {
    // The lamp bank follows each measured engine sample, independent of
    // the lower-rate dashboard texture. Paused frames require no upload.
    let lit = 0;
    while (lit < this.shiftLeds.count && shiftLight(rpm, lit)) lit++;
    if (this.lastLamps === lit) return;
    this.lastLamps = lit;
    for (let j = 0; j < this.shiftLeds.count; j++) {
      const c = j < 5 ? 0x49f083 : j < 8 ? 0xff5837 : 0x8ca5ff;
      this.shiftLeds.setColorAt(
        j,
        this.indicatorColor.setHex(j < lit ? c : 0x253139).multiplyScalar(j < lit ? 1.85 : 1),
      );
    }
    this.shiftLeds.instanceColor!.needsUpdate = true;
  }
  private updateSuspension(pivots: readonly T.Group[]) {
    // Both front tie rods use the same rack stroke. Average the measured
    // left/right angle to retain Ackermann at the outboard steering arms.
    if (this.toeLinks.length) {
      const stroke =
        TIE_ARM * 0.5 * (Math.sin(pivots[0].rotation.y) + Math.sin(pivots[1].rotation.y));
      this.toeLinks[0].anchor.x = stroke - 0.09;
      this.toeLinks[1].anchor.x = stroke + 0.09;
    }
    for (let j = 0; j < this.suspension.count; j++) {
      const link = j < this.links.length ? this.links[j] : this.toeLinks[j - this.links.length];
      const pivot = pivots[link.wheel];
      this.v.set(link.dx, link.dy, link.dz).applyQuaternion(pivot.quaternion).add(pivot.position);
      const length = this.v.distanceTo(link.anchor);
      link.mesh.position.copy(this.v).add(link.anchor).multiplyScalar(0.5);
      this.v.sub(link.anchor).normalize();
      // Local Y spans the joints. Align the aerofoil chord with car-forward
      // projected perpendicular to that span, rather than rolling it upright.
      this.linkChord.set(0, 0, 1).addScaledVector(this.v, -this.v.z);
      if (this.linkChord.lengthSq() < 1e-10)
        this.linkChord.set(1, 0, 0).addScaledVector(this.v, -this.v.x);
      this.linkChord.normalize();
      this.linkThickness.crossVectors(this.linkChord, this.v).normalize();
      this.linkBasis.makeBasis(this.linkChord, this.v, this.linkThickness);
      link.mesh.quaternion.setFromRotationMatrix(this.linkBasis);
      link.mesh.scale.y = length;
      link.mesh.updateMatrix();
      this.suspension.setMatrixAt(j, link.mesh.matrix);
    }
    this.suspension.instanceMatrix.needsUpdate = true;
    // Bounds follow articulated endpoints; stale instance bounds must not cull links.
    this.suspension.computeBoundingBox();
    this.suspension.computeBoundingSphere();
  }
}
