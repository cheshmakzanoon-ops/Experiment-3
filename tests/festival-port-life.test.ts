import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { CREW_FOREARM, CREW_SHIN, CREW_THIGH, CREW_UPPER_ARM } from '../src/rendering/crew-pose.ts';
import { PortLife } from '../src/rendering/open-world/port-life.ts';
import {
  portLifePlan,
  type Guest,
  type PortPerson,
  type Shopper,
} from '../src/rendering/open-world/port-life-plan.ts';
import { portMotion, PortStride, sampleWalk } from '../src/rendering/open-world/port-stride.ts';
import { portTerraces, terraceChair } from '../src/rendering/open-world/port-terraces.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { regionStructures, StructureGrid } from '../src/simulation/open-world/placement.ts';
import { roadCandidates } from '../src/simulation/open-world/road-network.ts';
import { openWorld } from '../src/simulation/open-world/world.ts';

const walker: Shopper = {
  kind: 'walker',
  x: 0,
  y: 0,
  z: -5,
  yaw: 0,
  length: 13,
  dx: 0,
  dz: 1,
  seed: 0.418,
  heights: Float32Array.from({ length: 14 }, (_, i) => 0.024 * i),
};
const guest: Guest = {
  kind: 'guest',
  side: -1,
  seed: 0.919,
  ...terraceChair({ x: 0, y: 0, z: -3, yaw: 0.7, shade: 0 }, -1),
};

