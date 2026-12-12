import * as T from 'three';
import { expect, it } from 'vitest';
import { VehicleBodies, type buildVehicleBody } from '../src/rendering/vehicle-bodies/index.ts';
import { bodySheetFor } from '../src/rendering/vehicle-bodies/body-sheet.ts';
import { VEHICLES, vehicleIndex } from '../src/simulation/vehicles.ts';
import { PitCrewView } from '../src/rendering/pit-crew.ts';
import { feederService } from '../src/rendering/feeder-service.ts';
import { A32JackPose } from '../src/rendering/a32-jack-pose.ts';
import { disposePhase27Scene } from '../e2e/fixtures/phase27c-resources.ts';
import {
  CAR_STRIDE,
  F,
  H,
  HEADER,
  R,
  RACE_BASE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
} from '../src/simulation/protocol.ts';

it.each(['jf2', 'fx26', 'fr3', 'fe4'])(
  'keeps the %s castings seated through bump, rebound, lock and a mirror handoff',
  (id) => {
    const def = VEHICLES[id],
      sheet = bodySheetFor(def)!;
    if (sheet.kind !== 'open-wheel') throw new Error('Expected an open-wheel machine');
    const bodies = new VehicleBodies();
    const frame = new Float32Array(HEADER + CAR_STRIDE),
      o = HEADER;
    frame[H.CARS] = 1;
    frame[o + F.FRONT_HEALTH] = frame[o + F.REAR_HEALTH] = 1;
    frame[o + RACE_BASE + R.VEHICLE] = vehicleIndex(id);
    const hosts = [{ root: new T.Group(), lodLevel: 0 }];
    try {
      let error = 0,
        gap = Infinity,
        clearance = Infinity;
      for (const load of [0, -1, 1, 0.5]) {
        frame[o + RACE_BASE + R.DRS_FLAP] = Math.abs(load);
        for (let i = 0; i < 4; i++) {
          const p = o + WHEEL_BASE + i * WHEEL_STRIDE;
          const deflection = load * (i % 2 ? 1 : -1);
          frame[p + W.LENGTH] = 0.223 + deflection * 0.074;
          frame[p + W.STEER] = i < 2 ? def.spec.maxSteer * load : 0;
          frame[p + W.CAMBER] = (i % 2 ? -0.035 : 0.035) + 0.021 * load;
          frame[p + W.ROTATION] = load * 4.7;
          frame[p + W.LOAD] = 2710 - 1760 * deflection;
          frame[p + W.PRESSURE] = 155;
        }
        bodies.update(frame, frame, 1, hosts);
        if (load === 0) {
          bodies.showFeedDetail(() => 1);
          bodies.restoreFeedDetail();
          bodies.update(frame, frame, 1, hosts);
        }
        const body = (
          bodies as unknown as { bodies: Map<number, ReturnType<typeof buildVehicleBody>> }
        ).bodies.get(0)!;
        for (const level of [0, 1]) {
          const links = body.links[level];
          expect(links.length).toBe(16);
          for (const [j, { link, mesh }] of links.entries()) {
            const i = link.wheel,
              wheel = body.wheels[level][i];
            const casting = wheel.pivot.getObjectByName('Steered upright')!;
            expect(casting.parent).toBe(wheel.pivot);
            const hub = casting.localToWorld(link.offset.clone());
            const pickup = body.lods[level].group.localToWorld(link.inboard.clone());
            error = Math.max(
              error,
              mesh.localToWorld(new T.Vector3(0, 0.5, 0)).distanceTo(hub),
              mesh.localToWorld(new T.Vector3(0, -0.5, 0)).distanceTo(pickup),
            );
            // Intersect the arm with the inner lip in the steered frame.
            const local = wheel.pivot.worldToLocal(pickup);
            const lip = (i % 2 ? -1 : 1) * 0.5 * sheet.wheels.width[i < 2 ? 0 : 1];
            const t = (lip - link.offset.x) / (local.x - link.offset.x);
            const cross = link.offset.clone().lerp(local, t);
            clearance = Math.min(
              clearance,
              sheet.wheels.rimRadius - Math.hypot(cross.y, cross.z) - 0.011,
            );
            if (j % 2 === 0) {
              const lower = links[j + 1].link;
              gap = Math.min(gap, link.inboard.y - lower.inboard.y, link.offset.y - lower.offset.y);
            }
          }
        }
        if (def.drs)
          for (const level of body.lods) {
            level.rear[0].updateWorldMatrix(true, true);
            const flap = level.flap!;
            // The moving shadow range is a contiguous list of triangles.
            expect(flap.geometry.index).toBeNull();
            const axis = flap.getWorldPosition(new T.Vector3());
            const ray = new T.Raycaster(
              axis.add(new T.Vector3(0.74, 0, 0)),
              new T.Vector3(-1, 0, 0),
              0,
              0.32,
            );
            expect(ray.intersectObject(level.rear[0]).length).toBeGreaterThan(0);
          }
      }
      expect(error).toBeLessThan(1e-5);
      expect(gap).toBeGreaterThan(0.08);
      expect(clearance).toBeGreaterThan(0.025);
    } finally {
      bodies.clear();
    }
  },
);

