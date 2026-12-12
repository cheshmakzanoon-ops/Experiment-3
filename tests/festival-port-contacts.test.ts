import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { courtFootprints, courtGeometry } from '../src/rendering/open-world/port-contacts.ts';
import { DRAIN_START, drainChannel } from '../src/rendering/open-world/street-drains.ts';
import { streetCanopy } from '../src/rendering/open-world/vegetation.ts';
import { streetTrees } from '../src/simulation/open-world/street-trees.ts';
import { carvedGroundHeight } from '../src/simulation/open-world/ground-height.ts';
import { openWorld } from '../src/simulation/open-world/world.ts';

it('retains a stable tree profile at every simulated well with limited low trunk lean', () => {
  const forms = streetTrees(openWorld().network).sites.map((s) => streetCanopy(s.x, s.z, s.height));
  expect(new Set(forms.map((s) => s.species)).size).toBe(3);
  expect(Math.min(...forms.map((s) => s.height))).toBeLessThan(5.1);
  expect(Math.max(...forms.map((s) => s.height))).toBeGreaterThan(7.3);
  for (const tree of forms) {
    expect(Math.abs(Math.sin(tree.lean) * 1.6)).toBeLessThan(0.129);
    expect(tree.spread).toBeLessThan(1.16);
    expect(tree.spread).toBeGreaterThan(0.72);
  }
});

describe('Port Ilse cast-iron slot drains', () => {
  it.each([-1, 1])(
    'keeps the frame flush and cuts a real bed under eleven bearing bars on side %i',
    (side) => {
      const xyz: number[] = [],
        indices: number[] = [];
      const batch = {
        vertex(x: number, y: number, z: number) {
          xyz.push(x, y, z);
          return xyz.length / 3 - 1;
        },
        quad(a: number, b: number, c: number, d: number) {
          indices.push(a, c, b, b, c, d);
        },
      };
      const h = (x: number, s: number) => 4 + s * 0.03 - x * 0.05;
      const at = (x: number, s: number) => new T.Vector3(x * side, h(x, s), s);
      const corners = [at(0, 0), at(0.14, 0), at(0, 10), at(0.14, 10)] as const;
      expect(drainChannel(batch, side, 0, DRAIN_START + 0.12, ...corners)).toBe(false);
      expect(indices).toHaveLength(0);
      expect(drainChannel(batch, side, 0, 10, ...corners)).toBe(true);
      const g = new T.BufferGeometry().setIndex(indices);
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
      const mesh = new T.Mesh(g, new T.MeshBasicMaterial());
      const level = (x: number, s: number) => {
        const cast = new T.Raycaster(new T.Vector3(x * side, 6, s), new T.Vector3(0, -1, 0));
        const hit = cast.intersectObject(mesh, false)[0];
        expect(hit?.face?.normal.y).toBeGreaterThan(0.99);
        return hit.point.y - h(x, s);
      };
      try {
        expect(indices.length / 3).toBeLessThan(100);
        const pitch = 0.568 / 12;
        for (let j = -5; j <= 5; j++) {
          const s = DRAIN_START + j * pitch;
          expect(level(0.07, s)).toBeCloseTo(0, 5);
          expect(level(0.07, s + 0.5 * pitch)).toBeCloseTo(-0.027, 5);
          expect(level(0.012, s + 0.5 * pitch)).toBeCloseTo(0, 5);
        }
        expect(level(0.07, DRAIN_START - 0.4)).toBeCloseTo(0, 5);
      } finally {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  );
});

it('clips a rotated canopy and chair contacts to the same 4 m pavement triangles as the tyres', () => {
  const world = openWorld();
  const masks = courtFootprints(
    [{ x: 655.83, z: -2588.25, y: 0, yaw: 0.21, shade: 0x497275 }],
    [],
    [],
    [],
  );
  expect(masks).toHaveLength(5);
  const g = courtGeometry(world.carver, masks),
    p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  try {
    expect(g.index!.count / 3).toBeLessThan(106);
    for (let i = 0; i < p.count; i++) {
      expect(Math.abs(uv.getX(i))).toBeLessThanOrEqual(1.00001);
      expect(Math.abs(uv.getY(i))).toBeLessThanOrEqual(1.00001);
    }
    const get = (k: number) => new T.Vector3().fromBufferAttribute(p, g.index!.getX(k));
    let area = 0;
    for (let i = 0; i < g.index!.count; i += 3) {
      const a = get(i),
        b = get(i + 1),
        c = get(i + 2);
      const mid = a
        .clone()
        .add(b)
        .add(c)
        .multiplyScalar(1 / 3);
      expect(mid.y - carvedGroundHeight(world.carver, mid.x, mid.z)).toBeCloseTo(0.004, 4);
      const up = b.sub(a).cross(c.sub(a)).y;
      expect(up).toBeGreaterThanOrEqual(-1e-6);
      area += up * 0.5;
    }
    expect(area).toBeCloseTo(
      masks.reduce((area, m) => area + m.depth * m.width, 0),
      2,
    );
  } finally {
    g.dispose();
  }
});
