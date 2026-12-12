import * as T from 'three';
import { aeroPlate, sampleBody, sculptedLoft, type BodySection } from './bodywork.ts';
import { FRONT_SURFACES, wingSurfacePoint } from './car-architecture.ts';
import { FLOOR_STATIONS, FLOOR_THICKNESS, type CarDetail } from './car-floor.ts';
import { box, mesh, rod } from './geometry.ts';

/** The bulkhead, lower tub and transaxle form a continuous spine from the
 * splitter to the crash structure. The underside lands inside the 12 mm floor
 * laminate. Keep both venturi throats open on either side of the keel. */
const KEEL: readonly BodySection[] = [
  [-2.126, -0.314, 0.052, 0.068],
  [-2.035, -0.302, 0.086, 0.086],
  [-1.918, -0.264, 0.119, 0.136],
  [-1.74, -0.247, 0.148, 0.156],
  [-1.45, -0.243, 0.177, 0.161],
  [-1.02, -0.23, 0.235, 0.174],
  [-0.62, -0.305, 0.293, 0.099],
  [-0.15, -0.317, 0.304, 0.085],
  [0.22, -0.312, 0.277, 0.085],
  [0.47, -0.244, 0.215, 0.136],
  [0.675, -0.229, 0.119, 0.137],
  [0.844, -0.212, 0.076, 0.127],
  [0.923, -0.207, 0.057, 0.122],
  [1.087, -0.17, 0.034, 0.087],
  [1.27, -0.139, 0.021, 0.053],
  [1.457, -0.123, 0.011, 0.026],
];

/** Mirror the authored floor's Hermite stations, in positive half-height
 * coordinates for sampleBody. The fences seat in the skin even where a
 * tunnel underneath raises their base. */
const FLOOR_PROFILE: readonly BodySection[] = FLOOR_STATIONS.map(([z, width, y, rise]) => [
  z,
  y,
  width,
  rise,
]);

