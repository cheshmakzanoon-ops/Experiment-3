import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smooth } from '../core/math.ts';
import { B, BIKE_BASE, F, W, WHEEL_BASE, WHEEL_STRIDE } from '../simulation/protocol.ts';
import { ChainLoop, chainLinkPlateGeometry } from './chain-geometry.ts';

/** Original GP prototype drivetrain, in metres, +Z forward and X along the axle.
 * REF 018 supplies chain/plate layering; REF 087 supplies rear assembly context.
 * Dimensions and tooth counts are authored game values, not measured from a still.
 *
 * Two instanced draws retain the individual rollers and waisted side plates.
 * The caller owns the wheel-driven sprocket, swingarm transform and disposal.
 * No source frame, material, wheel transform or wall-clock state is modified.
 */
const TAU = Math.PI * 2;
const REAR_TEETH = 42;
const FRONT_TEETH = 18;
const CHAIN_PITCH = 0.015875;
const REAR_RADIUS = CHAIN_PITCH / (2 * Math.sin(Math.PI / REAR_TEETH));
const FRONT_RADIUS = CHAIN_PITCH / (2 * Math.sin(Math.PI / FRONT_TEETH));
const X = 0.115;
const FREE_SPAN_SAG = 0.016;

/** Signed presentation load, positive when the countershaft drives the wheel.
 * A manual clutch reports signed plate torque. Automatic snapshots report crank
 * output and tyre force separately. Use the negative rear force as evidence of
 * engine braking only while the foot brake is released. */
export function gpChainLoad(frame: Float32Array, car: number) {
  const manual = frame[car + F.CLUTCH_PEDAL] > 0 || frame[car + F.CLUTCH_ENGAGEMENT] > 0;
  let load: number;
  if (manual) {
    load = frame[car + F.CLUTCH_TORQUE] / 55;
  } else {
    const rear = car + WHEEL_BASE + 2 * WHEEL_STRIDE;
    const rearBrake = frame[car + BIKE_BASE + B.REAR_BRAKE];
    const overrun = Math.min(0, frame[rear + W.FX]) * (1 - smooth(0, 0.25, rearBrake));
    load = frame[car + F.ENGINE_TORQUE] / 55 + overrun / 850;
  }
  return Number.isFinite(load) ? clamp(load, -1, 1) : 0;
}

/** To first order the excess arc length of a shallow free span scales with sag
 * squared. Redistribute that fixed reserve as drive torque changes sign. */
export function gpChainSag(load: number, upper: boolean) {
  const share = smooth(-1, 1, upper ? -load : load);
  return FREE_SPAN_SAG * Math.sqrt(share);
}

/** The small cold-headed steel pins have flat peened ends. Independent face
 * normals keep those ends flat and the roller cylindrical. The convex caps
 * triangulate from the perimeter, avoiding two centre fans per moving pin. */
