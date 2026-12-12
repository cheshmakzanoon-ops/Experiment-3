import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as T from 'three';
import { disposePhase27Scene } from '../e2e/fixtures/phase27c-resources.ts';
import { A61_MANIFESTS, type RivalLevels } from '../src/rendering/a61-rival.ts';
import { HeroShells } from '../src/rendering/hero-shells.ts';
import { FormulaCar } from '../src/rendering/car.ts';
import {
  TIE_ARM,
  mountCarrierHardware,
  shoulderDeflector,
} from '../src/rendering/formula-wheel-aero.ts';
import { rearFlapRise, rearFlapSetback } from '../src/rendering/formula-aero-trim.ts';
import { formulaFlapAngle } from '../src/rendering/formula-rear-flap.ts';
import { REAR_SURFACES, wingSurfacePoint } from '../src/rendering/car-architecture.ts';
import { uprightSocketX } from '../src/rendering/car-assembly.ts';
import { helmetTetherPost, HANS_ANCHOR } from '../src/rendering/driver-restraints.ts';
import { PresentedFrame } from '../src/rendering/frame-state.ts';
import { beamOutletClearance } from '../src/rendering/formula-detail.ts';
import { PitCrewView, serviceWheelOffset } from '../src/rendering/pit-crew.ts';
import { PitWheelTask, pitGunTravel, pitWheelLead } from '../src/rendering/pit-footwork.ts';
import { integrateTyreInk, wheelBlur } from '../src/rendering/studio/tyre-letters.ts';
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
      f[o + F.PIT_PHASE] = 3;
      f[p + C.HUB_LENGTH] = height;
      pose(f);
      crew.update(f, eye);
      const batch = crew.spareWheels.batches[0];
      expect(batch.count).toBe(4);
      batch.getMatrixAt(0, m);
      const outgoing = car.wheelSpins[0].getWorldPosition(new T.Vector3());
      const incoming = new T.Vector3().setFromMatrixPosition(m);
      expect(incoming.distanceTo(outgoing)).toBeCloseTo(0.78, 6);
      const axis = new T.Vector3(-1, 0, 0).applyQuaternion(car.wheelPivots[0].quaternion);
      expect(new T.Vector3(1, 0, 0).transformDirection(m).distanceTo(axis)).toBeLessThan(1e-6);
      // Each rim exchanges renderer ownership in place despite the tilted
      // hub. Verify both sides of the handoff at the same presentation time.
      f[o + F.PIT_PHASE] = 4;
      pose(f);
      crew.update(f, eye);
      batch.getMatrixAt(0, m);
      expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(outgoing)).toBeLessThan(1e-6);
      expect(car.wheelSpins[0].getWorldPosition(new T.Vector3()).distanceTo(incoming)).toBeLessThan(
        1e-6,
      );
      expect(new T.Vector3(1, 0, 0).transformDirection(m).distanceTo(axis)).toBeLessThan(1e-6);
    }
  } finally {
    crew.dispose();
    disposePhase27Scene(crew.root);
  }
});

it('clears the gun, pilot and opposite tyre throughout the exchange', () => {
  const install = new PitWheelTask();
  const remove = new PitWheelTask();
  let space = Infinity,
    gun = Infinity;
  for (let i = 135; i <= 325; i++) {
    const time = i / 100,
      phase = time < 2.2 ? 3 : 4;
    install.set('install', 1, phase, time, 0, -0.26, -0.62);
    remove.set('remove', 1, phase, time, 0, -0.26, -0.62);
    space = Math.min(space, install.center.z - remove.center.z);
    const out = serviceWheelOffset(phase, time, 0);
    if (out > 0.005) gun = Math.min(gun, pitGunTravel(phase, time, 0) - out);
    if (out < 0.4) expect(pitWheelLead(phase, time, 0)).toBe(0);
    expect(pitWheelLead(phase, time, 1000)).toBe(0);
  }
  expect(space).toBeGreaterThan(0.75);
  expect(gun).toBeGreaterThan(0.1);
});

