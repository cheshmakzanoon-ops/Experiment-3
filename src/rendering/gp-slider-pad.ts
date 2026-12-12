import * as T from 'three';
import { gpEquipmentUv } from './gp-equipment-print.ts';
import type { RiderDetail } from './rider.ts';

/** The face that wears against the asphalt is also the IK clearance radius. */
export const GP_KNEE_RADIUS = 0.068;
const around = new T.Vector3(0, 1, 0);
const outward = new T.Vector3();
const road = new T.Vector3();
const hinge = new T.Quaternion();
const align = new T.Quaternion();
const correction = new T.Quaternion();

/** Rounded, cambered puck bonded to a wider leather cradle. +Z is the
 * direction of contact, +Y the length of the leg. The broad crown is
 * ground flat by use. The backs cup around the existing knee volume. */
function cushion(detail: RiderDetail, backing: boolean) {
  const sides = detail === 'high' ? 20 : 12;
  const profile = backing
    ? [
        [0.86, 0.031],
        [1, 0.043],
        [0.99, 0.048],
        [0.83, 0.053],
        [0.52, 0.056],
        [0.25, 0.057],
      ]
    : [
        [0.92, 0.048],
        [1, 0.053],
        [0.98, 0.058],
        [0.82, 0.064],
        [0.61, 0.067],
        [0.42, GP_KNEE_RADIUS],
      ];
  const width = backing ? 0.041 : 0.032;
  const height = backing ? 0.052 : 0.043;
  const positions = [0, 0, 0.032];
  const uv = [0.5, 0.5];
  const indices: number[] = [];
  for (let row = 0; row < profile.length; row++) {
    const [radius, depth] = profile[row];
    for (let j = 0; j < sides; j++) {
      const a = (j * Math.PI * 2) / sides;
      const x = radius * Math.cos(a) * (1 + 0.07 * Math.sin(a));
      const y = radius * Math.sin(a);
      positions.push(width * x, height * y, depth);
      uv.push(0.5 + x * 0.45, 0.5 + y * 0.45);
      const i = row * sides + j + 1;
      const next = row * sides + ((j + 1) % sides) + 1;
      if (!row) indices.push(0, next, i);
      else indices.push(i - sides, next - sides, i, i, next - sides, next);
      if (row === profile.length - 1) indices.push(i, next, profile.length * sides + 1);
    }
  }
  positions.push(0, 0, profile[profile.length - 1][1]);
  uv.push(0.5, 0.5);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (backing) gpEquipmentUv(geometry, 'plain');
  return geometry;
}

/** Shorter, narrow insert over the forearm protector. The curved back
 * intersects the fitted leather around its whole edge. */
export function gpElbowSlider(detail: RiderDetail) {
  const insert = cushion(detail, false);
  insert.scale(0.72, 0.76, 0.68);
  insert.rotateY(Math.PI);
  insert.translate(0, 0, -0.02);
  return insert;
}

/** Follows the same halfway rotation as the bent trouser knee. As the pad
 * loads, the rider rolls the knee outward to lay the wear face flat on the
 * local asphalt. The two IK endpoints stay fixed. No pose history is needed. */
export class GpSliderPad {
  readonly pivot = new T.Group();
  private readonly mounting = new T.Quaternion();

  constructor(
    readonly side: -1 | 1,
    detail: RiderDetail,
    shin: T.Group,
    backing: T.Material,
    polymer: T.Material,
  ) {
    this.pivot.name = 'GP knee slider saddle';
    this.mounting.setFromAxisAngle(around, -side * 1.21);
    this.pivot.quaternion.copy(this.mounting);
    for (const cradle of [true, false]) {
      const piece = new T.Mesh(cushion(detail, cradle), cradle ? backing : polymer);
      piece.name = cradle ? 'GP knee slider cradle' : 'Shaped replaceable polymer knee slider';
      piece.castShadow = piece.receiveShadow = true;
      this.pivot.add(piece);
    }
    shin.add(this.pivot);
  }

  update(
    thigh: T.Quaternion,
    shin: T.Quaternion,
    clearance: number,
    lean: number,
    plane?: T.Plane,
  ) {
    const frame = this.pivot.quaternion;
    hinge.copy(shin).invert().multiply(thigh);
    frame.identity().slerp(hinge, 0.5).multiply(this.mounting);
    const load =
      (1 - T.MathUtils.smoothstep(clearance, GP_KNEE_RADIUS, 0.16)) *
      T.MathUtils.smoothstep(this.side * lean, 0.32, 0.7);
    if (!load) return;
    if (plane) road.copy(plane.normal).negate();
    else road.set(Math.sin(lean), -Math.cos(lean), 0);
    road.applyQuaternion(hinge.copy(shin).invert());
    outward.set(0, 0, 1).applyQuaternion(frame);
    align.setFromUnitVectors(outward, road);
    frame.premultiply(correction.identity().slerp(align, load));
  }

  reset() {
    this.pivot.quaternion.copy(this.mounting);
  }

  contact(out: T.Vector3) {
    return this.pivot.localToWorld(out.set(0, 0, GP_KNEE_RADIUS));
  }
}
