import { sleeveBinding } from './cabin-grain.ts';
import * as T from 'three';
import type { CarMaterials, DriverArmAnchor } from './common.ts';
import { drivingGloveMaterial, GloveWrist, steeringGlove } from './steering-glove.ts';
import { sleeveSection } from '../driver-tailoring.ts';

/** Two-bone driver arms share the steering wheel's presented angle, including
 * replay seeks. Road-car hands alternate a pull and a regrip at parking lock.
 * Short-throw cockpits retain their bounded rim travel. */
export const HAND_TRAVEL = (60 * Math.PI) / 180;
/** Bone length margin over the rest pose so the glove can travel along the rim. */
const REACH = 1.12;
const REGRIP_START = 0.63;
const REGRIP_SPAN = 0.78;
const COLUMN_AXIS = new T.Vector3(0, 0, 1);
const GRIP_AXIS = new T.Vector3(0,1,0);
const UP = new T.Vector3(0, 1, 0);

/** Sample the suit's tapered, folded sections at catalogue resolution. The
 * existing two-bone solver sets the longitudinal scale and joint centres.
 * Rings meet at a single shared seam and overlap the elbow and glove cuff. */
function sleeve(upper: boolean) {
  const sides = 12,
    rows = upper ? 10 : 14,
    points: number[] = [],
    uv:number[] = [],
    indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    for (let i = 0; i < sides; i++) {
      const p = sleeveSection(upper, t, (2 * Math.PI * i) / sides);
      points.push(p.x / 0.045, p.y * 1.04, p.z / 0.045);
      uv.push(Math.sin(2*Math.PI*i/sides-0.7), upper ? 0 : -1-t);
      if (!row) continue;
      const a = (row - 1) * sides + i,
        b = (row - 1) * sides + ((i + 1) % sides);
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

interface Arm {
  side: -1 | 1;
  shoulder: T.Vector3;
  restShoulder: T.Vector3;
  pole: T.Vector3;
  upper: number;
  fore: number;
  /** Rest glove on the rim, in the steering column frame (polar). */
  angle: number;
  radius: number;
  upperMesh: T.Mesh;
  foreMesh: T.Mesh;
  elbowMesh: T.Mesh;
  gloveMesh: T.Mesh;
  wristSkin: GloveWrist;
  thickness: number;
}

export class DriverArms {
  readonly group = new T.Group();
  private readonly arms: Arm[] = [];
  private readonly wrist = new T.Quaternion();
  private readonly gripRoll = new T.Quaternion();
  private readonly cuff = new T.Vector3();
  private readonly elbow = new T.Vector3();
  private readonly hand = new T.Vector3();
  private readonly direction = new T.Vector3();
  private readonly offset = new T.Vector3();
  /** `column` is buildSteering's tilt group (a child of the LOD group, so its
   * matrix maps the wheel frame into the same car frame as the anchors). */
  constructor(
    anchors: readonly DriverArmAnchor[],
    private readonly column: T.Group,
    mats: CarMaterials,
    private readonly roadGrip = false,
    gripRise = 0,
  ) {
    this.group.name = 'Driver arms (follow the steering wheel)';
    sleeveBinding(mats.suit);
    const upperSleeve = sleeve(true),
      lowerSleeve = sleeve(false),
      ball = new T.SphereGeometry(1, 10, 8);
    column.updateMatrix();
    const inverse = column.matrix.clone().invert();
    for (const a of anchors) {
      const local = a.hand.clone().applyMatrix4(inverse),
        upper = a.elbow.distanceTo(a.shoulder) * REACH,
        fore = a.elbow.distanceTo(a.hand) * REACH;
      const rest = this.direction.copy(a.hand).sub(a.shoulder).normalize();
      const pole = a.elbow.clone().sub(a.shoulder);
      pole.addScaledVector(rest, -pole.dot(rest)).normalize();
      const make = (geometry: T.BufferGeometry, material: T.Material, name: string) => {
        const mesh = new T.Mesh(geometry, material);
        mesh.name = name;
        mesh.userData.driverLimb = true;
        mesh.castShadow = false;
        this.group.add(mesh);
        return mesh;
      };
      const glove=steeringGlove(a.side,roadGrip);
      this.arms.push({
        side: a.side,
        shoulder: a.shoulder.clone(),
        restShoulder:a.shoulder.clone(),
        pole,
        upper,
        fore,
        // A round rim is held just above the spokes. Short bar grips on the
        // open-wheel modules retain their own handle centres.
        angle: Math.atan2(local.y, local.x) + a.side * gripRise,
        radius: Math.hypot(local.x, local.y),
        upperMesh: make(upperSleeve, mats.suit, 'Upper arm'),
        foreMesh: make(lowerSleeve, mats.suit, 'Forearm'),
        elbowMesh: make(ball, mats.suit, 'Elbow'),
        gloveMesh: make(glove, drivingGloveMaterial, 'Glove'),
        wristSkin: new GloveWrist(glove,a.side),
        thickness: a.radius,
      });
    }
    this.update(0);
  }
  /** The seat and harness permit millimetres of shoulder movement, strongest
   * under braking. Solve the arms from those shoulders to the wheel, never
   * translate the hands off the rim with the torso. All values come from the
   * presented telemetry so a replay seek reproduces the very same posture. */
  update(wheel: number, lateralG=0, longitudinalG=0, verticalG=1, pedal=0) {
    const turn = Math.max(-HAND_TRAVEL, Math.min(HAND_TRAVEL, wheel));
    const lateral=Math.tanh(lateralG*0.69);
    const braking=Math.tanh(-longitudinalG*0.79);
    const bump=Math.tanh((verticalG-1)*0.54);
    const brace=T.MathUtils.clamp(0.48*pedal+0.48*Math.max(0,braking)+0.29*Math.abs(bump),0,1);
    const give=this.roadGrip?1:0.57;
    this.column.updateMatrix();
    for (const arm of this.arms) {
      // The outer arm braces against cornering load and closes the thumb
      // around the grip. The inner arm stays free to feed the rim.
      const outside=Math.max(0,-arm.side*lateral);
      const squeeze=T.MathUtils.clamp(brace+0.58*outside+0.21*Math.abs(lateral),0,1);
      const shoulder=arm.shoulder.copy(arm.restShoulder);
      shoulder.x-=0.012*lateral*give;
      shoulder.y+=(0.005*outside-0.008*bump)*give;
      shoulder.z+=(0.016*braking-0.003*outside)*give;
      let travel = turn,
        release = 0;
      if (this.roadGrip) {
        const sign = Math.sign(wheel);
        const magnitude = Math.abs(wheel);
        // The descending hand feeds first. Bands alternate, so one hand
        // always carries wheel torque while its partner slides round the rim.
        const start = REGRIP_START + (arm.side === sign ? REGRIP_SPAN : 0);
        travel = wheel;
        if (magnitude > start) {
          const cycles = (magnitude - start) / (2 * REGRIP_SPAN);
          const laps = Math.floor(cycles);
          const t = Math.min(1, (cycles - laps) * 2);
          const ease = t * t * t * (t * (6 * t - 15) + 10);
          travel = sign * (magnitude - 2 * REGRIP_SPAN * (laps + ease));
          release = 16 * t * t * (1 - t) * (1 - t);
        }
      }
      const angle = arm.angle + travel;
      const radius = arm.radius + release * arm.thickness * 0.14;
      this.hand
        .set(Math.cos(angle) * radius, Math.sin(angle) * radius, -release * arm.thickness * 0.22)
        .applyMatrix4(this.column.matrix);
      this.solve(arm);
      arm.gloveMesh.position.copy(this.hand);
      this.wrist.setFromAxisAngle(COLUMN_AXIS, angle);
      this.gripRoll.setFromAxisAngle(GRIP_AXIS,0.093*squeeze-0.087*release);
      arm.gloveMesh.quaternion.copy(this.column.quaternion).multiply(this.wrist).multiply(this.gripRoll);
      const shape=arm.gloveMesh.morphTargetInfluences;
      if(shape){
        if(this.roadGrip)shape[0]=release;
        shape[this.roadGrip?1:0]=squeeze*(1-release);
      }
      arm.gloveMesh.scale.setScalar(arm.thickness);
      arm.elbowMesh.position.copy(this.elbow);
      arm.elbowMesh.scale.setScalar(arm.thickness * 1.02);
      this.bone(arm.upperMesh, arm.shoulder, this.elbow, arm.thickness);
      const end=arm.wristSkin.fit(arm.gloveMesh,this.elbow,this.cuff);
      this.bone(arm.foreMesh, this.elbow, end, arm.thickness*(1+0.027*squeeze));
    }
  }
  /** Two-bone solve (law of cosines): elbow in `this.elbow`; the hand is pulled
   * back along the shoulder line when it is out of reach. */
  private solve(arm: Arm) {
    const { shoulder, upper: a, fore: b } = arm;
    const line = this.direction.copy(this.hand).sub(shoulder);
    const distance = line.length();
    const clamped = Math.min(Math.max(distance, Math.abs(a - b) + 1e-4), a + b - 1e-4);
    if (distance > 1e-6) line.multiplyScalar(1 / distance);
    else line.copy(arm.pole);
    if (clamped !== distance) this.hand.copy(shoulder).addScaledVector(line, clamped);
    const along = (a * a - b * b + clamped * clamped) / (2 * clamped),
      height = Math.sqrt(Math.max(0, a * a - along * along));
    const side = this.offset.copy(arm.pole).addScaledVector(line, -arm.pole.dot(line));
    if (side.lengthSq() < 1e-8) side.crossVectors(UP, line);
    side.normalize();
    this.elbow.copy(shoulder).addScaledVector(line, along).addScaledVector(side, height);
  }
  /** Unit cylinder (radius 1, height 1) laid between two points. */
  private bone(mesh: T.Mesh, from: T.Vector3, to: T.Vector3, radius: number) {
    const span = this.offset.copy(to).sub(from),
      length = span.length();
    mesh.position.copy(from).addScaledVector(span, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, length > 1e-9 ? span.multiplyScalar(1 / length) : UP);
    mesh.scale.set(radius, Math.max(length, 1e-4), radius);
  }
  /** Glove world (car-frame) positions, for tests and diagnostics. */
  gloves() {
    return this.arms.map((arm) => arm.gloveMesh.position.clone());
  }
  /** Bone lengths and the current elbow-to-shoulder / elbow-to-glove spans. */
  spans() {
    return this.arms.map((arm) => ({
      upper: arm.upper,
      fore: arm.fore,
      upperNow: arm.shoulder.distanceTo(arm.elbowMesh.position),
      foreNow: arm.elbowMesh.position.distanceTo(arm.gloveMesh.position),
    }));
  }
}
