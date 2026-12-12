import { portGardens } from '../src/rendering/open-world/port-gardens.ts';
import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { Buildings } from '../src/rendering/open-world/buildings.ts';
import { HorizonDressing } from '../src/rendering/open-world/horizon-dressing.ts';
import { portTerraces, terraceParasol } from '../src/rendering/open-world/port-terraces.ts';
import { portReturns, shopCanopy, windowArch } from '../src/rendering/open-world/port-canopies.ts';
import { ROTOR_TAG, MANSARD_TAG, streetMansard } from '../src/rendering/open-world/rooftops.ts';
import { studioUniforms } from '../src/rendering/studio/studio-frame.ts';
import type { StudioShader } from '../src/rendering/studio/shader-hooks.ts';
import { carvedGroundHeight } from '../src/simulation/open-world/ground-height.ts';
import {
  regionStructures,
  StructureGrid,
  type Structure,
} from '../src/simulation/open-world/placement.ts';
import { roadCandidates } from '../src/simulation/open-world/road-network.ts';
import { openWorld } from '../src/simulation/open-world/world.ts';

const house: Structure = {
  kind: 'house',
  x: 0,
  z: 0,
  heading: 0,
  hx: 5.4,
  hz: 4,
  base: 0,
  height: 6.6,
  style: 41711,
  floors: 2,
};

const block = (buildings: Buildings) =>
  buildings.root.children.find((node) => node.name.startsWith('Buildings ')) as T.Mesh;

describe('Port Ilse architecture', () => {
  it('uses non-degenerate metric gable coordinates and a solid street entrance below the eaves', () => {
    const b = new Buildings([house]);
    try {
      const mesh = block(b);
      const g = mesh.geometry;
      const facade = g.getAttribute('facade'),
        uv = g.getAttribute('uv'),
        p = g.getAttribute('position');
      let gables = 0;
      for (let i = 0; i < p.count; i++) {
        if (facade.getZ(i) !== -3 || p.getY(i) <= house.height + 0.1) continue;
        expect(uv.getY(i)).toBeCloseTo(p.getY(i), 5);
        expect(uv.getX(i - 1) - uv.getX(i - 2)).toBeCloseTo(2 * house.hz);
        expect(facade.getW(i)).toBeLessThanOrEqual(2);
        gables++;
      }
      expect(gables).toBe(2);
      const probe = new T.Raycaster(new T.Vector3(0, 1.5, 6), new T.Vector3(0, 0, -1));
      const hit = probe.intersectObject(mesh)[0]!;
      expect(hit.point.z).toBeGreaterThan(house.hz);
      expect(hit.point.z).toBeLessThan(house.hz + 0.3);
    } finally {
      b.dispose();
    }
  });

  it('turns each pitched rotor around its own shaft, leaving no extra skyline geometry', () => {
    const b = new Buildings([{ ...house, kind: 'shop', heading: 0.61 }]);
    try {
      const mesh = block(b);
      const g = mesh.geometry;
      const facade = g.getAttribute('facade'),
        uv = g.getAttribute('uv'),
        p = g.getAttribute('position');
      const xz = new T.Vector2();
      const centres: T.Vector2[] = [];
      for (let i = 0; i < p.count; i++) {
        if (facade.getZ(i) !== ROTOR_TAG) continue;
        xz.set(uv.getX(i), uv.getY(i));
        expect(xz.length()).toBeLessThan(0.421);
        centres.push(new T.Vector2(p.getX(i), p.getZ(i)).sub(xz));
      }
      expect(centres).toHaveLength(20);
      for (const c of centres) expect(c.distanceTo(centres[0])).toBeLessThan(0.00001);
      const shader = {
        uniforms: {},
        vertexShader: T.ShaderLib.standard.vertexShader,
        fragmentShader: T.ShaderLib.standard.fragmentShader,
      } as StudioShader;
      b.material.onBeforeCompile(shader, {} as T.WebGLRenderer);
      expect(shader.uniforms.studioTime).toBe(studioUniforms.studioTime);
      expect(shader.vertexShader).toContain('fanTurn * objectNormal.xz');
      const camera = new T.PerspectiveCamera(65, 1, 0.1, 5000);
      camera.position.z = 2300;
      camera.updateMatrixWorld();
      b.update(camera, 'high');
      for (let i = g.drawRange.start; i < g.drawRange.start + g.drawRange.count; i++)
        expect(facade.getZ(g.index!.getX(i))).not.toBe(ROTOR_TAG);
    } finally {
      b.dispose();
    }
  });
});

