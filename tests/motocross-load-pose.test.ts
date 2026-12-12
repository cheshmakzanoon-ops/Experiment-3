import * as T from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BikeMaterials, staticSag, type BikePoseValues } from '../src/rendering/bike.ts';
import { DirtBikeModel } from '../src/rendering/offroad/dirt-bike-model.ts';
import { mudUniforms } from '../src/rendering/offroad/mud.ts';
import { setMxQuality } from '../src/rendering/offroad/mx-quality.ts';
import {
  sampleMotocrossRiderMotion,
  type MotocrossRiderMotion,
} from '../src/rendering/offroad/motocross-rider-motion.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { VEHICLES } from '../src/simulation/vehicles.ts';

const bike = VEHICLES.mx450;
const pose: BikePoseValues = {
  ...staticSag(bike),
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
  standing: 1,
  speed: 12,
};

const shaderFor = (material: T.Material, source: typeof T.ShaderLib.standard) => {
  const shader = {
    vertexShader: source.vertexShader,
    fragmentShader: source.fragmentShader,
    uniforms: T.UniformsUtils.clone(source.uniforms),
  } as StudioShader;
  material.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
};

describe('MX load transfer and contact', () => {
  let materials: BikeMaterials;
  let model: DirtBikeModel;
  beforeAll(() => {
    const ctx = new Proxy(
      {},
      {
        get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => undefined),
        set: () => true,
      },
    );
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
    });
    materials = new BikeMaterials(0, 'dirt');
    model = new DirtBikeModel(bike, 0, 'high', materials, mudUniforms());
  });
  afterAll(() => {
    model.dispose();
    materials.dispose();
    vi.unstubAllGlobals();
  });

  it('takes a fork-first landing through the arms, or a rear-first hit through the legs', () => {
    const motion = (balance: number, supportG = 4, compression = 0, standing = 1) =>
      sampleMotocrossRiderMotion(
        {
          motocrossRace: true,
          standing,
          mxAxleBalance: balance,
          supportG,
          compression,
        },
        {} as MotocrossRiderMotion,
      );
    const front = motion(1),
      rear = motion(-1);
    expect(front.pelvisBack - rear.pelvisBack).toBeGreaterThan(0.035);
    expect(rear.pelvisDrop - front.pelvisDrop).toBeGreaterThan(0.012);
    expect(front.elbowLift - rear.elbowLift).toBeGreaterThan(0.03);
    expect(front.cockpitFold).toBeGreaterThan(rear.cockpitFold);
    expect(motion(1, 4, 1).elbowLift - motion(-1, 4, 1).elbowLift).toBeLessThan(0.01);
    expect(motion(1, 4, 0, 0).pelvisDrop).toBe(0);
    expect(motion(1, 0)).toEqual(motion(-1, 0));
    expect(motion(NaN)).toEqual(motion(0));
    expect(motion(1)).toEqual(front);
  });

  it('keeps the fabric hinge aligned and the knees outside both ducts throughout a stance transition', () => {
    const axis = (name: string) =>
      new T.Vector3(1, 0, 0).applyQuaternion(model.rider.root.getObjectByName(name)!.quaternion);
    for (const side of ['left', 'right']) {
      const joint = (part: string) => 'Motocross ' + side + ' ' + part;
      const shin = model.rider.root.getObjectByName(joint('shin'))!;
      const sign = side === 'left' ? 1 : -1;
      let previousAxis: T.Vector3 | null = null;
      for (let i = 0; i <= 24; i++) {
        model.pose({ ...pose, standing: i / 24 });
        expect(shin.position.x * sign).toBeCloseTo(0.278, 4);
        const arm = axis(joint('upper arm'));
        if (previousAxis) expect(arm.dot(previousAxis)).toBeGreaterThan(0.95);
        expect(arm.dot(axis(joint('forearm')))).toBeCloseTo(1, 6);
        expect(axis(joint('thigh')).dot(axis(joint('shin')))).toBeCloseTo(1, 6);
        previousAxis = arm;
      }
    }
  });

  it('drives the mounted pose from the individual recorded loads and returns exactly on seek', () => {
    const torso = model.rider.root.getObjectByName('Rider torso')!;
    const sample = (front: number, rear: number) => {
      model.pose({ ...pose, mxFrontLoad: front, mxRearLoad: rear, dirtSupportG: 3.9 });
      return torso.position.clone();
    };
    const a = sample(6000, 0),
      b = sample(0, 6000);
    expect(a.z).toBeLessThan(b.z - 0.03);
    expect(a.y).toBeGreaterThan(b.y + 0.01);
    expect(sample(6000, 0)).toEqual(a);
  });

  it('shares one loaded footprint between rubber, sun and local light shadows, without vertex uploads', () => {
    const wheels: T.Mesh[] = [];
    model.root.traverse((o) => {
      if (o instanceof T.Mesh && o.geometry.hasAttribute('mxTyreBind')) wheels.push(o);
    });
    expect(wheels).toHaveLength(2);
    const [a, b] = wheels;
    expect(a.customDepthMaterial).toBeInstanceOf(T.MeshDepthMaterial);
    expect(a.customDistanceMaterial).toBeInstanceOf(T.MeshDistanceMaterial);
    expect(b.customDepthMaterial).toBe(a.customDepthMaterial);
    expect(b.customDistanceMaterial).toBe(a.customDistanceMaterial);
    const color = shaderFor(a.material as T.Material, T.ShaderLib.standard);
    const depth = shaderFor(a.customDepthMaterial!, T.ShaderLib.depth);
    const distance = shaderFor(a.customDistanceMaterial!, T.ShaderLib.distanceRGBA);
    const uniforms = color.uniforms;
    for (const program of [color, depth, distance]) {
      expect(program.vertexShader.match(/attribute vec4 mxTyreBind;/g)).toHaveLength(1);
      expect(program.vertexShader).toContain('transformed += mxPatchOffset;');
      for (const field of ['mxContactFront', 'mxContactRear', 'mxTreadShear', 'mxBeads'])
        expect(program.uniforms[field]).toBe(uniforms[field]);
    }
    const versions = () =>
      wheels.map((o) => (o.geometry.getAttribute('position') as T.BufferAttribute).version);
    const start = versions();
    const front = uniforms.mxContactFront.value as T.Vector4;
    const rear = uniforms.mxContactRear.value as T.Vector4;
    const shear = uniforms.mxTreadShear.value as T.Vector4;
    const normal = new T.Vector3(0.16, 1, 0.04).normalize();
    const dirt = {
      planeAtWorld: vi.fn((_p: T.Vector3, plane: T.Plane) => {
        plane.set(normal, 0);
        return true;
      }),
    };
    const values = {
      ...pose,
      mxFrontLoad: 950,
      mxRearLoad: 4000,
      mxFrontLateral: -720,
      mxRearLateral: 1200,
      frontOmega: 0,
      rearOmega: 70,
    };
    const ground = model.rider.ground;
    const previous = ground.dirt;
    ground.dirt = dirt;
    try {
      model.pose(values);
      expect(dirt.planeAtWorld).toHaveBeenCalledTimes(4);
      expect(front.toArray().slice(0, 3)).toEqual(normal.toArray());
      expect(front.w).toBeGreaterThan(0);
      expect(front.w).toBeLessThan(rear.w);
      expect(rear.w).toBe(0.016);
      expect(shear.x).toBeLessThan(0);
      expect(shear.y).toBeGreaterThan(0);
      expect(shear.z).toBeLessThan(0);
      expect(shear.w).toBeGreaterThan(0);
      const first = [front.clone(), rear.clone(), shear.clone()];
      model.pose({ ...values, mxFrontLoad: 0 });
      expect(front.w).toBe(0);
      expect(shear.x).toBe(0);
      expect(shear.z).toBe(0);
      expect(rear.w).toBe(0.016);
      dirt.planeAtWorld.mockClear();
      setMxQuality('medium');
      model.pose(values);
      expect(dirt.planeAtWorld).not.toHaveBeenCalled();
      expect(front.w + rear.w + shear.length()).toBe(0);
      setMxQuality('high');
      model.pose(values);
      expect([front, rear, shear]).toEqual(first);
      expect(versions()).toEqual(start);
      model.pose({ ...values, riding: false });
      expect(front.w + rear.w + shear.length()).toBe(0);
    } finally {
      setMxQuality('high');
      ground.dirt = previous;
    }
  });
});