export function gpChainPin() {
  const radius = 0.004,
    half = 0.0255 / 2,
    sides = 6;
  const pos: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (const sign of [-1, 1])
    for (let i = 0; i <= sides; i++) {
      const a = (2 * Math.PI * i) / sides,
        x = Math.cos(a),
        z = Math.sin(a);
      pos.push(radius * x, sign * half, radius * z);
      normal.push(x, 0, z);
      uv.push(i / sides, (sign + 1) / 2);
    }
  for (let i = 0; i < sides; i++) {
    const j = i + sides + 1;
    index.push(i, j, j + 1, i, j + 1, i + 1);
  }
  for (const sign of [-1, 1]) {
    const start = pos.length / 3;
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides,
        x = Math.cos(a),
        z = Math.sin(a);
      pos.push(radius * x, sign * half, radius * z);
      normal.push(0, sign, 0);
      uv.push(0.5 + 0.5 * x, 0.5 + 0.5 * z);
    }
    for (let i = 1; i < sides - 1; i++)
      if (sign > 0) index.push(start, start + i + 1, start + i);
      else index.push(start, start + i, start + i + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

function sprocketGeometry() {
  const shape = new T.Shape();
  // Six stations per 2.2 mm tooth retain the crown and root exactly. The
  // between-station sag is below 0.30 mm, even in the chain close-up.
  for (let i = 0; i <= REAR_TEETH * 6; i++) {
    const angle = (TAU * i) / (REAR_TEETH * 6);
    const radius = REAR_RADIUS - 0.003 + 0.0022 * Math.cos(REAR_TEETH * angle);
    const a = radius * Math.cos(angle),
      b = radius * Math.sin(angle);
    if (i === 0) shape.moveTo(a, b);
    else shape.lineTo(a, b);
  }
  const bore = new T.Path();
  for (let i = 0; i < 12; i++) {
    const a = (-TAU * i) / 12;
    if (!i) bore.moveTo(0.0145 * Math.cos(a), 0.0145 * Math.sin(a));
    else bore.lineTo(0.0145 * Math.cos(a), 0.0145 * Math.sin(a));
  }
  bore.closePath();
  shape.holes.push(bore);
  // Through-windows taper towards the hub. The solid lands between windows
  // carry the fasteners; the toothed outer band stays continuous.
  const windowProfile = [
    [-0.24, 0.049],
    [-0.38, 0.079],
    [-0.35, 0.087],
    [-0.23, 0.091],
    [0.23, 0.091],
    [0.35, 0.087],
    [0.38, 0.079],
    [0.24, 0.049],
  ] as const;
  const webCount = 5;
  for (let i = 0; i < webCount; i++) {
    const centre = (TAU * (i + 0.5)) / webCount;
    const window = new T.Path();
    for (const [j, [offset, radius]] of windowProfile.entries()) {
      const x = radius * Math.cos(centre + offset),
        y = radius * Math.sin(centre + offset);
      if (!j) window.moveTo(x, y);
      else window.lineTo(x, y);
    }
    window.closePath();
    shape.holes.push(window);
  }
  const plate = new T.ExtrudeGeometry(shape, {
    depth: 0.007,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 12,
  });
  // Collar overlaps the hollow wheel hub at its inboard end. Both the carrier
  // and its five seated hex sockets turn as a single piece with the rear hub.
  const hardware: T.BufferGeometry[] = [plate];
  for (const section of [
    [new T.Vector2(0.0145, 0), new T.Vector2(0.0145, -0.061)],
    [new T.Vector2(0.031, -0.061), new T.Vector2(0.033, 0)],
  ]) {
    // The inboard end seats inside the hub. The visible surfaces are the
    // tapered outside and the bore through which the axle passes.
    hardware.push(new T.LatheGeometry(section, 12).rotateX(Math.PI / 2).toNonIndexed());
  }
  // The plate supplies the socket floors. Three rings form the wrench flats,
  // top lands and recessed inner walls without back faces buried in the plate.
  const socketHead = new T.LatheGeometry(
    [
      new T.Vector2(0.0065, 0),
      new T.Vector2(0.0065, 0.0045),
      new T.Vector2(0.0032, 0.0045),
      new T.Vector2(0.0032, 0),
    ],
    6,
  )
    .rotateX(Math.PI / 2)
    .toNonIndexed();
  socketHead.computeVertexNormals();
  for (let i = 0; i < webCount; i++) {
    const a = (TAU * i) / webCount;
    hardware.push(
      socketHead
        .clone()
        .rotateZ(a)
        .translate(0.058 * Math.cos(a), 0.058 * Math.sin(a), 0.007),
    );
  }
  socketHead.dispose();
  const geometry = mergeGeometries(hardware, false)!.rotateY(Math.PI / 2);
  for (const part of hardware) part.dispose();
  geometry.name = 'Five-window GP sprocket, socket heads and hollow carrier';
  geometry.computeBoundingSphere();
  return geometry;
}

/** Continuous closed drive at medium range. Sample wraps and tangents
 * separately so that each axle and both sprocket radii coincide with the
 * articulated drive at the LOD boundary. The link-sized detail is omitted. */
export function compactChainLoop(arm: number) {
  const loop = new ChainLoop(arm, REAR_RADIUS, FRONT_RADIUS, X);
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  const stations: number[] = [];
  function span(start: number, length: number, count: number) {
    for (let i = 0; i < count; i++) stations.push(start + (length * i) / count);
  }
  const rearEnd = loop.straightLength + loop.rearArcLength;
  const frontStart = rearEnd + loop.straightLength;
  span(0, loop.straightLength, 6);
  span(loop.straightLength, loop.rearArcLength, 14);
  span(rearEnd, loop.straightLength, 6);
  span(frontStart, loop.length - frontStart, 8);
  const sag = gpChainSag(0, true);
  const point = (s: number) => loop.sample(s, new T.Vector3(), sag, sag);
  for (const [i, s] of stations.entries()) {
    const p = point(s), direction = point(s + .0001).sub(point(s - .0001)).normalize();
    for (const [k, [side, height]] of [[1,1],[-1,1],[-1,-1],[1,-1]].entries()) {
      position.push(
        p.x + side * .0115, p.y - direction.z * height * .0045, p.z + direction.y * height * .0045,
      );
      uv.push(k / 4, s / loop.length);
      const a = 4 * i + k, c = 4 * i + (k + 1) % 4;
      const b = (a + 4) % (4 * stations.length), d = (c + 4) % (4 * stations.length);
      index.push(a, b, c, c, b, d);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export class GPChainDrive {
  readonly root = new T.Group();
  readonly sprocket: T.Mesh;
  readonly rollers: T.InstancedMesh;
  readonly plates: T.InstancedMesh;
  readonly links: number;
  private readonly loop: ChainLoop;
  private readonly spacing: number;
  private readonly rollerMatrix = new T.Matrix4().makeRotationZ(-Math.PI / 2);
  private readonly plateMatrix = new T.Matrix4();
  private readonly p = new T.Vector3();
  private readonly next = new T.Vector3();
  private lastWheelPhase = Number.NaN;
  private lastLoad = Number.NaN;

  constructor(arm: number, steel: T.Material, chainSide: T.Material, aluminium: T.Material) {
    if (!Number.isFinite(arm) || arm < 0.3 || arm > 1.1)
      throw new Error('Invalid GP motorcycle swingarm length');
    // Keep both sprocket wraps and tangent points fixed at every load.
    this.loop = new ChainLoop(arm, REAR_RADIUS, FRONT_RADIUS, X);
    // Even count closes the alternating inner/outer plate pattern at the seam.
    // The shallow free spans share the same excess length throughout a load reversal.
    this.links = 2 * Math.round(this.loop.length / CHAIN_PITCH / 2);
    this.spacing = this.loop.length / this.links;
    this.root.name = 'GP prototype animated steel chain (articulated with swingarm)';
    this.rollers = new T.InstancedMesh(gpChainPin(), steel, this.links);
    this.rollers.name = 'Steel chain pins and rollers';
    this.plates = new T.InstancedMesh(
      chainLinkPlateGeometry(CHAIN_PITCH),
      chainSide,
      this.links * 2,
    );
    this.plates.name = 'Paired articulated link plates';
    const envelope = new T.Box3(
      new T.Vector3(X - 0.016, -REAR_RADIUS - 0.012, -arm - REAR_RADIUS - 0.012),
      new T.Vector3(X + 0.016, REAR_RADIUS + 0.012, FRONT_RADIUS + 0.012),
    );
    for (const mesh of [this.rollers, this.plates]) {
      mesh.castShadow = mesh.receiveShadow = true;
      // Immutable conservative bounds cover every link and phase. Do not
      // disable culling or recompute an instance-wide sphere on each frame.
      mesh.boundingBox = envelope.clone();
      mesh.boundingSphere = envelope.getBoundingSphere(new T.Sphere());
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.root.add(mesh);
    }
    const gear = new T.Mesh(sprocketGeometry(), aluminium);
    gear.name = 'Forged 42-tooth rear drive sprocket';
    gear.position.x = X - 0.0035;
    gear.castShadow = gear.receiveShadow = true;
    this.sprocket = gear;
    this.root.userData.referenceRevision = 'gp-r3.1-chain';
    this.update(0);
  }

  update(rearRotation: number, load = 0) {
    // Reduce before multiplying: even a finite MAX_VALUE must not overflow
    // to an infinite link index. A full revolution permutes 42 (even) links.
    const angle = Number.isFinite(rearRotation) ? ((rearRotation % TAU) + TAU) % TAU : 0;
    const tension = Number.isFinite(load) ? clamp(load, -1, 1) : 0;
    if (angle === this.lastWheelPhase && tension === this.lastLoad) return;
    this.lastWheelPhase = angle;
    this.lastLoad = tension;
    const upperSag = gpChainSag(tension, true);
    const lowerSag = gpChainSag(tension, false);
    // This loop traverses the rear sprocket clockwise in YZ; wheel.rotation.x
    // is anticlockwise. The old positive sign drove the chain backwards.
    const phase = -(angle / TAU) * REAR_TEETH;
    this.loop.sample(phase * this.spacing, this.p, upperSag, lowerSag);
    for (let i = 0; i < this.links; i++) {
      this.loop.sample((i + 1 + phase) * this.spacing, this.next, upperSag, lowerSag);
      this.rollers.setMatrixAt(i, this.rollerMatrix.setPosition(this.p));
      const dy = this.next.y - this.p.y, dz = this.next.z - this.p.z;
      const inverseLength = 1 / Math.sqrt(dy * dy + dz * dz);
      const y = (this.next.y + this.p.y) * 0.5, z = (this.next.z + this.p.z) * 0.5;
      const offset = i % 2 ? 0.0104 : 0.0076;
      // Z spans exactly one pair of pins. Y is its unit perpendicular in the
      // chain plane. Both side plates share that basis and differ only in X.
      this.plateMatrix.set(
        1, 0, 0, X - offset,
        0, dz * inverseLength, dy / CHAIN_PITCH, y,
        0, -dy * inverseLength, dz / CHAIN_PITCH, z,
        0, 0, 0, 1,
      );
      this.plates.setMatrixAt(i * 2, this.plateMatrix);
      this.plates.setMatrixAt(i * 2 + 1, this.plateMatrix.setPosition(X + offset, y, z));
      this.p.copy(this.next);
    }
    this.rollers.instanceMatrix.needsUpdate = true;
    this.plates.instanceMatrix.needsUpdate = true;
  }
}
