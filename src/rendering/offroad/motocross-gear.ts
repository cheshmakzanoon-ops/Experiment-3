import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sampleProfile } from '../profile-sampling.ts';
import { motocrossFilmTab } from './motocross-goggle-film.ts';
import type { RiderDetail } from '../rider.ts';
export { addMotocrossBoot, addMotocrossGlove } from './motocross-rider-equipment.ts';

function part(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

type ClothSection = readonly [number, number, number, number, number];
export type MotocrossGarment = 'jersey' | 'seat' | 'sleeve' | 'pants';

/** Metre-space textile sections, not anatomical capsules. Reference 004's
 * loose lower back and 020's broad underarms sit above a cinched separate
 * waistband; 026's pants gather over the knee and the top of the boot. */
const JERSEY_SECTIONS: readonly ClothSection[] = [
  [0.043, 0, 0.145, 0.094, 0.096],
  [0.062, -0.002, 0.157, 0.112, 0.114],
  [0.104, -0.007, 0.17, 0.119, 0.137],
  [0.165, -0.008, 0.17, 0.121, 0.133],
  [0.26, -0.002, 0.18, 0.13, 0.126],
  // The jersey is cut over a chest and back protector: a deeper rib cage and
  // squarer, wider shoulders than a bare torso (a rider's armoured outline).
  [0.35, 0.008, 0.2, 0.138, 0.118],
  [0.418, 0.015, 0.213, 0.134, 0.11],
  [0.452, 0.018, 0.208, 0.12, 0.102],
  [0.491, 0.022, 0.168, 0.087, 0.081],
  [0.522, 0.026, 0.1, 0.063, 0.058],
  [0.542, 0.028, 0.064, 0.054, 0.052],
];
const jerseyStations = JERSEY_SECTIONS.map(s => s[0]);
const jerseyAxes = [1, 2, 3, 4].map(axis => JERSEY_SECTIONS.map(s => s[axis]));

/** Fitting surface shared with the hard-shell roost deflector. The jersey
 * has a superelliptic cross-section over the ribs and separate cloth folds. */
export function motocrossJerseyPoint(angle: number, y: number, clearance: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const axis = (i: number) => sampleProfile(jerseyStations, jerseyAxes[i], y);
  return new T.Vector3(Math.sign(c) * Math.abs(c) ** 0.86 * (axis(1) + clearance), y,
    axis(0) + Math.sign(s) * Math.abs(s) ** 0.86 * (axis(s > 0 ? 2 : 3) + clearance));
}
const SEAT_SECTIONS: readonly ClothSection[] = [
  [-0.078, -0.006, 0.03, 0.025, 0.034],
  [-0.044, -0.005, 0.132, 0.094, 0.1],
  [0, -0.004, 0.149, 0.099, 0.109],
  [0.047, -0.002, 0.151, 0.097, 0.107],
  [0.093, 0, 0.143, 0.091, 0.098],
];

function garmentSections(kind: MotocrossGarment, upper: number, lower: number): ClothSection[] {
  if (kind === 'jersey') return JERSEY_SECTIONS.map((section) => [...section]);
  if (kind === 'seat') return SEAT_SECTIONS.map((section) => [...section]);
  const arm = kind === 'sleeve';
  const proximal: readonly ClothSection[] = arm
    ? [
        // The buried armhole opens into a broad deltoid and underarm span.
        // 004/020 show that shoulder volume tapering into the elbow, rather
        // than a capped cylinder perched on the edge of the jersey.
        [-0.3, 0, 0.042, 0.046, 0.044],
        [-0.12, -0.003, 0.071, 0.075, 0.066],
        [0.065, -0.003, 0.069, 0.074, 0.065],
        [0.24, -0.004, 0.071, 0.071, 0.068],
        [0.46, -0.004, 0.066, 0.064, 0.063],
        [0.7, -0.002, 0.057, 0.057, 0.055],
        [1, 0, 0.054, 0.05, 0.047],
      ]
    : [
        [-0.12, 0, 0.042, 0.043, 0.047],
        // Quadriceps and hamstrings fill the pant leg above the knee.
        [-0.025, -0.002, 0.075, 0.082, 0.081],
        [0.15, 0, 0.091, 0.097, 0.089],
        [0.35, 0.002, 0.089, 0.096, 0.083],
        [0.61, 0.003, 0.079, 0.087, 0.076],
        [0.82, 0.003, 0.073, 0.076, 0.068],
        [1, 0.003, 0.071, 0.07, 0.064],
      ];
  const distal: readonly ClothSection[] = arm
    ? [
        // Forearm muscle under the sleeve: full below the elbow, tapering
        // hard to the wrist (the cuff itself is unchanged).
        [0.12, -0.002, 0.058, 0.059, 0.057],
        [0.29, -0.004, 0.061, 0.062, 0.063],
        [0.5, -0.003, 0.052, 0.051, 0.054],
        [0.76, -0.001, 0.039, 0.037, 0.04],
        [0.94, 0, 0.028, 0.029, 0.031],
        [1.025, 0, 0.026, 0.028, 0.028],
      ]
    : [
        [0.12, 0.003, 0.068, 0.067, 0.064],
        [0.26, -0.001, 0.061, 0.058, 0.062],
        [0.36, -0.003, 0.062, 0.062, 0.066],
        [0.43, -0.003, 0.053, 0.05, 0.054],
        [0.64, -0.002, 0.04, 0.038, 0.043],
        [1.02, 0, 0.03, 0.032, 0.032],
      ];
  return [
    ...proximal.map(
      ([t, z, width, front, back]): ClothSection => [t * upper, z, width, front, back],
    ),
    ...distal.map(
      ([t, z, width, front, back]): ClothSection => [upper + t * lower, z, width, front, back],
    ),
  ];
}

/** Closed cloth loft with finite cap UV footprints and a welded smooth wrap.
 * Folds occupy compression zones; quiet broad fabric spans stay readable.
 * The same longitudinal UV wraps once across each whole sleeve or pant leg,
 * so the garment no longer repeats a new printed stripe at every joint. */
export function motocrossGarmentGeometry(
  kind: MotocrossGarment,
  detail: RiderDetail,
  upper = 0.29,
  lower = 0.28,
  shoulderAttached = false,
  bendSupported = false,
) {
  const sections = garmentSections(kind, upper, lower),
    ys = sections.map((section) => section[0]),
    axes = [1, 2, 3, 4].map((axis) => sections.map((section) => section[axis])),
    sides = detail === 'high' ? 28 : detail === 'mid' ? 16 : 8,
    rows =
      kind === 'seat'
        ? detail === 'high'
          ? 16
          : detail === 'mid'
            ? 10
            : 6
        : detail === 'high'
          ? (kind === 'jersey' ? 48 : 56)
          : detail === 'mid'
            ? 36
            : 18,
    positions: number[] = [],
    flexed: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    skinIndices: number[] = [],
    skinWeights: number[] = [],
    first = ys[0],
    last = ys[ys.length - 1],
    articulated = kind === 'sleeve' || kind === 'pants',
    transition = kind === 'sleeve' ? 0.067 : 0.086;
  const append = (x: number, y: number, z: number, u: number, v: number, crease = 0) => {
    positions.push(x, y, z);
    // One fixed deformation target is evaluated by the renderer before
    // skinning. Its weight follows the solved bend; no vertex writes are
    // needed while riding, pausing, switching view or rewinding a replay.
    if (articulated && detail !== 'far') {
      if (crease !== 0) {
        const centre = sampleProfile(ys, axes[0], y),
          radius = Math.max(0.001, Math.hypot(x, z - centre));
        flexed.push(x + (x / radius) * crease, y, z + ((z - centre) / radius) * crease);
      } else flexed.push(x, y, z);
    }
    uv.push(u, v);
    if (articulated) {
      const weight = T.MathUtils.smoothstep(y, upper - transition, upper + transition),
        shoulder =
          shoulderAttached && kind === 'sleeve'
            ? // Transfer ownership inside the buried armhole. Blending the
              // torso and raised arm across the visible deltoid flattens a
              // correctly sized sleeve when the rider steers at full reach.
              1 - T.MathUtils.smoothstep(y, -upper * 0.24, upper * 0.04)
            : 0;
      // A bent joint collapses under linear blending. Carry the joint ring
      // on the bisector so the elbow or kneepad keeps its cross-section.
      const bend =
        bendSupported
          ? 1 - T.MathUtils.smoothstep(Math.abs(y - upper), 0, transition)
          : 0;
      const bendIndex = shoulderAttached ? 3 : 2;
      skinIndices.push(0, 1, shoulderAttached ? 2 : 0, bendSupported ? bendIndex : 0);
      skinWeights.push(
        (1 - weight) * (1 - shoulder) * (1 - bend),
        weight * (1 - bend),
        (1 - weight) * shoulder * (1 - bend),
        bend,
      );
    }
  };
  for (let row = 0; row <= rows; row++) {
    const t = row / rows,
      y = T.MathUtils.lerp(first, last, t),
      [centre, width, front, back] = axes.map((values) => sampleProfile(ys, values, y));
    for (let column = 0; column <= sides; column++) {
      const angle = (column / sides) * Math.PI * 2,
        c = Math.cos(angle),
        s = Math.sin(angle),
        envelope = Math.sin(t * Math.PI) ** 0.8;
      let fold = 0;
      if (kind === 'jersey') {
        const hem = Math.exp(-(((y - 0.115) / 0.07) ** 2)),
          underarm = Math.exp(-(((y - 0.365) / 0.082) ** 2)),
          side = Math.abs(c) ** 3;
        // A race jersey is cut loose over the protector: it blouses over the
        // waistband in soft vertical drapes, gathers in horizontal ridges at
        // the hem, pulls in diagonal folds from the underarm toward the
        // sternum, and hangs off the shoulder blades behind. Centimetre-scale
        // relief reads from the chase camera; the silhouette stays clear of
        // the sleeves' buried armholes.
        const waist = Math.exp(-(((y - 0.085) / 0.05) ** 2)),
          back = Math.max(0, -s) * Math.exp(-(((y - 0.3) / 0.11) ** 2)),
          diagonal = Math.exp(-(((y - 0.3) / 0.09) ** 2)) * side * Math.max(0, s);
        fold =
          0.0026 * Math.sin(angle * 7 + y * 11) * envelope +
          0.008 * hem * Math.sin(y * 74 + s * 4 + c * 3) +
          0.0065 * underarm * side * Math.sin(y * 63 + s * 5) +
          waist * (0.009 + 0.0055 * Math.sin(angle * 9 + 0.7)) +
          0.004 * back * Math.sin(c * 11 + y * 9) +
          0.004 * diagonal * Math.sin((y + Math.abs(c) * 0.35) * 70);
      } else if (articulated) {
        const joint = Math.exp(-(((y - upper) / (kind === 'sleeve' ? 0.075 : 0.105)) ** 2)),
          hip = kind === 'pants' ? Math.exp(-(((y - 0.105) / 0.075) ** 2)) : 0,
          cuff = Math.exp(-(((y - (upper + lower * 0.88)) / 0.043) ** 2));
        // Hard armour under the fabric: a knee brace cup over the kneecap and
        // an elbow guard over the point of the elbow (the outside of the bend,
        // +Z), each a smooth raised shell rather than a cloth ripple.
        const guard =
          Math.exp(-(((y - upper) / (kind === 'sleeve' ? 0.055 : 0.075)) ** 2)) *
          Math.max(0, s) ** 2.2 *
          (kind === 'sleeve' ? 0.009 : 0.013);
        const gather = Math.exp(-(((y - upper * 0.72) / (upper * 0.17)) ** 2));
        // The loose top panels drape toward the bias-cut side seam.
        // A tucked shin gathers again immediately over the boot rim.
        const boot = kind === 'pants'
          ? Math.exp(-(((y - upper - lower * 0.35) / 0.035) ** 2))
          : 0;
        fold =
          (0.0032 * joint * (0.65 - s * 0.35) + 0.0045 * hip) *
            Math.sin((y - upper) * 127 + c * 3.8) +
          0.0039 * gather * Math.sin(85 * y + 3.1 * s + 1.8 * c) +
          boot * (0.004 + 0.004 * Math.cos(115 * y + 2.8 * c)) +
          0.002 * cuff * Math.sin(y * 169 + s * 3) +
          0.0013 * envelope * Math.sin(y * 39 + angle * 5) +
          guard;
      } else fold = 0.002 * envelope * Math.sin(y * 90 + angle * 5);
      // Rounded cloth facets give fabric a planar drape instead of a latex tube.
      const roundness = kind === 'jersey' ? 0.86 : 0.94,
        shape = (value: number) => Math.sign(value) * Math.abs(value) ** roundness;
      append(
        shape(c) * (width + fold),
        y,
        centre + shape(s) * ((s > 0 ? front : back) + fold),
        column / sides,
        t,
        articulated && detail !== 'far'
          ? // The pole sits on the outside of the elbow/knee. Cloth gathers
            // on -Z, the inside crease, while the outer panel stays taut.
            0.0048 *
              Math.exp(-(((y - upper) / (kind === 'sleeve' ? 0.072 : 0.095)) ** 2)) *
              (1 - T.MathUtils.smoothstep(Math.abs(y - upper), transition * 0.65, transition)) *
              T.MathUtils.smoothstep(Math.abs(y - upper), 0, 0.006) *
              Math.max(0, -s) ** 1.4 *
              Math.sin((y - upper) * 142 + c * 3.4)
          : 0,
      );
      if (row < rows && column < sides) {
        const a = row * (sides + 1) + column,
          b = a + sides + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  // Duplicate cap corners retain their own planar UV and hard inside rim.
  for (const row of [0, rows]) {
    const y = row === 0 ? first : last,
      centreZ = sampleProfile(ys, axes[0], y),
      cap = positions.length / 3,
      ring = row * (sides + 1);
    append(0, y, centreZ, 0.5, row === 0 ? 0.012 : 0.988);
    for (let column = 0; column <= sides; column++) {
      const vertex = (ring + column) * 3,
        x = positions[vertex],
        z = positions[vertex + 2];
      append(x, y, z, 0.5 + x * 0.12, (row === 0 ? 0.012 : 0.988) + (z - centreZ) * 0.06);
    }
    for (let column = 0; column < sides; column++) {
      const a = cap + 1 + column;
      if (row === 0) indices.push(cap, a, a + 1);
      else indices.push(cap, a + 1, a);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.name = `Motocross continuous ${kind} (${detail})`;
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  if (articulated) {
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeights, 4));
  }
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal'),
    seam = new T.Vector3(),
    other = new T.Vector3();
  for (let row = 0; row <= rows; row++) {
    const a = row * (sides + 1),
      b = a + sides;
    seam.fromBufferAttribute(normals, a).add(other.fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, seam.x, seam.y, seam.z);
    normals.setXYZ(b, seam.x, seam.y, seam.z);
  }
  if (articulated && detail !== 'far') {
    const posed = geometry.clone(),
      positions = new T.Float32BufferAttribute(flexed, 3);
    posed.setAttribute('position', positions);
    posed.computeVertexNormals();
    const flexNormals = posed.getAttribute('normal');
    for (let row = 0; row <= rows; row++) {
      const a = row * (sides + 1),
        b = a + sides;
      seam
        .fromBufferAttribute(flexNormals, a)
        .add(other.fromBufferAttribute(flexNormals, b))
        .normalize();
      flexNormals.setXYZ(a, seam.x, seam.y, seam.z);
      flexNormals.setXYZ(b, seam.x, seam.y, seam.z);
    }
    geometry.morphAttributes.position = [positions];
    geometry.morphAttributes.normal = [flexNormals];
    posed.dispose();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Tiny render bones inherit the already solved IK transforms. A sleeve can
 * also retain its buried armhole on the torso as the elbow lifts, so its root
 * cannot rotate out of the jersey. This adds no simulation state, pose history,
 * per-frame buffers or CPU cloth pass. */
export class MotocrossGarmentMesh extends T.SkinnedMesh {
  private readonly proximalDirection = new T.Vector3();
  private readonly distalDirection = new T.Vector3();
  constructor(
    geometry: T.BufferGeometry,
    material: T.Material,
    private readonly proximal: T.Group,
    private readonly distal: T.Group,
    private readonly jointSupport: T.Bone | null,
  ) {
    super(geometry, material);
  }
  /** The solved limbs and the support bone share the rider's local frame.
   * Re-evaluate directly from this pose, including replay and camera changes;
   * no spring history or new simulation state is involved. */
  updatePose() {
    if (this.jointSupport) {
      this.jointSupport.position.copy(this.distal.position);
      this.jointSupport.quaternion.copy(this.proximal.quaternion).slerp(this.distal.quaternion, 0.5);
    }
    if (this.morphTargetInfluences?.length) {
      this.proximalDirection.set(0, 1, 0).applyQuaternion(this.proximal.quaternion);
      this.distalDirection.set(0, 1, 0).applyQuaternion(this.distal.quaternion);
      this.morphTargetInfluences[0] = T.MathUtils.smoothstep(
        1 - this.proximalDirection.dot(this.distalDirection),
        0.08,
        1.15,
      );
    }
  }
}

export function addMotocrossGarment(
  parent: T.Group,
  proximal: T.Group,
  distal: T.Group,
  upper: number,
  lower: number,
  kind: 'sleeve' | 'pants',
  detail: RiderDetail,
  material: T.Material,
  shoulder?: T.Bone,
  mirrorPant = false,
) {
  const bones = [new T.Bone(), new T.Bone()];
  proximal.add(bones[0]);
  distal.add(bones[1]);
  const inverses = [new T.Matrix4(), new T.Matrix4().makeTranslation(0, -upper, 0)];
  const armhole = kind === 'sleeve' ? shoulder : undefined;
  if (armhole) {
    bones.push(armhole);
    inverses.push(new T.Matrix4());
  }
  const jointSupport = armhole || (kind === 'pants' && detail !== 'far') ? new T.Bone() : null;
  if (jointSupport) {
    jointSupport.name = kind === 'pants' ? 'Motocross trouser knee volume' : 'Motocross sleeve elbow volume';
    parent.add(jointSupport);
    bones.push(jointSupport);
    inverses.push(new T.Matrix4().makeTranslation(0, -upper, 0));
  }
  const skeleton = new T.Skeleton(bones, inverses);
  const mesh = new MotocrossGarmentMesh(
    motocrossGarmentGeometry(kind, detail, upper, lower, !!armhole, !!jointSupport),
    material,
    proximal,
    distal,
    jointSupport,
  );
  if (kind === 'pants' && mirrorPant) {
    // Reflect around the forward meridian. RepeatWrapping keeps the inside
    // heat shield continuous through the seam on the opposite knee.
    const uv = mesh.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1.5 - uv.getX(i));
  }
  mesh.name = `Motocross continuous ${kind}`;
  mesh.bind(skeleton, new T.Matrix4());
  // An envelope of the entire local riding/recovery rig avoids stale automatic
  // bind-pose bounds while the bones move. It is independent of world travel.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.3, 0), 1.65);
  mesh.boundingBox = new T.Box3(new T.Vector3(-1.2, -1.15, -1.3), new T.Vector3(1.2, 1.8, 1.3));
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Torso coordinates use the pelvis as origin, +Y along the spine and +Z forward.
export function motocrossNeckBrace(detail: RiderDetail) {
  const around = detail === 'high' ? 40 : detail === 'mid' ? 24 : 12;
  const position: number[] = [],
    color: number[] = [],
    index: number[] = [];
  const graphite = new T.Color(0x33383a),
    rubber = new T.Color(0x202325),
    edge = new T.Color(0x555b59),
    fastener = new T.Color(0x969d98);
  const vertex = (x: number, y: number, z: number, tone: T.Color) => {
    position.push(x, y, z);
    color.push(tone.r, tone.g, tone.b);
    return position.length / 3 - 1;
  };
  // From the outside up over the helmet shelf and back underneath the foam.
  // The broad rear stop rises toward the helmet. Side pads sit down over the
  // trapezius, so the yoke follows the actual sloping shoulder of the jersey.
  const section = [
    [1, 0, graphite],
    [0.93, 0.65, edge],
    [0.65, 1, graphite],
    [-0.72, 0.79, graphite],
    [-1, 0.26, rubber],
    [-0.88, -0.56, rubber],
    [-0.54, -1, rubber],
    [0.6, -0.86, rubber],
    [0.99, -0.46, graphite],
  ] as const;
  const splitAngle = Math.PI / 6;
  const splitHalfWidth = 0.0135;
  for (let i = 0; i <= around; i++) {
    const angle = splitAngle + splitHalfWidth + (i / around) * (2 * Math.PI - 2 * splitHalfWidth),
      x = Math.cos(angle),
      z = Math.sin(angle);
    const rear = Math.max(0, -z),
      nose = Math.max(0, z);
    const width = 0.022 + rear * rear * 0.009;
    const y = 0.505 + 0.028 * rear ** 2 + 0.004 * nose ** 2;
    const depth = z > 0 ? 0.084 : 0.09;
    for (const [out, up, tone] of section) {
      const thickness =
        up > 0 ? 0.01 + 0.006 * rear : 0.011 + 0.022 * rear ** 2 + 0.008 * nose ** 2;
      vertex(
        x * (0.113 + out * width),
        y + up * thickness,
        0.024 + z * (depth + out * width),
        tone,
      );
    }
  }
  // The narrow break sits at the right-hand release. Cap the two moulded
  // faces separately so light and background can show through a real gap.
  // Separate cap vertices preserve the round outer normals up to the edge.
  for (const end of [0, around]) {
    const start = position.length / 3;
    for (let j = 0; j < section.length; j++) {
      const offset = 3 * (end * section.length + j);
      vertex(position[offset], position[offset + 1], position[offset + 2], rubber);
    }
    for (let j = 1; j < section.length - 1; j++) {
      if (end === 0) index.push(start, start + j + 1, start + j);
      else index.push(start, start + j, start + j + 1);
    }
  }
  for (let i = 0; i < around; i++)
    for (let j = 0; j < section.length; j++) {
      const next = i + 1,
        up = (j + 1) % section.length;
      const p = i * section.length + j,
        q = next * section.length + j;
      index.push(
        p,
        i * section.length + up,
        q,
        i * section.length + up,
        next * section.length + up,
        q,
      );
    }

  // Tapered, slightly crowned load pads follow the breastbone and the back
  // protector. A pair of shorter overmoulded tabs closes each side of the yoke.
  type PadSection = readonly [number, number, number, number, T.Color];
  const pad = (x: number, side: number, sections: PadSection[]) => {
    const first = position.length / 3,
      sides = detail === 'high' ? 10 : detail === 'mid' ? 6 : 5;
    if (detail === 'far') sections = [sections[0], sections[2], sections[sections.length - 1]];
    const face = (a: number, b: number, c: number) =>
      side > 0 ? index.push(a, b, c) : index.push(a, c, b);
    for (const [y, z, halfWidth, thick, tone] of sections) {
      for (let j = 0; j < sides; j++) {
        const angle = (j / sides) * Math.PI * 2,
          u = Math.cos(angle),
          v = Math.sin(angle);
        vertex(
          x + Math.sign(u) * Math.abs(u) ** 0.67 * halfWidth,
          y,
          z + side * Math.sign(v) * Math.abs(v) ** 0.54 * thick,
          tone,
        );
      }
    }
    for (let i = 1; i < sections.length; i++)
      for (let j = 0; j < sides; j++) {
        const a = first + (i - 1) * sides + j,
          b = first + (i - 1) * sides + ((j + 1) % sides);
        face(a, a + sides, b);
        face(a + sides, b + sides, b);
      }
    for (const end of [0, sections.length - 1]) {
      const [y, z, , , tone] = sections[end],
        centre = vertex(x, y, z, tone);
      for (let j = 0; j < sides; j++) {
        const a = first + end * sides + j,
          b = first + end * sides + ((j + 1) % sides);
        if (end === 0) face(centre, a, b);
        else face(centre, b, a);
      }
    }
  };
  pad(0, 1, [
    [0.432, 0.143, 0.028, 0.005, rubber],
    [0.441, 0.142, 0.048, 0.009, graphite],
    [0.462, 0.135, 0.045, 0.009, graphite],
    [0.499, 0.115, 0.024, 0.008, rubber],
    [0.512, 0.11, 0.035, 0.008, graphite],
  ]);
  pad(0, -1, [
    [0.405, -0.094, 0.028, 0.005, rubber],
    [0.419, -0.094, 0.048, 0.01, graphite],
    [0.451, -0.084, 0.043, 0.009, graphite],
    [0.504, -0.069, 0.023, 0.008, rubber],
    [0.533, -0.074, 0.047, 0.009, graphite],
  ]);
  if (detail !== 'far')
    for (const side of [-1, 1]) {
      pad(side * 0.109, 1, [
        [0.493, 0.045, 0.011, 0.004, rubber],
        [0.5, 0.048, 0.016, 0.006, graphite],
        [0.506, 0.05, 0.014, 0.006, fastener],
        [0.514, 0.049, 0.013, 0.005, graphite],
      ]);
    }
  if (detail === 'high') {
    // A stamped release tongue bridges the top of the split. Its foam
    // bearing surfaces and the clearance beneath remain open on both sides.
    const latch = new T.BoxGeometry(0.022, 0.005, 0.013)
      .rotateY(Math.PI / 2 - splitAngle)
      .translate(0.108, 0.516, 0.072);
    const p = latch.getAttribute('position'), first = position.length / 3;
    for (let i = 0; i < p.count; i++) vertex(p.getX(i), p.getY(i), p.getZ(i), fastener);
    for (const i of latch.index!.array) index.push(first + i);
    latch.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Neck-centred helmet assembly uses the same 150 mm shell offset as the road rig.
// Columns are [height, half-width, forward extent, rearward extent], in metres.
const MX_HELMET_PROFILE = [
  [-0.15, 0.046, 0.168, 0.056],
  [-0.127, 0.066, 0.232, 0.072],
  [-0.096, 0.098, 0.244, 0.095],
  [-0.067, 0.116, 0.224, 0.117],
  [-0.038, 0.128, 0.19, 0.131],
  [0.005, 0.134, 0.179, 0.134],
  [0.038, 0.132, 0.174, 0.132],
  [0.065, 0.123, 0.162, 0.126],
  [0.094, 0.103, 0.122, 0.105],
  [0.123, 0.074, 0.086, 0.077],
  [0.141, 0.037, 0.043, 0.039],
  [0.15, 0, 0, 0],
] as const;
const MX_HEIGHTS = MX_HELMET_PROFILE.map((p) => p[0]);
const MX_RADII = [1, 2, 3].map((axis) => MX_HELMET_PROFILE.map((p) => p[axis]));
const helmetV = (y: number) =>
  (y - MX_HEIGHTS[0]) / (MX_HEIGHTS[MX_HEIGHTS.length - 1] - MX_HEIGHTS[0]);

function motocrossHelmetPoint(y: number, phi: number, offset = 0) {
  const front = Math.max(0, Math.sin(phi)),
    jaw = 1 - T.MathUtils.smoothstep(y, -0.067, -0.025),
    x =
      -Math.cos(phi) *
      (sampleProfile(MX_HEIGHTS, MX_RADII[0], y) + offset) *
      (1 - 0.16 * jaw * front ** 4),
    crown = T.MathUtils.smoothstep(y, 0.05, 0.105) * (1 - T.MathUtils.smoothstep(y, 0.135, 0.15)),
    ridge = 0.005 * crown * Math.exp(-(((Math.abs(x) - 0.045) / 0.016) ** 2));
  // 004/005 show a compact rear shell with a deep chin wing and long crown
  // creases. Shape those into the shell; floating vent blocks do not change
  // a spherical outline. The actual opening and goggle attachment stay fixed.
  return new T.Vector3(
    x,
    y + 0.045 * jaw * (1 - front) + ridge,
    Math.sin(phi) *
      (front > 0 ? front ** (jaw * 0.7) : 1) *
      (sampleProfile(MX_HEIGHTS, MX_RADII[front > 0 ? 1 : 2], y) + offset),
  );
}

function motocrossHelmetPatch(
  y0: number,
  y1: number,
  phi0: number,
  phi1: number,
  offset: number,
  rows = 4,
  columns = 24,
) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const p = motocrossHelmetPoint(
        T.MathUtils.lerp(y0, y1, row / rows),
        T.MathUtils.lerp(phi0, phi1, column / columns),
        offset,
      );
      positions.push(p.x, p.y, p.z);
      uv.push(column / columns, row / rows);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column,
          b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** The black return closes the shell thickness around the eye opening. A
 * recessed backing alone leaves a see-through slit at the exposed cut edge. */
function motocrossEyePortReturn(detail: RiderDetail) {
  const steps = detail === 'far' ? 8 : 24,
    outline: [number, number][] = [],
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < steps; i++)
    outline.push([0.065, T.MathUtils.lerp(Math.PI / 8, (Math.PI * 7) / 8, i / steps)]);
  for (let i = 0; i < steps; i++)
    outline.push([T.MathUtils.lerp(0.065, -0.038, i / steps), (Math.PI * 7) / 8]);
  for (let i = 0; i < steps; i++)
    outline.push([-0.038, T.MathUtils.lerp((Math.PI * 7) / 8, Math.PI / 8, i / steps)]);
  for (let i = 0; i < steps; i++)
    outline.push([T.MathUtils.lerp(-0.038, 0.065, i / steps), Math.PI / 8]);
  for (const [y, phi] of outline)
    for (const offset of [0, -0.013]) {
      const p = motocrossHelmetPoint(y, phi, offset);
      positions.push(p.x, p.y, p.z);
      uv.push(phi / (Math.PI * 2), helmetV(y));
    }
  for (let i = 0; i < outline.length; i++) {
    const a = i * 2,
      b = ((i + 1) % outline.length) * 2;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const REAR_VENTS = [10 / 16, 13 / 16] as const;
const VENT_SPAN = 1 / 16,
  VENT_BOTTOM = 0.065,
  VENT_TOP = 0.094;

/** The return follows the cut shell's exact perimeter. The lip and recessed
 * backing catch separate highlights when a rider turns under the lights. */
function motocrossHelmetDuct(detail: RiderDetail, start: number, span: number,
  bottom: number, top: number, depth: number) {
  const columns = Math.round(span * (detail === 'high' ? 48 : 32));
  const heights = helmetHeights(detail).filter(y => y >= bottom - 1e-9 && y <= top + 1e-9);
  const v = heights.map(y => (y - bottom) / (top - bottom));
  const ring: [number, number][] = [];
  for (let i = 0; i < columns; i++) ring.push([i / columns, 0]);
  for (let i = 0; i < v.length - 1; i++) ring.push([1, v[i]]);
  for (let i = columns; i > 0; i--) ring.push([i / columns, 1]);
  for (let i = v.length - 1; i > 0; i--) ring.push([0, v[i]]);
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const vertex = (u: number, v: number, offset: number) => {
    const p = motocrossHelmetPoint(
      T.MathUtils.lerp(bottom, top, v),
      (start + u * span) * Math.PI * 2,
      offset,
    );
    pos.push(p.x, p.y, p.z);
    uv.push(u, v);
  };
  for (const [u, v] of ring) vertex(u, v, 0);
  for (const [u, v] of ring) vertex(0.1 + u * 0.8, 0.15 + v * 0.7, -depth * 0.82);
  const n = ring.length,
    centre = 2 * n;
  vertex(0.5, 0.5, -depth);
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(i, next, next + n, i, next + n, i + n, i + n, next + n, centre);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function helmetHeights(detail: RiderDetail) {
  const subdivisions = detail === 'high' ? 3 : detail === 'mid' ? 2 : 1;
  const ys: number[] = [];
  for (let i = 0; i < MX_HEIGHTS.length - 1; i++)
    for (let j = 0; j < subdivisions; j++)
      ys.push(T.MathUtils.lerp(MX_HEIGHTS[i], MX_HEIGHTS[i + 1], j / subdivisions));
  return ys;
}

const CHIN_START = 3 / 16, CHIN_SPAN = 2 / 16;
const CHIN_BOTTOM = -0.127, CHIN_TOP = -0.067;

/** Dedicated MX silhouette at all LODs. The eye port is an actual opening in
 * the outer shell, backed by a recessed dark liner in addMotocrossHelmet;
 * race graphics therefore cannot show through the gap around the goggles. */
export function motocrossHelmetShell(detail: RiderDetail = 'high') {
  const columns = detail === 'high' ? 48 : detail === 'mid' ? 32 : 16,
    ys = helmetHeights(detail),
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let row = 0; row < ys.length; row++)
    for (let column = 0; column <= columns; column++) {
      const p = motocrossHelmetPoint(ys[row], (column / columns) * Math.PI * 2);
      positions.push(p.x, p.y, p.z);
      uv.push(column / columns, helmetV(ys[row]));
      if (row < ys.length - 1 && column < columns) {
        const inEyePort =
          ys[row] >= -0.038 - 1e-9 &&
          ys[row + 1] <= 0.065 + 1e-9 &&
          column >= columns / 16 &&
          column < (columns * 7) / 16;
        const inRearDuct =
          detail !== 'far' &&
          ys[row] >= VENT_BOTTOM - 1e-9 &&
          ys[row + 1] <= VENT_TOP + 1e-9 &&
          REAR_VENTS.some(
            (start) => column >= start * columns && column < (start + VENT_SPAN) * columns,
          );
        const inChinIntake = detail !== 'far' && ys[row] >= CHIN_BOTTOM - 1e-9
          && ys[row + 1] <= CHIN_TOP + 1e-9
          && column >= CHIN_START * columns && column < (CHIN_START + CHIN_SPAN) * columns;
        if (inEyePort || inRearDuct || inChinIntake) continue;
        const a = row * (columns + 1) + column,
          b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const top = positions.length / 3;
  positions.push(0, 0.15, 0);
  uv.push(0.5, 1);
  for (let i = 0; i < columns; i++)
    indices.push((ys.length - 1) * (columns + 1) + i, (ys.length - 1) * (columns + 1) + i + 1, top);
  const bottom = positions.length / 3;
  positions.push(0, ys[0], 0);
  uv.push(0.5, 0);
  for (let i = 0; i < columns; i++) indices.push(bottom, i + 1, i);
  if (detail !== 'far') {
    // The recessed intake is split by a moulded central strut. Its splayed
    // ends meet the uncut shell and its bevel has real depth at grazing angles.
    const start = positions.length / 3;
    const rows = ys.filter(y => y >= CHIN_BOTTOM - 1e-9 && y <= CHIN_TOP + 1e-9);
    for (const [j, y] of rows.entries()) {
      const v = (y - CHIN_BOTTOM) / (CHIN_TOP - CHIN_BOTTOM);
      const width = 0.053 + 0.043 * (2 * v - 1) ** 2;
      for (const [k, w] of [-1, -0.72, 0.72, 1].entries()) {
        const phi = Math.PI / 2 + w * width;
        const p = motocrossHelmetPoint(y, phi, k === 0 || k === 3 ? -0.008 : 0.0035);
        positions.push(p.x, p.y, p.z);
        uv.push(phi / (2 * Math.PI), helmetV(y));
        if (j + 1 < rows.length && k < 3) {
          const a = start + j * 4 + k;
          indices.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normal = g.getAttribute('normal'),
    average = new T.Vector3();
  for (let row = 0; row < ys.length; row++) {
    const a = row * (columns + 1),
      b = a + columns;
    average
      .fromBufferAttribute(normal, a)
      .add(new T.Vector3().fromBufferAttribute(normal, b))
      .normalize();
    normal.setXYZ(a, average.x, average.y, average.z);
    normal.setXYZ(b, average.x, average.y, average.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function motocrossHelmetPeak(detail: RiderDetail) {
  const rows = detail === 'high' ? 12 : detail === 'mid' ? 8 : 5,
    columns = detail === 'high' ? 20 : detail === 'mid' ? 12 : 8;
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const aperture = (row: number, column: number) => {
    const v = (row + 0.5) / rows,
      u = Math.abs(((column + 0.5) / columns) * 2 - 1);
    return detail !== 'far' && v > 0.12 && v < 0.47 && u > 0.32 && u < 0.62;
  };
  for (const under of [false, true]) {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const v = j / rows,
          u = (i / columns) * 2 - 1;
        const width = 0.11 + Math.sin(v * Math.PI) * 0.023 - v * 0.009;
        const y =
          0.272 -
          v * v * 0.039 +
          0.011 * (1 - u * u) +
          0.007 * Math.exp(-((u / 0.2) ** 2)) * Math.sin(v * Math.PI) -
          (under ? 0.0045 : 0);
        pos.push(u * width, y, 0.035 + v * (0.268 - 0.039 * Math.abs(u) ** 1.4));
        uv.push(i / columns, 1 - v);
        if (j < rows && i < columns && !aperture(j, i)) {
          const a = base + j * (columns + 1) + i,
            b = a + columns + 1;
          if (under) index.push(a, a + 1, b, a + 1, b + 1, b);
          else index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  }
  // Return every perimeter edge, including the two real vent apertures.
  // Cutout walls retain the 4.5 mm moulded thickness in a backlit view.
  const stride = (rows + 1) * (columns + 1);
  const rim = (a: number, b: number) => index.push(a, a + stride, b, b, a + stride, b + stride);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      if (aperture(row, column)) continue;
      const a = row * (columns + 1) + column,
        b = a + columns + 1;
      if (row === 0 || aperture(row - 1, column)) rim(a + 1, a);
      if (row === rows - 1 || aperture(row + 1, column)) rim(b, b + 1);
      if (column === 0 || aperture(row, column - 1)) rim(a, b);
      if (column === columns - 1 || aperture(row, column + 1)) rim(b + 1, a + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Thin lateral wings carry the peak down to its actual shell pivots. */
function peakSideMount(side: number) {
  const outline = [
      [0.112, 0.274, 0.047],
      [0.125, 0.27, 0.14],
      [0.111, 0.224, 0.106],
      [0.107, 0.225, 0.067],
    ],
    positions: number[] = [],
    uv: number[] = [],
    indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6];
  for (const inside of [false, true])
    for (const [x, y, z] of outline) {
      positions.push(side * (x - (inside ? 0.003 : 0)), y, z);
      uv.push((z - 0.047) / 0.093, (y - 0.224) / 0.05);
    }
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    indices.push(i, i + 4, next, next, i + 4, next + 4);
  }
  if (side < 0)
    for (let i = 0; i < indices.length; i += 3)
      [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function gogglePoint(u: number, v: number) {
  const x = (u * 2 - 1) * 0.112 * (1 - 0.105 * Math.abs(v * 2 - 1) ** 2),
    edge = Math.abs(u * 2 - 1);
  const bottom = 0.129 + Math.exp(-(((u - 0.5) * 11) ** 2)) * 0.021 + edge ** 4 * 0.01;
  const top = 0.207 - edge ** 2 * 0.009;
  return new T.Vector3(
    x,
    T.MathUtils.lerp(bottom, top, v),
    // The shallow vertical crown catches a highlight as the rider looks
    // through a corner. The seated rim and temple-strap positions stay fixed.
    0.204 - edge * edge * 0.041 - (v - 0.5) ** 2 * 0.014
      + 0.0048 * (1 - (2 * v - 1) ** 2) * (1 - edge ** 2),
  );
}

/** The soft nose guard clips under the curved centre of the frame. Its
 * folded lip hides the edge of the face insert from a low camera. */
function goggleNoseGuard() {
  const positions: number[] = [], uv: number[] = [], index: number[] = [];
  const columns = 8;
  for (let row = 0; row < 4; row++) {
    const t = Math.min(1, row / 2);
    for (let column = 0; column <= columns; column++) {
      const across = 2 * column / columns - 1;
      const p = gogglePoint(0.5 + across * 0.19, 0);
      const centre = 1 - across * across;
      positions.push(p.x * (1 - 0.28 * t), p.y - 0.001 - t * (0.002 + 0.023 * centre),
        p.z + 0.002 + t * (0.001 + 0.006 * centre) - (row === 3 ? 0.0025 : 0));
      uv.push(column / columns, row / 3);
      if (row < 3 && column < columns) {
        const a = row * (columns + 1) + column, b = a + columns + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Peaked shell, curved mirrored goggles, foam gasket, real ribbon strap and
 * vented chin protector. All meshes are merged by the caller per material. */
export function addMotocrossHelmet(
  head: T.Group,
  detail: RiderDetail,
  shell: T.Material,
  lens: T.Material,
  trim: T.Material,
  accent: T.Material,
  /** Jacquard-woven goggle strap (defaults to the plain trim). */
  strapMaterial: T.Material = trim,
) {
  part(head, motocrossHelmetPeak(detail), shell).name = 'Motocross swept vented helmet peak';
  part(
    head,
    motocrossHelmetPatch(-0.038, 0.065, Math.PI / 8, (Math.PI * 7) / 8, -0.013),
    trim,
    0,
    0.15,
    detail === 'far' ? 0.02 : -0.009,
  ).name = 'Motocross recessed eye-port liner';
  part(head, motocrossEyePortReturn(detail), trim, 0, 0.15, 0.02).name =
    'Motocross eye-port shell return';
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    columns = detail === 'high' ? 24 : detail === 'mid' ? 14 : 8,
    rows = detail === 'far' ? 2 : 5;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      const p = gogglePoint(i / columns, j / rows);
      positions.push(p.x, p.y, p.z);
      uv.push(i / columns, j / rows);
      if (j < rows && i < columns) {
        const a = j * (columns + 1) + i,
          b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const lensGeometry = new T.BufferGeometry();
  lensGeometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  lensGeometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  lensGeometry.setIndex(indices);
  lensGeometry.computeVertexNormals();
  part(head, lensGeometry, lens).name = 'Motocross curved goggle lens';
  const outline: T.Vector3[] = [];
  for (const edge of [1, 0])
    for (let i = 0; i <= columns; i++)
      outline.push(gogglePoint(edge ? i / columns : 1 - i / columns, edge));
  const rimSegments = detail === 'high' ? 60 : detail === 'mid' ? 42 : 22;
  part(
    head,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(outline, true),
      rimSegments,
      0.008,
      detail === 'far' ? 4 : 6,
      true,
    ),
    trim,
  ).name = 'Motocross goggle foam gasket';
  const strap = part(
    head,
    motocrossHelmetPatch(
      0.002,
      0.034,
      Math.PI - 0.11,
      Math.PI * 2 + 0.11,
      0.006,
      detail === 'far' ? 1 : 2,
      detail === 'far' ? 12 : 32,
    ),
    strapMaterial,
    0,
    0.15,
    0.02,
  );
  strap.name = 'Motocross woven goggle strap';
  if (detail === 'far') return;
  part(head, goggleNoseGuard(), trim).name = 'Motocross moulded goggle nose guard';
  for (const start of REAR_VENTS) {
    const duct = part(head, motocrossHelmetDuct(detail, start, VENT_SPAN, VENT_BOTTOM, VENT_TOP, 0.01), trim, 0, 0.15, 0.02);
    duct.name = 'Motocross recessed rear helmet exhaust';
  }
  const rim = part(
    head,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        outline.map((p) => p.clone().add(new T.Vector3(0, 0, 0.0072))),
        true,
      ),
      rimSegments,
      0.0034,
      5,
      true,
    ),
    accent,
  );
  rim.name = 'Motocross goggle frame';
  if (detail === 'high') {
    part(head, motocrossFilmTab(gogglePoint(0.985, 0.52)), accent).name =
      'Motocross folded tear-off pull tab';
    // Tear-off film locates on two small posts that follow the lens normal
    // as it wraps around each temple. The film uses the existing optical coat.
    for (const u of [0.12, 0.88]) {
      const p = gogglePoint(u, 0.51);
      const normal = gogglePoint(u + 0.001, 0.51)
        .sub(p)
        .cross(gogglePoint(u, 0.511).sub(p))
        .normalize();
      p.addScaledVector(normal, 0.0024);
      const peg = part(
        head,
        new T.CylinderGeometry(0.0046, 0.0027, 0.0045, 8),
        trim,
        p.x,
        p.y,
        p.z,
      );
      peg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal);
      peg.name = 'Motocross goggle tear-off post';
    }
  }
  const vent = part(
    head,
    motocrossHelmetDuct(detail, CHIN_START, CHIN_SPAN, CHIN_BOTTOM, CHIN_TOP, 0.020),
    trim,
    0,
    0.15,
    0.02,
  );
  vent.name = 'Motocross integrated chin intake';
  {
    // Recessed louvres sit behind the shell's load-bearing centre strut.
    for (const side of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const phi = Math.PI / 2 + side * (0.115 + k * 0.105);
        part(
          head,
          motocrossHelmetPatch(-0.128, -0.079, phi - 0.016, phi + 0.016, -0.004, 4, 1),
          accent,
          0,
          0.15,
          0.02,
        ).name = 'Motocross mouthpiece louvre';
      }
  }
  for (let i = 0; i < 3; i++) {
    const y = -0.121 + i * 0.015;
    part(
      head,
      motocrossHelmetPatch(y, y + 0.0025, CHIN_START * Math.PI * 2, (CHIN_START + CHIN_SPAN) * Math.PI * 2, -0.010, 1, 8),
      accent,
      0,
      0.15,
      0.02,
    );
  }
  for (const side of [-1, 1]) {
    // Outriggers bridge the curved goggle frame to the woven side strap;
    // they cast a narrow shadow behind the foam instead of floating at the eye.
    const outrigger = part(
      head,
      new RoundedBoxGeometry(0.012, 0.029, 0.097, 2, 0.005),
      trim,
      side * 0.125,
      0.169,
      0.121,
    );
    outrigger.name = 'Motocross goggle strap outrigger';
    outrigger.rotation.y = side * -0.27;
    part(head, peakSideMount(side), trim).name = 'Motocross peak side support';
    const pivot = motocrossHelmetPoint(0.073, side > 0 ? Math.PI - 0.455 : 0.455).add(
      new T.Vector3(side * 0.003, 0.15, 0.02),
    );
    const fastener = part(
      head,
      new T.CylinderGeometry(0.007, 0.007, 0.006, 8),
      accent,
      pivot.x,
      pivot.y,
      pivot.z,
    );
    fastener.rotation.z = Math.PI / 2;
    fastener.name = 'Motocross peak pivot on shell';
    const phi = side > 0 ? 0.64 : Math.PI - 0.96;
    part(
      head,
      motocrossHelmetPatch(0.095, 0.118, phi, phi + 0.32, 0.0018, 2, 8),
      trim,
      0,
      0.15,
      0.02,
    );
    part(
      head,
      motocrossHelmetPatch(-0.096, -0.07, phi, phi + 0.32, 0.0018, 2, 8),
      trim,
      0,
      0.15,
      0.02,
    );
  }
}
