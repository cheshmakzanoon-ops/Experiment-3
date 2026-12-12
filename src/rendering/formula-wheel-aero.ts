import * as T from 'three';
import { aeroPlate } from './bodywork.ts';
import type { CarDetail } from './car-floor.ts';
import { uprightSocketX } from './car-assembly.ts';
import { mesh } from './geometry.ts';

/** A curved front deflector following the inboard shoulder. Each section
 * starts on the pressure face and wraps up around a rolled inner fence.
 * The leading and trailing tips curl away from the tyre. The free radius
 * includes room for the unloaded, hot and centrifugally grown tread. */
export function shoulderDeflector(side: -1 | 1, detail: CarDetail) {
  const steps = detail === 'high' ? 22 : detail === 'mid' ? 12 : 6;
  const profile =
    detail === 'high'
      ? [
          [-0.042, 0.358],
          [-0.03, 0.354],
          [0.055, 0.354],
          [0.079, 0.357],
          [0.077, 0.36],
          [0.049, 0.363],
          [-0.027, 0.366],
          [-0.036, 0.382],
          [-0.041, 0.381],
        ]
      : [
          [-0.04, 0.358],
          [0.076, 0.355],
          [0.073, 0.361],
          [-0.03, 0.366],
          [-0.038, 0.38],
        ];
  const n = profile.length;
  const vertices: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const add = (a: number, b: number, c: number) =>
    side > 0 ? indices.push(a, b, c) : indices.push(a, c, b);
  const at = (i: number, j: number) => {
    const t = i / steps,
      edge = 2 * t - 1;
    const [width, radius] = profile[j];
    const a = -1.02 + t * 1.73 + width * 0.9;
    // The synthetic zero-contact path adds up to 22 mm to the free
    // radius. Preserve daylight above its 357 mm bounding cylinder.
    const r = radius + 0.012 + 0.011 * edge ** 4;
    vertices.push(
      side * (-0.155 + width * (1 - 0.29 * edge ** 4)),
      r * Math.cos(a),
      r * Math.sin(a),
    );
    uv.push((width + 0.042) * 6, t);
  };
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j < n; j++) {
      at(i, j);
      if (i === 0) continue;
      const a = (i - 1) * n + j,
        b = (i - 1) * n + ((j + 1) % n);
      add(a, b, a + n);
      add(a + n, b, b + n);
    }
  // Split end-cap normals for a thin, square-cut edge.
  const cap = T.ShapeUtils.triangulateShape(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    [],
  );
  for (const i of [0, steps]) {
    const start = vertices.length / 3;
    for (let j = 0; j < n; j++) at(i, j);
    for (const [a, b, c] of cap)
      if (i === 0) add(start + a, start + c, start + b);
      else add(start + a, start + b, start + c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export const TIE_ARM = 0.072;

/** Attachment, control arm and vane are fixed to the upright. Keeping the
 * wheel's outside shoulder free lets it slide out axially during service.
 * All fold into the two existing carrier batches, including reduced cars. */
export function mountCarrierHardware(
  group: T.Group,
  front: boolean,
  side: -1 | 1,
  detail: CarDetail,
  carbon: T.Material,
  alloy: T.Material,
) {
  const x = uprightSocketX(front, side);
  const arm = front ? 1 : -1;
  const ear = mesh(
    group,
    new T.CylinderGeometry(0.014, 0.014, 0.031, detail === 'high' ? 10 : 5),
    alloy,
    x,
    0.014 * arm,
    TIE_ARM * arm,
  );
  ear.rotation.z = Math.PI / 2;
  const lever = mesh(
    group,
    new T.BoxGeometry(0.024, 0.018, TIE_ARM),
    alloy,
    x,
    0.014 * arm,
    TIE_ARM * arm * 0.5,
  );
  lever.rotation.x = -0.08;
  if (!front) return;
  mesh(group, shoulderDeflector(side, detail), carbon);
  const bracket =
    detail === 'high'
      ? ([
          [-0.036, 0.025],
          [0.031, 0.027],
          [0.017, 0.098],
          [-0.039, 0.232],
          [0.048, 0.308],
          [0.096, 0.359],
          [0.047, 0.369],
          [-0.07, 0.286],
          [-0.122, 0.35],
          [-0.182, 0.323],
          [-0.089, 0.219],
          [-0.042, 0.089],
        ] as const)
      : ([
          [-0.037, 0.025],
          [0.03, 0.027],
          [-0.085, 0.359],
          [-0.15, 0.333],
        ] as const);
  mesh(group, aeroPlate(bracket, 0.009), carbon, x);
  if (detail !== 'high') return;
  for (const [y, z] of [
    [0.063, 0],
    [0.226, -0.067],
  ]) {
    const cap = mesh(
      group,
      new T.CylinderGeometry(0.008, 0.008, 0.005, 6),
      alloy,
      x - side * 0.008,
      y,
      z,
    );
    cap.rotation.z = Math.PI / 2;
  }
}

/** Turned, hollow drive flange. It stays with the bell when the rim
 * withdraws. The outboard pilot has 2 mm clearance through the 48 mm
 * bore of the removable centre lock. Cross section is (r, axle), metres. */
export function driveFlange(side: -1 | 1, half: number) {
  const section = [
    [0.019, -0.1],
    [0.034, -0.118],
    [0.044, -0.074],
    [0.059, -0.04],
    [0.072, -0.011],
    [0.085, -0.008],
    [0.085, 0.004],
    [0.079, 0.008],
    [0.052, 0.011],
    [0.042, 0.018],
    [0.033, 0.03],
    [0.022, 0.045],
    [0.022, half - 0.019],
    [0.02, half - 0.016],
    [0.022, half - 0.013],
    [0.022, half + 0.046],
    [0.02, half + 0.049],
    [0.014, half + 0.049],
    [0.013, half + 0.046],
    [0.013, half + 0.016],
    [0.019, -0.1],
  ];
  return new T.LatheGeometry(
    section.map(([r, x]) => new T.Vector2(r, x)),
    18,
  ).rotateZ((-side * Math.PI) / 2);
}

/** Captive six-point fasteners on the rotating drive flange are exposed
 * when the wheel comes off. Their bases enter the turned outer shoulder. */
export function mountDriveFlange(group: T.Group, side: -1 | 1, half: number, metal: T.Material) {
  mesh(group, driveFlange(side, half), metal);
  for (let k = 0; k < 6; k++) {
    const angle = (k * Math.PI) / 3;
    const head = mesh(
      group,
      new T.CylinderGeometry(0.0055, 0.0064, 0.0065, 6),
      metal,
      side * 0.011,
      0.066 * Math.cos(angle),
      0.066 * Math.sin(angle),
    );
    head.rotation.z = (-side * Math.PI) / 2;
  }
}
