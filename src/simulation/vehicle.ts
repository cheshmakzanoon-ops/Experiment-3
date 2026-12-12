import { RoadContactFrame } from './road-contact.ts';
import { SkidContact, SKID_CONTACT } from './skid-contact.ts';
import { MARSHAL } from './marshal.ts';
import { FrictionClutch } from './clutch.ts';
import { drivingSlip } from './driving-assists.ts';
import { RegenerativeBrakes } from './regenerative-braking.ts';
import { carrierOmega, distributeDrive, drivenInertiaFactor } from './differential.ts';
import { TIRE_FAMILIES } from './tire-families.ts';
import { DebrisPool, releaseSpin } from './damage.ts';
import { approach, clamp, G, Vec3 } from '../core/math.ts';
import { aero, floorCentre, lagHeight, plungeDamping, type AeroForces } from './aero.ts';
import {
  differentialOutput,
  differentialTorques,
  resolveDifferential,
  type DifferentialDefinition,
} from './differential.ts';
import { combustionTorque, curveTorque, EngineState, frictionTorque } from './powertrain.ts';
import { geometricLoad, HubSolver, kinematicCamber, resolveSuspension } from './suspension.ts';
import { vehicleDynamics, type VehicleDynamics } from './vehicle-dynamics.ts';
import { DRS, OVERTAKE } from './drs.ts';
import { CROSSWIND, crosswindForce, windLoadFactor } from './weather.ts';
import { FORMULA_APX01, setupFor, type VehicleDefinition, type VehicleSpec } from './vehicles.ts';
import {
  controls,
  DEFAULT_SETUP,
  WING_DETACH_HEALTH,
  type Assist,
  type Compound,
  type Controls,
  type Setup,
} from './config.ts';
import { RigidBody } from './rigid.ts';
import { wheelAngularMomentum } from './wheel-momentum.ts';
import {
  brakeEfficiency,
  makeTire,
  peakGrip,
  resetTireContact,
  slipScale,
  solveTire,
  type Tire,
} from './tire.ts';
import { surfaceSample, trackPoint, type Track } from './track.ts';
/** The Formula car's wheel centres (renderer/tests); entrants use their definition. */
export const WHEEL_POSITIONS = FORMULA_APX01.wheelPositions;
export function engineTorque(rpm: number, spec: VehicleSpec = FORMULA_APX01.spec) {
  return curveTorque(rpm, spec);
}
/** Largest internal integration step (s): a longer step call is split into
 * equal substeps, so stiff contact, tyre and suspension modes see at most
 * this step whatever the caller's rate (60/120/240 Hz give the same physics). */
export const MAX_SUBSTEP = 1 / 240;
/** Road slope (banking or gradient, rise over run) above which `place` tilts
 * the chassis onto the road plane. The catalogue's cross-fall and grid
 * gradients are well under it, so their placement is unchanged. */
