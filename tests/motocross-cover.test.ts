import * as T from 'three';
import { expect, it } from 'vitest';
import { mxPaddingGeometry } from '../src/rendering/offroad/mx-padding.ts';

it('pulls the foam in under both straps without opening seams or reversing the authored normals', () => {
  const g = mxPaddingGeometry();
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), index = g.index!;
  const at = (i: number) => new T.Vector3().fromBufferAttribute(p, i);
  try {
    const edges = new Map<string, number>();
    const high = [0, 0], wide = [0, 0];
    let reversed = 0;
    for (let i = 0; i < index.count; i += 3) {
      const vertices = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const [a, b, c] = vertices.map(at);
      const face = b.sub(a).cross(c.sub(a)).normalize();
      const direction = new T.Vector3();
      for (const [j, v] of vertices.entries()) {
        const normal = new T.Vector3().fromBufferAttribute(n, v);
        direction.add(normal);
        const here = at(v), next = at(vertices[(j + 1) % 3]);
        const key = [here.toArray().join(','), next.toArray().join(',')].sort().join('|');
        edges.set(key, (edges.get(key) ?? 0) + 1);
        if (Math.abs(Math.abs(here.z) - 0.81) < 0.015) {
          const end = here.z < 0 ? 0 : 1;
          high[end] = Math.max(high[end], here.y);
          wide[end] = Math.max(wide[end], Math.abs(here.x));
        }
      }
      if (face.dot(direction) < 0) reversed++;
    }
    expect(reversed).toBe(0);
    expect(new Set(edges.values())).toEqual(new Set([2]));
    for (const end of [0, 1]) {
      expect(high[end]).toBeGreaterThan(0.22);
      expect(high[end]).toBeLessThan(0.266);
      expect(wide[end]).toBeGreaterThan(0.27);
      expect(wide[end]).toBeLessThan(0.322);
    }
  } finally {
    g.dispose();
  }
});