it('keeps both grips and one foot per actor planted while the wheel carriers sidestep', () => {
  const f = frame(),
    eye = new T.Vector3(),
    crew = new PitCrewView();
  f[o + F.JACK_HEIGHT] = 0.19;
  for (let i = 0; i < 4; i++) {
    f[wheel(i) + W.LENGTH] = 0.32;
    f[wheel(i) + W.STEER] = i < 2 ? 0.095 : 0.001;
  }
  try {
    for (let i = 75; i <= 210; i++) {
      const t = i / 60;
      f[o + F.PIT_CLOCK] = t;
      f[o + F.PIT_PHASE] = t < 2.2 ? 3 : t < 3.5 ? 4 : 5;
      crew.update(f, eye);
      const summary = crew.summary();
      if (summary.unreachableArms + summary.unreachableFeet + summary.unsupportedActors) {
        const missed = crew
          .diagnostics()
          .roles.filter(
            (a) =>
              !a.reachable.every(Boolean) ||
              !a.feetReachable.every(Boolean) ||
              !a.planted.some(Boolean),
          );
        throw new Error(
          'Unreachable at ' +
            t +
            's ' +
            missed.map((a) => [a.role, a.wheel, a.wristError, a.gripError].join('/')).join(', '),
        );
      }
      expect(summary.maxGripError).toBeLessThan(1e-5);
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

it('keeps both steering arms on one moving rack and rear toe links on fixed pickups through all distances', () => {
  const links = car.root.getObjectByName('Shared articulated suspension') as T.InstancedMesh;
  expect(links.count).toBe(car.links.length + 4);
  const transform = new T.Matrix4(),
    f = frame();
  f[o + F.PIT_PHASE] = 3;
  f[o + F.PIT_CLOCK] = 2.1;
  for (const distance of [0, 100, 250, 0]) {
    car.setLod(distance, 'high', false);
    for (const steer of [-0.414, 0.08, 0.39]) {
      const left = steer + 0.02,
        right = steer - 0.02;
      f[wheel(0) + W.STEER] = left;
      f[wheel(1) + W.STEER] = right;
      const stroke = 0.5 * TIE_ARM * (Math.sin(left) + Math.sin(right));
      for (let i = 0; i < 4; i++) f[wheel(i) + W.LENGTH] = 0.24 + steer * (i % 2 ? 0.08 : -0.08);
      pose(f);
      for (let i = 0; i < 4; i++) {
        const front = i < 2,
          side = i % 2 ? 1 : -1,
          sign = front ? 1 : -1;
        links.getMatrixAt(car.links.length + i, transform);
        const inboard = new T.Vector3(0, -0.5, 0).applyMatrix4(transform);
        const outboard = new T.Vector3(0, 0.5, 0).applyMatrix4(transform);
        const centre = new T.Vector3(
          side * 0.83,
          0.05 - f[wheel(i) + W.LENGTH],
          front ? 1.82 : -1.62,
        );
        const angle = new T.Euler(0, f[wheel(i) + W.STEER], -f[wheel(i) + W.CAMBER]);
        const socket = new T.Vector3(uprightSocketX(front, side), sign * 0.014, sign * TIE_ARM)
          .applyEuler(angle)
          .add(centre);
        expect(outboard.distanceTo(socket)).toBeLessThan(2e-6);
        expect(inboard.x).toBeCloseTo(front ? stroke + side * 0.09 : side * 0.104, 6);
        expect(inboard.z).toBeCloseTo(centre.z + sign * TIE_ARM, 6);
      }
    }
  }
});

it('rolls the inboard wheel deflectors outside the grown tread, with mirrored outward normals at every LOD', () => {
  for (const detail of ['high', 'mid', 'far'] as const) {
    const a = shoulderDeflector(1, detail),
      b = shoulderDeflector(-1, detail);
    const p = a.getAttribute('position'),
      n = a.getAttribute('normal');
    let min = 1,
      mirrorError = 0;
    for (let i = 0; i < p.count; i++) {
      min = Math.min(min, Math.hypot(p.getY(i), p.getZ(i)));
      mirrorError = Math.max(
        mirrorError,
        Math.abs(b.getAttribute('position').getX(i) + p.getX(i)),
        Math.abs(b.getAttribute('normal').getY(i) - n.getY(i)),
        Math.abs(b.getAttribute('normal').getX(i) + n.getX(i)),
      );
    }
    expect(min).toBeGreaterThan(0.365);
    expect(mirrorError).toBeLessThan(0.00001);
    expect(n.getY(1) * p.getY(1) + n.getZ(1) * p.getZ(1)).toBeLessThan(0);
    a.dispose();
    b.dispose();
  }
});

it('opens the swept flap above the mainplane while clearing the live hydraulic barrel', () => {
  let clearance = 1,
    slot = 1;
  for (let i = 0; i <= 20; i++) {
    const a = formulaFlapAngle(i / 20),
      s = Math.sin(a),
      c = Math.cos(a);
    const pinZ = -2.255 + 0.131 * c + 0.011 * s,
      pinY = 0.607 + 0.011 * c - 0.131 * s;
    for (const x of [0, 0.012, 0.16, 0.38, 0.54, 0.72, 0.82]) {
      for (let j = 0; j <= 48; j++) {
        const [z, y] = wingSurfacePoint(REAR_SURFACES[1], x, j / 48, x < 0.02 ? 1 : -1);
        const dz = z - rearFlapSetback(x, z) + 2.255,
          dy = y + rearFlapRise(x, z) - 0.607;
        const zAct = -2.255 + c * dz + s * dy,
          yAct = 0.607 + c * dy - s * dz;
        if (x < 0.02 && zAct > pinZ) {
          const barrelY = 0.613 + ((pinY - 0.613) * (zAct + 2.012)) / (pinZ + 2.012);
          clearance = Math.min(clearance, barrelY - yAct);
        }
        if (i === 0)
          for (let k = 0; k <= 64; k++) {
            const [mainZ, mainY] = wingSurfacePoint(REAR_SURFACES[0], x, k / 64, 1);
            slot = Math.min(slot, Math.hypot(zAct - mainZ, yAct - mainY));
          }
      }
    }
  }
  expect(slot).toBeGreaterThan(0.013);
  expect(clearance).toBeGreaterThan(0.015);
});

it('slaves the outer safety lenses to the centre pulse across LOD and seeks', () => {
  const shader = compile(car.paint);
  const f = frame();
  for (const d of [0, 100, 250, 0]) {
    car.setLod(d, 'high', false);
    for (const brake of [0, 0.8, 0]) {
      f[o + F.BRAKE] = brake;
      pose(f);
      expect(shader.uniforms.apxRearSignal.value).toBe(car.rainLight.emissiveIntensity);
    }
  }
});

it('preserves the annular drilling walls while shading both planar braking faces normally', () => {
  const g = car.brakeRotors[0].geometry;
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    index = g.getIndex()!;
  let faces = 0,
    walls = 0,
    minimum = 1;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    if (p.getX(a) === p.getX(b) && p.getX(a) === p.getX(c)) {
      faces++;
      for (const j of [a, b, c]) minimum = Math.min(minimum, Math.sign(p.getX(j)) * n.getX(j));
    } else walls++;
  }
  expect(faces).toBeGreaterThan(1000);
  expect(walls).toBeGreaterThan(1000);
  expect(minimum).toBeGreaterThan(0.999);
});

it('clears the swept front wheels at both steering stops and over the travel range', () => {
  const f = frame(),
    v = new T.Vector3(),
    q = new T.Quaternion();
  let gap = 1;
  for (const steer of [-0.43, 0.43]) {
    for (const length of [0.15, 0.33]) {
      for (let i = 0; i < 2; i++) {
        f[wheel(i) + W.LENGTH] = length;
        f[wheel(i) + W.STEER] = steer;
      }
      pose(f);
      car.frontWing.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        const p = o.geometry.getAttribute('position');
        for (const pivot of car.wheelPivots.slice(0, 2)) {
          q.copy(pivot.quaternion).invert();
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).sub(pivot.position).applyQuaternion(q);
            const axial = Math.abs(v.x) - 0.155;
            const radial = Math.hypot(v.y, v.z) - 0.357;
            gap = Math.min(gap, Math.max(axial, radial));
          }
        }
      });
    }
  }
  expect(gap).toBeGreaterThan(0.008);
});