describe('Port Ilse residents', () => {
  it('only routes walkers along continuous landward aprons and seats guests on actual terraces', () => {
    const world = openWorld();
    const structures = regionStructures(world),
      grid = new StructureGrid(structures);
    const terraces = portTerraces(world, structures);
    const plan = portLifePlan(world, structures, terraces);
    const shoppers = plan.filter((p) => p.kind === 'walker');
    expect(shoppers.length).toBeGreaterThan(20);
    expect(plan.length - shoppers.length).toBeGreaterThan(30);
    expect(
      plan.some((p) => p.kind === 'guest' && p.x > 644 && p.x < 662 && p.z > -2592 && p.z < -2577),
    ).toBe(true);
    expect(shoppers.some((p) => p.x > 605 && p.x < 720 && Math.abs(p.z + 2600) < 8)).toBe(true);
    const query = roadCandidates();
    for (const p of plan) {
      if (p.kind === 'guest') {
        expect(
          terraces.some((table) => {
            const chair = terraceChair(table, p.side);
            return (
              p.x === chair.x && p.z === chair.z && p.yaw === chair.yaw && p.seat === chair.seat
            );
          }),
        ).toBe(true);
        continue;
      }
      for (let d = 0; d <= p.length; d += 0.5) {
        const x = p.x + p.dx * d,
          z = p.z + p.dz * d;
        expect(world.network.covering(x, z, NaN, 0.14, query)).toBe(0);
        expect(grid.blocks(x, z, 0.87)).toBe(false);
      }
    }
  });

  it('plants alternating feet at fixed stations through walk, pivot and return on a grade', () => {
    const motion = portMotion(walker),
      stride = new PortStride();
    const planted = [NaN, NaN];
    let error = 0,
      sampleCount = 0,
      swings = 0,
      pivots = 0;
    for (let frame = 0; frame < 3100; frame++) {
      const t = frame / 60;
      sampleWalk(motion, t);
      stride.solve(motion, t);
      if (motion.turn > 0 && motion.turn < 1) pivots++;
      for (let i = 0; i < 2; i++) {
        if (!stride.stance[i] || motion.turn !== 0) {
          planted[i] = NaN;
          swings++;
          continue;
        }
        const station = motion.along + motion.heading * (stride.feet[i].z - 0.035) * motion.height;
        if (Number.isFinite(planted[i])) {
          sampleCount++;
          error = Math.max(error, Math.abs(station - planted[i]));
        }
        planted[i] = station;
      }
    }
    expect(sampleCount).toBeGreaterThan(2100);
    expect(swings).toBeGreaterThan(1600);
    expect(pivots).toBeGreaterThan(70);
    expect(error).toBeLessThan(0.0002);
  });

  it.each([walker, guest])(
    'preserves arm and leg lengths and reproduces $kind poses on rewind',
    (person) => {
      const stride = new PortStride();
      const m = portMotion(person);
      const frame = (t: number) => {
        sampleWalk(m, t);
        return stride.solve(m, t);
      };
      const reference = frame(1.87).matrices.map((m) => m.clone());
      let error = 0,
        unreachable = 0;
      for (let i = 0; i < 640; i++) {
        const pose = frame(i / 12),
          j = pose.joints;
        for (const side of [0, 1]) {
          const arm = 3 + 3 * side,
            leg = 9 + 3 * side;
          if (!pose.reachable[side] || !pose.feetReachable[side]) unreachable++;
          error = Math.max(
            error,
            Math.abs(j[arm].distanceTo(j[arm + 1]) - CREW_UPPER_ARM),
            Math.abs(j[arm + 1].distanceTo(j[arm + 2]) - CREW_FOREARM),
            Math.abs(j[leg].distanceTo(j[leg + 1]) - CREW_THIGH),
            Math.abs(j[leg + 1].distanceTo(j[leg + 2]) - CREW_SHIN),
          );
        }
      }
      expect(unreachable).toBe(0);
      expect(error).toBeLessThan(1e-5);
      expect(frame(1.87).matrices).toEqual(reference);
    },
  );

  it('caps pose work and batches visible residents, shadows and contact by tier', () => {
    const plan: PortPerson[] = Array.from({ length: 32 }, (_, i) => ({
      ...guest,
      seed: i * 0.0317,
      x: (i % 5) - 2,
      z: -4 - 2 * i,
    }));
    const set = new PortLife(plan);
    const camera = new T.PerspectiveCamera(70, 1, 0.1, 200);
    camera.position.y = 1.3;
    camera.updateMatrixWorld();
    const actors = set.root.children.filter(
      (o): o is T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial> =>
        o instanceof T.InstancedMesh && !!o.geometry.getAttribute('crewSlot'),
    );
    const visible = () => actors.reduce((n, mesh) => n + mesh.count, 0);
    try {
      set.update(camera, 'low', 1, null);
      expect(set.root.visible).toBe(false);
      set.update(camera, 'medium', 1, null);
      expect(visible()).toBe(8);
      set.update(camera, 'high', 2, null);
      expect(visible()).toBe(14);
      expect(actors).toHaveLength(4);
      expect(actors.reduce((n, m) => n + (m.count * m.geometry.index!.count) / 3, 0)).toBeLessThan(
        57000,
      );
      const model = actors[0];
      const shader = {
        uniforms: {},
        vertexShader: T.ShaderLib.standard.vertexShader,
        fragmentShader: T.ShaderLib.standard.fragmentShader,
      } as StudioShader;
      model.material.onBeforeCompile(shader, {} as T.WebGLRenderer);
      const bones = shader.uniforms.crewBones.value as T.DataTexture;
      expect(shader.vertexShader).toContain('crewTransform');
      expect(shader.fragmentShader).toContain('HumanFace face');
      expect(bones.image.width).toBe(60);
      const before = bones.version;
      set.update(camera, 'high', 2, null);
      expect(bones.version).toBe(before);
      set.update(camera, 'ultra', 2, null);
      expect(visible()).toBe(20);
      expect(bones.version).toBeGreaterThan(before);
      set.update(camera, 'ultra', 2, new T.Vector3(0, 1, -5));
      const matrix = new T.Matrix4();
      for (const mesh of actors)
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          const p = new T.Vector3().setFromMatrixPosition(matrix);
          expect(Math.hypot(p.x, p.z + 5)).toBeGreaterThanOrEqual(4.2);
        }
      camera.position.set(1200, 7, 0);
      camera.updateMatrixWorld();
      set.update(camera, 'high', 3, null);
      expect(set.root.visible).toBe(false);
    } finally {
      set.dispose();
    }
    expect(set.root.children).toHaveLength(0);
  });
});
