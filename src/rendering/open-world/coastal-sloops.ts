import * as T from 'three';
import { hash01 } from '../../simulation/open-world/noise.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import type { QualityPreset } from '../options.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import { sampleLaunchAttitude, type HullAttitude } from './harbour-swell.ts';
import { sloopGeometry, trimSails } from './sloop-geometry.ts';
import { OW_NOISE_GLSL } from './terrain-material.ts';

const capacity = 10;
const colours = [0x8b382b, 0x1b5860, 0x36527a, 0xc77b2b, 0x825033];
const TAU = Math.PI * 2;
export interface SailingCourse {
  x: number;
  y: number;
  z: number;
  width: number;
  length: number;
  phase: number;
  rate: number;
  colour: number;
}
export interface SloopPose extends HullAttitude {
  x: number;
  z: number;
  yaw: number;
  sheet: number;
  pressure: number;
  ripple: number;
}

/** Coastal auxiliaries circulate offshore on separate, disjoint courses.
 * Sample the complete waterline and a margin outside the beam. A course
 * moves farther out or is omitted where a headland interrupts the path. */
export function sailingCourses(world: OpenWorld) {
  const plan: SailingCourse[] = [];
  const { coast, seaLevel } = world.region;
  if (world.region.id !== 'solvane' || coast.length < 2) return plan;
  for (let i = 0; i < 24; i++) {
    const x = -3920 + i * 342 + 43 * (hash01(i, 103, 291) - 0.5);
    const edge = coast.findIndex((p) => p[0] >= x);
    if (edge <= 0) continue;
    const [x0, z0] = coast[edge - 1],
      [x1, z1] = coast[edge];
    const amplitude = hash01(i, 113, 178);
    const width = 46 + 28 * amplitude,
      length = 29 + 14 * hash01(i, 104, 87);
    const headland = z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
    const berth = x > 510 && x < 950 ? 219 : 95;
    let z = headland - berth - 38 * hash01(i, 108, 115);
    for (let attempt = 0; attempt < 8; attempt++, z -= 24) {
      let deep = true;
      for (let j = 0; j < 32; j++) {
        const a = (TAU * j) / 32;
        const px = x + (width + 8) * Math.cos(a),
          pz = z + (length + 8) * Math.sin(a);
        if (
          world.field.height(px, pz) > seaLevel - 1.75 ||
          world.field.coastDistance(px, pz) > -29
        ) {
          deep = false;
          break;
        }
      }
      if (!deep) continue;
      plan.push({
        x,
        z,
        y: seaLevel,
        width,
        length,
        rate: (i % 2 ? -1 : 1) * (0.042 + 0.016 * hash01(i, 87, 34)),
        phase: TAU * hash01(i, 107, 381),
        colour: colours[i % colours.length],
      });
      break;
    }
  }
  return plan;
}

export function sampleSloop(
  course: SailingCourse,
  time: number,
  windX: number,
  windZ: number,
  out: SloopPose,
) {
  const angle = course.phase + time * course.rate,
    s = Math.sin(angle),
    c = Math.cos(angle);
  out.x = course.x + course.width * c;
  out.z = course.z + course.length * s;
  const vx = -course.rate * course.width * s,
    vz = course.rate * course.length * c;
  out.yaw = Math.atan2(vx, vz);
  sampleLaunchAttitude(out.x, out.z, out.yaw, time, out);
  const cross = (windX - vx) * Math.cos(out.yaw) - (windZ - vz) * Math.sin(out.yaw);
  const pressure = cross / Math.sqrt(cross * cross + 8);
  out.sheet = pressure * 0.56;
  out.pressure = pressure;
  out.ripple = 0.098 * Math.sin(3.45 * time + course.phase) * (1 - 0.63 * Math.abs(pressure));
  out.roll -= 0.138 * pressure;
  out.pitch -= 0.013;
  return out;
}