describe('Port Ilse terraces', () => {
  it('keeps every assembled terrace part inside its local block and out of the driving sightline', () => {
    const world = openWorld();
    const nearby = regionStructures(world).filter((s) => Math.hypot(s.x - 642, s.z + 2600) < 85);
    const set = new HorizonDressing(world, nearby);
    try {
      expect(set.stats.terraceTables).toBeGreaterThan(1);
      const meshes = set.root.children.filter(
        (o): o is T.Mesh => o instanceof T.Mesh && o.userData.horizonDetailKind === 'stone',
      );
      for (const mesh of meshes) {
        const extent = mesh.geometry.boundingBox!.getSize(new T.Vector3());
        expect(Math.max(extent.x, extent.y, extent.z)).toBeLessThan(280);
      }
      const ray = new T.Raycaster(new T.Vector3(635, 7.8, -2600), new T.Vector3(1, 0, 0), 0, 70);
      expect(ray.intersectObjects(meshes)).toHaveLength(0);
    } finally {
      set.dispose();
    }
  });

  it('seats the café rows on the actual paved returns clear of every street and building', () => {
    const world = openWorld();
    const buildings = regionStructures(world),
      occupied = new StructureGrid(buildings);
    const sites = portTerraces(world, buildings),
      query = roadCandidates();
    expect(sites.length).toBeGreaterThan(10);
    expect(sites.length).toBeLessThan(75);
    expect(
      sites.filter((s) => s.x > 645 && s.x < 661 && s.z > -2592 && s.z < -2575).length,
    ).toBeGreaterThanOrEqual(2);
    for (const site of sites) {
      const { x, y, z } = site;
      expect(occupied.blocks(x, z, 2.8)).toBe(false);
      expect(world.network.covering(x, z, NaN, 4.2, query)).toBe(0);
      expect(y).toBeCloseTo(carvedGroundHeight(world.carver, x, z), 5);
      expect(sites.some((s) => s !== site && Math.hypot(s.x - x, s.z - z) < 4.29)).toBe(false);
    }
  });
  it('pins the canvas frame and frees only the hanging scallops', () => {
    const g = terraceParasol(),
      p = g.getAttribute('position'),
      uv = g.getAttribute('uv');
    try {
      let free = 0;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 2.22) expect(uv.getY(i)).toBe(0);
        else {
          expect(uv.getY(i)).toBeGreaterThan(0.15);
          expect(uv.getY(i)).toBeLessThan(0.26);
          free++;
        }
      }
      expect(free).toBe(40);
      expect(g.index!.count / 3).toBeLessThan(200);
    } finally {
      g.dispose();
    }
  });
});

