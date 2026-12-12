import { gpExhaustFlow, installGpExhaustFlow } from './gp-exhaust-finish.ts';
import { GpOpticalRain } from './gp-optics-rain.ts';
import { buildRoadBikeMirrors, sportMirrorFoot } from './road-bike-mirrors.ts';
import { gpReservoirBody, gpReservoirCap } from './gp-brake-reservoir.ts';
import { gpRiderPrints, type GpRiderPrints } from './bike-livery.ts';
import { gpGripGeometry, gpLeverGuard } from './gp-handlebar-controls.ts';
import { gpThrottleAngle } from './gp-rider-contact.ts';
import { frameLiquidRain } from '../simulation/weather.ts';
import { RoadWheelExposure } from './road-wheel-exposure.ts';
import { ClassicRearBrake, classicDrum } from './road-bike-drum.ts';
import { installRoadsterLamp, installSportHeadlights, roundRoadLamp } from './road-bike-optics.ts';
import { roadTyreSection, tyreShoulderSine } from '../simulation/bike-tyre-profile.ts';
import {
  bindGpBareMetal,
  calibrateGpMaterials,
  setGpMetalAnisotropy,
  gpFrontFender,
} from './gp-appearance.ts';
import * as T from 'three';
import { gpFairingWear } from './gp-fairing-wear.ts';
import { motocrossTravelYaw } from './offroad/motocross-rider-motion.ts';
import { MxArenaBikeLight } from './offroad/mx-arena-bike-light.ts';
import { MxJerseyAir } from './offroad/mx-jersey-airflow.ts';
import type { MxArenaGrid } from './offroad/mx-arena-lighting.ts';
import type { MxDabSurface } from './offroad/motocross-dab.ts';
import { MxRecoveryPose } from './offroad/motocross-recovery.ts';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batchBikeRigidMeshes } from './bike-rigid-batch.ts';
import { gpFuelFiller } from './gp-fuel-filler.ts';
import {
  gpLiveryMaterial,
  GP_TAIL_LAMP_Z,
  gpTailLampY,
  gpRaceBodywork,
  gpRaceNumber,
  gpSatinCarbon,
  gpSwingarmSpoon,
  gpWingPaint,
} from './gp-race-bodywork.ts';
import { gpRadialBrakeCaliper } from './gp-radial-caliper.ts';
import { GPFrontHydraulics } from './gp-front-hydraulics.ts';
import { gpBrakeRotor, GP_FRONT_DISC } from './gp-brake-rotor.ts';
import { gpRearBrakeCaliper, gpRearRotor, GP_REAR_DISC } from './gp-rear-brake.ts';
import { gpDiscGlow, gpSteelDiscGlow } from './gp-disc-glow.ts';
import { GpSliderSparks, SLIDER_SPARKS } from './gp-slider-sparks.ts';
import { GpSteeringDamper } from './gp-steering-damper.ts';
import { gpAxleCarrier, gpAxleFasteners } from './gp-axle-carrier.ts';
import { gpForkCrowns, GP_FORK_TUBE_TOP } from './gp-fork-crown.ts';
import { gpMainFrame } from './gp-main-frame.ts';
import { gpWheelHardware } from './gp-wheel-hardware.ts';
import { motorcycleWheel, gpTyreCompoundMarkings, gpWheelMachinedLip } from './gp-forged-wheel.ts';
import { GpRiderBody } from './gp-rider-dynamics.ts';
import type { GpRiderBodyState } from './gp-rider-posture.ts';
import { bindGpTyre, installGpTyreFinish, type GpTyreAppearance } from './gp-tyre-finish.ts';
import { GpTyreCarcass } from './gp-tyre-carcass.ts';
import { addRoadPowertrain } from './road-bike-powertrain.ts';
import { GPChainDrive, gpChainLoad } from './gp-chain-drive.ts';
import { GPRearSuspension, gpRearBody, gpRearHugger, gpRainLenses, gpRearSwingarm } from './gp-rear-chassis.ts';
import { GPRearsets } from './gp-rearsets.ts';
import {
  gpFrontBrakeAngle,
  gpFrontBrakeFingerTarget,
  gpFrontBrakeGeometry,
} from './gp-front-brake.ts';
import { bikeSurfaceMaps } from './bike-surface-detail.ts';
import {
  GP_CAPSULES,
  acquireGpOcclusion,
  bindGpOcclusion,
  gpOcclusionSources,
  gpOcclusionUniforms,
  installGpOcclusion,
  releaseGpOcclusion,
  setGpCapsule,
  setGpOcclusionStrength,
  voxelizeGpOcclusion,
  type GpOcclusionGrid,
  type GpOcclusionSource,
} from './gp-occlusion.ts';
import type { Quality } from './options.ts';
import { setGpPanelRelief } from './gp-panel-relief.ts';
import { BikeCockpit } from './bike-cockpit.ts';
import { RoadBikeInstruments } from './road-bike-instruments.ts';
import { tcamFov } from './cockpit-framing.ts';
import { tagWeatherSurface } from './weather-presentation.ts';
import { carbonMaterial } from './materials.ts';
import { sampleProfile } from './profile-sampling.ts';
import {
  carBase,
  B,
  BIKE_BASE,
  F,
  H,
  O,
  R,
  OFFROAD_BASE,
  MX_FOOT,
  MX_MOTION,
  RACE_BASE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
} from '../simulation/protocol.ts';
import { BIKE_STATES } from '../simulation/bike.ts';
import { chassisLean } from '../simulation/bike-definitions.ts';
import { vehicleAt, type VehicleDefinition } from '../simulation/vehicles.ts';
import type { Track } from '../simulation/track.ts';
import { offroadCourse } from '../simulation/offroad/venues.ts';
import { MotocrossRiderSight } from './offroad/motocross-rider-sight.ts';
import { sampleMxFender } from './offroad/mx-machine-pose.ts';
import { sampleMxFootField } from './offroad/mx-foot-pose.ts';
import { MotorcycleRoadPreview, type GpRiderSight } from './motorcycle-camera.ts';
import { COMPOUNDS } from '../simulation/config.ts';
import { liveryScheme } from './car-livery.ts';
import { canvasTexture } from './geometry.ts';
import { detailDistance, projectedBikeDiameter } from './view-detail.ts';
import { gpOpponentDetail } from './gp-field-detail.ts';
import { Rider, type RiderColours, type RiderDetail } from './rider.ts';
import { bikeEntrantScheme, bikeSheetFor } from './bike-sheet.ts';
import { isDirtBike } from '../simulation/offroad/dirt-bikes.ts';
import { factoryBikeSag } from '../simulation/offroad/suspension-geometry.ts';
import { DirtBikeModel } from './offroad/dirt-bike-model.ts';
import { MxGeometryPool } from './offroad/mx-geometry-pool.ts';
import { mudUniforms, type MudUniforms } from './offroad/mud.ts';
import {
  BikeServicePose,
  BikeServiceRig,
  BikeWheelTask,
  bikeServiceGeometry,
  forkLocalOffset,
} from './bike-pit-service.ts';
import { pitServiceActive } from './pit-presentation.ts';
import { wheelPhase, wheelValue } from './wheel-pose.ts';
import {
  RoadBikeContactPose,
  RoadBikeWheelPose,
  ROAD_BIKE_RAKE,
  ROAD_FORK_LENGTH,
  ROAD_FORK_OFFSET,
  ROAD_SWINGARM_PIVOT,
} from './road-bike-pose.ts';
import {
  presentationAlpha,
  sampleBikeField,
  sampleOffroadField,
  sampleValue,
  snapshotSource,
} from './snapshot-interpolation.ts';

/** Procedural road-racing motorcycle (WP34 presentation, masterplan §17).
 * Original design, no real manufacturer or team: a lofted fairing in
 * clear-coated paint, carbon wings and tank cover, a transmissive windscreen,
 * an exposed twin-spar frame and swingarm, upside-down fork whose lower legs
 * slide with the recorded compression, carbon front discs with radial
 * calipers, a chain drive, a titanium exhaust and profiled tyres that roll on
 * their crowns. The bike is posed only from the snapshot (chassis pose, lean,
 * steer, fork/shock, rider block), so live play and replays agree. Three LODs:
 * near, mid (simplified parts, fewer segments) and far (silhouette). */
type Detail = RiderDetail;
const RAKE = ROAD_BIKE_RAKE,
  FORK_OFFSET = ROAD_FORK_OFFSET,
  FORK_LENGTH = ROAD_FORK_LENGTH;
export interface Section {
  z: number;
  y: number;
  w: number;
  top: number;
  bottom: number;
  /** Width of the upper half relative to `w` (a wedge-like fairing section). */
  topWidth?: number;
}
/** Closed superelliptic loft along +Z; distinct top/bottom radii shape a fairing. */
export function superLoft(input: readonly Section[], sides: number, exponent = 2.6, caps = true) {
  // Ascending z keeps the winding (and so the normals) outward.
  const stations = [...input].sort((a, b) => a.z - b.z);
  const zs = stations.map((s) => s.z);
  const steps = sides >= 32 ? 5 : sides >= 16 ? 3 : 1;
  const sections: Section[] = [];
  for (let i = 0; i < stations.length - 1; i++)
    for (let j = 0; j < steps; j++) {
      const z = T.MathUtils.lerp(zs[i], zs[i + 1], j / steps);
      const at = (key: 'y' | 'w' | 'top' | 'bottom' | 'topWidth') =>
        sampleProfile(
          zs,
          stations.map((s) => s[key] ?? 1),
          z,
        );
      sections.push({
        z,
        y: at('y'),
        w: at('w'),
        top: at('top'),
        bottom: at('bottom'),
        topWidth: at('topWidth'),
      });
    }
  sections.push(stations[stations.length - 1]);
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const e = 2 / exponent;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2,
        c = Math.cos(a),
        si = Math.sin(a);
      const x =
          Math.sign(c) * Math.abs(c) ** e * s.w * (si > 0 ? 1 - (1 - (s.topWidth ?? 1)) * si : 1),
        y = s.y + Math.sign(si) * Math.abs(si) ** e * (si > 0 ? s.top : s.bottom);
      p.push(x, y, s.z);
      uv.push(j / sides, i / (sections.length - 1));
    }
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j,
        b = a + sides + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  if (caps)
    for (const end of [0, sections.length - 1]) {
      const centre = p.length / 3,
        s = sections[end];
      p.push(0, s.y, s.z);
      uv.push(0.5, end ? 1 : 0);
      for (let j = 0; j < sides; j++) {
        const a = end * (sides + 1) + j;
        if (end) indices.push(centre, a, a + 1);
        else indices.push(centre, a + 1, a);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
/** Open sheet over the upper arc of each section (windscreen bubble). */
function arcSheet(input: readonly Section[], from: number, to: number, columns: number) {
  const stations = [...input].sort((a, b) => a.z - b.z);
  const zs = stations.map((s) => s.z);
  const steps = columns >= 16 ? 5 : columns >= 8 ? 3 : 1;
  const sections: Section[] = [];
  for (let i = 0; i < stations.length - 1; i++)
    for (let j = 0; j < steps; j++) {
      const z = T.MathUtils.lerp(zs[i], zs[i + 1], j / steps);
      const at = (key: 'y' | 'w' | 'top') =>
        sampleProfile(
          zs,
          stations.map((s) => s[key]),
          z,
        );
      sections.push({ z, y: at('y'), w: at('w'), top: at('top'), bottom: 0 });
    }
  sections.push(stations[stations.length - 1]);
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    for (let j = 0; j <= columns; j++) {
      const a = T.MathUtils.lerp(from, to, j / columns);
      p.push(Math.cos(a) * s.w, s.y + Math.sin(a) * s.top, s.z);
      uv.push(j / columns, i / (sections.length - 1));
    }
  }
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < columns; j++) {
      const a = i * (columns + 1) + j,
        b = a + columns + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
/** Tyre: tread arc of `crown` radius over `halfWidth`, rounded sidewalls to the
 * rim bead; lathed about the axle (local X). */
export function tyreGeometry(
  radius: number,
  halfWidth: number,
  crown: number,
  rim: number,
  sides: number,
  distant = false,
) {
  const points: T.Vector2[] = [];
  const reach = Math.asin(tyreShoulderSine(halfWidth, crown));
  const centre = radius - crown;
  // Bead (rim) on one side, sidewall bulge, tread arc, sidewall, bead.
  const wall = (t: number, sign: number) =>
    new T.Vector2(
      T.MathUtils.lerp(rim, centre + crown * Math.cos(reach), t) + Math.sin(t * Math.PI) * 0.012,
      sign * (halfWidth * (0.82 + 0.18 * Math.sin(t * Math.PI * 0.5)) - (1 - t) * 0.012),
    );
  const wallRows = distant ? 2 : 4, treadRows = distant ? 6 : 12;
  for (let i = 0; i <= wallRows; i++) points.push(wall(i / wallRows, -1));
  for (let i = 1; i < treadRows; i++) {
    const a = -reach + (i / treadRows) * 2 * reach;
    points.push(new T.Vector2(centre + crown * Math.cos(a), crown * Math.sin(a)));
  }
  for (let i = wallRows; i >= 0; i--) points.push(wall(i / wallRows, 1));
  const g = new T.LatheGeometry(points, sides);
  g.rotateZ(Math.PI / 2);
  return bindGpTyre(g, halfWidth);
}
export function ringGeometry(outer: number, inner: number, thickness: number, sides: number) {
  const shape = new T.Shape();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  const hole = new T.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new T.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: sides,
  });
  g.translate(0, 0, -thickness / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
/** Machined fork bridge in the steering frame. The two bores share the exact
 * fork centres; a relieved centre leaves visible daylight around the stem.
 * REF_017/022: the top yoke is a shaped casting, not a rectangular bar. */
export function tripleClampGeometry(thickness = 0.025, segments = 10) {
  const shape = new T.Shape();
  shape.moveTo(-0.146, 0.03);
  shape.bezierCurveTo(-0.146, 0.071, -0.082, 0.091, -0.06, 0.043);
  shape.quadraticCurveTo(-0.042, 0.005, 0, 0.008);
  shape.quadraticCurveTo(0.042, 0.005, 0.06, 0.043);
  shape.bezierCurveTo(0.082, 0.091, 0.146, 0.071, 0.146, 0.03);
  shape.quadraticCurveTo(0.145, -0.009, 0.11, -0.016);
  shape.lineTo(0.042, -0.054);
  shape.quadraticCurveTo(0, -0.069, -0.042, -0.054);
  shape.lineTo(-0.11, -0.016);
  shape.quadraticCurveTo(-0.145, -0.009, -0.146, 0.03);
  for (const [x, z, radius] of [
    [-0.105, FORK_OFFSET, 0.032],
    [0.105, FORK_OFFSET, 0.032],
    [0, -0.031, 0.0135],
    [-0.055, -0.014, 0.009],
    [0.055, -0.014, 0.009],
  ]) {
    const hole = new T.Path();
    hole.absarc(x, z, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.0012,
    bevelThickness: 0.0012,
    bevelSegments: 1,
    curveSegments: segments,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, thickness / 2, 0);
  return geometry;
}
/** Vent slots are cut from the carbon rotor annulus, not painted black dots. */
function ventedRotor(sides: number) {
  const shape = new T.Shape();
  shape.absarc(0, 0, 0.17, 0, Math.PI * 2, false);
  const centre = new T.Path();
  centre.absarc(0, 0, 0.115, 0, Math.PI * 2, true);
  shape.holes.push(centre);
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2,
      hole = new T.Path();
    for (let j = 0; j <= 8; j++) {
      const a = (-j / 8) * Math.PI * 2;
      const x =
        Math.cos(angle) * (0.145 + Math.cos(a) * 0.007) - Math.sin(angle) * Math.sin(a) * 0.0028;
      const y =
        Math.sin(angle) * (0.145 + Math.cos(a) * 0.007) + Math.cos(angle) * Math.sin(a) * 0.0028;
      if (j === 0) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    }
    shape.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.005,
    bevelEnabled: false,
    curveSegments: sides,
  });
  g.translate(0, 0, -0.0025);
  g.rotateY(Math.PI / 2);
  return g;
}
// The stainless braking annulus mounts to a windowed carrier. Each bobbin
// overlaps the outside land, and the inner land meets the cast or wire hub.
function roadDiscCarrier(detail: Detail) {
  const shape = new T.Shape(),
    bore = new T.Path(),
    tau = Math.PI * 2;
  shape.absarc(0, 0, 0.119, 0, tau, false);
  bore.absarc(0, 0, 0.022, 0, tau, true);
  shape.holes.push(bore);
  for (let i = 0; i < 6; i++) {
    const centre = ((i + 0.5) * tau) / 6,
      slot = new T.Path();
    slot.absarc(0, 0, 0.105, centre + 0.31, centre - 0.31, true);
    slot.absarc(0, 0, 0.054, centre - 0.4, centre + 0.19, false);
    slot.closePath();
    shape.holes.push(slot);
  }
  const carrier = new T.ExtrudeGeometry(shape, {
    depth: 0.004,
    bevelEnabled: false,
    curveSegments: detail === 'high' ? 12 : detail === 'mid' ? 7 : 4,
  });
  carrier.translate(0, 0, -0.002);
  carrier.rotateY(Math.PI / 2);
  carrier.name = 'Six-window road brake carrier';
  return carrier;
}

/** Rectangular-section beam swept along a curve (frame spars, swingarm). */
export function beam(
  points: readonly [number, number, number][],
  width: number,
  height: number,
  segments: number,
  profileSegments = 12,
) {
  const shape = new T.Shape();
  const r = Math.min(width, height) * 0.3,
    w = width / 2,
    h = height / 2;
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return new T.ExtrudeGeometry(shape, {
    steps: segments,
    curveSegments: profileSegments,
    bevelEnabled: false,
    extrudePath: path,
  });
}
export function tube(
  points: readonly [number, number, number][],
  radius: number,
  segments: number,
  sides: number,
) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    segments,
    radius,
    sides,
    false,
  );
}
/** Titanium temper (thin-film TiO2) colours in the order the oxide grows with
 * temperature, read from the port (t = 0, hottest) down the header. A plain
 * blue-to-straw lerp passes through muddy grey-green; real headers step
 * through discrete interference bands: burned grey-blue, light then deep blue,
 * violet, bronze, gold, pale straw and finally bare metal. Original values,
 * stored as sRGB hex and multiplied by the calibrated titanium base colour. */
