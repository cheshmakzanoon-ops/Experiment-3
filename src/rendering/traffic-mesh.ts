import * as T from 'three';
export type Point = readonly [number, number, number];
export type Parts = T.BufferGeometry[];

export function add(parts: Parts, geometry: T.BufferGeometry, tint: number) {
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const color = new T.Color(tint),
    colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  parts.push(g);
}
export function patch(parts: Parts, points: Point[], index: number[], tint: number, pane?: Point[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(index);
  if (pane) g.setAttribute('trafficPane', new T.Float32BufferAttribute(pane.flat(), 3));
  g.computeVertexNormals();
  add(parts, g, tint);
}
export function face(parts: Parts, points: Point[], outward: Point, tint: number) {
  const a = new T.Vector3(...points[0]),
    b = new T.Vector3(...points[1]),
    c = new T.Vector3(...points[2]);
  const reverse =
    b
      .sub(a)
      .cross(c.sub(a))
      .dot(new T.Vector3(...outward)) < 0;
  const index: number[] = [];
  for (let i = 1; i < points.length - 1; i++)
    index.push(0, reverse ? i + 1 : i, reverse ? i : i + 1);
  patch(parts, points, index, tint);
}
export function box(
  parts: Parts,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  l: number,
  tint: number,
) {
  add(parts, new T.BoxGeometry(w, h, l).translate(x, y, z), tint);
}
export function merge(parts: Parts) {
  const count = parts.reduce((sum, g) => sum + g.getAttribute('position').count, 0),
    out = new T.BufferGeometry();
  const attributes = ['position', 'normal', 'color'];
  if (parts.some((g) => g.hasAttribute('trafficPane'))) attributes.push('trafficPane');
  for (const name of attributes) {
    const values = new Float32Array(count * 3);
    let offset = 0;
    for (const g of parts) {
      if (g.hasAttribute(name)) values.set(g.getAttribute(name).array as Float32Array, offset);
      offset += g.getAttribute('position').count * 3;
    }
    out.setAttribute(name, new T.BufferAttribute(values, 3));
  }
  for (const g of parts) g.dispose();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
