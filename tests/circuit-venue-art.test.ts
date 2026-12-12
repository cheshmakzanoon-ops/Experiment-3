import * as T from 'three';
import { expect, it } from 'vitest';
import { AUREL, VELLAMAR } from '../src/simulation/circuits.ts';
import { Track, trackPoint } from '../src/simulation/track.ts';
import { CrowdCluster } from '../src/rendering/crowd.ts';
import { FLAG_BEARER, FLAG_ARM_GLSL } from '../src/rendering/spectator-flag-grip.ts';
import { gpSpectatorFlagMaterial } from '../src/rendering/gp-spectator-flags.ts';
import { buildCrowdFlags } from '../src/rendering/studio/crowd-flags.ts';
import { buildControlTowerSolids } from '../src/rendering/race-structures.ts';
import { BroadcastSightlines } from '../src/rendering/broadcast-sightlines.ts';
import { paddockMaterials } from '../src/rendering/paddock-detail.ts';
import { buildPitTimingDesks } from '../src/rendering/pit-timing-desks.ts';
import { PhotoForest } from '../src/rendering/vegetation/forest.ts';
import type { VegetationLibrary } from '../src/rendering/vegetation/library.ts';
import { photoPlants } from '../src/rendering/vegetation/planting.ts';
import { SPECIES } from '../src/rendering/vegetation/species.ts';

function shaderFor(m: T.Material, kind: 'standard' | 'depth' | 'distanceRGBA' = 'standard') {
  const shader = { ...T.ShaderLib[kind], uniforms: {} } as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}

// Measure the actual authored right hand, rather than testing the attachment
// against the same constants used to construct it.
function palm(geometry: T.BufferGeometry, seat: number) {
  const tags = geometry.getAttribute('crowdPerson');
  const surface = geometry.getAttribute('crowdSurface');
  const style = geometry.getAttribute('spectatorStyle');
  const position = geometry.getAttribute(style.getZ(seat) ? 'standingPosition' : 'position');
  const phase = geometry.getAttribute('spectatorPhase').getX(seat);
  const centre = new T.Vector3();
  let n = 0;
  for (let i = 0; i < position.count; i++) {
    if (tags.getX(i) !== 2 || tags.getZ(i) !== 3 || surface.getY(i) <= 0.915) continue;
    centre.add(new T.Vector3().fromBufferAttribute(position, i));
    n++;
  }
  expect(n).toBeGreaterThan(0);
  centre.divideScalar(n);
  centre.y = 0.1 + (centre.y - 0.1) * style.getY(seat);
  centre.x += (centre.y - 0.12) * (((phase * 1.93) % 1) - 0.5) * 0.09;
  centre.z *= style.getX(seat);
  return centre;
}

it('anchors waving flags in the selected palms across cluster, build, stance and LOD boundaries', () => {
  const seats = Array.from({ length: 26 }, (_, i) =>
    new T.Matrix4()
      .makeRotationY(0.21 * i)
      .scale(new T.Vector3(1.06, 1.06, 1.06))
      .setPosition(2, 0, i * 0.62),
  );
  const m = new T.MeshStandardMaterial();
  const rows = [0, 1].map((i) => {
    const part = seats.slice(13 * i, 13 * i + 13);
    return new CrowdCluster(
      part,
      part.map(() => new T.Color()),
      821 + i,
      m,
      i,
      0,
      i === 1,
      1,
    );
  });
  const cloth = gpSpectatorFlagMaterial();
  const flags = buildCrowdFlags(
    seats,
    0,
    cloth,
    true,
    rows.map((r) => r.levels[0]),
  )!;
  try {
    expect(flags.count).toBe(2);
    expect(shaderFor(cloth).vertexShader).toContain(FLAG_ARM_GLSL);
    const grips = flags.geometry.getAttribute('supporterGrip');
    for (const [i, row] of rows.entries()) {
      const at = new T.Matrix4();
      flags.getMatrixAt(i, at);
      const grip = new T.Vector3().fromBufferAttribute(grips, i).applyMatrix4(at);
      for (const [lod, mesh] of row.levels.entries()) {
        const g = mesh.geometry;
        const style = g.getAttribute('spectatorStyle');
        expect(style.getW(0)).toBe(FLAG_BEARER);
        expect(style.getW(1)).toBeLessThan(FLAG_BEARER);
        expect(grips.getW(i)).toBe(g.getAttribute('spectatorPhase').getX(0));
        if (lod === 3) continue;
        expect(grip.distanceTo(palm(g, 0).applyMatrix4(seats[13 * i]))).toBeLessThan(0.012);
        for (const [material, kind] of [
          [mesh.material as T.Material, 'standard'],
          [mesh.customDepthMaterial!, 'depth'],
          [mesh.customDistanceMaterial!, 'distanceRGBA'],
        ] as const) {
          const shader = shaderFor(material, kind).vertexShader;
          expect(shader).toContain(FLAG_ARM_GLSL);
          expect(shader).toContain('crowdYaw(attention - chestYaw)');
          if (lod < 2) {
            expect(shader).toContain('mat3 jointTurn = audienceTurn();');
            expect(shader.indexOf('#define GP_CROWD_GAZE')).toBeLessThan(
              shader.indexOf('float crowdFocus()'),
            );
          }
        }
      }
    }
  } finally {
    for (const row of rows)
      for (const mesh of row.levels) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
        mesh.customDepthMaterial?.dispose();
        mesh.customDistanceMaterial?.dispose();
        mesh.dispose();
      }
    flags.geometry.dispose();
    flags.dispose();
    cloth.dispose();
    m.dispose();
  }
});

