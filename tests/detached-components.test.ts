import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { Vec3 } from '../src/core/math.ts';
import { DebrisPool, FRAGMENT_FOOT, fragmentDrag, releaseSpin } from '../src/simulation/damage.ts';
import { Vehicle } from '../src/simulation/vehicle.ts';
import { Track, type SurfaceSample } from '../src/simulation/track.ts';
import {
  CAR_STRIDE,
  HEADER,
  F,
  H,
  D,
  DEBRIS_BASE,
  DEBRIS_STRIDE,
} from '../src/simulation/protocol.ts';
import { PresentedFrame } from '../src/rendering/frame-state.ts';
import { DebrisView } from '../src/rendering/debris.ts';

function bank(slope = 0) {
  return {
    sample(x: number, _z: number, out: SurfaceSample) {
      out.normal.set(-slope, 1, 0).normalize();
      out.height = x * slope;
      return out;
    },
  } as Track;
}

const p = HEADER + DEBRIS_BASE;
function snapshot() {
  const f = new Float32Array(HEADER + CAR_STRIDE);
  f[H.CARS] = 1;
  f[HEADER + F.QW] = 1;
  f[p + D.ACTIVE] = f[p + D.KIND] = 1;
  f[p + D.MASS] = 4.5;
  f[p + D.Y] = FRAGMENT_FOOT;
  return f;
}

describe('Physical bodywork separation', () => {
  it('inherits yaw and the velocity at the actual station, with no spin invented on centred contact', () => {
    const car = new Vehicle(0);
    car.body.orientation.yaw(Math.PI / 2);
    car.body.velocity.set(10, 0, -2);
    car.body.omega.set(0, 3, 0);
    car.damage(210000, true);
    const [piece] = car.debris.pieces;
    expect(piece.rotation).toBeCloseTo(Math.PI / 2);
    expect(piece.spin).toBeCloseTo(3);
    expect(piece.position.x).toBeCloseTo(
      car.definition.stations.frontElement[0] + car.body.position.x,
    );
    expect(piece.velocity.z).toBeCloseTo(-2 - 3 * car.definition.stations.frontElement[0]);
    const offset = releaseSpin(4.5, 1, 0.6, 230000, false);
    expect(offset).toBeGreaterThan(0);
    expect(releaseSpin(4.5, 1, -0.6, 230000, false)).toBeCloseTo(-offset);
    expect(releaseSpin(4.5, 1, 0.6, 230000, true)).toBeCloseTo(-offset);
    expect(fragmentDrag(1, 0, new Vec3(0, 0, 60))).toBeGreaterThan(
      fragmentDrag(1, Math.PI / 2, new Vec3(0, 0, 60)),
    );
  });

  it.each([-0.18, 0, 0.18])('slides, settles and expires on a bank of slope %f', (slope) => {
    const pool = new DebrisPool(),
      track = bank(slope);
    pool.emit(1, new Vec3(0, 1, 0), new Vec3(2, -1, 35), 4.5, 4, 1);
    const piece = pool.pieces[0];
    let bounces = 0;
    for (let n = 0; n < 120 * 14; n++) {
      pool.step(1 / 120, track);
      const clearance = piece.position.y - piece.position.x * slope - FRAGMENT_FOOT;
      expect(clearance).toBeGreaterThanOrEqual(-1e-8);
      if (clearance < 1e-8 && piece.velocity.y - slope * piece.velocity.x > 0.05) bounces++;
    }
    expect(bounces).toBeGreaterThanOrEqual(1);
    expect(piece.velocity.length()).toBeLessThan(1e-6);
    expect(Math.abs(piece.spin)).toBe(0);
    expect(piece.position.z).toBeGreaterThan(5);
    for (let n = 0; n < 120 * 7; n++) pool.step(1 / 120, track);
    expect(piece.active).toBe(false);
  });

  it('interpolates unwrapped rotation and translation, and never bridges two fragments in one slot', () => {
    const a = snapshot(),
      b = snapshot(),
      shown = new PresentedFrame();
    a[p + D.AGE] = 0.3;
    b[p + D.AGE] = 0.4;
    b[H.TIME] = 0.1;
    a[p + D.X] = 5;
    b[p + D.X] = 7;
    a[p + D.ROTATION] = 6.2;
    b[p + D.ROTATION] = 6.6;
    const middle = shown.sample(a, b, 0.25);
    expect(middle[p + D.X]).toBeCloseTo(5.5);
    expect(middle[p + D.ROTATION]).toBeCloseTo(6.3);
    expect(middle[p + D.AGE]).toBeCloseTo(0.325);
    b[p + D.AGE] = 0.01;
    expect(shown.sample(a, b, 0.9)[p + D.X]).toBe(5);
    b[p + D.KIND] = 2;
    b[p + D.AGE] = 0.4;
    expect(shown.sample(a, b, 0.7)[p + D.KIND]).toBe(1);
    expect(shown.sample(a, b, 1)[p + D.X]).toBe(7);
    a[p + D.ACTIVE] = 0;
    expect(shown.sample(a, b, 0.2)[p + D.ACTIVE]).toBe(0);
  });

  it('borrows the released shape, places it on its lower contact plane and preserves repaired geometry', () => {
    const f = snapshot(),
      source = new T.Group(),
      shell = new T.Mesh(new T.BoxGeometry(1.8, 0.18, 0.4), new T.MeshStandardMaterial());
    const owner = new T.Group();
    owner.position.set(24, 31, 7);
    owner.add(source);
    source.visible = false;
    source.position.set(0, -0.2, 2.1);
    shell.position.z = 0.3;
    source.add(shell);
    const normal = new T.Vector3(-0.16, 1, 0).normalize();
    const view = new DebrisView(
      () => source,
      (_x, _y, _z, n) => {
        n.copy(normal);
        return 0;
      },
    );
    const retiring = vi.spyOn(shell.geometry, 'dispose');
    view.update(f);
    view.mesh.updateMatrixWorld(true);
    const first = view.mesh.children[0];
    const skin = first.children[0] as T.Mesh;
    expect(skin.geometry).toBe(shell.geometry);
    expect(skin.material).toBe(shell.material);
    const bottom = new T.Vector3(0, -0.09, 0).applyMatrix4(skin.matrixWorld);
    expect(bottom.dot(normal)).toBeCloseTo(0, 3);
    expect(
      new T.Vector3(0, 1, 0).applyQuaternion(first.quaternion).distanceTo(normal),
    ).toBeLessThan(1e-6);
    expect(shell.parent).toBe(source);
    expect(source.parent).toBe(owner);
    expect(source.visible).toBe(false);
    source.visible = true;
    f.set(f.slice(p, p + DEBRIS_STRIDE), p + DEBRIS_STRIDE);
    f[p + DEBRIS_STRIDE + D.X] = 5;
    view.update(f);
    expect(view.mesh.children).toHaveLength(2);
    expect(first.position.x).toBe(0);
    f[p + D.ACTIVE] = 0;
    view.update(f);
    expect(view.mesh.children).toHaveLength(1);
    expect(view.mesh.children[0].position.x).toBe(5);
    view.dispose();
    expect(retiring).not.toHaveBeenCalled();
    shell.geometry.dispose();
    shell.material.dispose();
  });
});
