import * as T from 'three';
import {
  CAR_STRIDE,
  D,
  DEBRIS_BASE,
  DEBRIS_STRIDE,
  HEADER,
  H,
  carBase,
} from '../simulation/protocol.ts';
import { FRAGMENT_FOOT } from '../simulation/damage.ts';

type Donor = T.Object3D | readonly T.Object3D[];
type Ground = (x: number, y: number, z: number, normal: T.Vector3) => number;
type Piece = { source: T.Object3D; root: T.Group };
const UP = new T.Vector3(0, 1, 0);

/** A few closed cars have no external wing or splitter. Their collision
 * model still sheds the lower undertray. Mould the curved edge and the
 * turned-up return as one stamped strip; use different profiles at the
 * nose and tail. */
function undertray(front: boolean) {
  const vertices: number[] = [],
    triangles: number[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const u = (2 * i) / steps - 1;
    const shoulder = u ** 4;
    const x = u * (front ? 0.87 : 0.75);
    const z = (front ? -0.24 : 0.16) * u * u;
    const y = (front ? 0.021 : 0.07) * shoulder;
    const edge = front ? 1 : -1;
    const depth = (front ? 0.11 : 0.16) * (1 - 0.48 * shoulder);
    vertices.push(
      x,
      y,
      z - depth * edge,
      x,
      y,
      z + depth * edge,
      x,
      y + 0.036,
      z + depth * edge,
      x,
      y + 0.022,
      z + (depth - 0.024) * edge,
      x,
      y + 0.015,
      z - depth * edge,
    );
    if (i === 0) continue;
    const base = (i - 1) * 5;
    for (let k = 0; k < 5; k++) {
      const a = base + k,
        b = base + ((k + 1) % 5);
      triangles.push(a, a + 5, b, b, a + 5, b + 5);
    }
  }
  for (let k = 1; k < 4; k++) {
    const last = steps * 5;
    triangles.push(0, k, k + 1, last, last + k + 1, last + k);
  }
  if (!front) triangles.reverse();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ color: 0x303539, roughness: 0.52, metalness: 0.17 }),
  );
}

/** Snapshot the assembly in its own datum at release. Borrow mesh buffers
 * and materials, including livery maps, from the entrant. No reparenting,
 * resource ownership transfer, or dependency on the car's current LOD.
 * A repaired front wing can run alongside its predecessor on the road. */
function releaseAssembly(nodes: readonly T.Object3D[]) {
  const root = new T.Group();
  root.name = 'Detached ' + (nodes[0].name || 'aero assembly');
  const local = new T.Matrix4();
  function visit(node: T.Object3D, parent: T.Matrix4) {
    if (node.matrixAutoUpdate) node.updateMatrix();
    const matrix = new T.Matrix4().multiplyMatrices(parent, node.matrix);
    if (node instanceof T.Mesh) {
      const instances = node instanceof T.InstancedMesh ? node : null;
      for (let i = 0; i < (instances?.count ?? 1); i++) {
        const skin = new T.Mesh(node.geometry, node.material);
        skin.name = node.name;
        skin.matrixAutoUpdate = false;
        skin.matrix.copy(matrix);
        if (instances) {
          instances.getMatrixAt(i, local);
          skin.matrix.multiply(local);
        }
        skin.castShadow = skin.receiveShadow = true;
        root.add(skin);
      }
    }
    for (const child of node.children) if (child.visible) visit(child, matrix);
  }
  const identity = new T.Matrix4();
  for (const node of nodes) visit(node, identity);
  const bounds = new T.Box3().setFromObject(root);
  if (bounds.isEmpty()) return root;
  // The worker records the bottom support at its contact datum rather
  // than the centre of the complete car or of the detached element.
  const pivot = bounds.getCenter(new T.Vector3());
  pivot.y = bounds.min.y + FRAGMENT_FOOT;
  const origin = new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  for (const mesh of root.children) {
    mesh.matrix.premultiply(origin);
    mesh.matrixWorldNeedsUpdate = true;
  }
  return root;
}

export class DebrisView {
  readonly mesh = new T.Group();
  private readonly pieces = new Map<number, Piece>();
  private readonly trays = new Map<number, ReturnType<typeof undertray>>();
  private readonly normal = new T.Vector3();
  private readonly turn = new T.Quaternion();
  constructor(
    private readonly donor: (car: number, kind: number) => Donor | undefined,
    private readonly ground: Ground,
  ) {
    this.mesh.name = 'Physical detached components';
  }

  update(frame: Float32Array) {
    const cars = frame[H.CARS];
    if (
      !Number.isInteger(cars) ||
      cars < 0 ||
      cars > 32 ||
      frame.length < HEADER + cars * CAR_STRIDE
    )
      throw new Error('Incomplete debris snapshot');
    for (const { root } of this.pieces.values()) root.visible = false;
    for (let car = 0; car < cars; car++) {
      for (let slot = 0; slot < 4; slot++) {
        const p = carBase(car) + DEBRIS_BASE + slot * DEBRIS_STRIDE;
        if (!frame[p + D.ACTIVE]) continue;
        const kind = frame[p + D.KIND];
        const donor = this.donor(car, kind);
        let nodes = donor instanceof T.Object3D ? [donor] : donor;
        if (!nodes?.length) {
          let tray = this.trays.get(kind);
          if (!tray) this.trays.set(kind, (tray = undertray(kind === 1)));
          nodes = [tray];
        }
        let part = this.pieces.get(p);
        if (!part || part.source !== nodes[0]) {
          if (part) this.mesh.remove(part.root);
          part = { source: nodes[0], root: releaseAssembly(nodes) };
          this.pieces.set(p, part);
          this.mesh.add(part.root);
        }
        const { root } = part;
        root.visible = true;
        const { x, y, z } = root.position.set(frame[p + D.X], frame[p + D.Y], frame[p + D.Z]);
        const floor = this.ground(x, y, z, this.normal);
        const lift = y - floor - FRAGMENT_FOOT;
        // Align to the bank at contact, smoothly disengage in free flight.
        this.normal.lerp(UP, T.MathUtils.smoothstep(lift, 0, 0.24)).normalize();
        root.quaternion
          .setFromUnitVectors(UP, this.normal)
          .multiply(this.turn.setFromAxisAngle(UP, frame[p + D.ROTATION]));
      }
    }
    for (const [p, { root }] of this.pieces)
      if (!root.visible) {
        this.mesh.remove(root);
        this.pieces.delete(p);
      }
  }
  dispose() {
    this.mesh.clear();
    this.pieces.clear();
    for (const tray of this.trays.values()) {
      tray.geometry.dispose();
      tray.material.dispose();
    }
    this.trays.clear();
  }
}
