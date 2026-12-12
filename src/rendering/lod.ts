import { fitSidepodGraphics } from './car-livery.ts';
import { mountEndplateDetails, mountFootplates, sweepFrontWing } from './formula-aero-trim.ts';
import { mountCarrierHardware } from './formula-wheel-aero.ts';
import { beamOutletClearance } from './formula-detail.ts';
import { mountLowerChassis } from './formula-keel.ts';
import { mountFormulaCameraPod } from './formula-camera-pod.ts';
import { mountTailLampHousing } from './formula-tail-lamp.ts';
import { mountAuthoredWing } from './car-assembly.ts';
import { FormulaRearFlap } from './formula-rear-flap.ts';
import type { HeroShells } from './hero-shells.ts';
import { mirrorShellGeometry, apertureGeometry } from './cockpit.ts';
import { addSafetyCell, addAirbox, buildWing, reducedTireGeometry } from './car-architecture.ts';
import { helmetShell, helmetPatch } from './helmet-shell.ts';
import { openFrontCap, addSidepodDuct } from './car-mechanical-detail.ts';
import { floorGeometry, floorFenceGeometry, wheelCoverGeometry } from './car-floor.ts';
import { sculptedLoft } from './bodywork.ts';
import { NOSE_SECTIONS, sidepodShell, ENGINE_SECTIONS } from './car-surfaces.ts';
import * as T from 'three';
import { cockpitShell, mesh, mergeStatic, rod } from './geometry.ts';
import { WHEEL_POSITIONS } from '../simulation/vehicle.ts';

export function carLod(
  distance: number,
  previous: number,
  quality: 'low' | 'medium' | 'high',
  player: boolean,
) {
  if (player) return 0;
  const scale = quality === 'high' ? 1.25 : quality === 'low' ? 0.7 : 1;
  const near = 55 * scale,
    far = 130 * scale,
    hysteresis = 8 * scale;
  if (previous === 0 && distance < near + hysteresis) return 0;
  if (previous === 2 && distance > far - hysteresis) return 2;
  if (distance < near - hysteresis) return 0;
  return distance > far + hysteresis ? 2 : 1;
}

/** Separate, lower-complexity meshes preserve the actual Formula silhouette.
 * Wheels remain individually articulated at every LOD, not baked into the body. */