it.each([AUREL, VELLAMAR])(
  'keeps all $short timing equipment clear of both lanes and the A24 station',
  (circuit) => {
    const t = new Track('clear', false, undefined, circuit),
      q = trackPoint();
    const m = paddockMaterials(),
      sign = new T.MeshStandardMaterial();
    const row = buildPitTimingDesks(t, m, sign);
    let triangles = 0,
      pit = Infinity,
      road = Infinity,
      command = Infinity;
    for (const mesh of row.children as T.Mesh[]) {
      const g = mesh.geometry,
        pos = g.getAttribute('position');
      triangles += g.index!.count / 3;
      for (let i = 0; i < pos.count; i++) {
        const l = t.nearest(pos.getX(i), pos.getZ(i), q);
        pit = Math.min(pit, t.pitOffset(q.s) - 3.6 - l);
        road = Math.min(road, l - (q.width + 4));
        command = Math.min(command, Math.abs(q.s - 106));
      }
      g.dispose();
    }
    [...Object.values(m), sign].forEach((mat) => mat.dispose());
    expect(pit).toBeGreaterThan(1);
    expect(road).toBeGreaterThan(2);
    expect(command).toBeGreaterThan(12);
    expect(row.children.length).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThan(3600);
  },
);

it('keeps a three-batch tower with a raked observation deck, windscreen reflections and rooftop aerials', () => {
  const m = paddockMaterials(),
    g = new T.Group();
  buildControlTowerSolids(g, m.concrete, m.glass, m.cladding, new BroadcastSightlines());
  const meshes = g.children as T.Mesh[];
  expect(meshes).toHaveLength(3);
  expect(meshes.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0)).toBeLessThan(6000);
  expect(new T.Box3().setFromObject(g).max.y).toBeGreaterThan(20);
  const windows = meshes.find((mesh) => mesh.material === m.glass)!;
  const hit = (y: number) =>
    new T.Raycaster(new T.Vector3(-8, y, 0.35), new T.Vector3(1, 0, 0)).intersectObject(windows)[0]
      .point.x;
  expect(hit(13.5) - hit(16.3)).toBeGreaterThan(0.5);
  expect(shaderFor(m.glass).fragmentShader).toContain('glassTilt');
  meshes.forEach((mesh) => mesh.geometry.dispose());
  Object.values(m).forEach((mat) => mat.dispose());
});

it('uses stable root, lean and crown width for trunks, cards and distant trees', () => {
  const geometry = new T.PlaneGeometry(1, 1),
    m = new T.MeshStandardMaterial();
  const species = {
    id: SPECIES.linden,
    info: { height: 10 },
    cards: geometry,
    trunk: geometry,
    impostor: geometry,
    cardMaterial: m,
    barkMaterial: m,
    impostorMaterial: m,
  };
  const library = {
    get: () => species,
    available: new Set([species.id]),
  } as unknown as VegetationLibrary;
  const trees = Array.from({ length: 12 }, (_, i) => ({
    x: i * 6,
    y: 0,
    z: 8,
    height: 10,
    width: 8,
    yaw: 1,
  }));
  const planted = () => photoPlants(trees, library, 'green', undefined, true);
  const plants = planted();
  expect(plants).toEqual(planted());
  expect(new Set(plants.map((p) => p.spread)).size).toBe(trees.length);
  expect(photoPlants(trees, library, 'green')[0].lean).toBeUndefined();
  const forest = new PhotoForest(library);
  forest.add(plants, { label: 'Test', shadows: true });
  const parts = forest.root.children as T.InstancedMesh[];
  expect(parts).toHaveLength(3);
  const matrix = new T.Matrix4();
  for (const [i, p] of plants.entries()) {
    parts[0].getMatrixAt(i, matrix);
    const root = new T.Vector3().setFromMatrixPosition(matrix);
    expect(root.distanceTo(new T.Vector3(trees[i].x, -0.12, trees[i].z))).toBeLessThan(0.001);
    const scale = new T.Vector3().setFromMatrixScale(matrix);
    expect(scale.x / scale.y).toBeCloseTo(p.spread!, 5);
    const up = new T.Vector3(0, 1, 0).transformDirection(matrix);
    expect(up.y).toBeCloseTo(Math.cos(p.lean!), 5);
  }
  for (const part of parts)
    expect(part.instanceMatrix.array).toEqual(parts[0].instanceMatrix.array);
  forest.dispose();
  geometry.dispose();
  m.dispose();
});