describe('Historic waterfront', () => {
  it.each([true, false])(
    'fits the raised key and individual stones between the sash and next storey (curved %s)',
    (curved) => {
      const g = windowArch(curved);
      try {
        g.computeBoundingBox();
        expect(g.index!.count / 3).toBe(70);
        expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
        expect(g.boundingBox!.max.y + 3.2 * 1.84 + 0.035).toBeLessThan(6.36);
        expect(g.boundingBox!.max.z).toBeCloseTo(0.151);
        const p = g.getAttribute('position'),
          n = g.getAttribute('normal');
        for (let i = 0; i < p.count; i++) {
          expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
        }
      } finally {
        g.dispose();
      }
    },
  );
  it('fits hipped slate roofs, capped dormers and vents to older blocks without degenerate faces', () => {
    const world = openWorld(),
      all = regionStructures(world);
    const older = all.filter(streetMansard);
    expect(older.length).toBeGreaterThan(50);
    expect(older.length).toBeLessThan(340);
    const s = older[0],
      b = new Buildings([s]);
    try {
      const mesh = block(b),
        g = mesh.geometry;
      const f = g.getAttribute('facade'),
        p = g.getAttribute('position'),
        n = g.getAttribute('normal');
      const a = new T.Vector3(),
        c = new T.Vector3(),
        d = new T.Vector3();
      let tiles = 0,
        dormers = 0;
      for (let i = 0; i < g.drawRange.count; i += 3) {
        const j = g.index!.getX(i);
        if (p.getY(j) <= s.base + s.height + 0.25 && f.getZ(j) !== MANSARD_TAG) continue;
        if (f.getZ(j) === MANSARD_TAG) tiles++;
        if (f.getZ(j) === -4) dormers++;
        a.fromBufferAttribute(p, j);
        c.fromBufferAttribute(p, g.index!.getX(i + 1)).sub(a);
        d.fromBufferAttribute(p, g.index!.getX(i + 2)).sub(a);
        expect(c.cross(d).length()).toBeGreaterThan(0.0001);
        expect(c.normalize().dot(a.fromBufferAttribute(n, j))).toBeGreaterThan(0.99);
      }
      expect(tiles).toBe(16);
      expect(dormers).toBeGreaterThanOrEqual(8);
    } finally {
      b.dispose();
    }
  });

  it('locates civic plaques on exposed streets and pins the canvas awnings above walking height', () => {
    const world = openWorld(),
      all = regionStructures(world);
    const { faces, streets } = portReturns(world, all);
    expect(streets).toHaveLength(8);
    const cafe = faces.find(
      (p) => Math.abs(p.centre.x - 660) < 2 && Math.abs(p.centre.z + 2585) < 4,
    );
    expect(cafe && streets[cafe.street].name).toBe('Harbour Front');
    for (const face of faces) {
      expect(face.bays).toBeGreaterThan(0);
      expect(
        face.centre.distanceTo(new T.Vector3(face.building.x, face.building.base, face.building.z)),
      ).toBeCloseTo(face.building.hx, 5);
    }
    const g = shopCanopy(0x427053, true);
    try {
      const p = g.getAttribute('position'),
        uv = g.getAttribute('uv');
      let free = 0;
      for (let i = 0; i < p.count; i++) {
        if (uv.getY(i) > 0) {
          free++;
          expect(p.getZ(i)).toBe(1);
          expect(p.getY(i) + 3.055 - 0.52).toBeGreaterThan(2.1);
        }
      }
      expect(free).toBe(33);
    } finally {
      g.dispose();
    }
  });
});

it('keeps planted bench islands on level, separate paved courts away from café furniture and shoulders', () => {
  const world = openWorld(),
    structures = regionStructures(world),
    grid = new StructureGrid(structures);
  const { faces } = portReturns(world, structures),
    tables = portTerraces(world, structures);
  const gardens = portGardens(world, structures, faces, tables);
  const query = roadCandidates();
  expect(gardens.length).toBeGreaterThan(12);
  expect(gardens.some((g) => g.x > 642 && g.x < 662 && g.z > -2592 && g.z < -2570)).toBe(true);
  for (const g of gardens) {
    expect(world.network.covering(g.x, g.z, NaN, 2.7, query)).toBe(0);
    expect(grid.blocks(g.x, g.z, 2.8)).toBe(false);
    expect(tables.every((t) => Math.hypot(t.x - g.x, t.z - g.z) > 3.9)).toBe(true);
    expect(g.y).toBeCloseTo(carvedGroundHeight(world.carver, g.x, g.z), 5);
  }
});