export class ReducedCar {
  readonly root = new T.Group();
  readonly wheels: T.Group[] = [];
  readonly spins: T.Group[] = [];
  readonly tires: T.Mesh[] = [];
  readonly brakes: T.Mesh[] = [];
  readonly front = new T.Group();
  readonly rear = new T.Group();
  readonly rearFlap = new FormulaRearFlap();
  /** Batched bodywork (rigid). */
  readonly body = new T.Group();
  constructor(
    level: 1 | 2,
    paint: T.Material,
    carbon: T.Material,
    rubber: T.Material,
    flanks: readonly [T.Material, T.Material] = [paint, paint],
    hero?: HeroShells,
  ) {
    const sides = level === 1 ? 12 : 8;
    const body = this.body;
    this.root.add(body, this.front, this.rear);
    mesh(body, hero?.copy('floor') ?? floorGeometry(level === 1 ? 'mid' : 'far'), carbon);
    if (hero) mesh(body, hero.copy('floor_edges'), carbon);
    for (const side of hero ? [] : [-1, 1]) {
      mesh(body, floorFenceGeometry(side * 0.97, 0, 5, 0.042), carbon);
      for (const across of [0.25, 0.5, 0.76])
        mesh(body, floorFenceGeometry(side * across, 0, 2, 0.082), carbon);
    }
    // Share the hero envelopes. Lower tessellation must not restore the old
    // swollen sidepod or broad nose when an opponent crosses its LOD threshold.
    const detail = level === 1 ? 'mid' : 'far';
    mesh(body, hero?.copy('nose') ?? sculptedLoft(NOSE_SECTIONS, 0, 0.32, [], detail), paint);
    mesh(
      body,
      hero?.copy('engine') ?? openFrontCap(sculptedLoft(ENGINE_SECTIONS, 0, 0.18, [], detail)),
      paint,
    );
    if (hero) {
      mesh(body, hero.copy('airbox_paint'), paint);
      mesh(body, hero.copy('airbox_carbon'), carbon);
      mesh(body, hero.copy('airbox_dark'), rubber);
      mesh(body, beamOutletClearance(hero.copy('beam')), carbon);
      mesh(body, hero.copy('tail_carbon'), carbon);
      mesh(body, hero.copy('tail_alloy'), carbon);
      mesh(body, hero.copy('tail_dark'), rubber);
    } else addAirbox(body, paint, carbon, rubber, detail);
    mesh(body, hero?.copy('monocoque') ?? cockpitShell(detail), paint);
    for (const side of [-1, 1]) {
      // The same signed-UV materials are shared with LOD0. Repainting and texture
      // quality changes therefore reach every distance level without new maps,
      // cloned materials or a stale, unmarked opponent at the handoff.
      const pod = mesh(
        body,
        fitSidepodGraphics(
          hero?.copy('sidepod') ?? openFrontCap(sidepodShell(detail, false)),
          side,
        ),
        flanks[side < 0 ? 0 : 1],
        side * 0.53,
      );
      pod.rotation.z = side * -0.08;
      addSidepodDuct(body, side, { carbon, dark: rubber, metal: carbon, paint }, detail);
    }
    if (hero) {
      // Minor hardware shares carbon at this screen size.
      const materials = { paint, carbon, metal: carbon, dark: rubber };
      mountAuthoredWing(this.front, hero, 'front', materials);
      mountFootplates(this.front, carbon, paint, detail);
      mountAuthoredWing(this.rear, hero, 'rear', materials, this.rearFlap.skin);
      mesh(body, hero.copy('safety'), paint); // D18: painted halo
    } else {
      buildWing(this.front, 'front', detail, paint, carbon);
      buildWing(this.rear, 'rear', detail, paint, carbon, this.rearFlap.skin);
      addSafetyCell(body, carbon, detail);
    }
    for (const side of [-1, 1]) {
      mesh(
        body,
        hero?.copy('mirror_shell') ?? mirrorShellGeometry(),
        paint,
        side * 0.64,
        0.3,
        0.43,
      );
      const glass = mesh(
        body,
        apertureGeometry(0.192, 0.072, 0.018),
        rubber,
        side * 0.64,
        0.3,
        0.388,
      );
      glass.rotation.y = Math.PI;
      rod(
        body,
        carbon,
        new T.Vector3(side * 0.29, 0.13, 0.36),
        new T.Vector3(side * 0.59, 0.29, 0.46),
        0.012,
      );
    }
    mesh(body, helmetShell(), paint, 0, 0.29, -0.38);
    mesh(
      body,
      helmetPatch(-0.033, 0.043, 0.095, Math.PI - 0.095, 0.003, 4, 16),
      rubber,
      0,
      0.29,
      -0.38,
    );
    for (let i = 0; i < 4; i++) {
      const p = WHEEL_POSITIONS[i],
        wheel = new T.Group(),
        spin = new T.Group();
      wheel.position.set(p[0], -0.2, p[2]);
      wheel.add(spin);
      // A closed low-detail annular rotor is owned by the upright, not the
      // removable wheel. It remains visible through the real service sequence.
      const brakeShape = new T.Shape();
      brakeShape.absarc(0, 0, 0.209, 0, Math.PI * 2, false);
      const bore = new T.Path();
      bore.absarc(0, 0, 0.084, 0, Math.PI * 2, true);
      brakeShape.holes.push(bore);
      const brakeGeometry = new T.ExtrudeGeometry(brakeShape, {
        depth: 0.014,
        bevelEnabled: false,
        curveSegments: sides / 2,
        steps: 1,
      });
      brakeGeometry.translate(0, 0, -0.007);
      brakeGeometry.rotateY(Math.PI / 2);
      const brake = mesh(wheel, hero?.copy('brake_rotor') ?? brakeGeometry, carbon);
      if (hero) brakeGeometry.dispose();
      brake.name = 'Upright-owned reduced brake';
      this.brakes.push(brake);
      this.root.add(wheel);
      this.wheels.push(wheel);
      this.spins.push(spin);
      const tire = mesh(
        spin,
        hero?.copy(i < 2 ? 'tire_front' : 'tire_rear').rotateZ(-Math.PI / 2) ??
          reducedTireGeometry(i < 2 ? 0.31 : 0.38, detail),
        rubber,
      );
      tire.rotation.z = Math.PI / 2;
      this.tires.push(tire);
      for (const sign of hero ? [] : [-1, 1]) {
        const rim = mesh(
          spin,
          new T.CylinderGeometry(0.21, 0.21, 0.012, sides),
          carbon,
          sign * (i < 2 ? 0.162 : 0.197),
          0,
          0,
        );
        rim.rotation.z = Math.PI / 2;
      }
      if (hero) {
        const end = i < 2 ? 'front' : 'rear',
          side = p[0] < 0 ? -1 : 1;
        // D18: the whole reduced wheel in team paint (one material, as the
        // carbon was), so the livery reads on the covers at range.
        for (const suffix of ['rim', 'cover', 'hub'] as const)
          mesh(spin, hero.copy(`${end}_${suffix}`, side), paint);
        const carrier = new T.Group();
        wheel.add(carrier);
        for (const suffix of ['duct', 'upright', 'caliper'] as const)
          mesh(carrier, hero.copy(`${end}_${suffix}`, side), carbon);
        mountCarrierHardware(carrier, i < 2, side, detail, carbon, carbon);
        mergeStatic(carrier);
      } else {
        const cover = mesh(
          spin,
          wheelCoverGeometry(detail),
          carbon,
          Math.sign(p[0]) * ((i < 2 ? 0.155 : 0.19) + 0.014),
          0,
          0,
        );
        cover.rotation.y = (Math.sign(p[0]) * Math.PI) / 2;
      }
      spin.remove(tire);
      mergeStatic(spin);
      spin.add(tire);
    }
    mountEndplateDetails(this.rear, paint, carbon, detail);
    mountLowerChassis(body, carbon, rubber, carbon, detail);
    mountFormulaCameraPod(body, paint, carbon, rubber, detail);
    mountTailLampHousing(body, carbon);
    mergeStatic(body);
    mergeStatic(this.front);
    if (hero) sweepFrontWing(this.front);
    this.rearFlap.buildDrive(this.rear, carbon, carbon, detail);
    mergeStatic(this.rear);
    this.rearFlap.mount(this.rear);
  }
}
