import * as T from 'three';
import { FINAL_DRIVE } from './formula-keel.ts';
import { uprightSocketX } from './car-assembly.ts';

/** Shaft in local Y, from the gearbox joint to the hub joint. Only the
 * telescoping centre section plunges. Both boots and ferrules retain their
 * real length through heave, roll and camber. */
const BOOT = [
  [0.041, 0],
  [0.044, 0.006],
  [0.044, 0.017],
  [0.036, 0.022],
  [0.037, 0.028],
  [0.024, 0.034],
  [0.035, 0.04],
  [0.024, 0.046],
  [0.032, 0.052],
  [0.022, 0.058],
  [0.029, 0.064],
  [0.019, 0.07],
  [0.018, 0.072],
  [0.018, 0.08],
  [0.014, 0.082],
] as const;
const BASE_LENGTH = 0.382;
const PLUNGE = 0.12;
const UP = new T.Vector3(0, 1, 0);

/** Exposed CV shafts live on the sprung vehicle. Their outer joints track
 * the carrier, not the tyre, which can leave the hub during service. */
export class FormulaDriveline {
  readonly shafts: readonly T.Mesh[];
  private readonly axis = new T.Vector3();
  private readonly start = new T.Vector3();
  private readonly spin = new T.Quaternion();
  constructor() {
    const profile = [
      ...BOOT.map(([r, y]) => new T.Vector2(r, y)),
      ...BOOT.map(([r, y]) => new T.Vector2(r, BASE_LENGTH - y)).reverse(),
    ];
    const geometry = new T.LatheGeometry(profile, 12);
    const p = geometry.getAttribute('position');
    const colour = new T.Color();
    const colours = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      const y = Math.min(p.getY(i), BASE_LENGTH - p.getY(i));
      const ring = y < 0.021 || (y > 0.071 && y < 0.081);
      colour.setHex(ring ? 0x8b8d87 : y < 0.081 ? 0x23272c : 0x50565a);
      colours.setXYZ(i, colour.r, colour.g, colour.b);
    }
    geometry.setAttribute('color', colours);
    // Slide the outer end in shaft space. The same transform must apply to
    // lighting and depth passes, so supply the offset as a morph target.
    const offset = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) if (p.getY(i) > BASE_LENGTH / 2) offset.setY(i, PLUNGE);
    geometry.morphAttributes.position = [offset];
    geometry.morphTargetsRelative = true;
    const material = new T.MeshStandardMaterial({
      name: 'Half-shafts, boots and ferrules',
      vertexColors: true,
      roughness: 0.43,
      metalness: 0.56,
    });
    this.shafts = ['Right', 'Left'].map((side) => {
      const shaft = new T.Mesh(geometry, material);
      shaft.name = side + ' rear half-shaft';
      shaft.castShadow = shaft.receiveShadow = true;
      return shaft;
    });
  }
  pose(pivots: readonly T.Group[], spins: readonly T.Group[]) {
    for (let j = 0; j < 2; j++) {
      const side = j === 0 ? -1 : 1;
      const pivot = pivots[j + 2];
      this.start.set(side * FINAL_DRIVE.x, FINAL_DRIVE.y, FINAL_DRIVE.z);
      this.axis
        .set(uprightSocketX(false, side), 0, 0)
        .applyQuaternion(pivot.quaternion)
        .add(pivot.position)
        .sub(this.start);
      const length = this.axis.length();
      const shaft = this.shafts[j];
      shaft.position.copy(this.start);
      shaft.quaternion
        .setFromUnitVectors(UP, this.axis.normalize())
        .multiply(this.spin.setFromAxisAngle(UP, side * spins[j + 2].rotation.x));
      shaft.morphTargetInfluences![0] = (length - BASE_LENGTH) / PLUNGE;
    }
  }
}
