import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as T from 'three';
import { disposePhase27Scene } from '../e2e/fixtures/phase27c-resources.ts';
import { A61_MANIFESTS, type RivalLevels } from '../src/rendering/a61-rival.ts';
import { HeroShells } from '../src/rendering/hero-shells.ts';
import { FormulaCar } from '../src/rendering/car.ts';
import { uprightSocketX } from '../src/rendering/car-assembly.ts';
import { helmetTetherPost, HANS_ANCHOR } from '../src/rendering/driver-restraints.ts';
import { PresentedFrame } from '../src/rendering/frame-state.ts';
import { beamOutletClearance } from '../src/rendering/formula-detail.ts';
import { PitCrewView, serviceWheelOffset } from '../src/rendering/pit-crew.ts';
import { wheelBlur } from '../src/rendering/studio/tyre-letters.ts';
import {
  C,
  F,
  H,
  W,
  HEADER,
  CAR_STRIDE,
  WHEEL_CONTACT_BASE,
  WHEEL_BASE,
  WHEEL_STRIDE,
  wheelContactBase,
} from '../src/simulation/protocol.ts';

let car: FormulaCar, levels: RivalLevels;
const o = HEADER;
const wheel = (i: number) => o + WHEEL_BASE + i * WHEEL_STRIDE;
function frame(time = 1) {
  const f = new Float32Array(HEADER + CAR_STRIDE);
  f[H.CARS] = 1;
  f[H.TIME] = time;
  f[o + F.QW] = f[o + F.FRONT_HEALTH] = f[o + F.REAR_HEALTH] = f[o + F.G_VERT] = 1;
  f[o + F.GEAR] = 4;
  for (let i = 0; i < 4; i++) {
    const p = wheel(i);
    f[p + W.LENGTH] = 0.241;
    f[p + W.CAMBER] = i % 2 ? -0.048 : 0.048;
    f[p + W.PRESSURE] = 155;
    f[p + W.RADIUS] = 0.335;
  }
  return f;
}
const pose = (f: Float32Array) => car.update(f, f, o, 1, 0, 0, false);
function compile(material: T.Material) {
  const program = {
    uniforms: {},
    vertexShader: T.ShaderLib.physical.vertexShader,
    fragmentShader: T.ShaderLib.physical.fragmentShader,
  } as T.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(program, {} as T.WebGLRenderer);
  return program;
}
function wheelShader(i: number, name: string) {
  let result: T.WebGLProgramParametersWithUniforms | undefined;
  car.wheelPivots[i].traverse((obj) => {
    if (obj instanceof T.Mesh && obj.material.name === name) result = compile(obj.material);
  });
  if (!result) throw new Error('Missing wheel finish ' + name);
  return result;
}
beforeAll(async () => {
  levels = (await Promise.all(
    A61_MANIFESTS.map((manifest, i) =>
      HeroShells.decode(
        new Uint8Array(
          readFileSync('src/rendering/a61-rival-' + ['near', 'mid', 'far'][i] + '.glb.gz'),
        ),
        undefined,
        manifest,
      ),
    ),
  )) as unknown as RivalLevels;
  const context = new Proxy({} as Record<string, unknown>, {
    get(target, k: string) {
      if (k in target) return target[k];
      if (k === 'measureText') return (t: string) => ({ width: t.length * 8 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return () => ({ addColorStop() {} });
      return () => undefined;
    },
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  car = new FormulaCar(0, undefined, undefined, undefined, levels);
});
afterAll(() => {
  if (car) {
    const atlas = compile(car.paint).uniforms.heroDecals.value as T.Texture;
    const disposed = vi.fn();
    atlas.addEventListener('dispose', disposed);
    disposePhase27Scene(car.root);
    expect(disposed).toHaveBeenCalledTimes(1);
  }
  levels?.forEach((level) => level.dispose());
  vi.unstubAllGlobals();
});

it('keeps corner blur, rotor light and exhaust radiance independent through a lock-up, wheel change and seek', () => {
  const f = frame();
  const speeds = [0, 24, 38, 80];
  for (const [i, speed] of speeds.entries()) f[wheel(i) + W.OMEGA] = speed;
  f[wheel(0) + W.DISC_TEMP] = 1100;
  f[o + F.RPM] = 12000;
  f[o + F.ENGINE_TORQUE] = 455;
  pose(f);
  expect(car.exhaust.power.value).toBe(1);
  for (const [i, speed] of speeds.entries()) {
    const cover = wheelShader(i, 'Team painted wheel cover');
    expect(cover.uniforms.coverBlur.value).toBeCloseTo(wheelBlur(speed));
    expect(car.treads[i].side.value.x).toBe(cover.uniforms.coverBlur.value);
  }
  const rim = wheelShader(0, 'Anthracite wheel rim').uniforms.rotorBounce.value as T.Color;
  const carrier = wheelShader(0, 'Graphite brake caliper').uniforms.rotorBounce.value as T.Color;
  expect(rim.r).toBeGreaterThan(carrier.r);
  expect(carrier.r).toBeGreaterThan(0);
  expect(wheelShader(1, 'Anthracite wheel rim').uniforms.rotorBounce.value.r).toBe(0);
  f[o + F.PIT_PHASE] = 3;
  f[o + F.PIT_CLOCK] = 2.1;
  f[o + F.ENGINE_TORQUE] = -60;
  pose(f);
  expect(rim.r).toBe(0);
  expect(carrier.r).toBeGreaterThan(0);
  expect(car.exhaust.power.value).toBe(0);
  pose(frame(0));
  expect(carrier.r).toBe(0);
});

it('plunges each driveshaft to its rotating upright without pulling the CV joint off with the wheel', () => {
  for (const length of [0.19, 0.31, 0.19]) {
    const f = frame();
    f[o + F.PIT_PHASE] = 3;
    f[o + F.PIT_CLOCK] = 2.1;
    for (let i = 2; i < 4; i++) {
      f[wheel(i) + W.LENGTH] = length;
      f[wheel(i) + W.ROTATION] = 0.8 * i;
    }
    pose(f);
    for (const [j, shaft] of car.driveline.shafts.entries()) {
      const i = j + 2,
        pivot = car.wheelPivots[i];
      const end = new T.Vector3(uprightSocketX(false, j ? 1 : -1), 0, 0)
        .applyQuaternion(pivot.quaternion)
        .add(pivot.position);
      const v = new T.Vector3();
      let far = 0;
      for (let k = 0; k < shaft.geometry.getAttribute('position').count; k++)
        far = Math.max(far, shaft.getVertexPosition(k, v).y);
      v.set(0, far, 0).applyQuaternion(shaft.quaternion).add(shaft.position);
      expect(v.distanceTo(end)).toBeLessThan(1e-6);
      expect(Math.abs(car.wheelSpins[i].position.x)).toBeCloseTo(0.48);
    }
  }
});

it('aligns carried wheels at a tilted hub and interpolates the jack and wheel crew on the same clock', () => {
  const f = frame(),
    g = frame(1 + 1 / 30);
  f[o + F.PIT_PHASE] = g[o + F.PIT_PHASE] = 3;
  f[o + F.PIT_CLOCK] = 1.65;
  g[o + F.PIT_CLOCK] = 1.78;
  f[o + F.JACK_HEIGHT] = 0.1;
  g[o + F.JACK_HEIGHT] = 0.16;
  const displayed = new PresentedFrame();
  const mid = displayed.sample(f, g, 0.5);
  expect(mid[o + F.JACK_HEIGHT]).toBeCloseTo(0.13);
  expect(mid[o + F.PIT_CLOCK]).toBeCloseTo(1.715);
  car.update(f, g, o, 0.5, 0, 0, false);
  expect(car.wheelSpins[1].position.x).toBe(serviceWheelOffset(3, mid[o + F.PIT_CLOCK], 0));
  g[o + F.PIT_PHASE] = 4;
  expect(displayed.sample(f, g, 0.9)[o + F.PIT_CLOCK]).toBe(f[o + F.PIT_CLOCK]);

  const crew = new PitCrewView(),
    eye = new T.Vector3();
  const m = new T.Matrix4();
  try {
    f[o + F.PIT_CLOCK] = 2.2;
    f[o + WHEEL_CONTACT_BASE] = 1;
    const p = wheelContactBase(o, 0);
    f[p + C.NORMAL_Y] = 1;
    f[p + C.HUB_LENGTH] = 0.254;
    f[p + C.PLANE_DISTANCE] = 0.335;
    f[wheel(0) + W.STEER] = 0.135;
    for (const height of [0.254, 0.261]) {
      f[p + C.HUB_LENGTH] = height;
      pose(f);
      crew.update(f, eye);
      const batch = crew.spareWheels.batches[0];
      expect(batch.count).toBe(4);
      batch.getMatrixAt(0, m);
      const centre = car.wheelSpins[0].getWorldPosition(new T.Vector3());
      expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(centre)).toBeLessThan(1e-6);
      const axis = new T.Vector3(-1, 0, 0).applyQuaternion(car.wheelPivots[0].quaternion);
      expect(new T.Vector3(1, 0, 0).transformDirection(m).distanceTo(axis)).toBeLessThan(1e-6);
    }
  } finally {
    crew.dispose();
    disposePhase27Scene(crew.root);
  }
});

it('keeps the harness attached under braking while the thumb operates the ERS button and the shift light catches a short peak', () => {
  const f = frame(24);
  f[o + F.RPM] = 7800;
  pose(f);
  const m = new T.Matrix4(),
    led = new T.Color();
  car.wheelButtons.getMatrixAt(1, m);
  const rest = m.elements[14];
  const version = car.display.version;
  const g = f.slice();
  g[H.TIME] += 1 / 60;
  g[o + F.RPM] = 12700;
  g[o + F.ERS_MODE] = 1;
  g[o + F.G_LAT] = 4;
  g[o + F.G_LONG] = -4;
  g[o + F.G_VERT] = 3;
  pose(g);
  expect(car.display.version).toBe(version);
  car.shiftLeds.getColorAt(9, led);
  expect(led.b).toBeGreaterThan(1);
  car.wheelButtons.getMatrixAt(1, m);
  expect(m.elements[14] - rest).toBeCloseTo(0.0029, 6);
  expect(car.helmet.position.x).toBeLessThan(0);
  expect(car.helmet.position.z).toBeGreaterThan(-0.4);
  for (const item of car.driver.tethers.root.children) {
    const p = (item as T.Mesh).geometry.getAttribute('position');
    const post = helmetTetherPost(item.userData.side)
      .applyQuaternion(car.helmet.quaternion)
      .add(car.helmet.position);
    const measured = new T.Vector3()
      .fromBufferAttribute(p, 16)
      .lerp(new T.Vector3().fromBufferAttribute(p, 17), 0.5);
    expect(measured.distanceTo(post)).toBeLessThan(1e-7);
    expect(p.getY(0)).toBeCloseTo(
      HANS_ANCHOR.y * car.driver.body.scale.y + car.driver.body.position.y,
      7,
    );
  }
  for (const joint of car.driver.diagnostics()) {
    expect(joint.reachable).toBe(true);
    expect(joint.upperLength).toBeCloseTo(0.37, 8);
    expect(joint.lowerLength).toBeCloseTo(0.36, 8);
  }
  pose(f);
  car.wheelButtons.getMatrixAt(1, m);
  expect(m.elements[14]).toBe(rest);
  expect(car.helmet.position.distanceTo(new T.Vector3(0, 0.17, -0.4))).toBeLessThan(1e-9);
});

it('preserves the span and pylon roots under aero load, impact, detachment and replay', () => {
  const f = frame();
  f[o + F.AERO_FRONT] = 13000;
  f[o + F.AERO_REAR] = 16500;
  f[o + F.FRONT_HEALTH] = 0.43;
  f[o + F.REAR_HEALTH] = 0.61;
  f[wheel(1) + W.SUSPENSION_DAMAGE] = 0.45;
  pose(f);
  for (const [wing, root] of [
    [car.frontWing, new T.Vector3(0, -0.216, 2.34)],
    [car.rearWing, new T.Vector3(0, -0.28, -1.913)],
  ] as const) {
    expect(wing.scale.x).toBe(1);
    expect(wing.quaternion.angleTo(new T.Quaternion())).toBeGreaterThan(0.01);
    expect(
      root.clone().applyQuaternion(wing.quaternion).add(wing.position).distanceTo(root),
    ).toBeLessThan(1e-7);
  }
  f[o + F.FRONT_HEALTH] = 0;
  pose(f);
  expect(car.frontWing.visible).toBe(false);
  pose(frame(0.5));
  expect(car.frontWing.visible).toBe(true);
  expect(car.frontWing.quaternion.angleTo(new T.Quaternion())).toBeLessThan(1e-7);
});

it('clears the full titanium outlet with both beam elements at all three distances', () => {
  for (const level of levels) {
    const beam = beamOutletClearance(level.copy('beam'));
    const p = beam.getAttribute('position');
    let clearance = Infinity;
    for (let i = 0; i < p.count; i++)
      clearance = Math.min(clearance, Math.hypot(p.getX(i), p.getY(i) + 0.076));
    expect(clearance).toBeGreaterThan(0.056);
    beam.dispose();
  }
});