export const GP_TITANIUM_OXIDE: readonly (readonly [number, number])[] = Object.freeze([
  [0, 0x76869a],
  [0.06, 0x5a7cb8],
  [0.14, 0x2f4a9c],
  [0.23, 0x5b4189],
  [0.31, 0x8c5c52],
  [0.39, 0xb4813f],
  [0.49, 0xcda35a],
  [0.61, 0xd2bf8e],
  [0.77, 0xc8c6c2],
]);
/** Exhaust tube with a heat-tint vertex gradient. `classic`: blued headers
 * to straw (road and off-road). `gp-oxide`: the banded temper sequence above,
 * with wavy, mottled band boundaries (weld-seam and airflow variation) so the
 * tint never reads as a perfect CG gradient. Deterministic; no textures. */
export function exhaustGeometry(
  points: readonly [number, number, number][],
  radius: number,
  segments: number,
  sides: number,
  tint: 'classic' | 'gp-oxide' = 'classic',
) {
  const g = tube(points, radius, segments, sides);
  const count = g.getAttribute('position').count,
    colours = new Float32Array(count * 3),
    hot = new T.Color(0x3c4a8a),
    warm = new T.Color(0xb7955a),
    cool = new T.Color(0xc8c6c2),
    c = new T.Color(),
    stops =
      tint === 'gp-oxide'
        ? GP_TITANIUM_OXIDE.map(([at, hex]) => [at, new T.Color(hex)] as const)
        : [];
  for (let i = 0; i < count; i++) {
    const t = Math.floor(i / (sides + 1)) / segments;
    if (tint === 'gp-oxide') {
      // Around-the-tube angle and along-pipe phase: low-order waves only, so
      // the boundaries undulate across a few centimetres instead of sparkling.
      const a = ((i % (sides + 1)) / sides) * Math.PI * 2;
      const wave =
        0.028 * Math.sin(a * 2 + 1.3 + t * 9.1) +
        0.017 * Math.sin(a * 3 - 0.7 + t * 23.7) +
        0.012 * Math.sin(t * 61.3 + 2.2);
      const s = T.MathUtils.clamp(t + wave * Math.min(1, t * 12), 0, 1);
      let k = 1;
      while (k < stops.length - 1 && stops[k][0] < s) k++;
      const [a0, c0] = stops[k - 1],
        [a1, c1] = stops[k];
      c.copy(c0).lerp(c1, T.MathUtils.clamp((s - a0) / (a1 - a0), 0, 1));
    } else if (t < 0.35) c.copy(hot).lerp(warm, t / 0.35);
    else c.copy(warm).lerp(cool, Math.min(1, (t - 0.35) / 0.4));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  return g;
}
export function numberTexture(number: number, paint: string, ink: string) {
  return canvasTexture(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 900 360px "Saira Variable", sans-serif';
    c.lineJoin = 'round';
    c.lineWidth = 20;
    c.strokeStyle = '#15191c';
    c.strokeText(String(number).padStart(2, '0'), 244, 267, 470);
    c.fillStyle = ink;
    c.fillText(String(number).padStart(2, '0'), 244, 267, 470);
    c.fillStyle = paint;
    c.fillRect(105, 454, 300, 8);
  });
}
/** Materials of one entrant (paint per livery; mechanical finishes shared in spirit). */
export class BikeMaterials {
  readonly list: T.Material[] = [];
  readonly wheelExposure = new RoadWheelExposure();
  readonly opticalRain = new GpOpticalRain();
  readonly fairingWear = { value: 0 };
  readonly gpRearRotorGlow = { value: 0 };
  readonly gpExhaustFlow = { value: 0 };
  private readonly prints = new Map<string, GpRiderPrints>();
  private headlight?: T.MeshStandardMaterial;
  private roadGlass?: T.MeshStandardMaterial;
  readonly paint: T.MeshPhysicalMaterial;
  readonly secondary: T.MeshPhysicalMaterial;
  readonly accent: T.MeshPhysicalMaterial;
  readonly carbon: T.MeshPhysicalMaterial;
  /** Physical so GP High/ULTRA can switch on the anisotropic lobe (gp-appearance.ts). */
  readonly aluminium: T.MeshPhysicalMaterial;
  readonly titanium: T.MeshStandardMaterial;
  readonly rubber: T.MeshStandardMaterial;
  readonly tyreFinish: ReturnType<typeof installGpTyreFinish>;
  gpCarcass?: GpTyreCarcass;
  readonly wheel: T.MeshPhysicalMaterial;
  readonly forkUpper: T.MeshPhysicalMaterial;
  readonly forkLower: T.MeshPhysicalMaterial;
  readonly disc: T.MeshStandardMaterial;
  readonly caliper: T.MeshStandardMaterial;
  readonly dark: T.MeshStandardMaterial;
  readonly steel: T.MeshStandardMaterial;
  readonly seat: T.MeshStandardMaterial;
  readonly screen: T.MeshPhysicalMaterial;
  readonly screenLight: T.MeshPhysicalMaterial;
  readonly reservoir: T.MeshStandardMaterial;
  readonly lamp: T.MeshStandardMaterial;
  readonly band: T.MeshStandardMaterial;
  readonly plate: T.MeshPhysicalMaterial;
  /** GP bike-space occlusion uniforms shared by this entrant's bike and rider
   * materials (gp-occlusion.ts); inert until a GP entrant binds a volume. */
  readonly occlusion = gpOcclusionUniforms();
  constructor(private readonly entrant: number, bodywork: 'road' | 'dirt' = 'road') {
    const scheme = liveryScheme(entrant);
    const add = <M extends T.Material>(m: M) => (this.list.push(m), m);
    // Dirt bikes draw their own moulded plastic, printed shrouds and number
    // board. Their fork, seat, brushed frame and tyre still use this owner.
    const fairingMaps = () => bodywork === 'road' ? bikeSurfaceMaps('paint') : {};
    this.paint = add(
      new T.MeshPhysicalMaterial({
        color: scheme.primary,
        metalness: 0.025,
        roughness: 0.4,
        clearcoat: 0.72,
        clearcoatRoughness: 0.18,
        ...fairingMaps(),
        normalScale: new T.Vector2(0.065, 0.065),
        name: 'Bike fairing paint (clear coat)',
      }),
    );
    this.secondary = add(
      new T.MeshPhysicalMaterial({
        color: scheme.secondary,
        metalness: 0.2,
        roughness: 0.36,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        ...fairingMaps(),
        normalScale: new T.Vector2(0.065, 0.065),
        name: 'Bike secondary paint',
      }),
    );
    this.accent = add(
      new T.MeshPhysicalMaterial({
        color: scheme.accent,
        metalness: 0.1,
        roughness: 0.38,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        ...fairingMaps(),
        normalScale: new T.Vector2(0.065, 0.065),
      }),
    );
    this.carbon = add(carbonMaterial('lacquered'));
    this.carbon.name = 'GP carbon: metre-scale filtered twill';
    this.aluminium = add(
      new T.MeshPhysicalMaterial({
        color: 0xb9bcc0,
        metalness: 0.92,
        roughness: 0.34,
        ...bikeSurfaceMaps('brushed'),
        normalScale: new T.Vector2(0.07, 0.07),
        name: 'Frame aluminium',
      }),
    );
    this.titanium = add(
      new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        metalness: 0.95,
        roughness: 0.3,
        name: 'Titanium exhaust (heat tint)',
      }),
    );
    this.rubber = add(
      new T.MeshStandardMaterial({
        color: 0x18191a,
        roughness: 0.89,
        ...bikeSurfaceMaps('rubber'),
        normalScale: new T.Vector2(0.16, 0.16),
        name: 'Slick tyre: fine grain',
      }),
    );
    this.tyreFinish = installGpTyreFinish(this.rubber);
    this.wheel = add(
      new T.MeshPhysicalMaterial({
        side: T.DoubleSide,
        color: 0x1d1e21,
        metalness: 0.6,
        roughness: 0.3,
        clearcoat: 0.6,
        clearcoatRoughness: 0.1,
        name: 'Forged wheel',
      }),
    );
    this.forkUpper = add(
      new T.MeshPhysicalMaterial({
        color: 0x8c6a2c,
        metalness: 0.85,
        roughness: 0.28,
        name: 'Fork outer tube (anodised)',
      }),
    );
    this.forkLower = add(
      new T.MeshPhysicalMaterial({
        color: 0x2d2b29,
        metalness: 0.9,
        roughness: 0.14,
        name: 'Fork stanchion (low-friction coating)',
      }),
    );
    this.disc = add(
      new T.MeshStandardMaterial({
        color: 0x2b2b2d,
        metalness: 0.15,
        roughness: 0.62,
        emissive: 0xff4a10,
        emissiveIntensity: 0,
        name: 'Carbon brake disc',
      }),
    );
    this.caliper = add(
      new T.MeshStandardMaterial({
        color: 0x9a9da3,
        metalness: 0.8,
        roughness: 0.3,
        name: 'Radial caliper',
      }),
    );
    this.dark = add(
      new T.MeshStandardMaterial({ color: 0x1a1b1d, metalness: 0.4, roughness: 0.55 }),
    );
    this.steel = add(
      new T.MeshStandardMaterial({ color: 0x6d7076, metalness: 0.9, roughness: 0.4 }),
    );
    this.seat = add(
      new T.MeshStandardMaterial({
        color: 0x18191b,
        roughness: 0.92,
        ...bikeSurfaceMaps('seat'),
        normalScale: new T.Vector2(0.22, 0.22),
        name: 'Textured seat pad',
      }),
    );
    this.screen = add(
      new T.MeshPhysicalMaterial({
        color: 0xc9d4da,
        metalness: 0,
        roughness: 0.04,
        transmission: 0.92,
        thickness: 0.003,
        ior: 1.49,
        transparent: true,
        side: T.DoubleSide,
        name: 'Windscreen (transmissive polycarbonate)',
      }),
    );
    this.screenLight = add(
      new T.MeshPhysicalMaterial({
        color: 0x9fb2bc,
        metalness: 0.1,
        roughness: 0.06,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    this.reservoir = add(
      new T.MeshStandardMaterial({
        color: 0xdbd7bb,
        roughness: 0.47,
        name: 'Brake reservoir nylon',
      }),
    );
    this.lamp = add(
      new T.MeshStandardMaterial({ color: 0x400606, emissive: 0xff1810, emissiveIntensity: 0.2 }),
    );
    this.band = add(new T.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.6 }));
    this.plate = add(
      new T.MeshPhysicalMaterial({
        map: bodywork === 'road' ? numberTexture((entrant % 98) + 2, scheme.primary, scheme.accent) : null,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        roughness: 0.34,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      }),
    );
    for (const material of [
      this.paint,
      this.secondary,
      this.accent,
      this.carbon,
      this.wheel,
      this.plate,
    ])
      tagWeatherSurface(material, 'paint');
    for (const material of [
      this.aluminium,
      this.steel,
      this.titanium,
      this.forkUpper,
      this.forkLower,
    ])
      tagWeatherSurface(material, 'metal', 0.75);
    tagWeatherSurface(this.rubber, 'rubber');
    tagWeatherSurface(this.seat, 'leather', 0.7);
    tagWeatherSurface(this.reservoir, 'paint', 0.7);
  }
  roadMirrorGlass() {
    if (!this.roadGlass) {
      this.roadGlass = new T.MeshStandardMaterial({
        color: 0xc0ced0,
        metalness: 1,
        roughness: 0.1,
        name: 'Road mirror silvering',
      });
      this.list.push(this.roadGlass);
    }
    return this.roadGlass;
  }
  roadLampEmitter() {
    if (!this.headlight) {
      this.headlight = new T.MeshStandardMaterial({color:0xfff5dc, emissive:0xffe9c9, emissiveIntensity:1.05,
        roughness:.32, name:'Road headlight source'});
      this.list.push(this.headlight);
    }
    return this.headlight;
  }
  riderPrints(colours: RiderColours, number: number, prototype: boolean) {
    const key = (prototype ? 'gp' : 'road') + number;
    let prints = this.prints.get(key);
    if (!prints) {
      prints = gpRiderPrints(colours, number, prototype, this.entrant);
      this.prints.set(key, prints);
    }
    return prints;
  }
  dispose() {
    this.wheelExposure.dispose();
    this.gpCarcass?.dispose();
    for (const prints of this.prints.values()) for (const texture of Object.values(prints)) texture.dispose();
    this.prints.clear();
    for (const m of this.list) {
      for (const value of Object.values(m)) if (value instanceof T.Texture) value.dispose();
      m.dispose();
    }
  }
}
export function add(
  parent: T.Object3D,
  g: T.BufferGeometry,
  m: T.Material,
  x = 0,
  y = 0,
  z = 0,
  shadow = true,
) {
  bindGpBareMetal(g, m);
  const mesh = new T.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
/** These GP finish groups have a fixed placement on the sprung chassis,
 * with no damage, visibility or articulation controller of their own. Move
 * compatible rigid surfaces into its existing material/shadow batches. Select
 * finishes explicitly: the rotated silencer carbon keeps its object-space
 * weave frame, while the identity-frame cooling vanes can retain theirs here. */
export function addGpRigidFinish(parent: T.Group, assembly: T.Group, finishes: readonly T.Material[]) {
  parent.add(assembly);
  if (
    !assembly.visible ||
    assembly.renderOrder !== 0 ||
    assembly.layers.mask !== parent.layers.mask
  )
    return;
  assembly.updateMatrix();
  for (const child of [...assembly.children]) {
    if (
      !(child instanceof T.Mesh) ||
      child instanceof T.InstancedMesh ||
      child instanceof T.SkinnedMesh ||
      Array.isArray(child.material) ||
      !finishes.includes(child.material) ||
      !child.visible ||
      child.renderOrder !== 0 ||
      child.layers.mask !== parent.layers.mask ||
      child.children.length ||
      Object.keys(child.geometry.morphAttributes).length
    )
      continue;
    child.applyMatrix4(assembly.matrix);
    parent.add(child);
  }
}
/** Factory, zero-preload compressions under the bike's own weight (m).
 * Off-road bikes use the same rising-rate equilibrium as their vertical
 * adapter: a linear road-bike sag would sink both visual hubs at rest. */
export function staticSag(def: VehicleDefinition) {
  const b = def.bike!,
    m = def.spec.dryMass + b.fuel,
    L = def.spec.wheelbase;
  if (b.offroad) return factoryBikeSag(def);
  return {
    fork: (m * 9.81 * b.cgToRear) / L / b.forkRate,
    shock: (m * 9.81 * b.cgToFront) / L / b.shockRate,
  };
}
export class BikeModel {
  readonly root = new T.Group();
  readonly sprung = new T.Group();
  readonly rider: Rider;
  private readonly steerMount = new T.Group();
  private readonly steer = new T.Group();
  private readonly forkLower = new T.Group();
  readonly rearViews: T.Mesh[] = [];
  private readonly frontSpin = new T.Group();
  private readonly rearWheel = new T.Group();
  private readonly rearSpin = new T.Group();
  private readonly swingarm = new T.Group();
  private readonly pivot: T.Vector3;
  private armLength = 1;
  private readonly rearAxle: T.Vector3;
  private readonly sag: { fork: number; shock: number };
  private readonly roadWheels = new RoadBikeWheelPose();
  private readonly gripLocal = [new T.Vector3(), new T.Vector3()];
  private readonly gripAxisLocal = [new T.Vector3(), new T.Vector3()];
  private readonly scratch = new T.Vector3();
  private readonly matrix = new T.Matrix4();
  private readonly rings: T.Mesh[] = [];
  private readonly gpChain?: GPChainDrive;
  private readonly rearDamper?: GPRearSuspension;
  private readonly gpRearsets: GPRearsets;
  private readonly classicBrake?: ClassicRearBrake;
  /** GP prototypes, near detail: the knee sliders' sparks at full lean (gp-slider-sparks.ts). */
  private readonly sliderSparks?: GpSliderSparks;
  private readonly sparkOrigins: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()];
  private readonly steeringDamper?: GpSteeringDamper;
  private readonly gpFrontBrakeLever?: T.Group;
  private readonly gpClutchLever?: T.Group;
  private readonly gpThrottleSleeve?: T.Group;
  private readonly gpFrontHydraulics?: GPFrontHydraulics;
  private readonly gpBrakeTargets: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()];
  private readonly gpClutchTargets: [T.Vector3, T.Vector3] = [new T.Vector3(),new T.Vector3()];
  private readonly gpLeverMatrix = new T.Matrix4();
  private readonly cockpit?: BikeCockpit;
  private readonly roadClocks?: RoadBikeInstruments;
  private disposed = false;
  constructor(
    readonly definition: VehicleDefinition,
    readonly id: number,
    readonly detail: Detail,
    private readonly m: BikeMaterials,
    transmissive: boolean,
  ) {
    const b = definition.bike!,
      h = b.cgHeight,
      L = definition.spec.wheelbase,
      sides = detail === 'high' ? 40 : detail === 'mid' ? 20 : 10,
      // The body sheet (bike-sheet.ts): GP-R1 and SBK-1000 keep the original
      // design; the catalogue's other bikes vary fairing, aero, lamps, exhaust,
      // tail, bars, frame, wheels and shocks.
      look = bikeSheetFor(definition),
      wings = look.wings !== 'none',
      full = look.fairing === 'full',
      naked = look.fairing === 'naked',
      classic = look.fairing === 'classic',
      authored = definition.id === 'gpr1',
      gp = authored || definition.id === 'gpr2',
      // The catalogue's full-fairing road bikes (SS-600, SBK-1000) wear the GP
      // race shell's moulding set (nose, tank, tail, screen, ram-air mouth,
      // inner fairing) without its box wings and ground-effect scoops, in place
      // of the former egg cowl and black belly pan (vehicle-art D5).
      sport = full && !gp,
      shell = gp || sport;
    if (calibrateGpMaterials(m, definition.id)) installGpExhaustFlow(m.titanium, m.gpExhaustFlow);
    m.tyreFinish.configure(definition.classId, b);
    const gpPrototype = authored || definition.id === 'gpr2';
    if (gpPrototype) m.gpCarcass ??= new GpTyreCarcass(m.rubber, m.band);
    if (!gpPrototype) {
      m.disc.color.setHex(classic ? 0x898b8a : 0xa5aaaf);
      m.disc.metalness = 0.82;
      m.disc.roughness = classic ? 0.44 : 0.32;
      m.disc.name = 'Brushed road brake rotor';
    }
    this.sag = staticSag(definition);
    this.root.name = `${definition.name} ${id + 1} (${detail})`;
    this.root.add(this.sprung);
    // ---- Wheels, tyres and brakes (front lives on the sliding fork lowers).
    const frontR = b.frontWheelRadius,
      rearR = b.rearWheelRadius,
      tyreSection = roadTyreSection(definition.classId),
      rim = 0.2159;
    const wheel = (
      spin: T.Group,
      radius: number,
      halfWidth: number,
      crown: number,
      front: boolean,
    ) => {
      const distant = detail === 'far';
      const tyre = tyreGeometry(
        radius,
        halfWidth,
        crown,
        rim + 0.004,
        distant ? 20 : sides,
        distant,
      );
      const casing = add(spin, tyre, m.rubber);
      if (gpPrototype && m.gpCarcass) {
        casing.customDepthMaterial = m.gpCarcass.depth;
        casing.customDistanceMaterial = m.gpCarcass.distance;
      }
      if (detail !== 'far') {
        // The compound arcs follow the authored tyre facets as a layer of paint.
        const marks = gpTyreCompoundMarkings(tyre);
        const ring = add(spin, gpPrototype ? bindGpTyre(marks, halfWidth) : marks, m.band, 0, 0, 0, false);
        this.rings.push(ring);
      }
      const design = gpPrototype
        ? 'prototype'
        : classic
          ? 'wire'
          : naked
            ? 'roadster'
            : definition.classId === 'supersport' ? 'supersport' : 'superbike';
      const forging = motorcycleWheel(rim, halfWidth, detail, design);
      const wheelMetal = classic ? m.steel : m.wheel;
      add(spin, forging, wheelMetal);
      const exposure = m.wheelExposure.layer(forging, wheelMetal, design, rim, halfWidth,
        (tyreSection.frontHalfWidth + tyreSection.rearHalfWidth) / 2, front, detail);
      if (exposure) {
        // This GPU-only exposure surface has its own optical frame and raycast.
        const layer = new T.Group();
        layer.add(exposure);
        spin.add(layer);
      }
      if (!distant) add(spin, gpWheelMachinedLip(rim, halfWidth, detail), m.aluminium);
      if (gpPrototype && detail === 'high')
        add(spin, gpWheelHardware(rim, halfWidth, front), m.aluminium);
      if (front) {
        // GP carbon bands have a correctly scaled open carrier and floating
        // bobbins. All parts rotate with the wheel; calipers stay on the fork.
        if (gpPrototype) {
          for (const side of [-1, 1])
            for (const disc of gpBrakeRotor(detail, m)) {
              disc.position.x = side * GP_FRONT_DISC.sideOffset;
              spin.add(disc);
            }
        } else
          for (const side of look.wheels === 'spoked' ? [1] : [1, -1]) {
            add(spin, roadDiscCarrier(detail), m.wheel, side * 0.063);
            const track = detail === 'high'
              ? ventedRotor(sides)
              : ringGeometry(0.17, 0.115, 0.005, distant ? 20 : sides);
            add(spin, track, m.disc, side * 0.066);
            if (detail === 'high')
              for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2;
                add(
                  spin,
                  new T.CylinderGeometry(0.0065, 0.0065, 0.009, 8),
                  m.steel,
                  side * 0.066,
                  Math.cos(a) * 0.113,
                  Math.sin(a) * 0.113,
                ).rotation.z = Math.PI / 2;
              }
          }
      } else if (gpPrototype) {
        add(spin, gpRearRotor(detail), m.disc, GP_REAR_DISC.x);
      } else if (classic) {
        add(spin, classicDrum(detail), m.aluminium).name = 'Finned rear brake drum';
      } else add(spin, ringGeometry(0.11, 0.07, 0.006, sides), m.steel, -0.085, 0, 0);
    };
    // ---- Steering: mount on the steering axis, local Y up the fork.
    const front = new T.Vector3(0, frontR - h, b.cgToFront);
    const up = new T.Vector3(0, Math.cos(RAKE), -Math.sin(RAKE)),
      forward = new T.Vector3(0, Math.sin(RAKE), Math.cos(RAKE));
    const clamp = front.clone().addScaledVector(up, FORK_LENGTH);
    const head = clamp.clone().addScaledVector(forward, -FORK_OFFSET);
    this.steerMount.position.copy(head);
    this.steerMount.rotation.x = -RAKE;
    this.sprung.add(this.steerMount);
    this.steerMount.add(this.steer);
    if (gpPrototype && detail === 'high') {
      this.steeringDamper = new GpSteeringDamper(m);
      this.steerMount.add(this.steeringDamper.root);
      // Mounts join the original rigid material batches. Only the two moving
      // pieces of the damper get their own submissions.
      this.steerMount.updateMatrix();
      this.steeringDamper.frameMount.applyMatrix4(this.steerMount.matrix);
      this.sprung.add(this.steeringDamper.frameMount);
      this.steer.add(this.steeringDamper.yokeMount);
    }
    // Upper (outer) fork tubes and triple clamps. GP tubes stop 12 mm above
    // the top clamp under a low machined cap (gp-fork-crown.ts).
    const tubeTop = gpPrototype ? GP_FORK_TUBE_TOP : 0.05;
    for (const side of [1, -1]) {
      add(
        this.steer,
        new T.CylinderGeometry(0.029, 0.029, tubeTop + 0.35, sides / 2),
        m.forkUpper,
        side * 0.105,
        (tubeTop - 0.35) / 2,
        FORK_OFFSET,
      );
      if (detail !== 'far' && !gpPrototype)
        add(
          this.steer,
          new T.CylinderGeometry(0.031, 0.031, 0.03, sides / 2),
          m.dark,
          side * 0.105,
          0.06,
          FORK_OFFSET,
        );
    }
    if (gpPrototype && detail !== 'far') this.steer.add(...gpForkCrowns(detail, m, FORK_OFFSET));
    if (detail !== 'far' && full) {
      // GP clamps are hard-anodised dark, not bright billet (REF 017 onboard).
      add(
        this.steer,
        tripleClampGeometry(0.024, detail === 'high' ? 9 : 5),
        gpPrototype ? m.forkUpper : m.aluminium,
        0,
        0.01,
      ).name = 'Relieved upper triple clamp';
      add(
        this.steer,
        tripleClampGeometry(0.028, detail === 'high' ? 7 : 4),
        gpPrototype ? m.forkUpper : m.dark,
        0,
        -0.14,
      ).name = 'Relieved lower triple clamp';
      if (detail === 'high') {
        // Nested anodised cap, hex adjuster and slotted screw, all attached to
        // the same steering group. Fork travel and the grip targets are intact.
        for (const side of [-1, 1]) {
          if (!gpPrototype) {
            add(
              this.steer,
              new T.CylinderGeometry(0.027, 0.027, 0.006, 20),
              m.forkUpper,
              side * 0.105,
              0.035,
              FORK_OFFSET,
            );
            add(
              this.steer,
              new T.CylinderGeometry(0.0165, 0.0165, 0.007, 6),
              m.aluminium,
              side * 0.105,
              0.0415,
              FORK_OFFSET,
            );
            add(
              this.steer,
              new T.CylinderGeometry(0.0065, 0.0065, 0.004, 12),
              m.forkLower,
              side * 0.105,
              0.047,
              FORK_OFFSET,
            );
            add(
              this.steer,
              new T.BoxGeometry(0.009, 0.0008, 0.0013),
              m.aluminium,
              side * 0.105,
              0.0494,
              FORK_OFFSET,
            );
          }
          add(
            this.steer,
            new T.CylinderGeometry(0.006, 0.006, 0.007, 6),
            m.steel,
            side * 0.137,
            0.013,
            -0.004,
          ).rotation.x = Math.PI / 2;
        }
        add(
          this.steer,
          new T.CylinderGeometry(0.0205, 0.0205, 0.008, 6),
          m.forkLower,
          0,
          0.028,
          -0.031,
        );
        add(this.steer, new T.CylinderGeometry(0.009, 0.009, 0.009, 16), m.steel, 0, 0.032, -0.031);
      }
    } else {
      add(
        this.steer,
        new T.BoxGeometry(0.27, 0.025, 0.07),
        m.aluminium,
        0,
        0.01,
        FORK_OFFSET * 0.5,
      );
      add(
        this.steer,
        new T.BoxGeometry(0.25, 0.03, 0.08),
        m.aluminium,
        0,
        -0.14,
        FORK_OFFSET * 0.5,
      );
    }
    // Clip-on bars, grips and levers; the grips are the rider's hand targets.
    // An upright roadster bar rises and reaches wider.
    const upright = look.bars === 'upright',
      barY = upright ? 0.1 : 0,
      barX = upright ? 0.07 : 0;
    if (upright)
      add(
        this.steer,
        new T.CylinderGeometry(0.012, 0.012, 0.74, 10),
        m.dark,
        0,
        0.04,
        -0.02,
      ).rotation.z = Math.PI / 2;
    for (const side of [1, -1]) {
      const bar = add(
        this.steer,
        new T.CylinderGeometry(0.011, 0.011, 0.24, 10),
        m.steel,
        side * 0.21,
        -0.04,
        0.0,
      );
      bar.rotation.z = Math.PI / 2 - side * 0.18;
      bar.rotation.y = side * 0.22;
      const articulatedControls = detail !== 'far';
      const grip = add(
        this.steer,
        articulatedControls ? gpGripGeometry(side, detail) : new T.CylinderGeometry(0.017, 0.017, 0.12, 12),
        m.dark,
        side * (0.3 + barX),
        -0.06 + barY,
        -0.05,
      );
      grip.rotation.z = Math.PI / 2 - side * 0.18;
      grip.rotation.y = side * 0.22;
      const gripIndex = side > 0 ? 0 : 1;
      this.gripLocal[gripIndex].set(side * (0.3 + barX), -0.06 + barY, -0.05);
      // Preserve the actual cylindrical grip axis before rigid batching.
      // Glove +X spans the knuckles; cylinder -Y points toward bike +X.
      this.gripAxisLocal[gripIndex].set(0, -1, 0).applyQuaternion(grip.quaternion);
      if (articulatedControls && side < 0) {
        const mount = new T.Group();
        mount.position.copy(grip.position);
        mount.quaternion.copy(grip.quaternion);
        this.steer.add(mount);
        const sleeve = new T.Group();
        sleeve.name = gpPrototype ? 'GP right throttle sleeve' : 'Road right throttle sleeve';
        mount.add(sleeve);
        sleeve.add(grip);
        grip.position.set(0, 0, 0);
        grip.quaternion.identity();
        this.gpThrottleSleeve = sleeve;
        if (gpPrototype)
          add(this.steer, gpLeverGuard(detail), m.forkUpper).name = 'GP fixed brake lever guard';
      }
      if (detail === 'high') {
        const lever = add(
          this.steer,
          side < 0 || gpPrototype
            ? gpFrontBrakeGeometry()
            : new RoundedBoxGeometry(0.15, 0.008, 0.016, 2, 0.003),
          m.aluminium,
          side * 0.28,
          -0.04,
          0.05,
        );
        lever.rotation.y = side * 0.3;
        if (side < 0) {
          // REF065/076: the swept blade and covered fingers share the actual
          // lever hinge. REF057/073 guide glove construction, not control motion.
          const pivot = new T.Group();
          pivot.name = gpPrototype ? 'GP front-brake lever pivot' : 'Road front-brake lever pivot';
          pivot.position.set(-0.211 - barX, -0.034 + barY, 0.03);
          this.steer.add(pivot);
          lever.position.set(0, 0, 0);
          lever.rotation.set(0, 0, 0);
          lever.name = gpPrototype ? 'GP articulated front-brake lever' : 'Road articulated front-brake lever';
          pivot.add(lever);
          this.gpFrontBrakeLever = pivot;
        } else if (gpPrototype) {
          const pivot = new T.Group();
          pivot.name = 'GP left clutch lever pivot';
          pivot.position.set(.211+barX,-.034+barY,.03);
          this.steer.add(pivot);
          lever.position.set(0,0,0);
          lever.rotation.set(0,0,0);
          lever.scale.x = -1;
          lever.name = 'GP forged clutch lever';
          pivot.add(lever);
          this.gpClutchLever = pivot;
        }
        // Compact switch housing, lever pivot and bar end. REF_022/030 show
        // these mechanical layers even when the rider is fully tucked.
        add(
          this.steer,
          new RoundedBoxGeometry(0.033, 0.041, 0.041, 2, 0.008),
          m.dark,
          side * (0.227 + barX),
          -0.053 + barY,
          -0.041,
        );
        for (let button = 0; button < 3; button++)
          add(
            this.steer,
            new T.CylinderGeometry(0.0045, 0.0045, 0.003, 8),
            button === 0 ? m.accent : button === 1 ? m.secondary : m.aluminium,
            side * (0.227 + barX),
            -0.03 + barY,
            -0.052 + button * 0.011,
          );
        add(
          this.steer,
          new T.CylinderGeometry(0.019, 0.019, 0.009, 12),
          m.forkLower,
          side * (0.36 + barX),
          -0.071 + barY,
          -0.06,
        ).rotation.z = Math.PI / 2;
        add(
          this.steer,
          new T.CylinderGeometry(0.008, 0.008, 0.009, 10),
          m.forkLower,
          side * 0.211,
          -0.034,
          0.03,
        );
      }
    }
    // Lower legs slide on the stanchions with the recorded compression.
    this.steer.add(this.forkLower);
    for (const side of [1, -1]) {
      add(
        this.forkLower,
        new T.CylinderGeometry(0.0245, 0.0245, 0.36, sides / 2),
        m.forkLower,
        side * 0.105,
        0.2,
        FORK_OFFSET,
      );
      if (gpPrototype) {
        const carrier = add(this.forkLower, gpAxleCarrier(side, detail),
          detail === 'high' ? m.forkUpper : m.dark, side * .105, 0, FORK_OFFSET);
        carrier.name = 'GP front axle carrier';
        if (detail === 'high')
          add(this.forkLower, gpAxleFasteners(side), m.steel, side * .105, 0, FORK_OFFSET);
      } else {
        add(this.forkLower, new T.BoxGeometry(.045,.11,.07), m.dark, side * .105, 0, FORK_OFFSET);
      }
      if (detail !== 'far' && (!classic || side > 0)) {
        if (detail === 'high' && (authored || definition.id === 'gpr2')) {
          // The four-piston forged monobloc moves with the fork lower; the
          // carbon rotor remains free to spin inside its open jaw.
          const caliper = gpRadialBrakeCaliper(side as -1 | 1, m);
          caliper.position.set(side * 0.066, -0.02, FORK_OFFSET - 0.135);
          this.forkLower.add(caliper);
        } else {
          // Radial monobloc caliper straddling the disc behind the axle.
          const caliper = add(
            this.forkLower,
            detail === 'high'
              ? new RoundedBoxGeometry(0.04, 0.12, 0.055, 2, 0.01)
              : new T.BoxGeometry(0.04, 0.12, 0.055),
            m.caliper,
            side * 0.066,
            -0.02,
            FORK_OFFSET - 0.135,
          );
          caliper.rotation.x = 0.35;
          if (detail === 'high') {
            for (const y of [-0.049, 0.031])
              add(
                this.forkLower,
                new T.CylinderGeometry(0.008, 0.008, 0.004, 10),
                m.forkLower,
                side * 0.087,
                y,
                FORK_OFFSET - 0.134,
              ).rotation.z = Math.PI / 2;
            add(
              this.forkLower,
              tube(
                [
                  [side * 0.071, 0.035, FORK_OFFSET - 0.13],
                  [side * 0.125, 0.11, FORK_OFFSET - 0.11],
                  [side * 0.132, 0.23, FORK_OFFSET - 0.035],
                ],
                0.0026,
                12,
                5,
              ),
              m.dark,
            );
          }
        }
      }
    }
    add(
      this.forkLower,
      new T.CylinderGeometry(0.012, 0.012, 0.25, 8),
      m.steel,
      0,
      0,
      FORK_OFFSET,
    ).rotation.z = Math.PI / 2;
    // Front mudguard over the tyre.
    if (gpPrototype) {
      const variant = definition.id === 'gpr2' ? 'gpr2' : 'gpr1';
      const guard = add(this.forkLower, gpFrontFender(frontR, detail, variant),
        gpLiveryMaterial(m, id, variant), 0, 0, FORK_OFFSET);
      guard.name = 'GP painted composite front mudguard';
      guard.rotation.x = RAKE;
    } else {
      const guardMaterial = (wings ? m.carbon : classic ? m.steel : m.secondary).clone();
      guardMaterial.side = T.DoubleSide;
      m.list.push(guardMaterial);
      const guard = add(this.forkLower,
        new T.CylinderGeometry(frontR + 0.03, frontR + 0.03, 0.13, sides, 1, true, 0.87, 1.75),
        guardMaterial, 0, 0, FORK_OFFSET);
      guard.rotation.set(RAKE, 0, Math.PI / 2);
    }
    if (gpPrototype) this.frontSpin.name = 'GP front wheel spin';
    this.forkLower.add(this.frontSpin);
    this.frontSpin.position.set(0, 0, FORK_OFFSET);
    wheel(this.frontSpin, frontR, tyreSection.frontHalfWidth, b.crownRadius, true);
    if (gpPrototype && detail !== 'far')
      this.gpFrontHydraulics = new GPFrontHydraulics(
        this.steer,
        this.forkLower,
        detail,
        m,
        FORK_OFFSET,
        -FORK_LENGTH - this.sag.fork,
        b.forkTravel,
      );
    // ---- Frame, engine, exhaust (sprung).
    const spar = (side: number): [number, number, number][] => [
      [side * 0.07, head.y - 0.02, head.z - 0.04],
      [side * 0.15, head.y - 0.09, head.z - 0.22],
      [side * 0.165, 0.08, 0.02],
      [side * 0.14, -0.06, -0.15],
      [side * 0.12, -0.13, -0.2],
    ];
    if (gpPrototype)
      addGpRigidFinish(this.sprung, gpMainFrame(head, detail, m), [m.aluminium, m.steel]);
    else if (look.frame === 'spar')
      for (const side of [1, -1])
        add(this.sprung, beam(spar(side), 0.045, 0.1, detail === 'high' ? 24 : 10), m.aluminium);
    else
      // Steel trellis (triangulated thin tubes) or a tubular double cradle
      // that loops under the engine.
      for (const side of [1, -1]) {
        const s = spar(side);
        add(this.sprung, tube(s, look.frame === 'trellis' ? 0.014 : 0.018, 24, 6), m.caliper);
        if (look.frame === 'trellis') {
          const lower: [number, number, number][] = s.map(([x, y, z]) => [
            x * 0.95,
            y - 0.16,
            z + 0.02,
          ]);
          add(this.sprung, tube(lower, 0.012, 24, 6), m.caliper);
          for (let k = 0; k < s.length - 1; k++)
            add(this.sprung, tube([s[k], lower[k + 1]], 0.01, 2, 5), m.caliper);
        } else
          add(
            this.sprung,
            tube(
              [
                [side * 0.06, head.y - 0.08, head.z - 0.02],
                [side * 0.12, -0.15, 0.36],
                [side * 0.13, -0.4, 0.22],
                [side * 0.13, -0.42, -0.12],
                [side * 0.12, -0.13, -0.2],
              ],
              0.018,
              24,
              6,
            ),
            m.caliper,
          );
      }
    add(
      this.sprung,
      new T.CylinderGeometry(0.04, 0.04, 0.2, sides / 2),
      m.aluminium,
      0,
      head.y - 0.06,
      head.z - 0.02,
    ).rotation.x = -RAKE;
    addRoadPowertrain(this.sprung, definition.id, look, detail, m);
    // ---- Bodywork, all lofted along +Z from measured side and plan profiles
    // (CG frame: ground at y = -cgHeight, front axle near z = +0.70).
    const section = (
      z: number,
      y: number,
      w: number,
      top: number,
      bottom: number,
      topWidth = 1,
    ): Section => ({ z, y, w, top, bottom, topWidth });
    // Upper and lower fairing, belly pan, accent stripe, number plates and the
    // ram-air mouth of the full-fairing bikes are the R6 race shell below (GP
    // prototypes and the sport bikes alike).
    // Classic round-nosed fairing: one bulbous shell over the forks with a
    // round number plate; no belly pan, so the engine and chambers show.
    if (classic) {
      // A bullet half-fairing at headlamp height, ahead of the fork legs (which
      // stay in view below and behind it). D5: it tapers to a glass nose instead of ending
      // in a flat disc (the old shell read as a tin can): the lamp is the bullet's own tip, a
      // glass dome in a bright rim, and a short bracket ties the shell to the steering head.
      add(
        this.sprung,
        superLoft(
          [
            section(0.52, 0.17, 0.09, 0.09, 0.08),
            section(0.6, 0.18, 0.15, 0.125, 0.105),
            section(0.7, 0.18, 0.17, 0.14, 0.115),
            section(0.8, 0.165, 0.15, 0.125, 0.105),
            section(0.88, 0.15, 0.115, 0.095, 0.085),
            section(0.925, 0.142, 0.075, 0.062, 0.058),
          ],
          sides,
          2.0,
        ),
        m.paint,
      );
      const lamp = roundRoadLamp(m, detail, true);
      lamp.position.set(0, 0.142, 0.96);
      addGpRigidFinish(this.sprung, lamp, [m.steel, m.aluminium, m.roadLampEmitter()]);
      if (detail !== 'far') {
        add(this.sprung, new RoundedBoxGeometry(0.1, 0.04, 0.2, 2, 0.012), m.dark, 0, 0.055, 0.66);
        const plate = add(
          this.sprung,
          new T.CircleGeometry(0.07, 24),
          m.plate,
          0,
          0.262,
          0.74,
          false,
        );
        plate.rotation.x = -1.2;
      }
    }
    if (look.headlamp === 'round') {
      installRoadsterLamp(this.steer, m, detail, RAKE, FORK_OFFSET);
      const mirrors = buildRoadBikeMirrors(
        'roadster',
        detail,
        m,
        new T.Vector3(0.23 + barX, -0.048 + barY, -0.03),
        this.steer,
        bikeCockpitProfile(definition).eye,
      );
      this.steer.add(mirrors.root);
      this.rearViews.push(...mirrors.faces);
    }
    // Box wing (biplane with joined end plates) low on the fairing flanks.
    if (look.wings === 'box' && detail !== 'far' && !gp)
      for (const side of [1, -1]) {
        for (const y of [0.02, -0.08]) {
          const foil = add(
            this.sprung,
            new RoundedBoxGeometry(0.1, 0.012, 0.16, 2, 0.004),
            m.carbon,
            side * 0.27,
            y,
            0.6,
          );
          foil.rotation.z = side * -0.12;
        }
        add(
          this.sprung,
          new RoundedBoxGeometry(0.006, 0.13, 0.17, 2, 0.002),
          m.carbon,
          side * 0.32,
          -0.03,
          0.6,
        );
      }
    // Wings: stacked carbon aerofoils with end plates on the prototype class.
    if (look.wings === 'stacked' && !authored && detail !== 'far')
      for (const side of [1, -1]) {
        const foil = new T.Shape();
        foil.moveTo(0, 0);
        foil.bezierCurveTo(0.03, 0.02, 0.09, 0.018, 0.14, 0.003);
        foil.bezierCurveTo(0.09, -0.004, 0.03, -0.007, 0, 0);
        for (const [y, z] of [
          [0.2, 0.72],
          [0.14, 0.69],
        ]) {
          const g = new T.ExtrudeGeometry(foil, {
            depth: 0.09,
            bevelEnabled: false,
            curveSegments: 8,
          });
          g.rotateY(Math.PI / 2);
          const w = add(this.sprung, g, m.carbon, side > 0 ? 0.2 : -0.29, y, z);
          w.rotation.z = side * -0.1;
          w.rotation.x = 0.1;
        }
        const end = add(
          this.sprung,
          new T.BoxGeometry(0.005, 0.1, 0.15),
          m.carbon,
          side * 0.29,
          0.17,
          0.645,
        );
        end.rotation.y = side * 0.08;
      }
    // Windscreen bubble: transmissive near, cheap tinted beyond; its height
    // follows the sheet (a classic screen is low, a naked bike has none).
    const sh = look.screen;
    if (sh > 0 && !shell)
      add(
        this.sprung,
        arcSheet(
          [
            section(0.4, 0.3 * (classic ? 0.75 : 1), 0.17, 0.11 * sh, 0),
            section(0.52, 0.28 * (classic ? 0.75 : 1), 0.2, 0.1 * sh, 0),
            section(0.64, 0.25 * (classic ? 0.75 : 1), 0.19, 0.075 * sh, 0),
            section(0.73, 0.22 * (classic ? 0.75 : 1), 0.15, 0.04 * sh, 0),
          ],
          0.2,
          Math.PI - 0.2,
          sides / 2,
        ),
        transmissive ? m.screen : m.screenLight,
        0,
        0,
        0,
        false,
      );
    if (detail === 'high' && (naked || classic)) {
      this.roadClocks = new RoadBikeInstruments(
        classic, definition.spec.limiterRPM, m.dark, classic ? m.aluminium : m.forkUpper,
      );
      this.steer.add(this.roadClocks.root);
    }
    // Instrument display behind the screen.
    if (detail === 'high' && full) {
      this.cockpit = new BikeCockpit(definition.spec.limiterRPM, gpPrototype);
      this.sprung.add(this.cockpit.root);
      // Wiring and reservoir give onboard views mechanical depth without
      // changing the grip/steering anchors or obscuring the rider's sightline.
      for (const side of [-1, 1]) {
        if (gpPrototype && side < 0) continue;
        add(
          this.steer,
          tube(
            [
              [side * 0.24, -0.04, 0.03],
              [side * 0.16, -0.12, 0.09],
              [side * 0.07, -0.22, 0.02],
            ],
            0.0035,
            12,
            5,
          ),
          m.dark,
        );
      }
      // Brake fluid pot, lid and moulded volume window. The assembly stays
      // beside the bar, below the established display-to-lens ray bundle.
      add(
        this.steer,
        gpPrototype
          ? gpReservoirBody(detail, m.reservoir.color)
          : new T.CylinderGeometry(0.022, 0.019, 0.035, 16),
        m.reservoir,
        -0.207,
        0.003,
        0.065,
      );
      add(
        this.steer,
        gpPrototype ? gpReservoirCap(detail) : new T.CylinderGeometry(0.024, 0.024, 0.009, 16),
        gpPrototype ? m.forkUpper : m.dark,
        -0.207,
        0.025,
        0.065,
      );
      if (gpPrototype) {
        // Cast-in MAX/MIN witness marks on the near wall of the cup.
        for (const y of [-0.003, 0.014]) {
          add(
            this.steer,
            new RoundedBoxGeometry(0.009, 0.0014, 0.0012, 1, 0.00035),
            m.dark,
            -0.207,
            y,
            y > 0 ? 0.0434 : 0.0456,
          );
        }
      } else {
        add(
          this.steer,
          new RoundedBoxGeometry(0.009, 0.019, 0.003, 1, 0.002),
          m.forkUpper,
          -0.207,
          0.002,
          0.044,
        );
      }
      add(
        this.steer,
        tube(
          [
            [-0.204, -0.014, 0.063],
            [-0.19, -0.032, 0.064],
            [-0.21, -0.041, 0.029],
          ],
          0.003,
          9,
          5,
        ),
        m.dark,
      );
    }
    // Tank cover (carbon on the prototype) between the exposed spars; a
    // classic machine has a big rounded steel tank, a naked bike a sculpted
    // tank with knee scallops that reaches further forward.
    const tankScale = classic ? 1.18 : naked ? 1.08 : 1;
    if (!shell)
      add(
        this.sprung,
        superLoft(
          [
            section(-0.14, 0.22, 0.12 * tankScale, 0.07 * tankScale, 0.06),
            section(0.0, 0.26, 0.165 * tankScale, 0.09 * tankScale, 0.08),
            section(0.16, 0.26, 0.17 * tankScale, 0.08 * tankScale, 0.08),
            section(0.3, 0.24, 0.15 * tankScale, 0.07 * tankScale, 0.07),
            section(naked ? 0.46 : 0.41, naked ? 0.25 : 0.22, 0.11, 0.06, 0.06),
          ],
          sides,
          classic ? 2.1 : 2.6,
        ),
        wings ? m.carbon : m.paint,
      );
    // Seat unit and tail hump with the rain/brake light: the race tail, a
    // short roadster tail with a pillion pad, or a classic flat seat ending in
    // a rounded hump.
    if (shell) {
      // R6 race shell: one procedural moulding set per LOD, entrant livery
      // painted into its own UVs (gp-race-bodywork.ts).
      const moulding = gpRaceBodywork(
        m,
        detail,
        sport ? 'sport' : definition.id === 'gpr2' ? 'gpr2' : 'gpr1',
        id,
        transmissive,
        { screen: sport ? look.screen : 1 },
      );
      this.sprung.add(moulding.root);
      if (gpPrototype && detail !== 'far') {
        const filler = gpFuelFiller(moulding.tank.geometry, definition.id === 'gpr2', detail === 'high');
        add(this.sprung, filler.alloy, m.aluminium).name = 'GP filler flange and captive bail';
        add(this.sprung, filler.insert, m.dark).name = 'GP filler gasket and recessed lid';
      }
      if (look.headlamp === 'twin-slit') {
        installSportHeadlights(this.sprung, moulding.body, m, detail);
        const foot = sportMirrorFoot(moulding.body, detail);
        if (foot) {
          const mirrors = buildRoadBikeMirrors(
            'sport', detail, m, foot, this.sprung, bikeCockpitProfile(definition).eye,
          );
          this.sprung.add(mirrors.root);
          this.rearViews.push(...mirrors.faces);
        }
      }
      const r2 = definition.id === 'gpr2';
      const lampY = gpPrototype ? gpTailLampY(r2) : .33;
      const nearRainLamp = gpPrototype && detail !== 'far';
      const lamp = add(
        this.sprung,
        nearRainLamp
          ? gpRainLenses(r2, detail)
          : new RoundedBoxGeometry(0.07, 0.022, 0.012, 2, 0.004),
        m.lamp,
        0,
        lampY,
        gpPrototype ? GP_TAIL_LAMP_Z : -.955,
        false,
      );
      lamp.name = 'GP tail rain light';
    } else if (look.tail === 'race') {
      add(
        this.sprung,
        superLoft(
          [
            section(-0.84, 0.33, 0.035, 0.03, 0.03, 0.7),
            section(-0.76, 0.32, 0.075, 0.07, 0.08, 0.7),
            section(-0.6, 0.28, 0.11, 0.1, 0.12, 0.75),
            section(-0.44, 0.2, 0.13, 0.07, 0.1, 0.85),
            section(-0.22, 0.17, 0.14, 0.05, 0.08),
            section(-0.1, 0.17, 0.13, 0.04, 0.06),
          ],
          sides,
        ),
        m.paint,
      );
      add(this.sprung, new T.BoxGeometry(0.2, 0.025, 0.26), m.seat, 0, 0.232, -0.3);
      add(this.sprung, new T.BoxGeometry(0.05, 0.025, 0.012), m.lamp, 0, 0.302, -0.83, false);
    } else if (look.tail === 'stubby') {
      add(
        this.sprung,
        superLoft(
          [
            section(-0.66, 0.3, 0.04, 0.03, 0.04, 0.7),
            section(-0.56, 0.28, 0.1, 0.06, 0.08, 0.75),
            section(-0.36, 0.22, 0.14, 0.05, 0.1),
            section(-0.12, 0.18, 0.14, 0.04, 0.07),
          ],
          sides,
        ),
        m.paint,
      );
      add(this.sprung, new T.BoxGeometry(0.24, 0.04, 0.42), m.seat, 0, 0.245, -0.36);
      add(this.sprung, new T.BoxGeometry(0.1, 0.035, 0.014), m.lamp, 0, 0.3, -0.67, false);
    } else {
      add(
        this.sprung,
        superLoft(
          [
            section(-0.72, 0.36, 0.05, 0.05, 0.05),
            section(-0.62, 0.36, 0.12, 0.09, 0.08),
            section(-0.5, 0.3, 0.14, 0.06, 0.1),
            section(-0.3, 0.2, 0.14, 0.04, 0.08),
            section(-0.1, 0.18, 0.12, 0.03, 0.06),
          ],
          sides,
          2.2,
        ),
        m.paint,
      );
      add(this.sprung, new T.BoxGeometry(0.22, 0.03, 0.38), m.seat, 0, 0.235, -0.28);
      add(this.sprung, new T.BoxGeometry(0.08, 0.04, 0.012), m.lamp, 0, 0.3, -0.73, false);
    }
    if (gp) this.sprung.add(...gpRearBody(detail, m).children);
    this.gpRearsets = new GPRearsets(detail, m, gp ? 'prototype' : classic ? 'classic' : 'road');
    addGpRigidFinish(this.sprung, this.gpRearsets.root, [m.aluminium, m.steel, m.carbon]);
    // The GP damper below joins real hardpoints on the sprung frame and arm.
    // ---- Swingarm (root frame: it pivots to keep the rear tyre on the road).
    this.pivot = new T.Vector3(...ROAD_SWINGARM_PIVOT);
    this.rearAxle = new T.Vector3(0, rearR - h, -b.cgToRear);
    const arm = (this.armLength = this.rearAxle.clone().sub(this.pivot).length());
    if (gp) {
      const rearStructure = gpRearSwingarm(arm, detail, m);
      this.swingarm.name = rearStructure.name;
      this.swingarm.add(...rearStructure.children);
      if (detail !== 'far') {
        this.rearDamper = new GPRearSuspension(arm, detail, m);
        this.root.add(this.rearDamper.root);
        add(this.swingarm, gpSwingarmSpoon(arm, detail), m.carbon).name = 'GP swingarm aero spoon';
      }
    } else {
      for (const side of [1, -1]) {
        add(
          this.swingarm,
          beam(
            [
              [side * 0.1, 0, 0],
              [side * 0.13, 0.015, -arm * 0.45],
              [side * 0.12, 0, -arm],
            ],
            0.035,
            0.085,
            detail === 'high' ? 16 : 6,
          ),
          m.aluminium,
        );
      }
    }
    add(this.swingarm, new T.CylinderGeometry(0.02, 0.02, 0.3, 10), m.steel).rotation.z =
      Math.PI / 2;
    if (detail !== 'far') {
      if ((authored || definition.id === 'gpr2') && detail === 'high') {
        // Both GP prototypes' close-ups: articulated chain and a toothed,
        // wheel-driven sprocket, not stationary boxes and a plain annulus.
        this.gpChain = new GPChainDrive(arm, m.steel, m.dark, m.aluminium);
        this.swingarm.add(this.gpChain.root);
        this.rearSpin.add(this.gpChain.sprocket);
      } else {
        // Mid-distance and non-GP machines retain the inexpensive original.
        for (const y of [0.045, -0.045]) {
          const run = add(
            this.swingarm,
            new T.BoxGeometry(0.012, 0.012, arm),
            m.steel,
            0.115,
            y + (y > 0 ? 0.04 : -0.04) * 0.5,
            -arm / 2,
          );
          run.rotation.x = y > 0 ? 0.035 : -0.035;
        }
        add(this.swingarm, ringGeometry(0.105, 0.05, 0.008, sides), m.aluminium, 0.115, 0, -arm);
      }
      // Chain guard (carbon) and rear caliper hanger on the right.
      add(this.swingarm, new T.BoxGeometry(0.004, 0.05, 0.22), m.carbon, 0.13, 0.07, -arm * 0.75);
      if (gp) {
        const caliper = gpRearBrakeCaliper(detail, m);
        caliper.position.z = -arm;
        addGpRigidFinish(this.swingarm, caliper, [m.aluminium, m.caliper, m.dark, m.steel]);
        add(
          this.swingarm,
          new T.CylinderGeometry(0.0105, 0.0105, 0.37, 10),
          m.steel,
          0,
          0,
          -arm,
        ).rotation.z = Math.PI / 2;
      } else if (classic) {
        const angle = Math.atan2(this.rearAxle.y - this.pivot.y, this.pivot.z - this.rearAxle.z);
        this.classicBrake = new ClassicRearBrake(arm, angle, this.pivot, detail, m);
        this.swingarm.add(this.classicBrake.root);
      } else {
        add(
          this.swingarm,
          new T.BoxGeometry(0.03, 0.06, 0.05),
          m.caliper,
          -0.09,
          0.06,
          -arm + 0.07,
        );
      }
    }
    if (!gp && detail !== 'far') {
      const twin = look.shocks === 'twin';
      const damper = (this.rearDamper = new GPRearSuspension(arm, detail, m, twin ? 'road-twin' : 'road-mono'));
      this.root.add(damper.root);
      for (const x of twin ? [-0.153, 0.153] : [0]) {
        for (const [parent, mount] of [[this.sprung, damper.upperMount], [this.swingarm, damper.lowerMount]] as const) {
          const pin = add(parent, new T.CylinderGeometry(0.008, 0.008, twin ? 0.052 : 0.07, 8), m.steel, x, mount.y, mount.z);
          pin.rotation.z = Math.PI / 2;
        }
        if (twin) {
          const side = Math.sign(x);
          add(this.sprung, tube([[x, damper.upperMount.y, damper.upperMount.z], [side * 0.126, 0.131, -0.353], [side * 0.119, -0.084, -0.157]], 0.014, 12, 8), m.steel);
        }
      }
    }
    if (gp) {
      add(
        this.swingarm,
        gpRearHugger(rearR, tyreSection.rearCrown, arm, detail),
        gpSatinCarbon(m),
        0,
        0,
        -arm,
      ).name = 'Swingarm-mounted carbon tyre hugger';
    } else if (full && detail !== 'far') {
      const pos: number[] = [],
        uv: number[] = [],
        ix: number[] = [];
      const segments = detail === 'high' ? 32 : 16;
      for (let i = 0; i <= segments; i++) {
        const a = T.MathUtils.lerp(0.65, 2.6, i / segments),
          r = rearR + 0.018;
        for (const side of [-1, 1]) {
          pos.push(
            side * (0.11 - (0.015 * i) / segments),
            r * Math.sin(a),
            -this.armLength + r * Math.cos(a),
          );
          uv.push(side > 0 ? 1 : 0, i / segments);
        }
        if (i < segments) {
          const k = i * 2;
          ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      const hugger = new T.BufferGeometry();
      hugger.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      hugger.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      hugger.setIndex(ix);
      hugger.computeVertexNormals();
      add(this.swingarm, hugger, m.carbon).name = 'Swingarm-mounted carbon tyre hugger';
    }
    this.root.add(this.swingarm);
    this.rearWheel.position.copy(this.rearAxle);
    if (gpPrototype) this.rearSpin.name = 'GP rear wheel spin';
    this.rearWheel.add(this.rearSpin);
    this.root.add(this.rearWheel);
    wheel(this.rearSpin, rearR, tyreSection.rearHalfWidth, tyreSection.rearCrown, false);
    // ---- Rider.
    const scheme = liveryScheme(id);
    const colours = {
      primary: new T.Color(scheme.primary).getHex(),
      secondary: new T.Color(scheme.secondary).getHex(),
      accent: new T.Color(scheme.accent).getHex(),
    };
    const raceNumber = gpPrototype ? gpRaceNumber(id) : (id % 98) + 2;
    this.rider = new Rider(
      colours,
      detail,
      'leathers',
      raceNumber,
      gpPrototype,
      detail !== 'far' ? m.riderPrints(colours, raceNumber, gpPrototype) : undefined,
      definition.classId,
      gpPrototype ? m.opticalRain : undefined,
    );
    this.rider.seat.set(0, 0.3, -0.32);
    this.rider.pegs[0].set(0.17, -0.2, -0.3);
    this.rider.pegs[1].set(-0.17, -0.2, -0.3);
    // Road plane for the GP knee/elbow sliders and planted boots (CG frame).
    this.rider.ground.height = b.cgHeight;
    this.rider.ground.crown = b.crownRadius;
    if (this.gpFrontBrakeLever) this.rider.brakeFingerTargets = this.gpBrakeTargets;
    if (this.gpClutchLever) this.rider.clutchFingerTargets = this.gpClutchTargets;
    this.sprung.add(this.rider.root);
    if (gpPrototype && detail === 'high') {
      this.sliderSparks = new GpSliderSparks();
      this.rider.root.add(this.sliderSparks.points);
    }
    for (const group of [
      this.sprung,
      this.steer,
      this.forkLower,
      this.frontSpin,
      this.rearSpin,
      this.swingarm,
    ])
      batchBikeRigidMeshes(group);
    void L;
  }
  /** Rest-pose occupancy of the machine without its rider, in the sprung
   * frame (gp-occlusion.ts). Poses the model upright at static sag; the next
   * presented pose replaces it. */
  occlusionSources(): GpOcclusionSource[] {
    this.pose({
      fork: this.sag.fork,
      shock: this.sag.shock,
      steer: 0,
      frontRotation: 0,
      rearRotation: 0,
      chassisLean: 0,
      riderOffset: 0,
      tuck: 0.75,
      brake: 0,
      rearBrake: 0,
      discTemp: 20,
      compoundColour: 0xffffff,
      riding: true,
    });
    return gpOcclusionSources(this.root, this.sprung, [this.rider.root]);
  }
  occlusionGrid(): GpOcclusionGrid {
    return voxelizeGpOcclusion(this.occlusionSources());
  }
  /** World-space subjects of the actually posed motorcycle. The head may
   * be separated from the machine during a replay. All other subjects
   * follow their own suspension or sprung frame. */
  photoAnchor(subject: number, out: T.Vector3) {
    switch (subject) {
      case 1:
        return this.rider.helmetCentre(out);
      case 2:
        if (this.roadClocks) return this.roadClocks.root.localToWorld(out.set(0, 0, 0.005));
        return this.cockpit
          ? this.cockpit.faceCentre(out)
          : this.steer.localToWorld(out.set(0, 0.026, 0));
      case 3:
        return this.frontSpin.getWorldPosition(out);
      case 4:
        if (this.definition.id === 'nr900') return this.steer.localToWorld(out.set(0, -0.22, FORK_OFFSET + 0.18));
        return this.sprung.localToWorld(out.set(0, 0.14, 0.76));
      case 5:
        if (this.definition.id === 'nr900') return this.sprung.localToWorld(out.set(0, 0.30, -0.56));
        if (this.definition.id === 'cr750') return this.sprung.localToWorld(out.set(0, 0.36, -0.62));
        return this.sprung.localToWorld(out.set(0, this.definition.id === 'gpr2' ? 0.318 : 0.33, -0.74));
      case 6:
        return this.root.localToWorld(out.set(0, 3.1, 8.5));
      case 0:
        return this.sprung.localToWorld(out.set(0, 0.06, -0.04));
      default:
        throw new RangeError('Invalid motorcycle photo subject');
    }
  }
  /** Marked road snapshots carry a sprung CG pose. Unmarked standalone,
   * legacy and service callers retain the authored wheel-plane convention. */
  pose(v: BikePoseValues) {
    const b = this.definition.bike!,
      L = this.definition.spec.wheelbase;
    if (this.definition.classId === 'gp-bike') {
      this.m.opticalRain.set(v.time, v.liquidRain, v.speed, v.chassisLean, v.lateralG);
      this.m.fairingWear.value = gpFairingWear(v.frontFairingHealth);
      this.m.gpExhaustFlow.value = gpExhaustFlow(v.rpm, this.definition.spec.limiterRPM, v.throttle);
    }
    this.cockpit?.update(v);
    this.roadClocks?.update(v);
    this.gpRearsets.update(v.rearBrake);
    const road = v.roadContact?.valid
      ? this.roadWheels.solve(
          this.definition,
          v.steer,
          this.root.position,
          this.root.quaternion,
          v.roadContact,
        )
      : undefined;
    this.m.gpCarcass?.update(road);
    this.m.tyreFinish.update(v, true, road?.treadContact);
    this.m.wheelExposure.update(v.frontOmega, v.rearOmega);
    // Legacy frames derive visual heave/pitch. A live road body already owns
    // both; applying this local spring transform again doubles the motion.
    const df = (v.fork - this.sag.fork) * Math.cos(RAKE),
      dr = v.shock - this.sag.shock;
    this.sprung.rotation.x = road ? 0 : Math.atan2(df - dr, L);
    this.sprung.position.y = road ? 0 : -(dr + ((df - dr) * b.cgToRear) / L);
    this.rider.ground.plane = road?.localGround;
    this.steer.rotation.y = v.steer;
    this.steeringDamper?.update(this.steer.rotation.y);
    if (this.gpThrottleSleeve) this.gpThrottleSleeve.rotation.y = -gpThrottleAngle(v.throttle);
    // Presented front-brake input only: rear pedal, wheel speed and elapsed
    // display time do not pull the hand lever. An absolute pose restores on seek.
    if (this.gpFrontBrakeLever) this.gpFrontBrakeLever.rotation.y = gpFrontBrakeAngle(v.brake);
    if (this.gpClutchLever) this.gpClutchLever.rotation.y = -gpFrontBrakeAngle(v.clutch);
    this.forkLower.position.y = road ? road.forkY : -(FORK_LENGTH + this.sag.fork - v.fork);
    this.gpFrontHydraulics?.update(this.forkLower.position.y);
    this.frontSpin.rotation.x = v.frontRotation;
    this.rearSpin.rotation.x = v.rearRotation;
    this.gpChain?.update(v.rearRotation, v.chainLoad);
    // Pit service: the rear wheel rolls back out of the swingarm and the
    // front drops out of the fork while the axles are drawn (bike-pit-service).
    this.rearWheel.position.copy(this.rearAxle);
    if (road) this.rearWheel.position.set(0, road.rearY, road.rearZ);
    forkLocalOffset(
      this.scratch.set(0, -(v.frontWheelDrop ?? 0), 0),
      RAKE,
      v.steer,
      this.frontSpin.position,
    ).z += FORK_OFFSET;
    // Swingarm from the (moving) pivot to the rear axle on the road.
    this.sprung.updateMatrix();
    const p = this.scratch.copy(this.pivot).applyMatrix4(this.sprung.matrix);
    this.swingarm.position.copy(p);
    const dy = this.rearWheel.position.y - p.y,
      dz = this.rearWheel.position.z - p.z;
    this.swingarm.rotation.x = Math.atan2(dy, -dz);
    this.swingarm.scale.z = road ? 1 : Math.hypot(dy, dz) / this.armLength;
    this.rearWheel.position.z -= v.rearWheelOut ?? 0;
    if (this.rearDamper) {
      this.swingarm.updateMatrix();
      this.rearDamper.update(this.sprung.matrix, this.swingarm.matrix);
      this.classicBrake?.update(this.sprung.matrix, this.swingarm.matrix, v.rearBrake);
    }
    if (this.definition.id === 'gpr1' || this.definition.id === 'gpr2') {
      // Carbon-carbon rotors dark at moderate temperatures; only extreme heat
      // emits a restrained red glow instead of a neon-orange disc.
      this.m.disc.emissive.setHex(0xb9210a);
      this.m.disc.emissiveIntensity = gpDiscGlow(v.discTemp);
      this.m.gpRearRotorGlow.value = gpSteelDiscGlow(v.rearDiscTemp);
    } else {
      this.m.disc.emissive.setHex(0xff4a10);
      this.m.disc.emissiveIntensity = T.MathUtils.clamp((v.discTemp - 450) / 350, 0, 1) * 1.6;
    }
    this.m.lamp.emissiveIntensity = this.rider.gp
      ? 0.04 + 3.2 * T.MathUtils.smoothstep(v.rainVisibility ?? 0, 0, 1)
      : v.brake > 0.05 || v.rearBrake > 0.05
        ? 3
        : 0.2;
    for (const ring of this.rings)
      (ring.material as T.MeshStandardMaterial).color.setHex(v.compoundColour);
    if (v.riding) {
      // Grips in the sprung frame after steering.
      this.steerMount.updateMatrix();
      this.steer.updateMatrix();
      this.matrix.multiplyMatrices(this.steerMount.matrix, this.steer.matrix);
      for (let i = 0; i < 2; i++) {
        this.rider.grips[i].copy(this.gripLocal[i]).applyMatrix4(this.matrix);
        this.rider.gripAxes[i].copy(this.gripAxisLocal[i]).transformDirection(this.matrix);
      }
      if (this.gpFrontBrakeLever) {
        this.gpFrontBrakeLever.updateMatrix();
        this.gpLeverMatrix.multiplyMatrices(this.matrix,this.gpFrontBrakeLever.matrix);
        gpFrontBrakeFingerTarget(0, this.gpBrakeTargets[0]).applyMatrix4(this.gpLeverMatrix);
        gpFrontBrakeFingerTarget(1, this.gpBrakeTargets[1]).applyMatrix4(this.gpLeverMatrix);
      }
      if (this.gpClutchLever) {
        this.gpClutchLever.updateMatrix();
        this.gpLeverMatrix.multiplyMatrices(this.matrix,this.gpClutchLever.matrix);
        for(let i = 0; i < 2; i++) {
          const tip=gpFrontBrakeFingerTarget(i as 0|1,this.gpClutchTargets[i]);
          tip.x=-tip.x;
          tip.applyMatrix4(this.gpLeverMatrix);
        }
      }
      this.rider.ride({
        lean: v.chassisLean,
        offset: v.riderOffset,
        tuck: v.tuck,
        braking: v.brake,
        steer: v.steer,
        speed: v.speed,
        suspensionPitch: road
          ? -Math.atan2(road.localGround.normal.z, road.localGround.normal.y)
          : this.sprung.rotation.x,
        roadAirborne:
          road && v.roadContact
            ? v.roadContact.loads[0] + v.roadContact.loads[1] <= 1e-6
            : undefined,
        roadSupportG: v.roadSupportG,
        rearBraking: v.rearBrake,
        clutch: v.clutch,
        throttle: v.throttle,
        gLong: v.gLong,
        lateralG: v.lateralG,
        leanRate: v.leanRate,
        gpBody: v.gpBody,
        time: v.time,
        sight: v.sight,
      });
      this.poseSparks(v);
    } else if (this.sliderSparks) this.sliderSparks.points.visible = false;
  }
  /** Knee-slider sparks: from the rider's road-contact clamp and the chassis lean; the
   * sliders' positions are read in the rider's frame, which is the sprung frame. */
  private poseSparks(v: BikePoseValues) {
    const sparks = this.sliderSparks;
    if (!sparks) return;
    const lean = Math.abs(v.chassisLean);
    if (lean < SLIDER_SPARKS.leanFrom || !(this.rider.kneeLoad[0] || this.rider.kneeLoad[1])) {
      sparks.points.visible = false;
      return;
    }
    this.sprung.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      this.rider.kneeSliderWorld(i, this.sparkOrigins[i]);
      this.rider.root.worldToLocal(this.sparkOrigins[i]);
    }
    sparks.update(
      v.time ?? 0, v.chassisLean, this.sparkOrigins, this.rider.kneeLoad,
      v.speed, this.rider.ground.plane?.normal, v.liquidRain,
    );
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.sliderSparks?.dispose();
    this.cockpit?.dispose();
    this.roadClocks?.dispose();
    this.rider.root.removeFromParent();
    this.rider.dispose();
    this.root.traverse((o) => {
      // Instance matrices are owned by the mesh, separately from its geometry.
      if (o instanceof T.InstancedMesh) o.dispose();
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
  }
}
export interface BikePoseValues extends GpTyreAppearance {
  sight?: GpRiderSight;
  intervention?: number;
  pitLane?: boolean;
  /** Explicit measured road pose; absent for legacy, stands and dirt bikes. */
  roadContact?: RoadBikeContactPose;
  /** Snapshot values for the near cockpit; metres/second and protocol gear index. */
  speed?: number;
  /** Presented simulation time (s): the knee-slider sparks are a function of it. */
  time?: number;
  /** GP rear visibility lamp demand from recorded rain or standing water. */
  rainVisibility?: number;
  /** Falling liquid precipitation in mm/h, independent of surface standing water. */
  liquidRain?: number;
  /** Recorded GP fairing condition; shared by the paint and wing at every LOD. */
  frontFairingHealth?: number;
  rpm?: number;
  gear?: number;
  fork: number;
  shock: number;
  steer: number;
  frontRotation: number;
  rearRotation: number;
  chassisLean: number;
  riderOffset: number;
  tuck: number;
  brake: number;
  rearBrake: number;
  /** Travel of the MX selector in radians and the left boot's two clearance phases. */
  shiftAngle?: number;
  shiftCover?: number;
  shiftClear?: number;
  /** Signed drive/coast loading of the GP chain's two free spans. */
  chainLoad?: number;
  clutch?: number;
  discTemp: number;
  /** Independently recorded rear rotor temperature for GP and MX steel brakes (°C). */
  rearDiscTemp?: number;
  compoundColour: number;
  riding: boolean;
  /** Off-road (WP41, snapshot O block): standing 0..1, foot dab -1..1, body
   * fore/aft, mud coat 0..1 and the soil wetness it came from. */
  standing?: number;
  dab?: number;
  body?: number;
  /** Recorded severity remaining after the last hard landing. */
  mxBottoming?: number;
  /** Age of the current flight, with grounded samples at zero. */
  mxFlightTime?: number;
  mxJerseyAir?: MxJerseyAir;
  /** Interpolated tyre support in multiples of the MX bike's own weight. */
  dirtSupportG?: number;
  /** Individual MX contact loads (N), including one-wheel landings. */
  mxFrontLoad?: number;
  mxRearLoad?: number;
  /** Contact forces across the tyres, in the chassis lateral direction (N). */
  mxFrontLateral?: number;
  mxRearLateral?: number;
  /** Independent front and rear mudguard bending on recorded motocross runs. */
  mxFrontFlex?: number;
  mxRearFlex?: number;
  /** Signed pull on the MX drive and return chain runs. */
  mxChainPull?: number;
  /** World horizontal motion of a motocross entrant, including tyre sideslip. */
  velocityX?: number;
  velocityZ?: number;
  /** Prepared dirt start posture. The race clock releases the rider from it. */
  startBrace?: number;
  mud?: number;
  mudWet?: number;
  /** GP rider inputs: throttle 0..1, longitudinal g, chassis roll rate
   * (rad/s) and the spring-damped body state (gp-rider-dynamics.ts). */
  throttle?: number;
  gLong?: number;
  lateralG?: number;
  roadSupportG?: number;
  leanRate?: number;
  gpBody?: GpRiderBodyState;
  /** Pit service (bike frame, m): rear wheel out of the swingarm (backwards)
   * and front wheel out of the fork (down), from the shared service pose. */
  rearWheelOut?: number;
  frontWheelDrop?: number;
}
const BIKE_DETAILS = ['high', 'mid', 'far'] as const;
type PresentedBike = BikeModel | DirtBikeModel;

interface Entry {
  definition: VehicleDefinition;
  materials: BikeMaterials;
  levels: (PresentedBike | undefined)[];
  dirtMud?: MudUniforms;
  arenaLight?: MxArenaBikeLight;
  level: number;
  /** Local reflection recipients shared by all of this prototype’s detail levels. */
  probePaint?: T.MeshStandardMaterial[];
  /** Paddock stands and carried wheels, shown only during a pit service. */
  rig?: BikeServiceRig;
  /** GP prototypes: the rider's spring-damped mass (gp-rider-dynamics). */
  riderBody?: GpRiderBody;
  /** GP prototypes: key of the shared bike-space occlusion volume. */
  occlusion?: string;
  /** Original opaque surfaces and their rest transforms until High first needs them. */
  pendingOcclusion?: GpOcclusionSource[];
  /** GP material switches belong to the entrant and survive model LOD changes. */
  highGpFinish?: boolean;
}
const COMPOUND_COLOURS = Object.values(COMPOUNDS).map((c) => c.color);
/** Chase-camera roll as a fraction of the followed bike's lean. */
export const BIKE_CHASE_ROLL = 0.35;
/** First-person lens inside the screen bubble, behind the instrument well. */
export const BIKE_ONBOARD = Object.freeze({
  eye: [0, 0.435, 0.34] as const,
  pitch: -0.14,
  tail: [0, 0.78, -0.95] as const,
  tailPitch: -0.12,
  fovExtra: 0,
});
/** GP onboard socket (REF 017/074/088): inside the followed rider's hidden
 * helmet at the eye level of a full tuck (the helmet spans z 0.03-0.33 and
 * y 0.39-0.68 there), just below the screen crown and 0.15 m behind the top
 * clamp, with the original road pitch. The horizon sits at 38 % of the
 * frame with the screen's rim arcing above it; the inner upper fairing and
 * the race TFT fill the lower third and the fork caps sit on the bottom
 * edge (leaving it under braking pitch), as in REF 017.
 * The mount is checked against both prototypes' instruments through
 * steering, lean and fork travel. */
export const GP_ONBOARD = Object.freeze({
  eye: [0, 0.48, 0.24] as const,
  pitch: BIKE_ONBOARD.pitch,
  fovExtra: 2,
});
/** Helmet-height motocross eye above the raised bars and number board. The
 * GP windscreen socket sits directly behind the MX plate, obscuring the road. */
export const MOTOCROSS_ONBOARD = Object.freeze({
  eye: [0, 1.05, -0.4] as const,
  pitch: -0.4,
  fovExtra: 10,
});
/** GP and off-road controls have their own framing; other road/tail lenses stay unchanged. */
// Eye sockets follow the helmet heights and handlebar reach of the seated
// support-class models. A single low race bubble places the street lens
// between the roadster gauges, behind its mirrors.
const ROADSTER_ONBOARD = { eye: [0, 0.735, 0.04] as const, pitch: -0.25, fovExtra: 13 };
const SPORT_ONBOARD = { eye: [0, 0.59, 0.115] as const, pitch: -0.165, fovExtra: 9 };
const CLASSIC_ONBOARD = { eye: [0, 0.62, 0.14] as const, pitch: -0.18, fovExtra: 5 };
export function bikeCockpitProfile(definition?: VehicleDefinition) {
  if (definition?.bike?.offroad) return MOTOCROSS_ONBOARD;
  switch (definition?.classId) {
    case 'gp-bike':
      return GP_ONBOARD;
    case 'road-bike':
      return ROADSTER_ONBOARD;
    case 'supersport':
    case 'superbike':
      return SPORT_ONBOARD;
    case 'classic-bike':
      return CLASSIC_ONBOARD;
    default:
      return BIKE_ONBOARD;
  }
}
export function bikeOnboardFov(
  speed: number,
  definition?: VehicleDefinition,
  tail = false,
  aspect = 1.6,
) {
  const base = tcamFov(speed);
  if (tail) return base;
  const vertical = base + bikeCockpitProfile(definition).fovExtra;
  if (
    (definition?.classId !== 'road-bike' && definition?.classId !== 'supersport') ||
    !(aspect > 0 && aspect < 1.6)
  )
    return vertical;
  // Hold the mirror centres in peripheral vision on narrower displays.
  const half = T.MathUtils.degToRad(vertical) / 2;
  return Math.min(
    85,
    T.MathUtils.radToDeg(2 * Math.atan((1.6 * Math.tan(half)) / Math.max(1, aspect))),
  );
}
/** Per-entrant bike presentation over the snapshot pose (WP34). Formula and
 * touring representations are hidden for bike entrants; LODs follow lens-
 * corrected distance like the cars. */
export class BikeShells {
  motocrossGround?: MxDabSurface;
  arenaGrid?: MxArenaGrid;
  /** A motocross moto has no wheel service. Road and inspection sessions prefit their stands. */
  prefitDirtService = true;
  private readonly roadContact = new RoadBikeContactPose();
  private readonly roadPreview = new MotorcycleRoadPreview();
  private readonly mxSight?: MotocrossRiderSight;
  private readonly riderForward = new T.Vector3();
  private readonly mxRecoveryPose = new MxRecoveryPose();
  private readonly helmetUp = new T.Vector3();
  private readonly mxJerseyAir = new MxJerseyAir();
  private readonly mxHelmetCentre = new T.Vector3();
  private readonly mxHelmetForward = new T.Vector3();
  private readonly fieldGeometry = new MxGeometryPool();
  readonly root = new T.Group();
  /** Renderer hook: install weather/atmosphere/IBL on newly built bikes. */
  install: (root: T.Object3D) => void = () => undefined;
  /** Release this entrant’s registrations before its uniquely owned maps go away. */
  uninstall: (root: T.Object3D) => void = () => undefined;
  private readonly entries = new Map<number, Entry>();
  private readonly values: BikePoseValues = {
    fork: 0,
    shock: 0,
    steer: 0,
    frontRotation: 0,
    rearRotation: 0,
    chassisLean: 0,
    riderOffset: 0,
    tuck: 0,
    brake: 0,
    rearBrake: 0,
    discTemp: 0,
    compoundColour: 0xffffff,
    riding: true,
  };
  private readonly position = new T.Vector3();
  private readonly service = new BikeServicePose();
  private readonly serviceTask = new BikeWheelTask();
  private readonly lift = new T.Vector3();
  constructor(private readonly track?: Track) {
    this.root.name = 'Motorcycles (procedural)';
    const course = track && offroadCourse(track.circuit);
    if (track && course && (course.kind === 'motocross' || course.kind === 'supercross'))
      this.mxSight = new MotocrossRiderSight(track, course);
  }
  /** Is entrant `id` a motorcycle in this snapshot? */
  static isBike(frame: Float32Array, id: number) {
    return (
      vehicleAt(Math.round(frame[carBase(id) + RACE_BASE + R.VEHICLE])).dynamicsKind === 'bike'
    );
  }
  /** Chassis lean (rad, + left) of entrant `id`, interpolated. */
  static lean(a: Float32Array, b: Float32Array, alpha: number, id: number) {
    const o = carBase(id),
      t = presentationAlpha(a, b, o, alpha),
      source = snapshotSource(a, b, t),
      def = vehicleAt(Math.round(source[o + RACE_BASE + R.VEHICLE]));
    if (!def.bike) return 0;
    return chassisLean(sampleBikeField(a, b, o, B.LEAN, t), def.bike);
  }
  private build(id: number, definition: VehicleDefinition, field: boolean, quality: Quality): Entry {
    // The player's SS-600 and SBK-1000 wear their own team scheme (bike-sheet.ts
    // SHELL_SCHEME) on shell, paint and rider; every other entrant its team's.
    const scheme = bikeEntrantScheme(definition.id, id);
    const dirtMud = isDirtBike(definition) ? mudUniforms() : undefined;
    const materials = new BikeMaterials(scheme, dirtMud ? 'dirt' : 'road');
    // Only the drawn level enters the live scene. Dirt models build other
    // levels during race preparation before the worker releases the gate.
    const levels = dirtMud
      ? []
      : BIKE_DETAILS.map((detail) => {
          const model = new BikeModel(definition, scheme, detail, materials, detail === 'high');
          // Release duplicate vertex arrays before constructing the next level of this entrant.
          if (field) this.fieldGeometry.share(definition.id + '/' + detail, model.root);
          model.root.visible = false;
          return model;
        });
    const gp = definition.classId === 'gp-bike';
    // One spring-damped rider body per GP entrant, shared by its LODs.
    const riderBody = gp ? new GpRiderBody() : undefined;
    // Capture the opaque rest pose before a presentation hook can replace its
    // materials (the Time Trial ghost installs a translucent material). A cold
    // cache must bake the same volume regardless of which entrant builds first.
    const pendingOcclusion = gp && quality !== 'high' ? levels[0].occlusionSources() : undefined;
    const occlusion = gp && quality === 'high'
      ? this.occlude(definition.id, levels, materials, () => levels[0].occlusionGrid())
      : undefined;
    for (const level of levels) this.install(level.root);
    let probePaint: T.MeshStandardMaterial[] | undefined;
    if (gp) {
      probePaint = [
        gpLiveryMaterial(materials, scheme, definition.id === 'gpr2' ? 'gpr2' : 'gpr1'),
        gpWingPaint(materials, scheme),
        materials.carbon,
      ];
    } else if (!dirtMud) {
      probePaint = [materials.paint, materials.secondary, materials.accent, materials.carbon];
      if (bikeSheetFor(definition).fairing === 'full')
        probePaint.push(gpLiveryMaterial(materials, scheme, 'sport'));
    }
    return {
      definition,
      materials,
      levels,
      dirtMud,
      level: -1,
      riderBody,
      occlusion,
      pendingOcclusion,
      probePaint,
    };
  }
  private buildDirtLevel(entry: Entry, id: number, level: number, shareGeometry: boolean) {
    const detail = BIKE_DETAILS[level];
    const model = new DirtBikeModel(entry.definition, id, detail, entry.materials, entry.dirtMud!);
    entry.levels[level] = model;
    if (shareGeometry) this.fieldGeometry.share(entry.definition.id + '/' + detail, model.root);
    model.root.visible = false;
    this.install(model.root);
    // Compile parked arena levels with the same roof-light program their
    // first live frame will use. Its uniforms still belong to this entrant.
    if (this.arenaGrid) {
      entry.arenaLight ??= new MxArenaBikeLight();
      entry.arenaLight.bind(model.root);
    }
    return model;
  }
  /** Construct the other race-camera levels while the worker is paused.
   * Prepare weather, material and texture registrations here too. Detached
   * levels stay outside the scene except for one representative per shader layout. */
  async prepareDirtField(
    cancelled: () => boolean,
    yieldFrame: () => Promise<void>,
    report?: (id: number, detail: (typeof BIKE_DETAILS)[number]) => void,
    quality: Quality = 'high',
  ) {
    for (const [id, entry] of this.entries) {
      if (!entry.dirtMud) continue;
      for (let level = quality === 'low' ? 1 : 0; level < BIKE_DETAILS.length; level++) {
        if (entry.levels[level]) continue;
        report?.(id, BIKE_DETAILS[level]);
        await yieldFrame();
        if (cancelled() || this.entries.get(id) !== entry) return false;
        this.buildDirtLevel(entry, id, level, this.entries.size > 1);
      }
    }
    return !cancelled();
  }
  /** Prepare each prototype/detail shader layout once. Every entrant keeps
   * its private uniforms and material registrations. Inactive duplicates
   * stay out of scene updates, shadow passes and compiler traversal. */
  async warmFieldDetails<T>(compile: () => Promise<T>): Promise<T> {
    const active = new Set<string>(),
      parked = new Map<string, T.Object3D>();
    for (const entry of this.entries.values()) {
      for (let i = 0; i < entry.levels.length; i++) {
        const root = entry.levels[i]?.root;
        if (!root) continue;
        const key = entry.definition.id + '/' + i;
        if (root.parent === this.root && root.visible) active.add(key);
        else if (!parked.has(key)) parked.set(key, root);
      }
    }
    const mounted: T.Object3D[] = [];
    for (const [key, root] of parked) {
      if (!active.has(key) && !root.parent) {
        this.root.add(root);
        mounted.push(root);
      }
    }
    try {
      return await compile();
    } finally {
      for (const root of mounted)
        if (!root.visible && root.parent === this.root) this.root.remove(root);
    }
  }
  /** Selected motorcycle representation, or -1 when this slot has no visible motorcycle. */
  detailLevel(id: number) {
    const entry = this.entries.get(id);
    return entry?.levels[entry.level]?.root.visible ? entry.level : -1;
  }
  /** GP: bake (or share) the definition's rest-pose occupancy from the high
   * model and hook every lit, opaque bike and rider material of the entrant. */
  private occlude(
    key: string,
    levels: Entry['levels'],
    materials: BikeMaterials,
    buildGrid: () => GpOcclusionGrid,
  ) {
    const volume = acquireGpOcclusion(key, buildGrid);
    bindGpOcclusion(materials.occlusion, volume);
    const owned = new Set<T.Material>(materials.list);
    for (const level of levels) if (level) for (const m of level.rider.ownedMaterials) owned.add(m);
    for (const m of owned)
      if (m instanceof T.MeshStandardMaterial && !m.transparent && m.colorWrite)
        installGpOcclusion(m, materials.occlusion);
    return key;
  }
  private dispose(entry: Entry) {
    for (const level of entry.levels) {
      if (!level) continue;
      // The rider may have separated from the bike. Include its maps when
      // returning this complete LOD to the texture budget.
      level.root.add(level.rider.root);
      this.uninstall(level.root);
      this.root.remove(level.root);
      this.fieldGeometry.release(level.root);
      level.dispose();
    }
    if (entry.rig) {
      this.uninstall(entry.rig.root);
      this.root.remove(entry.rig.root);
      entry.rig.dispose();
    }
    entry.materials.dispose();
    if (entry.occlusion) releaseGpOcclusion(entry.occlusion);
  }
  /** Exclude the followed rider's first-person self geometry. Restore every
   * rider for tail, chase, replay and photo views. */
  setFirstPerson(follow: number) {
    for (const [id, entry] of this.entries)
      for (const model of entry.levels)
        model?.rider.setFirstPerson(id === follow, !!entry.definition.bike?.offroad);
  }
  /** The service rig of entrant `id` (diagnostics and tests), if it is a bike. */
  serviceRig(id: number) {
    return this.entries.get(id)?.rig ?? null;
  }
  /** The model of entrant `id` that is drawn now (its visible level of detail): a bike is not the
   * `FormulaCar` that holds its slot, so anything that measures what is on screen asks here. */
  drawnRoot(id: number): T.Object3D | null {
    return this.entries.get(id)?.levels.find((level) => level?.root.visible)?.root ?? null;
  }
  gpPresentation(id: number) {
    const entry = this.entries.get(id),
      model = entry?.levels[entry.level];
    return entry?.probePaint && model instanceof BikeModel && model.root.visible ? model : null;
  }
  motocrossPresentation(id: number) {
    const entry = this.entries.get(id);
    const model = entry?.levels[entry.level];
    return model instanceof DirtBikeModel && model.root.visible ? model : undefined;
  }
  gpProbePaint(id: number) {
    return this.entries.get(id)?.probePaint;
  }
  /** Shared service pose of a stopped bike from the discrete snapshot fields
   * the crew presentation reads (phase, service clock, stand lift); null when
   * the entrant is not in an active service. */
  private servicePose(frame: Float32Array, id: number, definition: VehicleDefinition) {
    const o = carBase(id),
      phase = frame[o + F.PIT_PHASE],
      clock = frame[o + F.PIT_CLOCK];
    if (!frame[o + F.IN_PIT] || !pitServiceActive(phase, clock, frame[o + F.SPEED])) return null;
    return this.service.set(
      bikeServiceGeometry(definition),
      phase,
      clock,
      frame[o + F.JACK_HEIGHT],
    );
  }
  /** Dispose every bike built so far (an owner that outlives its renderer's
   * use of them, such as a festival session). */
  disposeAll() {
    for (const entry of this.entries.values()) this.dispose(entry);
    this.entries.clear();
    this.fieldGeometry.clear();
  }
  update(
    a: Float32Array,
    b: Float32Array,
    alpha: number,
    cars: readonly { root: T.Object3D }[],
    camera: T.PerspectiveCamera,
    quality: Quality,
    follow: number,
    // During race loading each entrant gets its own repaint opportunity.
    entrant?: number,
    // The photo/reflection subject can already be posed for this exact frame.
    posedEntrant?: number,
    // Backbuffer height after the race camera and render scale are final.
    viewHeight = 0,
  ) {
    if (viewHeight > 0 && b[H.CARS] > 1) camera.updateWorldMatrix(true, false);
    const end = entrant === undefined ? cars.length : entrant + 1;
    for (let id = entrant ?? 0; id < end; id++) {
      if (id === posedEntrant) {
        // The preceding catalogue-body pass may make the host visible.
        // The motorcycle already owns this slot and its exact current pose.
        cars[id].root.visible = false;
        continue;
      }
      let entry = this.entries.get(id);
      if (id >= b[H.CARS]) {
        if (entry) {
          this.dispose(entry);
          this.entries.delete(id);
        }
        continue;
      }
      const o = carBase(id),
        t = presentationAlpha(a, b, o, alpha),
        source = snapshotSource(a, b, t),
        definition = vehicleAt(Math.round(source[o + RACE_BASE + R.VEHICLE]));
      if (definition.dynamicsKind !== 'bike' || !definition.bike) {
        if (entry) {
          this.dispose(entry);
          this.entries.delete(id);
          if (definition.classId === 'formula') cars[id].root.visible = true;
        }
        continue;
      }
      if (!entry || entry.definition !== definition) {
        if (entry) this.dispose(entry);
        entry = this.build(id, definition, b[H.CARS] > 1, quality);
        this.entries.set(id, entry);
      }
      const pending = entry.pendingOcclusion;
      if (quality === 'high' && pending) {
        entry.occlusion = this.occlude(definition.id, entry.levels, entry.materials, () =>
          voxelizeGpOcclusion(pending),
        );
        entry.pendingOcclusion = undefined;
      }
      const car = cars[id].root;
      car.visible = false;
      // Discrete service fields as the presented frame carries them.
      const service = this.servicePose(source, id, definition);
      // Real service snapshots always supply their props, including a replay
      // opened on a renderer that was previously hosting a gate-start moto.
      if (!entry.rig && (!entry.dirtMud || this.prefitDirtService || service)) {
        entry.rig = new BikeServiceRig(bikeServiceGeometry(definition));
        this.root.add(entry.rig.root);
        this.install(entry.rig.root);
      }
      entry.rig?.update(service, this.serviceTask, car.position, car.quaternion);
      this.values.rearWheelOut = service ? service.hubs[1].z - service.mounted[1].z : 0;
      this.values.frontWheelDrop = service ? service.hubs[0].y - service.mounted[0].y : 0;
      // LOD by lens-corrected distance; the followed bike is always near.
      const scale = quality === 'high' ? 1.25 : quality === 'low' ? 0.7 : 1;
      const distance =
        id === follow
          ? 0
          : detailDistance(car.position.distanceTo(camera.position), camera.fov, camera.aspect) /
            scale;
      const previous = entry.level;
      let level = distance < 30 ? 0 : distance < 100 ? 1 : 2;
      // Hysteresis band of 6 m.
      if (previous === 0 && level === 1 && distance < 36) level = 0;
      if (previous === 1 && level === 2 && distance < 106) level = 1;
      if (previous === 2 && level === 1 && distance > 94) level = 2;
      if (viewHeight > 0 && id !== follow) {
        if (definition.classId === 'gp-bike') {
          level = Math.max(level, gpOpponentDetail(camera, car.position, viewHeight, previous));
        } else if (entry.dirtMud) {
          // Enclose a standing dirt rider, both wheel patches and fender tips.
          // Keep the finer model through a short band on a receding camera cut.
          const pixels = projectedBikeDiameter(camera, car.position, viewHeight, 1.32);
          if (pixels < (previous === 2 ? 32 : 25)) level = 2;
          else if (pixels < (previous === 0 ? 99 : 118)) level = Math.max(1, level);
        }
      }
      if (entry.dirtMud && quality === 'low') level = Math.max(1, level);
      const model = entry.levels[level] ?? this.buildDirtLevel(entry, id, level, b[H.CARS] > 1);
      if (!model.root.parent) this.root.add(model.root);
      const old = entry.levels[previous];
      if (old && old !== model) {
        old.root.visible = false;
        // A separated rider can be parented to the world outside its LOD.
        old.rider.root.visible = false;
        // A fallen rider can live in world space independently of its bike.
        if (old.rider.root.parent === this.root) old.root.add(old.rider.root);
        old.root.removeFromParent();
      }
      entry.level = level;
      model.root.visible = model.rider.root.visible = true;
      model.root.position.copy(car.position);
      model.root.quaternion.copy(car.quaternion);
      if (entry.dirtMud) {
        const grid = this.arenaGrid;
        if (grid) {
          entry.arenaLight ??= new MxArenaBikeLight();
          entry.arenaLight.bind(model.root);
        }
        entry.arenaLight?.update(grid, car.position);
      }
      // On the stands the whole machine (and its seated rider) rises by the
      // recorded lift along its own up axis; the stands stay on the floor.
      if (service)
        model.root.position.add(this.lift.set(0, service.lift, 0).applyQuaternion(car.quaternion));
      model.rider.ground.dirt =
        !service && definition.bike.offroad && source[o + OFFROAD_BASE + O.AIRBORNE] < 0.5
          ? this.motocrossGround
          : undefined;
      this.values.roadContact =
        !service && !definition.bike.offroad ? this.roadContact.sample(a, b, o, t) : undefined;
      this.pose(model, a, b, t, id, entry.riderBody);
      if (entry.occlusion) {
        // Bike-space occlusion follows the presented sprung frame; High/ULTRA only.
        const occlusion = entry.materials.occlusion;
        const high = quality === 'high';
        if (entry.highGpFinish !== high) {
          entry.highGpFinish = high;
          setGpMetalAnisotropy(entry.materials, high);
          setGpPanelRelief(entry.materials, high);
        }
        // The wheel, fork and rider self-shadows cover only a few pixels
        // on a distant rival. Fade the cone tracing continuously under the
        // active lens; full-size followed machines and telephoto keep it.
        const activeBefore = occlusion.gpCapStrength.value > 0;
        const weight = high ? 1 - T.MathUtils.smoothstep(distance, 48, 100) : 0;
        setGpOcclusionStrength(occlusion, high, weight);
        if (weight === 0 && activeBefore)
          for (const capsule of occlusion.gpCapA.value) capsule.w = 0;
        if (weight > 0) {
          const { rider, sprung } = model as BikeModel;
          // The seated rider casts contact shadows; a separated rider does not.
          const seated =
            rider.root.parent === sprung
              ? rider.gpOccluders((slot, a, b, r) => setGpCapsule(occlusion, slot, a, b, r))
              : 0;
          for (let slot = seated; slot < GP_CAPSULES; slot++) occlusion.gpCapA.value[slot].w = 0;
          sprung.updateWorldMatrix(true, false);
          occlusion.gpOccFromWorld.value.copy(sprung.matrixWorld).invert();
        }
      }
    }
  }
  private pose(
    model: BikeModel | DirtBikeModel,
    a: Float32Array,
    b: Float32Array,
    t: number,
    id: number,
    riderBody?: GpRiderBody,
  ) {
    const o = carBase(id),
      bike = model.definition.bike!,
      v = this.values,
      source = snapshotSource(a, b, t),
      front = o + WHEEL_BASE,
      rear = front + 2 * WHEEL_STRIDE;
    v.speed = sampleValue(a, b, o + F.SPEED, t);
    v.frontFairingHealth = sampleValue(a, b, o + F.FRONT_HEALTH, t);
    v.time = sampleValue(a, b, H.TIME, t);
    v.liquidRain = T.MathUtils.lerp(frameLiquidRain(a), frameLiquidRain(b), t);
    v.rainVisibility = Math.max(v.liquidRain / 2, sampleValue(a, b, H.WATER, t) / 0.35);
    v.rpm = sampleValue(a, b, o + F.RPM, t);
    v.gear = source[o + F.GEAR];
    v.clutch = sampleValue(a,b,o+F.CLUTCH_PEDAL,t);
    v.pitLane = source[o + F.IN_PIT] > 0;
    v.intervention = sampleBikeField(a, b, o, B.INTERVENTION, t);
    v.fork = sampleBikeField(a, b, o, B.FORK, t);
    v.shock = sampleBikeField(a, b, o, B.SHOCK, t);
    v.steer = sampleBikeField(a, b, o, B.STEER, t);
    v.frontOmega = wheelValue(a, b, o, front, W.OMEGA, t);
    v.rearOmega = wheelValue(a, b, o, rear, W.OMEGA, t);
    v.frontRotation = wheelPhase(a, b, o, front, t);
    v.rearRotation = wheelPhase(a, b, o, rear, t);
    v.chassisLean = chassisLean(sampleBikeField(a, b, o, B.LEAN, t), bike);
    v.riderOffset = sampleBikeField(a, b, o, B.RIDER_OFFSET, t);
    v.tuck = sampleBikeField(a, b, o, B.TUCK, t);
    v.brake = sampleValue(a, b, o + F.BRAKE, t);
    v.rearBrake = sampleBikeField(a, b, o, B.REAR_BRAKE, t);
    v.chainLoad = model.detail === 'high' && model.definition.classId === 'gp-bike'
      ? T.MathUtils.lerp(gpChainLoad(a, o), gpChainLoad(b, o), t)
      : 0;
    v.discTemp = wheelValue(a, b, o, front, W.DISC_TEMP, t);
    v.rearDiscTemp = wheelValue(a, b, o, rear, W.DISC_TEMP, t);
    v.compound = Math.round(source[o + F.COMPOUND]);
    v.frontWear = wheelValue(a, b, o, front, W.WEAR, t);
    v.rearWear = wheelValue(a, b, o, rear, W.WEAR, t);
    v.frontDirt = wheelValue(a, b, o, front, W.DIRT, t);
    v.rearDirt = wheelValue(a, b, o, rear, W.DIRT, t);
    v.frontSurfaceTemp = wheelValue(a, b, o, front, W.SURFACE_TEMP, t);
    v.rearSurfaceTemp = wheelValue(a, b, o, rear, W.SURFACE_TEMP, t);
    v.frontWater = wheelValue(a, b, o, front, W.WATER, t);
    v.rearWater = wheelValue(a, b, o, rear, W.WATER, t);
    v.compoundColour = COMPOUND_COLOURS[v.compound] ?? 0xffffff;
    const state = BIKE_STATES[Math.round(sampleBikeField(a, b, o, B.STATE, t))] ?? 'riding';
    v.riding = state === 'riding';
    v.standing = sampleOffroadField(a, b, o, O.STANDING, t);
    v.dab = sampleOffroadField(a, b, o, O.DAB, t);
    if (model instanceof DirtBikeModel) {
      v.mxBottoming = sampleOffroadField(a, b, o, O.BOTTOM, t);
      const offroad = o + OFFROAD_BASE;
      v.mxFlightTime = T.MathUtils.lerp(
        a[offroad + O.AIRBORNE] > 0.5 ? a[offroad + O.AIR_TIME] : 0,
        b[offroad + O.AIRBORNE] > 0.5 ? b[offroad + O.AIR_TIME] : 0,
        t,
      );
      v.shiftAngle = sampleMxFootField(a, b, o, MX_FOOT.ANGLE, t);
      v.shiftCover = sampleMxFootField(a, b, o, MX_FOOT.COVER, t);
      v.shiftClear = sampleMxFootField(a, b, o, MX_FOOT.CLEAR, t);
      v.dirtSupportG = sampleValue(a, b, o + F.G_VERT, t);
      v.mxFrontLoad = sampleBikeField(a, b, o, B.FRONT_LOAD, t);
      v.mxRearLoad = sampleBikeField(a, b, o, B.REAR_LOAD, t);
      v.mxFrontLateral = wheelValue(a, b, o, front, W.FY, t);
      v.mxRearLateral = wheelValue(a, b, o, rear, W.FY, t);
      v.mxFrontFlex = sampleMxFender(a, b, o, true, t);
      v.mxRearFlex = sampleMxFender(a, b, o, false, t);
      v.mxChainPull = model.detail !== 'far' && v.mxFrontFlex !== undefined
        ? sampleValue(a, b, o + MX_MOTION.CHAIN_PULL, t)
        : undefined;
      v.velocityX = sampleValue(a, b, o + F.VX, t);
      v.velocityZ = sampleValue(a, b, o + F.VZ, t);
      v.mxJerseyAir = undefined;
      if (this.mxSight && model.definition.classId === 'motocross' && model.detail !== 'far') {
        this.riderForward.set(0, 0, 1).applyQuaternion(model.root.quaternion);
        v.mxJerseyAir = this.mxJerseyAir.set(
          v.velocityX, v.velocityZ,
          sampleValue(a, b, H.WIND_X, t), sampleValue(a, b, H.WIND_Z, t), this.riderForward,
        );
      }
    }
    v.body = sampleOffroadField(a, b, o, O.BODY, t);
    // Practice, a studio pose and older recordings have no assigned gate slot.
    // The race clock stays at zero through the countdown and while paused.
    v.startBrace =
      model instanceof DirtBikeModel && source[o + OFFROAD_BASE + O.SLOT] > 0
        ? 1 - T.MathUtils.smoothstep(sampleValue(a, b, H.RACE_TIME, t), 0, 0.85)
        : 0;
    v.mud = sampleOffroadField(a, b, o, O.MUD, t);
    v.mudWet = sampleOffroadField(a, b, o, O.MOISTURE, t);
    // GP rider body language: presented controls, acceleration and roll rate,
    // plus the entrant's spring-damped body state on the simulation clock.
    v.throttle = sampleValue(a, b, o + F.THROTTLE, t);
    v.gLong = sampleValue(a, b, o + F.G_LONG, t);
    v.lateralG = sampleValue(a, b, o + F.G_LAT, t);
    v.roadSupportG = v.roadContact?.valid ? sampleValue(a, b, o + F.G_VERT, t) : undefined;
    v.leanRate = sampleBikeField(a, b, o, B.LEAN_RATE, t);
    v.gpBody = riderBody?.sample(a, b, t, o, v.riding);
    v.sight = undefined;
    if (this.track && v.riding && !source[o + F.IN_PIT] &&
        (model.rider.gp || (this.mxSight && model instanceof DirtBikeModel))) {
      this.riderForward.set(0, 0, 1).applyQuaternion(model.root.quaternion);
      const heading = Math.atan2(this.riderForward.x, this.riderForward.z);
      const lateral = sampleValue(a, b, o + F.LATERAL, t);
      v.sight = model instanceof DirtBikeModel
        ? this.mxSight?.sample(a[o + F.S], b[o + F.S], t, lateral, v.speed, heading, model.root.position.y, bike.cgHeight)
        : this.roadPreview.rider(this.track, a[o + F.S], b[o + F.S], t, lateral, v.speed, heading);
    }
    const rider = model.rider;
    if (v.riding && rider.root.parent !== model.sprung) {
      model.sprung.add(rider.root);
      rider.root.position.set(0, 0, 0);
      rider.root.quaternion.identity();
    }
    model.pose(v);
    rider.root.visible = model.root.visible;
    if (v.riding) return;
    // Separated: the rider is a body of its own in the world. Its origin and
    // tumble clock change only at the recorded crash/remount boundary.
    if (rider.root.parent !== this.root) this.root.add(rider.root);
    this.position.set(
      sampleBikeField(a, b, o, B.RIDER_X, t),
      sampleBikeField(a, b, o, B.RIDER_Y, t),
      sampleBikeField(a, b, o, B.RIDER_Z, t),
    );
    const heading = sampleBikeField(a, b, o, B.RIDER_HEADING, t);
    const tumble = sampleBikeField(a, b, o, B.RIDER_TUMBLE, t);
    if (model.definition.tireFamily === 'knobby') {
      this.mxRecoveryPose.place(
        rider,
        this.position,
        heading,
        state,
        sampleBikeField(a, b, o, B.STATE_CLOCK, t),
        v.standing ?? 0,
        tumble,
        v.time,
        this.motocrossGround,
        model instanceof DirtBikeModel ? model.recoveryGrip : undefined,
        this.mxRecoveryPose.pushMotion(a, b, o, t, heading),
      );
      return;
    }
    const ground = model.root.position.y - 0.09;
    const phase = state === 'remount' ? 2 : this.position.y - ground > 0.5 ? 1 : 0;
    rider.root.position.copy(this.position);
    if (phase !== 0) rider.root.position.y -= 0.95;
    rider.root.rotation.set(0, heading, 0);
    rider.separated(phase, tumble, v.time);
  }

  /** Onboard camera for a followed bike in world space. GP prototypes and
   * motocross use their measured model clearances; other road sockets persist. */
  onboard(
    root: T.Object3D,
    eye: T.Vector3,
    direction: T.Vector3,
    tail = false,
    definition?: VehicleDefinition,
    up = this.helmetUp,
    reducedMotion = false,
    presented?: Float32Array,
    follow = 0,
    posedMx?: DirtBikeModel,
  ) {
    const mx = !!definition?.bike?.offroad,
      profile = bikeCockpitProfile(definition),
      mount = tail ? BIKE_ONBOARD.tail : profile.eye,
      pitch = tail ? BIKE_ONBOARD.tailPitch : profile.pitch;
    eye.set(mount[0], mount[1], mount[2]);
    let helmetPitch = pitch;
    const slot = carBase(follow);
    const ridden =
      mx && !tail && !reducedMotion && presented && presented[slot + BIKE_BASE + B.STATE] === 0;
    const helmet = ridden && definition?.classId === 'motocross' && posedMx && posedMx.definition === definition &&
      posedMx.rider.root.parent === posedMx.sprung ? posedMx.rider : undefined;
    let helmetYaw = 0;
    if (helmet) {
      helmet.motocrossHelmetFrame(this.mxHelmetCentre, this.mxHelmetForward);
      const centre = this.mxHelmetCentre, forward = this.mxHelmetForward;
      // The seated MX rig's helmet centre is (0, .852, .041) above the bike origin.
      // Use only part of its excursion to keep both grips in the peripheral view.
      eye.x += 0.05 * Math.tanh(centre.x * 8);
      eye.y += 0.09 * Math.tanh((centre.y - 0.852) * 7);
      eye.z += 0.08 * Math.tanh((centre.z - 0.041) * 4.5);
      const nod = Math.asin(T.MathUtils.clamp(forward.y, -1, 1)) + 0.3;
      helmetPitch += 0.065 * Math.tanh(nod * 4);
      helmetYaw = 0.16 * Math.tanh(Math.atan2(forward.x, forward.z) * 2.2);
    } else if (ridden) {
      // The full rider rises 17 cm at the pelvis and hinges over the bars.
      // The helmet keeps a smaller vertical excursion as the knees absorb it.
      const stance = T.MathUtils.clamp(presented[slot + OFFROAD_BASE + O.STANDING], 0, 1);
      const weight = T.MathUtils.clamp(presented[slot + OFFROAD_BASE + O.BODY], -1, 1);
      // Looking slightly down as the eye rises preserves the control sightline.
      helmetPitch -= 0.025 * stance;
      eye.y += 0.058 * stance;
      eye.z += 0.026 * stance + 0.036 * weight;
    }
    eye.applyQuaternion(root.quaternion).add(root.position);
    up.set(0, 1, 0).applyQuaternion(root.quaternion);
    if (mx && !tail) {
      // A helmet can counter-roll while the motorcycle banks beneath it. Resolve
      // that roll around the actual longitudinal axis so a pitched bike still
      // looks into the turn. At inversion or near vertical, world-up ceases to
      // be a useful reference; the smooth fade keeps recovery cuts continuous.
      direction.set(0, 0, 1).applyQuaternion(root.quaternion);
      const horizon =
        (1 - T.MathUtils.smoothstep(Math.abs(direction.y), 0.7, 0.97)) *
        T.MathUtils.smoothstep(up.y, -0.35, 0.16);
      const rollToLevel = Math.atan2(direction.z * up.x - direction.x * up.z, up.y);
      up.applyAxisAngle(direction, rollToLevel * horizon * (reducedMotion ? 1 : 0.44));
      const slope = Math.asin(T.MathUtils.clamp(direction.y, -1, 1));
      const slopeGain = reducedMotion ? 0.55 : helmet ? 0.15 : 0.32;
      const gaze = helmetPitch - horizon * T.MathUtils.clamp(slope * slopeGain, -0.11, 0.11);
      const yaw = helmet ? helmetYaw * horizon : ridden
        ? 0.18 *
          horizon *
          motocrossTravelYaw(
            direction.x,
            direction.z,
            presented[slot + F.VX],
            presented[slot + F.VZ],
          )
        : 0;
      direction.multiplyScalar(Math.cos(gaze)).addScaledVector(up, Math.sin(gaze));
      if (yaw !== 0) direction.applyAxisAngle(up, yaw);
    } else {
      direction.set(0, Math.sin(pitch), Math.cos(pitch)).applyQuaternion(root.quaternion);
      if (!tail && definition?.classId === 'gp-bike' && presented?.[slot + BIKE_BASE + B.STATE] === 0) {
        const seated = this.gpPresentation(follow);
        if (seated && seated.rider.root.parent === seated.sprung)
          seated.rider.gpCockpitSight(direction, up, reducedMotion);
      }
    }
  }
  /** Bikes currently drawn (diagnostics). */
  get count() {
    let n = 0;
    for (const entry of this.entries.values()) if (entry.levels.some((l) => l?.root.visible)) n++;
    return n;
  }
}
