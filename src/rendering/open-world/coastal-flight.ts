import * as T from 'three';
import { hash01 } from '../../simulation/open-world/noise.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import type { QualityPreset } from '../options.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';

const TAU = 2 * Math.PI;
const MAX = 32;
export interface SoaringRoute {
  x: number;
  y: number;
  z: number;
  radius: number;
  span: number;
  rate: number;
  phase: number;
  size: number;
}

/** A small adult gull. The keel, neck, head, beak, tail and two cambered
 * wings are real surfaces. The last primaries extend past the wing web. */
export function gullGeometry() {
  const pos: number[] = [],
    colour: number[] = [],
    joint: number[] = [],
    idx: number[] = [];
  const pigment = new T.Color();
  const vertex = (x: number, y: number, z: number, paint: number, group = 0) => {
    const id = joint.length;
    pos.push(x, y, z);
    pigment.setHex(paint);
    colour.push(pigment.r, pigment.g, pigment.b);
    joint.push(group);
    return id;
  };
  const back = 0x9da7ad,
    white = 0xe3e4e1,
    tip = 0x41484d;
  const body = [
    [-0.232, 0.037, 0.027, 0.031],
    [-0.14, 0.014, 0.079, 0.072],
    [0.015, 0, 0.094, 0.089],
    [0.121, 0.01, 0.073, 0.074],
    [0.159, 0.058, 0.049, 0.063],
    [0.214, 0.085, 0.06, 0.064],
    [0.269, 0.081, 0.047, 0.045],
    [0.285, 0.073, 0.017, 0.018],
    [0.338, 0.068, 0.012, 0.013],
    [0.348, 0.055, 0.003, 0.005],
  ];
  const segments = 10;
  body.forEach(([z, y, w, h], row) => {
    for (let i = 0; i < segments; i++) {
      const a = (TAU * i) / segments;
      const base = row * segments;
      const j = base + ((i + 1) % segments),
        k = base + i;
      const paint = row > 6 ? 0xe5ab41 : row < 4 && Math.sin(a) > 0.28 ? back : white;
      vertex(w * Math.cos(a), y + h * Math.sin(a), z, paint);
      if (row) idx.push(k - segments, j - segments, k, j - segments, j, k);
    }
  });
  const quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  for (const side of [-1, 1]) {
    // Dark iris and warm orbital ring.
    const eyeX = side * 0.055;
    const eye = (u: number, v: number) => vertex(eyeX, 0.091 + u, 0.233 + v, 0x292c2d);
    quad(eye(-0.008, 0), eye(0, 0.008), eye(0.008, 0), eye(0, -0.008));
    quad(
      vertex(0.042 * side, 0.028, -0.155, back),
      vertex(0, 0.028, -0.155, back),
      vertex(0, 0.031, -0.344, white),
      vertex(0.112 * side, 0.02, -0.314, white),
    );
    const wing = [
      [0.043, 0.067, 0.106, -0.105],
      [0.155, 0.093, 0.104, -0.122],
      [0.314, 0.071, 0.132, -0.159],
      [0.448, 0.041, 0.107, -0.174],
      [0.561, 0.025, 0.051, -0.177],
      [0.675, 0.012, -0.035, -0.156],
      [0.738, 0.019, -0.117, -0.133],
    ];
    const start = joint.length;
    wing.forEach(([x, y, nose, edge], row) => {
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const paint = row >= 5 ? (row === 6 && i === 0 ? white : tip) : i === 3 ? white : back;
        const k = vertex(
          x * side,
          y + Math.sin(t * Math.PI) * 0.023 * (1 - x),
          nose * (1 - t) + edge * t,
          paint,
          side,
        );
        if (row && i) {
          if (side < 0) quad(k - 5, k - 1, k, k - 4);
          else quad(k - 5, k - 4, k, k - 1);
        }
      }
    });
    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      const blade = start + 4 * 4 + 3;
      const a = vertex(side * (0.6 + 0.034 * i), 0.022, -0.194 + 0.047 * t, tip, side);
      const b = vertex(side * (0.61 + 0.034 * i), 0.023, -0.184 + 0.047 * t, 0xc9cecd, side);
      idx.push(blade, a, b);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('gullSide', new T.Float32BufferAttribute(joint, 1));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

function bindGull(material: T.MeshStandardMaterial) {
  chainShaderHook(material, 'solvane-seabird-v1', (shader) => {
    injectAfter(
      shader,
      'common',
      `
attribute float gullSide;
attribute vec3 gullAngles;
mat2 gullHinge(float angle) {
  return mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
}
vec2 gullRotate(vec2 p,float hinge,float y,float angle) {
  vec2 origin=vec2(hinge*gullSide,y);
  return origin+gullHinge(angle*gullSide)*(p-origin);
}
`,
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `
if (gullSide != 0.) {
  if(abs(position.x)>.5611) transformed.xy=gullRotate(transformed.xy,.561,.025,gullAngles.z);
  if(abs(position.x)>.3141) transformed.xy=gullRotate(transformed.xy,.314,.071,gullAngles.y);
  transformed.xy=gullRotate(transformed.xy,.043,.067,gullAngles.x);
}
`,
      'vertex',
    );
    injectAfter(
      shader,
      'beginnormal_vertex',
      `
float dihedral = gullAngles.x + step(.3141,abs(position.x))*gullAngles.y
                 + step(.5611,abs(position.x))*gullAngles.z;
objectNormal.xy = gullHinge(dihedral*gullSide) * objectNormal.xy;
`,
      'vertex',
    );
  });
}

export interface FlightSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  shoulder: number;
  wrist: number;
  feathers: number;
}

