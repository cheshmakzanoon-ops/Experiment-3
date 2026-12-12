import * as T from 'three';
import { expect, it } from 'vitest';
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
  carBase,
} from '../src/simulation/protocol.ts';
import { vehicleIndex } from '../src/simulation/vehicles.ts';
import { VehicleBodies } from '../src/rendering/vehicle-bodies/index.ts';
import { WheelFinish } from '../src/rendering/vehicle-bodies/wheel-finish.ts';

const o = carBase(0),
  first = o + WHEEL_BASE;
function sample(id: string) {
  const f = new Float32Array(HEADER + CAR_STRIDE);
  f[H.CARS] = 1;
  f[o + F.QW] = 1;
  f[o + RACE_BASE + R.VEHICLE] = vehicleIndex(id);
  f[o + F.FRONT_HEALTH] = f[o + F.REAR_HEALTH] = 1;
  f[o + F.G_VERT] = 1;
  return f;
}

it('keeps heat, pickup, wear and contact film local to the sampled tyre and resets at service', () => {
  const used = sample('gt10m'),
    replaced = used.slice(),
    corner = new WheelFinish();
  used[first + W.LOAD] = 2800;
  used[first + W.SURFACE_TEMP] = 95;
  used[first + W.DIRT] = 0.25;
  used[first + W.WATER] = 0.5;
  used[first + W.WEAR] = 0.75;
  used[first + W.GRAINING] = 0.125;
  used[first + W.BLISTERING] = 0.5;
  used[first + W.FLAT] = 0.25;
  used[first + WHEEL_STRIDE + W.WATER] = 1;
  replaced[o + F.PIT_STOPS] = 1;
  corner.sample(used, used, o, first, 1, 0, 25);
  expect(corner.surface.value.toArray()).toEqual([0.5, 1, 0.25, 0.75]);
  expect(corner.damage.value.toArray()).toEqual([0.125, 0.5, 0.25]);
  corner.sample(used, replaced, o, first, 0.8, 0, 25);
  expect(corner.damage.value.toArray()).toEqual([0.125, 0.5, 0.25]);
  corner.sample(used, replaced, o, first, 1, 0, 25);
  expect(corner.damage.value.length()).toBe(0);
  expect(corner.surface.value.length()).toBe(0);
  corner.sample(used, used, o, first + WHEEL_STRIDE, 1, 0, 25);
  expect(corner.surface.value.length()).toBe(0);
});

it('reproduces driver loading and alternating finger release after a seek', () => {
  const bodies = new VehicleBodies(),
    host = [{ root: new T.Group(), lodLevel: 0 }];
  const f = sample('eh3');
  const render = () =>
    bodies.update(f, f, 1, host, false, { follow: 0, cockpit: false, camera: new T.Vector3() });
  try {
    render();
    const c = bodies.cabinOf(0)!,
      rest = c.head.position.y;
    const grips = c.arms!.group.children.filter(
      (mesh): mesh is T.Mesh => mesh instanceof T.Mesh && mesh.name === 'Glove',
    );
    expect(grips).toHaveLength(2);
    f[o + F.SPEED] = 32;
    f[o + F.G_LAT] = 1.1;
    f[o + F.G_LONG] = -0.9;
    f[o + F.G_VERT] = 2;
    f[o + F.WY] = 0.3;
    f[o + F.STEER] = 1.02 / c.layout.wheel.ratio;
    render();
    const pose = c.head.quaternion.clone(),
      hands = grips.map((g) => g.position.clone());
    const release = () => grips.map((g) => g.morphTargetInfluences![0]);
    const firstGrip = release();
    expect(Math.max(...firstGrip)).toBeCloseTo(1, 5);
    expect(Math.min(...firstGrip)).toBe(0);
    expect(c.head.position.y).toBeLessThan(rest);
    expect(c.head.rotation.z).not.toBe(0);
    expect(c.head.rotation.x).not.toBe(0);
    expect(c.head.rotation.y).not.toBe(0);
    f[o + F.STEER] *= -1;
    render();
    expect(release()).toEqual(firstGrip.slice().reverse());
    f[o + F.STEER] *= -1;
    render();
    expect(grips.map((g) => g.position)).toEqual(hands);
    expect(c.head.quaternion.toArray()).toEqual(pose.toArray());
  } finally {
    bodies.clear();
  }
}, 60000);

it('leaves the race module visible from the GT eye and keeps each arm on its spindle', () => {
  const bodies = new VehicleBodies(),
    f = sample('gt10m');
  try {
    bodies.update(f, f, 1, [{ root: new T.Group(), lodLevel: 0 }], false, {
      follow: 0,
      cockpit: true,
      camera: new T.Vector3(),
    });
    const cabin = bodies.cabinOf(0)!,
      eye = new T.Vector3(...cabin.layout.eye);
    const screen = cabin.detail.getObjectByName('Race dash display') as T.Mesh;
    bodies.root.updateMatrixWorld(true);
    const meshes: T.Mesh[] = [];
    bodies.root.traverseVisible((o) => {
      if (o instanceof T.Mesh) meshes.push(o);
    });
    for (const x of [-0.078, 0, 0.078]) {
      const target = screen.localToWorld(new T.Vector3(x, 0.021, 0));
      const ray = new T.Raycaster(eye, target.sub(eye).normalize());
      expect(ray.intersectObjects(meshes, false)[0]?.object === screen).toBe(true);
    }
    const rig = bodies.root.getObjectByName('Articulated windscreen wipers') as T.Mesh;
    const p = rig.geometry.getAttribute('position');
    const pivots = () =>
      [0, p.count / 2].map((i) => {
        const centre = new T.Vector3();
        for (let j = 0; j < 4; j++) centre.add(new T.Vector3().fromBufferAttribute(p, i + j));
        return centre.multiplyScalar(0.25);
      });
    const rest = pivots(),
      tip = new T.Vector3().fromBufferAttribute(p, 52);
    f[H.TIME] = 1.86;
    f[H.RAIN] = 12;
    bodies.update(f, f, 1, [{ root: new T.Group(), lodLevel: 0 }], false, {
      follow: 0,
      cockpit: true,
      camera: new T.Vector3(),
    });
    expect(tip.distanceTo(new T.Vector3().fromBufferAttribute(p, 52))).toBeGreaterThan(0.2);
    pivots().forEach((point, i) => expect(point.distanceTo(rest[i])).toBeLessThan(1e-6));
  } finally {
    bodies.clear();
  }
}, 60000);