it('seats both wheel-arch forks on the blade and their feet on the steered upright', () => {
  for (const side of [-1, 1] as const) {
    const hardware = new T.Group(),
      carbon = new T.MeshBasicMaterial({ side: T.DoubleSide }),
      alloy = carbon.clone();
    const x = uprightSocketX(true, side);
    mountCarrierHardware(hardware, true, side, 'high', carbon, alloy);
    const [wing, fork] = hardware.children.filter(
      (part) => part instanceof T.Mesh && part.material === carbon,
    );
    {
      const upright = new T.Mesh(levels[0].copy('front_upright', side), alloy);
      hardware.add(upright);
      for (const steer of [-0.43, 0.43]) {
        hardware.rotation.set(0, steer, -side * 0.05);
        hardware.position.set(side * 0.83, -0.183, 1.82);
        hardware.updateMatrixWorld();
        const ray = new T.Raycaster();
        const line = (origin: T.Vector3, direction: T.Vector3) => {
          ray.set(
            origin.applyMatrix4(hardware.matrixWorld),
            direction.transformDirection(hardware.matrixWorld),
          );
        };
        for (const z of [-0.144, 0.067]) {
          line(new T.Vector3(x, 0, z), new T.Vector3(0, 1, 0));
          const blade = ray.intersectObject(wing);
          const bracket = ray.intersectObject(fork);
          expect(bracket.length).toBeGreaterThan(1);
          expect(blade.length).toBeGreaterThan(1);
          expect(bracket.at(-1)!.distance).toBeGreaterThan(blade[0].distance);
          expect(bracket.at(-1)!.distance).toBeLessThan(blade.at(-1)!.distance + 0.003);
        }
        line(new T.Vector3(x - side * 0.1, 0.053, 0.001), new T.Vector3(side, 0, 0));
        const foot = ray.intersectObject(fork),
          hub = ray.intersectObject(upright);
        expect(foot.length).toBeGreaterThan(1);
        expect(hub.length).toBeGreaterThan(1);
        expect(foot[0].distance).toBeLessThan(hub.at(-1)!.distance);
        expect(foot.at(-1)!.distance).toBeGreaterThan(hub[0].distance);
      }
    }
    disposePhase27Scene(hardware);
  }
});

it('preintegrates a spinning sidewall without seams, repeating ghosts or radial bleed', () => {
  const width = 180;
  const data = new Uint8ClampedArray(width * 3 * 4);
  for (let x = 0; x < width; x++) {
    data[(width + x) * 4] = x < 5 || x > width - 6 ? 255 : 0;
    data[(2 * width + x) * 4] = x % 3 === 0 ? 150 : 0;
  }
  const source = data.slice();
  integrateTyreInk(data, width, 3);
  for (let row = 0; row < 3; row++) {
    let shortSum = 0,
      total = 0;
    for (let x = 0; x < width; x++) {
      const i = (row * width + x) * 4;
      expect(data[i]).toBe(source[i]);
      expect(data[i + 2]).toBe([0, 14, 50][row]);
      shortSum += data[i + 1];
      total += source[i];
    }
    expect(Math.abs(shortSum - total)).toBeLessThanOrEqual(width * 0.5);
  }
  expect(data[width * 4 + 1]).toBe(data[(2 * width - 1) * 4 + 1]);
  expect(data[width * 4 + 1]).toBeGreaterThan(140);
  expect(data[(width + 60) * 4 + 1]).toBe(0);
  expect(() => integrateTyreInk(data, 30, 2)).toThrow();
});