/** Bank into the measured centripetal acceleration. Brief wing beats
 * punctuate glides, with the wrist and primary feathers lagging the
 * shoulder through each recovery stroke. The path is analytic on rewind. */
export function sampleFlight(r: SoaringRoute, time: number, out: FlightSample) {
  const phase = r.phase + time * r.rate;
  const s = Math.sin(phase),
    c = Math.cos(phase);
  const dx = -s * r.radius * r.rate,
    dz = c * r.span * r.rate;
  const speed = Math.hypot(dx, dz);
  const ax = -c * r.radius * r.rate * r.rate,
    az = -s * r.span * r.rate * r.rate;
  const climb = phase * 1.7 + r.phase;
  const power = T.MathUtils.smoothstep(Math.sin(time * 0.81 + r.phase * 4.3), 0.38, 0.88);
  const cycle = time * ((TAU * 3.27) / r.size) + r.phase;
  out.x = r.x + c * r.radius;
  out.z = r.z + s * r.span;
  out.y = r.y + 1.68 * Math.sin(climb) - 0.027 * power * Math.sin(cycle);
  out.yaw = Math.atan2(dx, dz);
  out.pitch = -Math.atan2(1.68 * 1.7 * r.rate * Math.cos(climb), speed);
  out.bank = -Math.atan2((ax * dz - az * dx) / speed, 9.81);
  out.shoulder = 0.136 + 0.71 * Math.sin(cycle) * power;
  out.wrist = -0.203 - power * 0.425 * Math.cos(cycle - 0.42);
  out.feathers = 0.093 - 0.296 * power * Math.cos(cycle - 1.07);
  return out;
}

export function gullRoutes(world: OpenWorld) {
  const routes: SoaringRoute[] = [];
  const flock = (x: number, y: number, z: number, count: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const r = hash01(i, seed, 5);
      const radius = 26 + 18 * r;
      routes.push({
        x: x + 15 * (hash01(i, seed, 6) - 0.5),
        z: z + 14 * (hash01(i, seed, 7) - 0.5),
        y: y + 6 * hash01(i, seed, 8),
        radius,
        span: radius * (0.67 + 0.35 * hash01(i, seed, 9)),
        rate: ((seed % 2 ? -1 : 1) * (7.82 + 2.35 * hash01(i, seed, 10))) / radius,
        phase: TAU * (i / count + 0.068 * r),
        size: 0.908 + 0.21 * hash01(i, seed, 11),
      });
    }
  };
  if (world.region.id !== 'solvane') return routes;
  // Keep the higher inland flock above the rooftop equipment.
  flock(715, 32, -2619, 6, 521);
  const coast = world.region.coast;
  for (let i = 1; i < coast.length; i++) {
    const [x0, z0] = coast[i - 1],
      [x1, z1] = coast[i];
    const groups = Math.max(1, Math.round((x1 - x0) / 313));
    for (let j = 0; j < groups; j++) {
      const t = (j + 0.42) / groups;
      const x = x0 + t * (x1 - x0),
        z = z0 + t * (z1 - z0) - 38;
      if (Math.abs(x) > world.region.half + 250) continue;
      let terrain = world.region.seaLevel;
      for (let k = 0; k < 10; k++) {
        const a = (k * TAU) / 10;
        terrain = Math.max(terrain, world.field.height(x + 56 * Math.cos(a), z + 56 * Math.sin(a)));
      }
      if (world.field.flatWeight('town', x, z) > 0.05) terrain = Math.max(terrain, 26);
      flock(x, terrain + 7.15, z, 4 + ((i + j) % 5), 173 * i + j);
    }
  }
  return routes;
}

export class CoastalFlight {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly angles = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly sample = {} as FlightSample;
  private readonly matrix = new T.Matrix4();
  private readonly euler = new T.Euler();
  private readonly scale = new T.Vector3();
  private readonly last = new T.Vector3();
  private lastTime = NaN;
  private preset?: QualityPreset;
  constructor(private readonly routes: readonly SoaringRoute[]) {
    const g = gullGeometry();
    g.setAttribute('gullAngles', this.angles.setUsage(T.DynamicDrawUsage));
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.79,
      side: T.DoubleSide,
    });
    bindGull(material);
    this.mesh = new T.InstancedMesh(g, material, MAX);
    this.mesh.name = 'Port Ilse • coastal gulls';
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  update(eye: T.Vector3, time: number, preset: QualityPreset) {
    if (this.preset === preset && this.lastTime === time && this.last.equals(eye)) return;
    this.preset = preset;
    this.lastTime = time;
    this.last.copy(eye);
    const range = preset === 'low' ? 0 : preset === 'medium' ? 169 : preset === 'high' ? 235 : 285;
    const mesh = this.mesh;
    mesh.count = 0;
    if (range)
      for (const route of this.routes) {
        if ((route.x - eye.x) ** 2 + (route.z - eye.z) ** 2 > (range + 51) ** 2) continue;
        const p = sampleFlight(route, time, this.sample);
        const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
        if (d > range) continue;
        const size = route.size * (1 - T.MathUtils.smoothstep(d, 0.83 * range, range));
        this.matrix
          .makeRotationFromEuler(this.euler.set(p.pitch, p.yaw, p.bank, 'YXZ'))
          .scale(this.scale.setScalar(size))
          .setPosition(p.x, p.y, p.z);
        mesh.setMatrixAt(mesh.count, this.matrix);
        this.angles.setXYZ(mesh.count++, p.shoulder, p.wrist, p.feathers);
        if (mesh.count === MAX) break;
      }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true;
      this.angles.needsUpdate = true;
    }
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