it.each(['jf2', 'fx26', 'fr3', 'fe4'])(
  'hands off all four %s service wheels without moving their hubs, discs or supports',
  (id) => {
    const index = vehicleIndex(id),
      layout = feederService(index)!;
    const bodies = new VehicleBodies(),
      crew = new PitCrewView(),
      jack = new A32JackPose();
    const f = new Float32Array(HEADER + CAR_STRIDE),
      o = HEADER;
    f[H.CARS] = f[o + F.QW] = f[o + F.FRONT_HEALTH] = f[o + F.REAR_HEALTH] = 1;
    f[o + RACE_BASE + R.VEHICLE] = index;
    f[o + F.JACK_HEIGHT] = 0.19;
    const hosts = [{ root: new T.Group(), lodLevel: 0 }];
    const eye = new T.Vector3();
    try {
      for (let i = 0; i < 4; i++) {
        const w = o + WHEEL_BASE + i * WHEEL_STRIDE;
        f[w + W.LENGTH] =
          layout.wheels[i].hub[1] - layout.ground - VEHICLES[id].spec.wheelRadius + 0.082;
        f[w + W.STEER] = i < 2 ? 0.085 : 0.002;
        f[w + W.CAMBER] = i % 2 ? 0.035 : -0.035;
        f[w + W.PRESSURE] = 155;
        f[w + W.ROTATION] = i * 0.7 - 0.35;
      }
      bodies.update(f, f, 1, hosts);
      bodies.showFeedDetail(() => 1);
      bodies.restoreFeedDetail();
      const body = (
        bodies as unknown as { bodies: Map<number, ReturnType<typeof buildVehicleBody>> }
      ).bodies.get(0)!;
      const group = body.lods[0].group;
      group.updateWorldMatrix(true, true);
      for (const end of ['front', 'rear'] as const) {
        const target = layout.pads[end];
        for (const height of [0, 0.19]) {
          jack.set(end, target, layout.ground - height);
          expect(jack.contact.distanceTo(new T.Vector3(...target))).toBeLessThan(1e-7);
        }
        for (const side of [-1, 1]) {
          const ray = new T.Raycaster(
            new T.Vector3(0.036 * side, layout.ground, target[2]),
            new T.Vector3(0, 1, 0),
            0,
            0.16,
          );
          expect(ray.intersectObject(group)[0]?.point.y).toBeCloseTo(target[1], 4);
        }
      }
      const old: T.Vector3[] = [],
        incoming: T.Vector3[] = [];
      let closest = Infinity,
        error = 0;
      const cylinder = new T.CylinderGeometry(1, 1, 1, 12);
      const count = cylinder.index!.count;
      cylinder.dispose();
      for (const [phase, t] of [
        [3, 1.4],
        [3, 1.96],
        [3, 2.2],
        [4, 2.2],
        [4, 2.33],
        [4, 2.58],
        [4, 2.83],
        [4, 3.05],
        [4, 3.25],
        [4, 2.2],
        [3, 1.33],
      ]) {
        f[o + F.PIT_PHASE] = phase;
        f[o + F.PIT_CLOCK] = t;
        bodies.update(f, f, 1, hosts);
        crew.update(f, eye);
        const summary = crew.summary();
        expect(summary.maxGripError).toBeLessThan(1e-5);
        expect(
          summary.unreachableArms + summary.unreachableFeet,
          id + ' @ ' + phase + '/' + t,
        ).toBe(0);
        const batch = crew.spareWheels.batches[0],
          m = new T.Matrix4();
        expect(batch.count).toBe(4);
        const proxy = body.proxy.geometry.getAttribute('position');
        for (let i = 0; i < 4; i++) {
          batch.getMatrixAt(i, m);
          const carried = new T.Vector3().setFromMatrixPosition(m);
          const scale = new T.Vector3().setFromMatrixScale(m);
          expect(scale.distanceTo(layout.wheels[i].scale)).toBeLessThan(1e-6);
          const moving = body.wheels[0][i].tyre.getWorldPosition(new T.Vector3());
          const bounds = new T.Box3(),
            point = new T.Vector3();
          const k = proxy.count - (4 - i) * count;
          for (let p = k; p < k + count; p++)
            bounds.expandByPoint(point.fromBufferAttribute(proxy, p));
          error = Math.max(error, bounds.getCenter(point).distanceTo(moving));
          for (const level of [0, 1]) {
            const wheel = body.wheels[level][i];
            const hub = wheel.pivot.getWorldPosition(new T.Vector3());
            error = Math.max(
              error,
              wheel.spin.getObjectByName('Rim')!.getWorldPosition(point).distanceTo(moving),
              wheel.spin.getObjectByName('Brake disc')!.getWorldPosition(point).distanceTo(hub),
              wheel.pivot
                .getObjectByName('Steered upright')!
                .getWorldPosition(point)
                .distanceTo(hub),
            );
          }
          closest = Math.min(closest, carried.distanceTo(moving));
          if (t === 2.2 && phase === 3) {
            old.push(moving);
            incoming.push(carried);
          }
          if (t === 2.2 && phase === 4)
            error = Math.max(error, old[i].distanceTo(carried), incoming[i].distanceTo(moving));
        }
      }
      expect(error).toBeLessThan(1e-5);
      expect(closest).toBeGreaterThan(0.72);
    } finally {
      bodies.clear();
      crew.dispose();
      disposePhase27Scene(crew.root);
    }
  },
);