export const PLACE_ALIGN_SLOPE = 0.03;
export class Vehicle {
  readonly body = new RigidBody();
  readonly input: Controls = controls();
  readonly tires: Tire[];
  readonly contacts = [0, 1, 2, 3].map(() => surfaceSample());
  readonly contactPoints = [0, 1, 2, 3].map(() => new Vec3());
  readonly hubs = [0, 1, 2, 3].map(() => new Vec3());
  readonly origins = [0, 1, 2, 3].map(() => new Vec3());
  readonly pointVelocities = [0, 1, 2, 3].map(() => new Vec3());
  readonly contactFrames = [0, 1, 2, 3].map(() => new RoadContactFrame());
  readonly skid: SkidContact;
  readonly normalLoads = new Float64Array(4);
  /** Actual angles used by the tire solve, retained for telemetry and presentation. */
  readonly wheelSteering = new Float64Array(4);
  readonly wheelCamber = new Float64Array(4);
  readonly aero: AeroForces = { front: 0, rear: 0, floor: 0, drag: 0, wake: 0 };
  readonly localVelocity = new Vec3();
  readonly forward = new Vec3(0, 0, 1);
  readonly up = new Vec3(0, 1, 0);
  readonly setup: Setup;
  readonly trackPosition = trackPoint();
  fuel = 24;
  readonly spec: VehicleSpec;
  readonly wheelPositions: VehicleDefinition['wheelPositions'];
  battery: number;
  rpm: number;
  readonly clutch: FrictionClutch;
  readonly brakes: RegenerativeBrakes;
  /** Tyre, suspension, powertrain, differential and aero-platform blocks
   * (vehicle-dynamics.ts). Not `dynamics`: BikeVehicle uses that name. */
  readonly physics: VehicleDynamics;
  /** Massless-hub suspension state (hub travel per corner). */
  readonly hub: HubSolver;
  /** Intake and turbo state of the engine. */
  readonly engine = new EngineState();
  /** Geometric link load from the last tread forces (N along chassis up). */
  readonly jacking = new Float64Array(4);
  /** Slipstream (tow) fraction behind another car this step (drag only). */
  slipstream = 0;
  private readonly diff: DifferentialDefinition;
  private readonly diffOut = differentialOutput();
  /** Lagged floor clearances seen by the underbody flow (m). */
  private aeroFront = NaN;
  private aeroRear = NaN;
  private lateralAxis = new Vec3(1, 0, 0);
  /** Driven wheel pair (rear for rwd, front for fwd). */
  private readonly drivenLeft: number;
  private readonly drivenRight: number;
  /** AWD centre split (front share), null for a single driven axle. */
  private readonly frontShare: number | null;
  /** Per-wheel drive torque from a catalogue driveline (vehicle-catalogue). */
  private readonly driveTorque = new Float64Array(4);
  private readonly wheelOmega = new Float64Array(4);
  private readonly brakeDemand = new Float64Array(4);
  private readonly brakeRelease = new Float64Array(4);
  private readonly spinBefore = new Vec3();
  private readonly spinAfter = new Vec3();
  engineOutputTorque = 0;
  gear = 1;
  shiftClock = 0;
  steer = 0;
  throttle = 0;
  brake = 0;
  speed = 0;
  s = 0;
  lateral = 0;
  wake = 0;
  frontHealth = 1;
  rearHealth = 1;
  floorHealth = 1;
  suspensionDamage = 0;
  readonly cornerDamage = new Float64Array(4);
  readonly debris = new DebrisPool();
  lostMass = 0;
  sidepodHealth = 1;
  jackHeight = 0;
  pitYielding = false;
  pitLastS = 0;
  frontRideHeight = 0;
  rearRideHeight = 0;
  private frontDetached = false;
  private rearDetached = false;
  motorPower = 0;
  /** Fan-assisted floor suction this step (N); 0 without a fan. */
  fanForce = 0;
  regenerationPower = 0;
  impact = 0;
  bottomEnergy = 0;
  gLong = 0;
  gLat = 0;
  gVert = 0;
  autoShift = true;
  pitRequested = false;
  inPit = false;
  pitPhase = 0;
  pitClock = 0;
  pitStops = 0;
  nextCompound: Compound = 'medium';
  /** Every compound this car has run in the session (mandatory stop rule). */
  readonly compoundsUsed = new Set<Compound>();
  aiTarget = 0;
  aiOffset = 0;
  retired = false;
  finishTime = 0;
  /** DRS: open request this step (player key or AI), granted state, flap 0..1. */
  drsRequest = false;
  drsOpen = false;
  drsFlap = 0;
  /** Seconds left of the ERS overtake boost. */
  overtakeClock = 0;
  /** Seconds spent overturned (on its side or roof) and nearly stationary. */
  upsetClock = 0;
  private force = new Vec3();
  private point = new Vec3();
  private lengthScratch = new Float64Array(4);
  private restScratch = new Float64Array(4);
  private localPoint = new Vec3();
  private localAccel = new Vec3();
  private relativeAir = new Vec3();
  private localAir = new Vec3();
  private surface = surfaceSample();
  private axis = new Vec3();
  private tireAxle = new Vec3();
  private down = new Vec3(0, -1, 0);
  constructor(
    readonly id: number,
    compound: Compound = 'medium',
    setup: Setup = DEFAULT_SETUP,
    readonly assist: Assist = 'sport',
    readonly definition: VehicleDefinition = FORMULA_APX01,
  ) {
    const spec = (this.spec = definition.spec);
    const skid = definition.stations.skid;
    this.skid = skid
      ? new SkidContact(
          [1, -1].flatMap((z) =>
            [-1, 1].map((x) => [
              x * skid[0],
              definition.stations.floorY,
              z > 0 ? skid[1] : skid[2],
            ]),
          ),
        )
      : new SkidContact();
    this.wheelPositions = definition.wheelPositions;
    this.setup =
      definition === FORMULA_APX01 ? { ...setup } : setupFor(definition, setup, DEFAULT_SETUP);
    this.battery = spec.maxBatteryJ * 0.8;
    this.rpm = spec.idleRPM;
    const dynamics = (this.physics = vehicleDynamics(definition));
    this.frontShare =
      definition.drivetrain === 'awd' ? (definition.driveline?.centre?.frontShare ?? 0.5) : null;
    this.brakes = new RegenerativeBrakes(
      definition.hybridAxle || definition.drivetrain === 'fwd' ? 1 : (this.frontShare ?? 0),
    );
    // A catalogue power unit (spec.engine) carries its own clutch and inertia;
    // otherwise the engine block of the vehicle's dynamics (powertrain.ts).
    const engine = spec.engine;
    const bikeClutch = definition.bike?.manualClutch;
    this.clutch = new FrictionClutch(
      spec.idleRPM,
      // FrictionClutch sums two referred wheel inertias. A GP machine's
      // single rear wheel therefore contributes half in each slot.
      bikeClutch ? spec.wheelInertia / 2 : spec.wheelInertia * drivenInertiaFactor(this.frontShare),
      bikeClutch?.capacity ?? engine?.clutchCapacity ?? 760,
      bikeClutch?.inertia ?? engine?.inertia ?? dynamics.engine.inertia,
      engine?.engageRPM ?? spec.idleRPM,
    );
    this.diff = resolveDifferential(dynamics.differential, this.setup);
    this.hub = new HubSolver(
      resolveSuspension(
        dynamics.suspension,
        this.setup,
        dynamics.tyre.verticalStiffness,
        dynamics.tyre.verticalDamping,
        spec.travel,
      ),
    );
    this.body.inertia.set(spec.inertia[0], spec.inertia[1], spec.inertia[2]);
    if (definition.fuelLoad !== undefined) this.fuel = definition.fuelLoad;
    this.body.mass = spec.dryMass + this.fuel;
    this.drivenLeft = definition.drivetrain === 'fwd' ? 0 : 2;
    this.drivenRight = this.drivenLeft + 1;
    this.tires = [0, 1, 2, 3].map((i) =>
      makeTire(
        compound,
        i < 2 ? this.setup.frontPressure : this.setup.rearPressure,
        spec.wheelRadius,
        spec.wheelInertia,
        i < 2 ? definition.tireGrip : (definition.tireGripRear ?? definition.tireGrip),
        this.looseGrip,
        dynamics.tyre,
        this.winterGrip,
        this.definition.tireFamily ? TIRE_FAMILIES[this.definition.tireFamily].blockDrainageMm : 0,
      ),
    );
    this.compoundsUsed.add(compound);
    this.updateWheelAlignment();
  }
  private readonly placeForward = new Vec3();
  private readonly placeUp = new Vec3();
  private readonly placeLeft = new Vec3();
  place(track: Track, s: number, offset = 0) {
    track.at(s, this.trackPosition);
    const p = this.trackPosition;
    this.body.position.set(
      p.x + p.nx * offset,
      p.y + p.bank * offset + (this.definition.restHeight ?? 0.516),
      p.z + p.nz * offset,
    );
    this.body.orientation.yaw(Math.atan2(p.tx, p.tz));
    // A steep or banked road (an oval's banking, a hillside grid) is a
    // surface to rest on, not a floor to fall onto: start with the chassis on
    // the road's own plane so the grid does not settle (and read as a jump
    // start). Slopes under PLACE_ALIGN_SLOPE keep the flat placement exactly.
    if (Math.hypot(p.bank, p.gradient) > PLACE_ALIGN_SLOPE) {
      const f = this.placeForward.set(p.tx, p.gradient, p.tz).normalize(),
        up = this.placeUp
          .set(-p.tx * p.gradient - p.nx * p.bank, 1, -p.tz * p.gradient - p.nz * p.bank)
          .normalize(),
        left = this.placeLeft.cross(up, f);
      this.body.orientation.fromBasis(left, up, f);
    }
    this.body.velocity.set(0, 0, 0);
    this.body.omega.set(0, 0, 0);
    this.s = s;
    this.pitLastS = s;
    this.lateral = offset;
    this.hub.reset();
    for (const tire of this.tires) resetTireContact(tire);
    this.jacking.fill(0);
    this.aeroFront = this.aeroRear = NaN;
  }
  replaceTires(compound: Compound) {
    this.compoundsUsed.add(compound);
    for (let i = 0; i < 4; i++)
      this.tires[i] = makeTire(
        compound,
        i < 2 ? this.setup.frontPressure : this.setup.rearPressure,
        this.spec.wheelRadius,
        this.spec.wheelInertia,
        i < 2
          ? this.definition.tireGrip
          : (this.definition.tireGripRear ?? this.definition.tireGrip),
        this.looseGrip,
        this.physics.tyre,
        this.winterGrip,
        this.definition.tireFamily ? TIRE_FAMILIES[this.definition.tireFamily].blockDrainageMm : 0,
      );
  }
  private get looseGrip() {
    const family = this.definition.tireFamily;
    return family ? TIRE_FAMILIES[family].looseGrip : 0;
  }
  private get winterGrip() {
    const family = this.definition.tireFamily;
    return family ? TIRE_FAMILIES[family].winterGrip : 0;
  }
  /** A gripping tyre ties its wheel to the vehicle: refer that share of the
   * vehicle's inertia to the clutch while the driven tyres grip, the wheel's
   * own while they spin (EngineSpec.clutchCoupling). Without it a light,
   * low-inertia engine through a tall reduction slips a locked clutch.
   * Contact/slip come from the preceding tyre solve (operator splitting):
   * loss or reacquisition changes the referral on the following substep.
   * This is an effective grounded inertia, not a simultaneous clutch/road
   * constraint solve. Every driven contact must support load; an unloaded
   * wheel cannot borrow chassis mass to synchronize an airborne driveline. */
  private coupleClutch(share: number) {
    const t = this.tires,
      supported =
        this.frontShare === null
          ? t[this.drivenLeft].load > 1 && t[this.drivenRight].load > 1
          : t.every((wheel) => wheel.load > 1),
      slip =
        this.frontShare === null
          ? Math.max(Math.abs(t[this.drivenLeft].slip), Math.abs(t[this.drivenRight].slip))
          : Math.max(
              Math.abs(t[0].slip),
              Math.abs(t[1].slip),
              Math.abs(t[2].slip),
              Math.abs(t[3].slip),
            ),
      grip = supported ? clamp(1 - slip / 0.12, 0, 1) : 0,
      wheels = this.frontShare === null ? 2 : 4,
      vehicle = (this.body.mass * this.spec.wheelRadius ** 2) / wheels;
    this.clutch.wheelInertia =
      (this.spec.wheelInertia + share * grip * vehicle) * drivenInertiaFactor(this.frontShare);
  }
  /** Gearbox output speed: driven-axle mean, or the AWD centre carrier. */
  private drivenOmega() {
    if (this.frontShare === null)
      return (this.tires[this.drivenLeft].omega + this.tires[this.drivenRight].omega) * 0.5;
    for (let i = 0; i < 4; i++) this.wheelOmega[i] = this.tires[i].omega;
    return carrierOmega(this.wheelOmega, this.frontShare);
  }
  shift(direction: number) {
    if (this.shiftClock > 0) return;
    const spec = this.spec,
      next = clamp(this.gear + Math.sign(direction), -1, spec.gearRatios.length - 2),
      ratio = spec.gearRatios[next + 1] * spec.finalDrive,
      predicted = Math.abs((this.drivenOmega() * ratio * 60) / (Math.PI * 2));
    if (predicted > spec.limiterRPM || (next < 0 && this.speed > 2)) return;
    this.gear = next;
    this.shiftClock = this.physics.gearbox.shiftTime;
  }
  /** Ackermann, toe, damage and kinematic camber (static + gain in bump),
   * relative to the chassis; the tyre adds the chassis roll to the road. */
  private updateWheelAlignment() {
    const suspension = this.physics.suspension;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1,
        axle = i < 2 ? suspension.front : suspension.rear,
        travel = this.hub.travel[i],
        toe = ((i < 2 ? this.setup.frontToe : this.setup.rearToe) + axle.bumpSteer * travel) * side,
        ackermann =
          i < 2
            ? Math.atan(
                (this.spec.wheelbase * Math.tan(this.steer)) /
                  (this.spec.wheelbase - this.wheelPositions[i][0] * Math.tan(this.steer)),
              )
            : 0;
      this.wheelSteering[i] = ackermann + toe + this.cornerDamage[i] * 0.07 * side;
      this.wheelCamber[i] = kinematicCamber(
        i < 2 ? this.setup.frontCamber : this.setup.rearCamber,
        axle.camberGain,
        travel,
        side,
      );
    }
  }
  step(dt: number, track: Track) {
    if (!Number.isFinite(dt) || dt <= 0) throw new Error('Invalid vehicle timestep');
    const count = dt <= MAX_SUBSTEP * (1 + 1e-9) ? 1 : Math.ceil(dt / MAX_SUBSTEP - 1e-9);
    for (let k = 0; k < count; k++) this.integrate(dt / count, track);
  }
  private integrate(dt: number, track: Track) {
    wheelAngularMomentum(this.tires, this.wheelSteering, this.wheelCamber, this.spinBefore);
    const b = this.body,
      spec = this.spec,
      dynamics = this.physics,
      engineDef = dynamics.engine;
    b.mass = spec.dryMass + this.fuel - this.lostMass;
    this.debris.step(dt, track);
    b.clear();
    b.force.y = -b.mass * G;
    b.orientation.inverseRotate(b.velocity, this.localVelocity);
    b.orientation.rotate(this.axis.set(0, 0, 1), this.forward);
    b.orientation.rotate(this.axis.set(0, 1, 0), this.up);
    this.speed = b.velocity.length();
    this.bottomEnergy = 0;
    this.lateral = track.nearest(b.position.x, b.position.z, this.trackPosition, b.position.y);
    this.s = this.trackPosition.s;
    const speedSteer = this.assist === 'sport' ? 1 / (1 + this.speed * 0.018) : 1;
    this.steer = approach(this.steer, this.input.steer * spec.maxSteer * speedSteer, 1.6 * dt);
    this.throttle = clamp(this.input.throttle, 0, 1);
    this.brake = clamp(this.input.brake, 0, 1);
    // The automatic limiter reduces requested power, never clamps body velocity.
    if (this.inPit && track.pitSpeedZone(this.s))
      this.throttle *= clamp((MARSHAL.pitSpeed - this.speed) / 0.8, 0, 1);
    if (this.retired) {
      this.throttle = 0;
      this.brake = 1;
    }
    if (this.assist === 'sport') {
      // Traction control acts on the driven tyres (all four for AWD) relative
      // to their current peak slip (0.16 at the reference slick's 0.25), so it
      // holds the same margin on a wet or loose surface whose force peaks at a
      // smaller slip.
      const t = this.tires;
      let slip = 0,
        scale = 1.6;
      for (let i = 0; i < 4; i++) {
        if (this.frontShare === null && i !== this.drivenLeft && i !== this.drivenRight) continue;
        // These retained contact velocities/bases belong to the same solved
        // substep as tire.slip. A chassis speed magnitude cannot distinguish
        // reversing, a steered wheel, or opposite wheel travel during a spin.
        slip = Math.max(
          slip,
          drivingSlip(
            t[i].slip,
            this.pointVelocities[i].dot(this.contactFrames[i].forward),
            t[i].omega * t[i].radius,
            this.input.reverse ? -1 : this.gear,
          ),
        );
        scale = Math.min(scale, slipScale(t[i]));
      }
      this.throttle /= 1 + Math.max(0, slip - 0.16 * scale) * 4.5;
    }
    if (this.input.reverse && this.speed < 1.5) this.gear = -1;
    else if (!this.input.reverse && this.gear < 0 && this.speed < 1.5) this.gear = 1;
    if (this.input.shift) {
      this.shift(this.input.shift);
      this.input.shift = 0;
      this.autoShift = false;
    }
    this.shiftClock = Math.max(0, this.shiftClock - dt);
    // Driven-axle speed (the name is historical: rear for the rwd Formula car).
    const signedRearOmega = this.drivenOmega();
    const rearOmega = Math.abs(signedRearOmega);
    this.rpm = Math.max(0, (this.clutch.engineOmega * 30) / Math.PI);
    if (this.autoShift && this.gear > 0 && !this.input.manualClutch) {
      // Wheel-coupled RPM excludes free-revving launch slip from shift decisions.
      const coupledRPM =
        (rearOmega * Math.abs(spec.gearRatios[this.gear + 1] * spec.finalDrive) * 30) / Math.PI;
      if (coupledRPM > spec.shiftRPM && this.gear < spec.gearRatios.length - 2) this.shift(1);
      else if (coupledRPM < spec.downshiftRPM && this.gear > 1) this.shift(-1);
    }
    const ratio = spec.gearRatios[this.gear + 1] * spec.finalDrive;
    const shaft = Math.max(0, this.clutch.engineOmega);
    // A catalogue power unit (spec.engine) carries its own friction and idle
    // governor ceiling; otherwise the dynamics engine block (powertrain.ts).
    const engine = spec.engine;
    const internalFriction = engine
      ? engine.frictionBase + shaft * engine.frictionPerRad
      : frictionTorque(engineDef, shaft);
    // Powered idle governor prevents unintended restart/stabilization without
    // fuel. It supplies real shaft torque rather than clamping engine RPM.
    const idleTorque =
      this.fuel > 0
        ? clamp(((spec.idleRPM * Math.PI) / 30 - shaft) * 3, 0, engine ? engine.idleTorque : 180)
        : 0;
    // Intake filling and turbo spool lag the pedal (powertrain.ts).
    this.engine.advance(engineDef, this.throttle, this.rpm, dt);
    let ice =
      this.fuel > 0
        ? combustionTorque(engineDef, spec, this.engine, this.rpm, shaft) + idleTorque
        : 0;
    const shifting = this.shiftClock > 0;
    if (shifting) ice *= 1 - dynamics.gearbox.shiftCut;
    if (this.rpm > spec.limiterRPM) ice = 0;
    const deploy =
      this.overtakeClock > 0
        ? OVERTAKE.deploy
        : this.input.ers === 2
          ? 1
          : this.input.ers === 1
            ? 0.55
            : 0;
    this.overtakeClock = Math.max(0, this.overtakeClock - dt);
    if (!this.definition.drs || this.rearHealth <= WING_DETACH_HEALTH) {
      this.drsOpen = false;
      this.drsFlap = 0;
    } else this.drsFlap = clamp(this.drsFlap + (this.drsOpen ? dt : -dt) / DRS.travel, 0, 1);
    // An axle motor (hybridAxle) drives its own wheels above its threshold
    // speed instead of adding shaft torque; it regenerates on that axle.
    const axleMotor = this.definition.hybridAxle;
    const motorPower =
      this.gear > 0 &&
      this.brake < 0.05 &&
      this.shiftClock === 0 &&
      shaft > 100 &&
      (!axleMotor || this.speed >= axleMotor.minSpeed)
        ? Math.min(spec.motorPowerW * deploy * this.throttle, (this.battery * 0.94) / dt)
        : 0;
    const motor = axleMotor ? 0 : motorPower / Math.max(shaft, 100);
    const drag = Math.min(
      internalFriction,
      (Math.max(0, this.clutch.engineOmega) * this.clutch.inertia) / dt,
    );
    this.engineOutputTorque = ice;
    // Automatic anti-stall releases the clutch while braking below idle's
    // wheel-coupled speed. Otherwise the idle governor drives through a light
    // brake pedal until a hard-coded 3 m/s threshold. Manual clutch stays manual.
    const automaticStop =
      !this.input.manualClutch &&
      this.throttle < 0.02 &&
      (this.speed < 3 ||
        (this.brake > 0.02 && signedRearOmega * ratio < ((spec.idleRPM * Math.PI) / 30) * 0.9));
    if (spec.engine?.clutchCoupling) this.coupleClutch(spec.engine.clutchCoupling);
    const wheelTorque = this.clutch.step(
      dt,
      ice + motor - drag,
      signedRearOmega,
      ratio,
      this.input.clutch,
      !this.input.manualClutch,
      (shifting && dynamics.gearbox.shiftCut > 0) || automaticStop,
    );
    this.rpm = Math.max(0, (this.clutch.engineOmega * 30) / Math.PI);
    this.motorPower = motorPower;
    this.battery = Math.max(0, this.battery - (motorPower * dt) / 0.94);
    this.fuel = Math.max(
      0,
      this.fuel - ((Math.max(0, ice) * shaft) / (0.43 * 43e6) + (this.fuel > 0 ? 0.00045 : 0)) * dt,
    );
    const frontOmega = axleMotor ? Math.abs((this.tires[0].omega + this.tires[1].omega) * 0.5) : 0;
    const axleMotorTorque = axleMotor ? motorPower / Math.max(2 * frontOmega, 10) : 0;
    // A catalogue driveline (differential.ts: open/LSD/locked axles and an AWD
    // centre) distributes the drive; otherwise the driven-axle differential of
    // the vehicle's dynamics (the APX-01/TC-1 viscous axle, or an override).
    const driveline = this.definition.driveline;
    if (driveline) {
      for (let i = 0; i < 4; i++) this.wheelOmega[i] = this.tires[i].omega;
      distributeDrive(
        this.driveTorque,
        driveline,
        this.definition.drivetrain,
        wheelTorque,
        this.wheelOmega,
        spec.wheelInertia,
        dt,
        this.setup.diffPower,
        this.setup.diffCoast,
      );
    } else {
      differentialTorques(
        this.diff,
        wheelTorque,
        this.input.throttle > 0.08,
        this.tires[this.drivenLeft].omega,
        this.tires[this.drivenRight].omega,
        this.tires[this.drivenLeft].inertia,
        this.tires[this.drivenRight].inertia,
        dt,
        this.diffOut,
        // Previous tread reaction and external axial rolling moment predict
        // each tyre's share of the driven axle's angular acceleration.
        -this.tires[this.drivenLeft].fx * this.tires[this.drivenLeft].radius +
          this.tires[this.drivenLeft].rollingTorque,
        -this.tires[this.drivenRight].fx * this.tires[this.drivenRight].radius +
          this.tires[this.drivenRight].rollingTorque,
      );
      this.driveTorque.fill(0);
      this.driveTorque[this.drivenLeft] = this.diffOut.first;
      this.driveTorque[this.drivenRight] = this.diffOut.second;
    }
    if (axleMotor) {
      this.driveTorque[0] += axleMotorTorque;
      this.driveTorque[1] += axleMotorTorque;
    }
    const hub = this.hub,
      tyreDef = dynamics.tyre;
    // Current steering with the previous solved hub travel orients this
    // step's finite tire crown. Alignment is refreshed after the hub solve.
    this.updateWheelAlignment();
    for (let i = 0; i < 4; i++) {
      const pos = this.wheelPositions[i],
        t = this.tires[i],
        origin = this.origins[i],
        s = this.contacts[i];
      b.orientation.rotate(this.localPoint.set(pos[0], pos[1], pos[2]), origin).add(b.position);
      this.down.copy(this.up).scale(-1);
      const contact = this.contactPoints[i],
        radius = t.radius - t.flatSpot * 0.002 * (1 + Math.cos(t.rotation));
      let supportLength: number;
      if (track.castTire) {
        const camber = this.wheelCamber[i],
          steering = this.wheelSteering[i],
          c = Math.cos(camber);
        b.orientation.rotate(
          this.tireAxle.set(c * Math.cos(steering), -Math.sin(camber), -c * Math.sin(steering)),
          this.tireAxle,
        );
        supportLength = track.castTire(
          origin,
          this.down,
          1.5,
          radius,
          tyreDef.width * 0.5,
          this.tireAxle,
          s,
          contact,
        );
      } else {
        // Open-world and other Track-shaped adapters own their analytic casts.
        const distance = track.cast(origin, this.down, 1.5, s);
        supportLength = distance - radius / Math.max(0.15, this.up.dot(s.normal));
        if (Number.isFinite(distance)) contact.copy(origin).addScaled(this.down, distance);
      }
      if (!Number.isFinite(supportLength)) {
        track.sample(origin.x, origin.z, s, origin.y);
        contact.set(origin.x, s.height, origin.z);
      }
      const cosine = clamp(this.up.dot(s.normal), 0.15, 1),
        rest =
          spec.restLength + (i < 2 ? this.setup.frontRide - 0.065 : this.setup.rearRide - 0.075),
        // Deformable ground sits lower by the tyre's sinkage (surface-material.ts).
        length = supportLength + t.sinkage / cosine;
      b.pointVelocity(contact, this.pointVelocities[i]);
      const compression = Number.isFinite(length) ? rest - length : -1;
      // Radial tyre stiffness rises with inflation pressure; a flat carcass is soft.
      const dp = (t.pressure - tyreDef.nominalPressure) / tyreDef.nominalPressure;
      hub.tyreRate[i] =
        tyreDef.verticalStiffness *
        clamp(1 + tyreDef.verticalPressureGain * dp, 0.5, 1.6) *
        (t.punctured ? 0.25 : 1);
      hub.compression[i] = compression;
      hub.normalCosine[i] = cosine;
      // The query returns suspension-axis travel. Project normal gap speed
      // into that same coordinate; HubSolver projects radial force/work back.
      hub.rate[i] = -this.pointVelocities[i].dot(s.normal) / cosine;
      // A wheel can still reach the road below its zero-travel plane. The
      // unilateral hub solve decides whether it actually carries load.
      hub.contact[i] =
        Number.isFinite(length) && compression > -hub.hardware[i].droop && this.up.y >= 0.25
          ? 1
          : 0;
      // Link forces push on the same compliant hub/tyre series as the spring.
      // Feed back the preceding substep's force while this contact is a
      // candidate; a missed road cast cannot leave a stale geometric load.
      hub.linkLoad[i] = hub.contact[i] ? this.jacking[i] : 0;
      this.lengthScratch[i] = length;
      this.restScratch[i] = rest;
    }
    // Implicit massless-hub solve: springs, stops, dampers, bars, tyre radial.
    hub.solve(dt);
    for (let i = 0; i < 4; i++) {
      const t = this.tires[i],
        length = this.lengthScratch[i],
        rest = this.restScratch[i];
      // Geometric wheel travel retains its suspension-axis coordinate. The
      // carcass deflection is radial for contact length, sinkage and rendering.
      t.length = Math.min(rest + hub.hardware[i].droop, Math.max(0.06, length));
      t.compression = Number.isFinite(length) ? Math.max(0, rest - length) : 0;
      t.deflection = hub.contact[i]
        ? hub.normalCosine[i] * Math.max(0, hub.compression[i] - hub.travel[i])
        : 0;
      this.hubs[i].copy(this.origins[i]).addScaled(this.up, -t.length);
      this.normalLoads[i] = hub.tyreForce[i];
    }
    this.updateWheelAlignment();
    b.orientation.rotate(this.axis.set(1, 0, 0), this.lateralAxis);
    let regenerativeDirectionStable = true;
    for (let i = 0; i < 4; i++) {
      // The hub solve already includes the link share in radial contact force.
      // Adding it again here would bypass carcass compliance and duplicate it.
      this.normalLoads[i] = hub.contact[i]
        ? this.normalLoads[i] * (1 - this.cornerDamage[i] * 0.5)
        : 0;
      const t = this.tires[i],
        s = this.contacts[i];
      const basis = this.contactFrames[i];
      if (!basis.set(b.orientation, this.wheelSteering[i], s.normal, this.wheelCamber[i]))
        this.normalLoads[i] = 0;
      const long = this.pointVelocities[i].dot(basis.forward),
        total =
          spec.brakeTorque *
          (i < 2 ? this.setup.brakeBias : 1 - this.setup.brakeBias) *
          this.brake *
          0.5;
      const brakingSlip = drivingSlip(
        t.slip,
        long,
        t.omega * t.radius,
        this.input.reverse ? -1 : this.gear,
      );
      this.brakeRelease[i] =
        this.assist === 'sport' ? 1 / (1 + Math.max(0, -brakingSlip - 0.14 * slipScale(t)) * 9) : 1;
      this.brakeDemand[i] = total * brakeEfficiency(t.discTemp);
      if (this.brakes.weights[i] > 0 && spec.regenPowerW > 0 && this.brake > 0) {
        const load = this.normalLoads[i],
          planarSpeed = Math.hypot(long, this.pointVelocities[i].dot(basis.lateral)),
          treadTorqueBound =
            load < 1
              ? 0
              : load *
                Math.max(0.001, peakGrip(t, load, s, planarSpeed)) *
                t.construction.longitudinalFriction *
                t.nominalRadius;
        // solveTire selects its brake half-line from the torque at omega=0.
        // The ellipse bounds |Fx| and rolling torque is zero there. This
        // sufficient bound guarantees the completed wheel keeps its current
        // sign, even with unknown contact strain. Without it an output could
        // reverse mid-step and impersonate an independent generator. Friction
        // supplies the identical total braking whenever the bound is uncertain.
        if (
          (t.inertia * Math.abs(t.omega)) / dt + Math.sign(t.omega) * this.driveTorque[i] <=
          this.brakeDemand[i] * this.brakeRelease[i] + treadTorqueBound + 1e-6
        )
          regenerativeDirectionStable = false;
      }
    }
    // First establish all four brake/ABS demands. A shared motor respects the
    // most restrictive connected ABS channel; friction supplies the remainder
    // at each wheel. A crankshaft generator cannot act through neutral or an
    // open clutch. A separate front motor remains connected independently.
    this.brakes.prepare(
      this.brakeDemand,
      this.brakeRelease,
      this.tires,
      spec.regenPowerW * this.brake,
      spec.maxBatteryJ - this.battery,
      dt,
      !regenerativeDirectionStable ? 0 : axleMotor ? 1 : ratio === 0 ? 0 : this.clutch.engagement,
      // Reserve the remaining clutch capacity in the generator's direction.
      // A saturated back-driven clutch cannot transmit extra generator torque.
      axleMotor
        ? Infinity
        : Math.abs(ratio) *
            Math.max(
              0,
              this.clutch.capacity * this.clutch.engagement +
                Math.sign(ratio * signedRearOmega) * this.clutch.transmittedTorque,
            ),
    );
    for (let i = 0; i < 4; i++) {
      const t = this.tires[i],
        s = this.contacts[i],
        basis = this.contactFrames[i],
        long = this.pointVelocities[i].dot(basis.forward),
        lat = this.pointVelocities[i].dot(basis.lateral),
        friction = this.brakes.friction[i];
      const driven = this.driveTorque[i],
        regen = this.brakes.regenerative[i];
      const previousPickup = t.marblePickup;
      solveTire(
        t,
        long,
        lat,
        this.normalLoads[i],
        driven,
        friction + regen,
        s,
        basis.inclination,
        dt,
        regen,
        track.ambient,
      );
      const groundResistance = Math.tanh(long * 2) * (t.groundRolling * t.load + t.groundDrag);
      // Carcass rolling resistance is already in the implicit wheel root and
      // reaches the chassis through Fx. Its reduced axial moment is external
      // to chassis + rotors: omitting it here would falsely react that moment
      // into the chassis as though it were an internal friction brake.
      b.torque.addScaled(basis.axle, t.rollingTorque);
      // Wheel load acts at the patch. Tread forces reach the sprung mass through
      // the suspension links, i.e. at the link centre above the patch;
      // applying them at ground level overstated the overturning moment so a
      // full-lock corner rolled the car over before the tyres could slide.
      // The roll centre and anti geometry (suspension.ts) then route part of
      // that transfer straight into the tyre loads (this.jacking).
      this.force.copy(s.normal).scale(t.load);
      b.apply(this.force, this.contactPoints[i]);
      this.force
        .set(0, 0, 0)
        .addScaled(basis.forward, t.fx - groundResistance)
        .addScaled(basis.lateral, t.fy);
      this.point.copy(this.contactPoints[i]).addScaled(this.up, spec.linkCentreHeight);
      b.apply(this.force, this.point);
      const axle = i < 2 ? dynamics.suspension.front : dynamics.suspension.rear;
      // The links belong to the chassis, whereas Fx/Fy belong to the steered
      // wheel. Resolve the force actually applied above onto chassis axes so
      // steering and road bank route braking/cornering transfer consistently.
      const linkLongitudinal = this.force.dot(this.forward),
        linkLateral = this.force.dot(this.lateralAxis);
      this.jacking[i] =
        t.load > 0
          ? geometricLoad(
              axle,
              this.wheelPositions[i][0],
              this.wheelPositions[i][2],
              linkLongitudinal,
              linkLateral,
              (hub.travel[i & 2] + hub.travel[(i & 2) + 1]) * 0.5,
              drivingSlip(
                1,
                this.pointVelocities[i].dot(this.forward),
                t.omega * t.radius * Math.cos(this.wheelSteering[i]),
                this.input.reverse ? -1 : this.gear,
              ),
            )
          : 0;
      track.interact(
        s.cell,
        t.load,
        t.energy,
        this.speed,
        dt,
        s.surface,
        t.marblePickup - previousPickup,
      );
    }
    // Actual generator work is limited by the requested power and battery
    // headroom, even if angular speed changed during the implicit wheel solve.
    const recovered = this.brakes.recoveredEnergy(this.tires, dt, spec.maxBatteryJ - this.battery);
    this.battery += recovered;
    this.regenerationPower = recovered / dt;
    this.relativeAir.copy(b.velocity);
    this.relativeAir.x -= track.windX;
    this.relativeAir.z -= track.windZ;
    // Dynamic pressure and yaw must describe the same relative airflow.
    // Ground-relative sideslip would miss a crosswind, or count it twice
    // when wind and vehicle lateral motion cancel.
    b.orientation.inverseRotate(this.relativeAir, this.localAir);
    const airspeed = this.relativeAir.length();
    // Clearance is measured at actual floor stations, including chassis pitch
    // and local road elevation/bank. CG height alone misses nose dive and rake.
    const bodyAero = this.definition.aero,
      platform = dynamics.aero;
    const frontHeight = this.floorClearance(track, bodyAero.frontZ);
    const rearHeight = this.floorClearance(track, bodyAero.rearZ);
    this.frontRideHeight = frontHeight;
    this.rearRideHeight = rearHeight;
    // The underbody flow adapts over a convective time length/V.
    this.aeroFront = Number.isFinite(this.aeroFront)
      ? lagHeight(this.aeroFront, frontHeight, airspeed, platform.lagLength, dt)
      : frontHeight;
    this.aeroRear = Number.isFinite(this.aeroRear)
      ? lagHeight(this.aeroRear, rearHeight, airspeed, platform.lagLength, dt)
      : rearHeight;
    aero(
      airspeed,
      this.setup,
      this.aeroFront,
      this.aeroRear,
      // The departed Formula wing has no aerodynamic surface. The floor
      // still produces its own axle load until the crew fits a replacement.
      this.definition.drs && this.frontHealth <= WING_DETACH_HEALTH ? 0 : this.frontHealth,
      this.rearHealth,
      this.floorHealth,
      this.wake,
      Math.atan2(this.localAir.x, Math.abs(this.localAir.z) + 1),
      this.aero,
      this.drsFlap,
      this.definition === FORMULA_APX01 ? undefined : bodyAero,
      spec.wheelbase,
      this.slipstream,
    );
    for (let axle = 0; axle < 2; axle++) {
      const z = axle === 0 ? bodyAero.frontZ : bodyAero.rearZ;
      b.orientation.rotate(this.localPoint.set(0, 0, z), this.point).add(b.position);
      // Quasi-steady plunge damping of the heaving wing/floor at this station.
      b.pointVelocity(this.point, this.force);
      // A pitched or banked chassis projects horizontal wind onto body-up.
      // Keep station angular motion, but measure translation through the air.
      this.force.x -= track.windX;
      this.force.z -= track.windZ;
      const damping = plungeDamping(airspeed, this.force.dot(this.up), platform.plungeArea);
      this.force.copy(this.up).scale(-(axle === 0 ? this.aero.front : this.aero.rear) + damping);
      b.apply(this.force, this.point);
    }
    // Floor load acts at its attitude-dependent centre of pressure.
    const pitch = Math.atan2(this.aeroFront - this.aeroRear, bodyAero.frontZ - bodyAero.rearZ);
    this.force.copy(this.up).scale(-this.aero.floor);
    b.orientation
      .rotate(
        this.localPoint.set(
          0,
          0,
          floorCentre(platform, pitch, (this.aeroFront + this.aeroRear) * 0.5),
        ),
        this.point,
      )
      .add(b.position);
    b.apply(this.force, this.point);
    const fan = this.definition.fan;
    if (fan) {
      // Fan-assisted floor: suction does not depend on road speed; it fades
      // as the measured floor clearance lifts off the skirt seal (no flow
      // lag: the skirts leak at once), and with floor damage. Absent on every
      // other machine (no change to their physics).
      const clearance = (this.frontRideHeight + this.rearRideHeight) * 0.5;
      this.fanForce =
        fan.force * clamp(1 - (clearance - fan.sealHeight) / fan.fade, 0, 1) * this.floorHealth;
      this.force.copy(this.up).scale(-this.fanForce);
      b.orientation.rotate(this.localPoint.set(0, 0, fan.z), this.point).add(b.position);
      b.apply(this.force, this.point);
    }
    if (airspeed > 0.01) b.force.addScaled(this.relativeAir, -this.aero.drag / airspeed);
    // Strong or gusting wind also loads the bodywork sideways (weather.ts
    // CROSSWIND): zero, bit for bit, in the original mild-breeze presets.
    const windLoad = windLoadFactor(Math.hypot(track.windX, track.windZ));
    if (windLoad > 0) {
      b.orientation.inverseRotate(this.force.set(track.windX, 0, track.windZ), this.localAccel);
      const side = crosswindForce(
        airspeed,
        this.localAccel.x,
        this.definition.halfExtents[1],
        this.definition.halfExtents[2],
        windLoad,
      );
      b.orientation.rotate(this.force.set(side, 0, 0), this.axis);
      b.orientation
        .rotate(this.localPoint.set(0, 0, CROSSWIND.centrePressure * this.spec.wheelbase), this.point)
        .add(b.position);
      b.apply(this.axis, this.point);
    }
    track.sample(b.position.x, b.position.z, this.surface, b.position.y);
    this.bottomEnergy = this.skid.apply(b, track, dt);
    // Abrasion cannot repair a floor already damaged below the wear limit.
    this.floorHealth = Math.max(
      Math.min(0.25, this.floorHealth),
      this.floorHealth - (this.bottomEnergy * dt) / SKID_CONTACT.wearWorkJ,
    );
    // Wheels are installed/tightened before phase 5. Lower during the existing
    // repair/clearance window, not after safePitRelease has enabled departure.
    // The 5.2-second service minimum and actual tyre replacement are unchanged.
    const jackTarget = this.pitPhase >= 3 && this.pitPhase <= 4 ? 0.19 : 0;
    this.jackHeight = approach(this.jackHeight, jackTarget, dt * 0.16);
    if (this.jackHeight > 0) {
      // Four feet provide a finite support polygon. Tangential Coulomb contact
      // stops the raised chassis sliding on sloped asphalt without fixing pose.
      const st = this.definition.stations;
      for (const z of st.jackZ)
        for (const x of [-st.jackX, st.jackX]) {
          b.orientation.rotate(this.localPoint.set(x, st.floorY, z), this.point).add(b.position);
          track.sample(this.point.x, this.point.z, this.surface, this.point.y);
          const penetration = this.surface.height + this.jackHeight - this.point.y;
          if (penetration > 0) {
            b.pointVelocity(this.point, this.force);
            const load = Math.max(0, 140000 * penetration - 4000 * this.force.y);
            this.axis
              .copy(this.force)
              .addScaled(this.surface.normal, -this.force.dot(this.surface.normal));
            const speed = this.axis.length();
            this.force.set(0, load, 0);
            if (speed > 1e-7) {
              const friction = Math.min(0.75 * load, (speed * b.mass) / (4 * dt));
              this.force.addScaled(this.axis, -friction / speed);
            }
            b.apply(this.force, this.point);
          }
        }
    }
    wheelAngularMomentum(this.tires, this.wheelSteering, this.wheelCamber, this.spinAfter);
    b.integrate(dt, this.spinBefore, this.spinAfter);
    b.orientation.inverseRotate(b.acceleration, this.localAccel);
    this.gLong = this.localAccel.z / G;
    this.gLat = this.localAccel.x / G;
    this.gVert = this.localAccel.y / G;
    this.impact = Math.max(0, this.impact - dt * 2);
    if (b.position.y < this.surface.height - 4) this.retired = true;
  }
  /** Marshal recovery: an overturned, almost stationary car cannot drive
   * itself out, so after a short hold it is righted on the nearest part of the
   * circuit, wheels down and at rest. Returns true when it was recovered. */
  recoverIfUpset(dt: number, track: Track) {
    if (this.retired || this.up.y > 0.35 || this.speed > 8) {
      this.upsetClock = 0;
      return false;
    }
    this.upsetClock += dt;
    if (this.upsetClock < 1.5) return false;
    const p = this.trackPosition;
    track.nearest(this.body.position.x, this.body.position.z, p, this.body.position.y);
    const half = Math.max(0, p.width - 1.2);
    this.place(track, p.s, clamp(this.lateral, -half, half));
    for (const t of this.tires) t.omega = 0;
    this.up.set(0, 1, 0);
    this.upsetClock = 0;
    return true;
  }
  floorClearance(track: Track, z: number) {
    this.body.orientation
      .rotate(this.localPoint.set(0, this.definition.stations.floorY, z), this.point)
      .add(this.body.position);
    track.sample(this.point.x, this.point.z, this.surface, this.point.y);
    return (this.point.y - this.surface.height) * this.surface.normal.y;
  }
  impactAt(energy: number, point: Vec3) {
    if (!Number.isFinite(energy) || energy < 0) throw new Error('Invalid impact energy');
    this.localPoint.copy(point).sub(this.body.position);
    this.body.orientation.inverseRotate(this.localPoint, this.localPoint);
    const local = this.localPoint;
    const loss = clamp(energy / 150000, 0, 1);
    const st = this.definition.stations;
    if (local.z > st.damageZ) this.frontHealth = Math.max(0, this.frontHealth - loss);
    else if (local.z < -st.damageZ) this.rearHealth = Math.max(0, this.rearHealth - loss * 0.7);
    else this.sidepodHealth = Math.max(0, this.sidepodHealth - loss * 0.8);
    if (local.y < -0.2) this.floorHealth = Math.max(0.1, this.floorHealth - loss * 0.5);
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheelPositions[i];
      if (Math.hypot(local.x - wheel[0], local.z - wheel[2]) < 0.85) {
        this.cornerDamage[i] = clamp(this.cornerDamage[i] + energy / 90000, 0, 1);
        if (energy > 45000) this.tires[i].punctured = true;
      }
    }
    this.suspensionDamage = Math.max(...this.cornerDamage);
    this.impact = Math.max(this.impact, Math.min(1, energy / 30000));
    // Wing detachment transfers its inherited momentum into a physical fragment.
    if (this.frontHealth <= WING_DETACH_HEALTH && !this.frontDetached) this.detach(1, ...st.frontElement, local.x, energy);
    if (this.rearHealth <= WING_DETACH_HEALTH && !this.rearDetached) this.detach(2, ...st.rearElement, local.x, energy);
  }
  repairFrontWing(dt: number) {
    this.frontHealth = Math.min(1, this.frontHealth + dt * 0.3);
    if (this.frontDetached && this.frontHealth > WING_DETACH_HEALTH) {
      this.lostMass = Math.max(0, this.lostMass - this.definition.stations.frontElement[1]);
      this.frontDetached = false;
    }
  }
  private detach(kind: number, z: number, mass: number, impactX: number, energy: number) {
    if (kind === 1) this.frontDetached = true;
    if (kind === 2) this.rearDetached = true;
    // Keep the same heading at the instant the mounts release. The
    // snapshot stores the unwrapped heading, so a seek needs no history.
    this.body.orientation.rotate(this.axis.set(0, 0, 1), this.forward);
    const yaw = Math.atan2(this.forward.x, this.forward.z);
    const halfSpan = this.definition.halfExtents[0] * (kind === 1 ? 1 : 0.76);
    const spin = this.body.omega.y + releaseSpin(mass, halfSpan, impactX, energy, kind === 2);
    const foot = this.definition.stations.floorY + (kind === 1 ? 0.07 : 0.19);
    this.body.orientation
      .rotate(this.localPoint.set(0, foot, z), this.point)
      .add(this.body.position);
    this.body.pointVelocity(this.point, this.force);
    this.debris.emit(kind, this.point, this.force, mass, spin, yaw);
    this.lostMass += mass;
  }
  damage(energy: number, front: boolean) {
    this.body.orientation
      .rotate(
        this.point.set(
          0,
          0,
          front
            ? this.definition.stations.frontElement[0]
            : this.definition.stations.rearElement[0],
        ),
        this.point,
      )
      .add(this.body.position);
    this.impactAt(energy, this.point);
  }
}