export function turningVane(side: -1 | 1, lane: number) {
  const xyz: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const steps = 12;
  // A radiused foot and a much narrower rolled edge. Keep the section
  // ordering independent of side, so mirrored blades keep outward winding.
  const section = [
    [-0.007, 0],
    [0.007, 0],
    [0.003, 0.13],
    [0.002, 0.96],
    [0, 1],
    [-0.002, 0.96],
    [-0.003, 0.13],
  ];
  const n = section.length;
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const z = -0.23 + lane * 0.052 + t * (1.1 - lane * 0.125);
    const [, y, w, rise] = sampleBody(FLOOR_PROFILE, z);
    const fraction = 0.53 + 0.114 * lane + 0.08 * t * t;
    const base =
      y + FLOOR_THICKNESS - 0.004 + rise * Math.sin((Math.PI * (fraction - 0.12)) / 0.88) ** 2;
    const h = 0.011 + (0.108 - lane * 0.013) * Math.sin(t * Math.PI) ** 1.25;
    const x = w * fraction * side;
    const lean = side * h * (0.22 - t * 0.3);
    for (let j = 0; j < n; j++) {
      const [dx, u] = section[j];
      xyz.push(x + dx + u * lean, base + h * u, z);
      uv.push(j / n, t);
      const a = row * n + j,
        b = row * n + ((j + 1) % n);
      if (row < steps) index.push(a, b, a + n, b, b + n, a + n);
      if (row === 0 && j > 0 && j < n - 1) {
        const last = steps * n;
        index.push(0, j + 1, j, last, last + j, last + j + 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export const FINAL_DRIVE = Object.freeze({ x: 0.191, y: -0.175, z: -1.62 });

/** Static details are consumed by the owning chassis batch. The rear wing
 * struts end at x=±.24, z=-1.91. Their sockets stay on the gearbox if the
 * wing departs. The cover stops below the exhaust so the bore remains open. */
export function mountLowerChassis(
  root: T.Group,
  carbon: T.Material,
  trim: T.Material,
  alloy: T.Material,
  detail: CarDetail,
) {
  const near = detail === 'high';
  mesh(root, sculptedLoft(KEEL, 0.3, 0.78, [], near ? 'mid' : 'far'), carbon);
  const bridge = mesh(
    root,
    sculptedLoft(
      [
        [-0.272, -0.287, 0.024, 0.013],
        [-0.23, -0.285, 0.056, 0.026],
        [-0.13, -0.255, 0.092, 0.057],
        [0, -0.239, 0.119, 0.069],
        [0.13, -0.255, 0.092, 0.057],
        [0.23, -0.285, 0.056, 0.026],
        [0.272, -0.287, 0.024, 0.013],
      ],
      0,
      0.8,
      [],
      'far',
    ),
    carbon,
    0,
    0,
    -1.913,
  );
  bridge.rotation.y = Math.PI / 2;
  const { x, y, z } = FINAL_DRIVE;
  for (const side of [-1, 1] as const) {
    // Blend the flank of the engine cover into the sidepod's downwash ramp.
    const shoulder = sculptedLoft(
      [
        [-1.818, -0.256, 0.075, 0.065],
        [-1.61, -0.192, 0.174, 0.104],
        [-1.28, -0.137, 0.22, 0.123],
        [-0.928, -0.104, 0.262, 0.146],
        [-0.59, -0.092, 0.29, 0.157],
        [-0.26, -0.08, 0.294, 0.151],
        [0.052, -0.083, 0.213, 0.128],
        [0.29, -0.129, 0.084, 0.076],
      ],
      0.33,
      0.65,
      [],
      near ? 'mid' : 'far',
    );
    // Narrow the inner face beside the seat so the tub remains hollow
    // below the driver's wrists and the belt anchors stay exposed.
    const shell = shoulder.getAttribute('position');
    for (let i = 0; i < shell.count; i++) {
      const z = shell.getZ(i);
      const u = T.MathUtils.smoothstep(z, -1.1, -0.65);
      const x = side * shell.getX(i);
      if (x < 0.13) shell.setX(i, side * T.MathUtils.lerp(x, 0.13 + (x - 0.13) * 0.295, u));
    }
    shoulder.computeVertexNormals();
    mesh(root, shoulder, carbon, side * 0.236);
    // The swept splitter fences seat on the tunnel roof. Roll their upper
    // edges inward to meet the intake shoulder, preserving the open duct.
    const trace: [number, number][] = [];
    for (const z of [-0.098, 0.118, 0.31, 0.47, 0.625]) {
      const [, height, width, rise] = sampleBody(FLOOR_PROFILE, z);
      const across = (0.392 - 0.195 * z) / width;
      const tunnel = Math.sin(Math.PI * T.MathUtils.clamp((across - 0.12) / 0.88, 0, 1)) ** 2;
      trace.push([z, height + rise * tunnel + FLOOR_THICKNESS - 0.004]);
    }
    const plate = aeroPlate(
      [
        ...trace,
        [0.611, -0.319],
        [0.543, -0.256],
        [0.454, -0.151],
        [0.389, -0.06],
        [0.358, 0.012],
        [0.339, 0.027],
        [0.286, 0.015],
        [0.276, -0.073],
        [0.217, -0.151],
        [0.094, -0.222],
        [-0.034, -0.245],
        [-0.113, -0.29],
      ],
      0.009,
    );
    const p = plate.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + side * (0.392 - 0.195 * p.getZ(i)));
    plate.computeVertexNormals();
    mesh(root, plate, carbon);
    if (!near) continue;
    for (let lane = 0; lane < 3; lane++) mesh(root, turningVane(side, lane), carbon);
    // Bearing housing and stepped seal around each live output shaft.
    for (const [dx, r, l, mat] of [
      [-0.062, 0.079, 0.108, trim],
      [-0.018, 0.073, 0.023, alloy],
      [-0.003, 0.056, 0.02, trim],
    ] as const) {
      const casing = mesh(root, new T.CylinderGeometry(r, r, l, 16), mat, side * (x + dx), y, z);
      casing.rotation.z = Math.PI / 2;
    }
    for (let j = 0; j < 6; j++) {
      const angle = (j * Math.PI) / 3;
      const bolt = mesh(
        root,
        new T.CylinderGeometry(0.005, 0.005, 0.008, 6),
        alloy,
        side * (x - 0.006),
        y + 0.064 * Math.cos(angle),
        z + 0.064 * Math.sin(angle),
      );
      bolt.rotation.z = Math.PI / 2;
    }
    // Gusset and bolt heads at the swan-neck foot.
    mesh(
      root,
      aeroPlate(
        [
          [-1.988, -0.293],
          [-1.969, -0.27],
          [-1.926, -0.24],
          [-1.875, -0.244],
          [-1.849, -0.29],
          [-1.874, -0.305],
        ],
        0.041,
      ),
      trim,
      side * 0.24,
    );
    for (const dz of [-0.02, 0.02]) {
      const bolt = mesh(
        root,
        new T.CylinderGeometry(0.007, 0.007, 0.052, 8),
        alloy,
        side * 0.24,
        -0.272,
        -1.909 + dz,
      );
      bolt.rotation.z = Math.PI / 2;
    }
    // Ribbed trailing cooling exits sit above the gearbox shoulders.
    const port = mesh(root, new T.CircleGeometry(1, 18), trim, side * 0.23, -0.253, -1.821);
    port.rotation.y = Math.PI;
    port.scale.set(0.071, 0.058, 1);
    for (let j = -2; j <= 2; j++) {
      const vane = box(
        root,
        carbon,
        side * 0.23,
        -0.253 + j * 0.018,
        -1.829,
        0.133 * Math.sqrt(1 - (j / 3.1) ** 2),
        0.004,
        0.019,
      );
      vane.rotation.x = 0.34;
    }
  }
}

/** Two independently shimmed flap stacks: adjustable ties and clevis
 * feet follow the section camber and incidence. Every piece is wing-owned. */
export function mountWingAdjusters(wing: T.Group, carbon: T.Material, trim: T.Material) {
  for (const side of [-1, 1]) {
    const x = side * 0.384;
    for (let layer = 1; layer < FRONT_SURFACES.length; layer++) {
      const [z0, y0] = wingSurfacePoint(FRONT_SURFACES[layer - 1], x, 0.68, 1);
      const [z1, y1] = wingSurfacePoint(FRONT_SURFACES[layer], x, 0.32, -1);
      const start = new T.Vector3(x, y0 - 0.002, z0);
      const end = new T.Vector3(x, y1 + 0.002, z1);
      rod(wing, trim, start, end, 0.004);
      rod(wing, carbon, start, start.clone().lerp(end, 0.58), 0.007);
      const plate = box(wing, carbon, x, y0, z0, 0.028, 0.005, 0.029);
      plate.rotation.x = FRONT_SURFACES[layer - 1].incidence;
    }
  }
}