function wake(clock: T.IUniform<number>) {
  const sheet = new T.PlaneGeometry(10.6, 18.4).rotateX(-Math.PI / 2).translate(0, 0, -6.7);
  const material = new T.MeshBasicMaterial({
    color: 0xdce7df,
    transparent: true,
    depthWrite: false,
    opacity: 0.74,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  chainShaderHook(material, 'festival-sloop-wake-v1', (shader) => {
    shader.uniforms.sailClock = clock;
    injectAfter(shader, 'common', 'varying vec3 vWake;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vWake=vec3(uv,instanceMatrix[3].x);', 'vertex');
    injectAfter(
      shader,
      'common',
      `varying vec3 vWake; uniform float sailClock;\n${OW_NOISE_GLSL}`,
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `
{
  vec2 metres=vec2((vWake.x-.5)*10.6,vWake.y*18.4);
  vec2 p=vec2(metres.x+vWake.z*.63,metres.y-sailClock*2.46);
  float wash=owNoise(p*vec2(3.6,.89));
  float bubbles=owNoise(p*vec2(12.,6.2));
  float spread=.24+1.34*smoothstep(.12,3.58,metres.y)+.204*max(0.,metres.y-4.);
  float arc=abs(abs(metres.x)-spread+(wash-.5)*.39);
  float lip=1.-smoothstep(.0,.11+.055*metres.y,arc);
  float trail=(1.-smoothstep(.24,1.85,abs(metres.x)))*smoothstep(4.86,7.35,metres.y);
  float sea=smoothstep(.1,.67,metres.y)*(1.-smoothstep(5.,18.4,metres.y));
  diffuseColor.a*=sea*max(lip,trail*.51)*(.18+.65*wash+.57*bubbles);
}
`,
      'fragment',
    );
  });
  return new T.InstancedMesh(sheet, material, capacity);
}

export class CoastalSloops {
  readonly root = new T.Group();
  private readonly pose = {} as SloopPose;
  private readonly transform = new T.Matrix4();
  private readonly rotation = new T.Euler();
  private readonly sheet = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  private readonly clock = { value: 0 };
  private readonly colour = new T.Color();
  private readonly boats = new T.InstancedMesh(
    sloopGeometry(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, side: T.DoubleSide }),
    capacity,
  );
  private readonly foam = wake(this.clock);
  private readonly lastEye = new T.Vector3();
  private lastTime = NaN;
  private lastPreset?: QualityPreset;
  private readonly wind = new T.Vector2();
  constructor(private readonly plan: readonly SailingCourse[]) {
    this.root.name = 'Solvane • sailing club';
    this.boats.geometry.setAttribute('sailPressure', this.sheet.setUsage(T.DynamicDrawUsage));
    trimSails(this.boats.material);
    this.boats.name = 'Port Ilse • coastal sloops';
    this.foam.name = 'Port Ilse • hull wakes';
    for (const m of [this.boats, this.foam]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.root.add(m);
    }
    this.root.visible = false;
  }

  update(eye: T.Vector3, time: number, preset: QualityPreset, windX: number, windZ: number) {
    if (
      this.lastTime === time &&
      this.lastPreset === preset &&
      this.lastEye.equals(eye) &&
      this.wind.x === windX &&
      this.wind.y === windZ
    )
      return;
    this.wind.set(windX, windZ);
    this.lastEye.copy(eye);
    this.lastTime = this.clock.value = time;
    this.lastPreset = preset;
    this.boats.count = this.foam.count = 0;
    const range = preset === 'low' ? 0 : preset === 'medium' ? 496 : preset === 'high' ? 715 : 985;
    if (range)
      for (const course of this.plan) {
        if ((course.x - eye.x) ** 2 + (course.z - eye.z) ** 2 > (range + 82) ** 2) continue;
        const p = sampleSloop(course, time, windX, windZ, this.pose);
        const distance = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 + (course.y - eye.y) ** 2;
        if (distance > range * range) continue;
        this.transform
          .makeRotationFromEuler(this.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'))
          .setPosition(p.x, course.y + p.heave, p.z);
        const slot = this.boats.count++;
        this.boats.setMatrixAt(slot, this.transform);
        this.boats.setColorAt(slot, this.colour.setHex(course.colour));
        this.sheet.setXYZ(slot, p.sheet, p.pressure, p.ripple);
        if (distance < 362 ** 2) {
          this.transform.makeRotationY(p.yaw).setPosition(p.x, course.y + 0.038, p.z);
          this.foam.setMatrixAt(this.foam.count++, this.transform);
        }
        if (this.boats.count === capacity) break;
      }
    this.root.visible = this.boats.count > 0;
    this.foam.visible = this.foam.count > 0;
    if (!this.root.visible) return;
    this.boats.instanceMatrix.needsUpdate = true;
    this.boats.instanceColor!.needsUpdate = true;
    this.sheet.needsUpdate = true;
    if (this.foam.visible) this.foam.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const m of [this.boats, this.foam]) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
    this.root.clear();
  }
}
