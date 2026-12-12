import * as T from 'three';
import { describe, expect, it } from 'vitest';
import {
  CoastalFlight,
  gullGeometry,
  gullRoutes,
  sampleFlight,
  type FlightSample,
} from '../src/rendering/open-world/coastal-flight.ts';
import {
  CoastalSloops,
  sampleSloop,
  sailingCourses,
  type SloopPose,
} from '../src/rendering/open-world/coastal-sloops.ts';
import { sampleLaunchAttitude } from '../src/rendering/open-world/harbour-swell.ts';
import { sloopGeometry } from '../src/rendering/open-world/sloop-geometry.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { openWorld } from '../src/simulation/open-world/world.ts';

const world = openWorld();
const routes = gullRoutes(world);
const courses = sailingCourses(world);

function fixture(material: T.Material) {
  const source = material instanceof T.MeshBasicMaterial ? T.ShaderLib.basic : T.ShaderLib.standard;
  const shader = {
    uniforms: {},
    vertexShader: source.vertexShader,
    fragmentShader: source.fragmentShader,
  } as StudioShader;
  material.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}

describe('Solvane sailing coast', () => {
  it('makes continuous, nondegenerate surfaces and bounds the visible work per vessel and gull', () => {
    for (const [make, limit] of [
      [gullGeometry, 300],
      [sloopGeometry, 840],
    ] as const) {
      const g = make();
      try {
        const p = g.getAttribute('position'),
          a = new T.Vector3(),
          b = new T.Vector3(),
          c = new T.Vector3();
        const ids = g.index!;
        expect(ids.count / 3).toBeLessThan(limit);
        let minimum = Infinity;
        for (let i = 0; i < ids.count; i += 3) {
          a.fromBufferAttribute(p, ids.getX(i));
          b.fromBufferAttribute(p, ids.getX(i + 1)).sub(a);
          c.fromBufferAttribute(p, ids.getX(i + 2)).sub(a);
          minimum = Math.min(minimum, b.cross(c).length());
        }
        expect(minimum).toBeGreaterThan(1e-8);
        expect(g.getAttribute('normal').count).toBe(p.count);
        expect(g.getAttribute('color').count).toBe(p.count);
      } finally {
        g.dispose();
      }
    }
  });

  it('sails disjoint offshore courses, samples the same swell as the working launches and trims to the wind', () => {
    expect(courses.length).toBeGreaterThan(15);
    const out = {} as SloopPose;
    const attitude = { heave: 0, pitch: 0, roll: 0 };
    let depth = Infinity,
      error = 0;
    for (const course of courses) {
      expect(
        courses.every(
          (p) => p === course || Math.abs(p.x - course.x) > p.width + course.width + 20,
        ),
      ).toBe(true);
      for (let i = 0; i < 64; i++) {
        const time = (i * Math.PI) / 32 / Math.abs(course.rate);
        sampleSloop(course, time, 5, -2, out);
        depth = Math.min(depth, course.y - world.field.height(out.x, out.z));
        sampleLaunchAttitude(out.x, out.z, out.yaw, time, attitude);
        error = Math.max(error, Math.abs(out.heave - attitude.heave));
      }
      const a = { ...sampleSloop(course, 8.31, 4, 7, out) };
      const b = { ...sampleSloop(course, 8.31, -4, -7, out) };
      expect(a.yaw).toBe(b.yaw);
      expect(a.roll + b.roll).toBeCloseTo(2 * (a.roll + 0.138 * a.pressure), 6);
      expect(a.pressure).toBeCloseTo(-b.pressure, 7);
      expect(sampleSloop(course, 8.31, 4, 7, out)).toEqual(a);
    }
    expect(depth).toBeGreaterThan(1.2);
    expect(error).toBeLessThan(1e-7);
  });

  it('aligns headings with velocity and banks into the measured turn during glides and wingbeats', () => {
    expect(routes.length).toBeGreaterThan(40);
    let headingError = 0,
      bankError = 0,
      lowest = Infinity;
    const dt = 0.005;
    for (const route of routes) {
      for (let i = 0; i < 32; i++) {
        const t = i * 0.29;
        const a = sampleFlight(route, t - dt, {} as FlightSample);
        const b = sampleFlight(route, t, {} as FlightSample);
        const c = sampleFlight(route, t + dt, {} as FlightSample);
        const vx = (c.x - a.x) / 2 / dt,
          vz = (c.z - a.z) / 2 / dt;
        const ax = (c.x + a.x - 2 * b.x) / dt ** 2,
          az = (c.z + a.z - 2 * b.z) / dt ** 2;
        headingError = Math.max(
          headingError,
          Math.abs(vx * Math.cos(b.yaw) - vz * Math.sin(b.yaw)),
        );
        bankError = Math.max(
          bankError,
          Math.abs(9.81 * Math.tan(b.bank) + (ax * vz - az * vx) / Math.hypot(vx, vz)),
        );
        lowest = Math.min(
          lowest,
          b.y - Math.max(world.region.seaLevel, world.field.height(b.x, b.z)),
        );
      }
    }
    expect(headingError).toBeLessThan(1e-5);
    expect(bankError).toBeLessThan(0.001);
    expect(lowest).toBeGreaterThan(1.4);
  });

  it('skips distant and held work and uses a single instanced flock and two sailing batches', () => {
    const birds = new CoastalFlight(routes),
      boats = new CoastalSloops(courses);
    try {
      const course = courses[Math.floor(courses.length / 2)];
      const eye = new T.Vector3(course.x, 6, course.z + 29);
      boats.update(eye, 11, 'high', 7, -1);
      expect(boats.root.visible).toBe(true);
      expect(boats.root.children).toHaveLength(2);
      const [fleet, wake] = boats.root.children as T.InstancedMesh<T.BufferGeometry, T.Material>[];
      expect(fleet.count).toBeGreaterThan(0);
      expect(wake.count).toBeGreaterThan(0);
      expect(fixture(fleet.material).vertexShader).toContain('sailPressure');
      expect(fixture(wake.material).uniforms.sailClock.value).toBe(11);
      const version = fleet.instanceMatrix.version;
      boats.update(eye, 11, 'high', 7, -1);
      expect(fleet.instanceMatrix.version).toBe(version);
      eye.set(685, 5, -2600);
      birds.update(eye, 2, 'high');
      expect(birds.mesh.count).toBeGreaterThan(3);
      expect(fixture(birds.mesh.material).vertexShader).toContain('gullRotate');
      eye.set(185, 42, 1154);
      boats.update(eye, 10, 'ultra', 7, 0);
      birds.update(eye, 10, 'ultra');
      expect(boats.root.visible).toBe(false);
      expect(birds.mesh.visible).toBe(false);
    } finally {
      birds.dispose();
      boats.dispose();
    }
  });
});
