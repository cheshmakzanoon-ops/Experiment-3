import { CylinderGeometry, Group, Vector3, type Material } from 'three';
import { box, mergeStatic, mesh, rod } from './geometry.ts';
import type { BroadcastSightlines } from './broadcast-sightlines.ts';

/** Register the actual opaque meshes, never the empty opening under a gantry.
 * Caller places the parent before construction, as with the venue builders. */
export function buildGantrySolids(
  parent: Group,
  beam: Material,
  concrete: Material,
  sightlines: BroadcastSightlines,
) {
  sightlines.add(box(parent, beam, 0, 6, 0, 22, 1.3, 0.5));
  for (const side of [-1, 1]) sightlines.add(box(parent, concrete, side * 10.8, 3, 0, 0.5, 6, 0.5));
}
export function buildControlTowerSolids(
  parent: Group,
  concrete: Material,
  glass: Material,
  roof: Material,
  sightlines: BroadcastSightlines,
) {
  // Separate batches keep the three original material submissions even when a
  // photo stage substitutes a single survey material for the complete tower.
  const shaft = new Group(),
    windows = new Group(),
    trim = new Group();
  parent.add(shaft, windows, trim);
  const base = box(shaft, concrete, 0, 6.15, 0, 6.6, 13.7, 6.6);
  sightlines.add(base);
  box(shaft, concrete, 0, -0.27, 0, 7, 0.86, 7);

  // Ribbon windows in deep reveals, a vertical service spine at each corner,
  // and ventilated fins to break the highlights on the exposed stairwell.
  for (let face = 0; face < 4; face++) {
    const panel = (
      group: Group,
      m: Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) => {
      const a = (face * Math.PI) / 2;
      const slab = box(
        group,
        m,
        x * Math.cos(a) + z * Math.sin(a),
        y,
        z * Math.cos(a) - x * Math.sin(a),
        w,
        h,
        d,
      );
      slab.rotation.y = a;
      return slab;
    };
    panel(shaft, concrete, 2.86, 6.49, 3.42, 1.05, 13, 0.31);
    panel(trim, roof, 2.42, 6.58, 3.6, 0.095, 12.84, 0.085);
    panel(windows, glass, -2.46, 6.45, 3.32, 0.78, 12.68, 0.085);
    for (let i = 0; i < 4; i++) {
      const y = 1.64 + i * 3.09;
      panel(windows, glass, 0.12, y, 3.35, 4.1, 1.57, 0.12);
      panel(trim, roof, 0.12, y + 0.88, 3.64, 4.49, 0.115, 0.84);
      panel(trim, roof, 0.12, y - 0.82, 3.42, 4.36, 0.09, 0.26);
      for (const x of [-1.93, -0.65, 0.89, 2.17]) panel(trim, roof, x, y, 3.46, 0.07, 1.58, 0.15);
      for (const rise of [-0.53, -0.25, 0.03, 0.31, 0.59])
        panel(trim, roof, -2.46, y + rise, 3.54, 0.84, 0.048, 0.35).rotateX(-0.29);
    }
    // Entrance to the stair core on the pit side.
    if (face === 3) {
      panel(windows, glass, 0.12, 1.36, 3.61, 2.06, 2.47, 0.08);
      for (const x of [-0.93, 0.12, 1.17]) panel(trim, roof, x, 1.36, 3.68, 0.07, 2.48, 0.1);
    }
  }

  // The glazed observation deck rakes outwards under a faceted canopy.
  // Capture only its solid roof. The open catwalk, framing and mast should
  // never occlude the broadcast sightline through the window ribbon.
  const sides = 12;
  const ring = (
    group: Group,
    material: Material,
    y: number,
    height: number,
    r0: number,
    r1 = r0,
  ) => {
    // Give each pane a constant normal. A smooth cylinder would bend the
    // reflected sky and sweep the whole virtual room across a single pane.
    const source = new CylinderGeometry(r1, r0, height, sides);
    const g = source.toNonIndexed();
    source.dispose();
    g.computeVertexNormals();
    return mesh(group, g, material, 0, y, 0);
  };
  ring(shaft, concrete, 12.91, 0.52, 4.65, 4.96);
  ring(trim, roof, 13.22, 0.16, 4.98);
  ring(windows, glass, 14.97, 3.38, 3.76, 4.53);
  ring(trim, roof, 16.67, 0.18, 4.71, 4.98);
  sightlines.add(ring(trim, roof, 17, 0.27, 4.98));
  ring(windows, glass, 16.81, 0.11, 4.91);
  ring(trim, roof, 17.26, 0.29, 4.65, 4.12);
  const at = (i: number, radius: number, y: number) => {
    const angle = (i * 2 * Math.PI) / sides;
    return new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  };
  for (let i = 0; i < sides; i++) {
    for (const j of [i, i + 0.5]) {
      const scale = j === i ? 1 : Math.cos(Math.PI / sides);
      rod(trim, roof, at(j, 3.78 * scale, 13.3), at(j, 4.56 * scale, 16.6), j === i ? 0.075 : 0.04);
    }
    rod(trim, roof, at(i, 4.86, 13.28), at(i, 4.86, 14.39), 0.028);
    for (const h of [13.87, 14.39]) rod(trim, roof, at(i, 4.86, h), at(i + 1, 4.86, h), 0.024);
  }
  // Roof-mounted timing aerials, with independent stanchions and tie bars.
  for (const [x, h] of [
    [-0.98, 3.46],
    [1.25, 1.97],
  ]) {
    box(trim, roof, x, 17.55, 0, 0.55, 0.37, 0.55);
    rod(trim, roof, new Vector3(x, 17.68, 0), new Vector3(x, 17.68 + h, 0), 0.048);
    for (const sign of [-1, 1]) {
      rod(trim, roof, new Vector3(x, 17.39, sign * 0.8), new Vector3(x, 18.64, 0), 0.031);
      if (h > 3) box(trim, roof, x, 19.77, sign * 0.28, 0.21, 0.85, 0.17);
    }
    if (h > 3) box(trim, roof, x, 19.69, 0, 0.09, 0.09, 0.65);
  }
  for (const [group, name] of [
    [shaft, 'concrete core'],
    [windows, 'observation glazing'],
    [trim, 'sunshades and aerials'],
  ] as const) {
    mergeStatic(group);
    const batch = group.children[0];
    batch.name = 'Race control ' + name;
    parent.add(batch);
    parent.remove(group);
  }
}
