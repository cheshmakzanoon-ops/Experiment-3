import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { MotocrossAxles } from '../src/rendering/offroad/motocross-axles.ts';
import { mxCradleRail, mxSumpFasteners, mxSumpReturn } from '../src/rendering/offroad/mx-engine-cradle.ts';
import { VEHICLES } from '../src/simulation/vehicles.ts';

function inspect(g: T.BufferGeometry) {
  const index = g.index!, p = g.getAttribute('position');
  const edges = new Map<string, number>();
  let volume = 0;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(p, index.getX(i));
    b.fromBufferAttribute(p, index.getX(i + 1));
    c.fromBufferAttribute(p, index.getX(i + 2));
    for (const [first, next] of [[a, b], [b, c], [c, a]]) {
      const key = [first.toArray().join(','), next.toArray().join(',')].sort().join('|');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    volume += a.dot(b.cross(c)) / 6;
  }
  expect(new Set(edges.values())).toEqual(new Set([2]));
  expect(volume).toBeGreaterThan(0);
  expect(Object.values(g.attributes).every(v => [...v.array].every(Number.isFinite))).toBe(true);
  return index.count / 3;
}

describe('MX frame and sump protection', () => {
  it.each(['mx250', 'mx450', 'sm450'])('%s cradle is closed, follows the sump and retains static clearance', id => {
    const def = VEHICLES[id], head = MotocrossAxles.of(def).head;
    for (const detail of ['high', 'mid', 'far'] as const) {
      for (const side of [-1, 1]) {
        const rail = mxCradleRail(side, head, id === 'mx250', detail);
        try {
          const triangles = inspect(rail);
          expect(triangles).toBeLessThan(detail === 'high' ? 360 : 130);
          expect(rail.boundingBox!.min.y).toBeGreaterThan(-0.528);
          expect(rail.boundingBox!.min.y).toBeLessThan(-0.5);
          expect(def.bike!.cgHeight + rail.boundingBox!.min.y).toBeGreaterThan(0.29);
        } finally {
          rail.dispose();
        }
      }
    }
  });

  it('opens drainage slots through both skins, retaining solid landings for both bolts', () => {
    const mat = new T.MeshBasicMaterial();
    for (const side of [-1, 1]) {
      const g = mxSumpReturn(side, 'high'), mesh = new T.Mesh(g, mat);
      try {
        expect(inspect(g)).toBeLessThan(240);
        for (const point of mxSumpFasteners(side)) {
          const origin = point.clone();
          origin.x += side * 0.1;
          const ray = new T.Raycaster(origin, new T.Vector3(-side, 0, 0));
          expect(ray.intersectObject(mesh)[0]?.distance).toBeCloseTo(0.1, 4);
        }
        const p = g.getAttribute('position');
        for (const i of [2, 4, 6]) {
          const centre = new T.Vector3();
          for (const k of [0, 1, 11, 12]) centre.add(new T.Vector3().fromBufferAttribute(p, 22 + i + k));
          centre.multiplyScalar(0.25);
          centre.x += side * 0.1;
          const ray = new T.Raycaster(centre, new T.Vector3(-side, 0, 0));
          expect(ray.intersectObject(mesh)).toHaveLength(0);
        }
      } finally {
        g.dispose();
      }
    }
    mat.dispose();
  });
});
