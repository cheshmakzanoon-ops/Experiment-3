import * as T from 'three';
import { CREW_SHIN, CREW_THIGH, CrewPose, type CrewPoseStyle } from '../crew-pose.ts';
import { CREW_REST } from '../people-asset.ts';
import { pathHeight, type Guest, type PortPerson, type Shopper } from './port-life-plan.ts';

const PI = Math.PI,
  TAU = 2 * PI;
const identity = new T.Matrix4();
const xAxis = new T.Vector3(1, 0, 0);
const down = new T.Vector3(0, -1, 0);
const unit = new T.Vector3(1, 1, 1);
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const ramp = (steps: number) => (steps >= 0.5 ? steps : 0.5 * (steps + 0.5) ** 2);
const maxLeg = CREW_THIGH + CREW_SHIN - 0.003;

export interface PortMotion {
  person: PortPerson;
  x: number;
  y: number;
  z: number;
  height: number;
  yaw: number;
  gait: number;
  steps: number;
  along: number;
  turn: number;
  heading: number;
}
export function portMotion(person: PortPerson): PortMotion {
  return {
    person,
    x: person.x,
    y: person.y,
    z: person.z,
    height: 0.94 + 0.11 * ((person.seed * 17.1) % 1),
    yaw: person.yaw,
    gait: 0,
    steps: 0,
    along: 0,
    turn: 0,
    heading: 1,
  };
}

/** A path consists of a whole number of steps. One half-step at each end
 * accelerates/decelerates the pelvis while the first or last foot lifts.
 * Everything is evaluated in presentation time, including the pauses and
 * two-foot pivot, so reversals and a held photo frame are deterministic. */
export function sampleWalk(out: PortMotion, time: number) {
  const p = out.person;
  if (p.kind !== 'walker') return;
  const count = Math.round(p.length / (out.height * 0.536));
  const cadence = 1.69 + ((p.seed * 33.67) % 1) * 0.43;
  const walk = (count + 1) / cadence;
  const duration = walk + 2.35 + 3.8 * ((p.seed * 7.83) % 1);
  const t = time + 2 * duration * p.seed;
  const half = Math.floor(t / duration);
  const local = t - half * duration;
  const direction = half % 2 ? -1 : 1;
  const gait = Math.min(walk, local) * cadence - 0.5;
  const station = gait > count / 2 ? count - ramp(count - gait) : ramp(gait);
  out.along = ((direction > 0 ? station : count - station) * p.length) / count;
  out.gait = gait;
  out.steps = count;
  out.heading = direction;
  out.turn = smooth((local - walk - 0.36) / 1.47);
  out.x = p.x + p.dx * out.along;
  out.z = p.z + p.dz * out.along;
  out.y = pathHeight(p, out.along);
  out.yaw = p.yaw + (direction < 0 ? PI : 0) + PI * out.turn;
}

/** The same adult skeleton as the pit crew, driven here by pavement contact
 * points and chair dimensions. All joint targets are actor-local metres. */
export class PortStride {
  readonly pose = new CrewPose();
  /** Gaze, blink and mouth shape, animated from the same time as the limbs. */
  readonly expression = new T.Vector3();
  readonly hands = [new T.Vector3(), new T.Vector3()];
  readonly feet = [new T.Vector3(), new T.Vector3()];
  readonly pitch = [0, 0];
  readonly stance = [true, true];
  private readonly style: CrewPoseStyle = {
    pelvis: new T.Vector3(),
    torso: new T.Quaternion(),
    head: new T.Quaternion(),
    arms: [new T.Vector3(-0.34, -0.2, -1), new T.Vector3(0.34, -0.2, -1)],
    legs: [new T.Vector3(-0.043, 0, 1), new T.Vector3(0.043, 0, 1)],
  };
  private readonly euler = new T.Euler();
  private readonly inverse = new T.Matrix4();
  private readonly direction = new T.Vector3();
  private readonly shoulder = new T.Vector3();
  private readonly forward = new T.Vector3(0, 0, 1);

  private walk(p: Shopper, m: PortMotion, time: number) {
    const { height, gait, steps, along, heading, turn } = m;
    const active = smooth((gait + 0.5) * 1.4) * smooth((steps + 0.5 - gait) * 1.4);
    const angle = PI * gait;
    const sway = Math.cos(angle) * active;
    const stride = p.length / steps;
    const phase = time * 1.23 + p.seed * 15.3;
    this.expression.x = 0.32 * Math.sin(0.67 * phase);
    this.expression.z = 0.137 + 0.047 * Math.sin(phase);
    let hip = 0.862 - active * (0.026 - 0.015 * Math.cos(angle * 2));
    this.style.pelvis.set(-0.029 * sway, 0, 0.012 * active);
    for (let side = 0; side < 2; side++) {
      // The plant belongs to an integer ground station, not an offset
      // from the hips. It stays there until the other foot has landed.
      const previous = 2 * Math.floor((gait + 0.55 - side) / 2) + side;
      const from = Math.min(steps, Math.max(0, previous));
      const to = Math.min(steps, previous + 2);
      const u = T.MathUtils.clamp((gait - previous - 0.55) / 0.9, 0, 1);
      let d = (from + (to - from) * smooth(u)) * stride;
      if (heading < 0) d = p.length - d;
      const lift = Math.sin(PI * u) ** 2;
      const sign = side ? 1 : -1;
      const foot = this.feet[side];
      const pitch = 0.31 * Math.sin(TAU * u) * Math.sin(PI * u);
      const raise = 0.106 * lift + 0.025 * Math.max(0, pitch);
      const pivot = smooth(turn * 2 - side);
      const arc = (pivot - turn) * PI;
      const shift = 0.101 * sign;
      const pivotLift = Math.sin(PI * pivot) ** 2;
      foot.set(
        shift * Math.cos(arc),
        0.055 + raise + 0.085 * pivotLift + (pathHeight(p, d) - m.y) / height,
        0.035 - shift * Math.sin(arc) + ((d - along) * heading) / height,
      );
      this.stance[side] = lift < 0.0001 && pivotLift < 0.0001;
      this.pitch[side] = pitch;
      const dx = foot.x - this.style.pelvis.x - sign * 0.092;
      const dz = foot.z - this.style.pelvis.z;
      hip = Math.min(hip, foot.y + Math.sqrt(Math.max(0, maxLeg ** 2 - dx * dx - dz * dz)));
    }
    this.style.torso.setFromEuler(
      this.euler.set(
        0.026 + active * 0.046 + Math.sin(phase * 1.4) * 0.009,
        0.079 * Math.sin(angle) * active + 0.18 * Math.sin(TAU * turn),
        0.019 * sway,
        'YXZ',
      ),
    );
    this.style.head.setFromEuler(
      this.euler.set(
        -0.024 + 0.027 * Math.cos(phase * 1.62),
        0.29 * Math.sin(phase * 0.67) + 0.27 * Math.sin(TAU * turn),
        0.026 * Math.cos(phase * 0.7),
        'YXZ',
      ),
    );
    for (let side = 0; side < 2; side++) {
      const sign = side ? 1 : -1;
      this.shoulder
        .set(0.21 * sign, 0.54, 0)
        .applyQuaternion(this.style.torso)
        .add(this.style.pelvis);
      this.shoulder.y += hip;
      // Contralateral arm swing with enough elbow flex to avoid a straight
      // elbow singularity. The IK solver measures the wrist from the shoulder.
      this.direction
        .copy(down)
        .applyAxisAngle(xAxis, -0.12 + 0.39 * sign * Math.sin(angle) * active);
      this.direction.x = sign * 0.09;
      this.hands[side].copy(this.shoulder).addScaledVector(this.direction.normalize(), 0.588);
    }
    return hip;
  }

  private seated(p: Guest, m: PortMotion, time: number) {
    const phase = time * (0.93 + 0.24 * p.seed) + p.seed * 87.4;
    const breathe = 0.006 * Math.sin(phase * 1.8);
    const talk = smooth((Math.cos(phase * 0.58) - 0.25) / 0.7);
    this.expression.x = -0.17 * p.side + 0.18 * Math.sin(phase * 0.68);
    this.expression.z = 0.275 + talk * (0.412 + 0.219 * Math.sin(phase * 14.9));
    const hip = p.seat / m.height + 0.091;
    this.style.pelvis.set(0, 0, -0.029);
    this.style.torso.setFromEuler(
      this.euler.set(0.15 + breathe + 0.085 * talk, 0.064 * Math.sin(phase), 0.035 * p.side, 'YXZ'),
    );
    this.style.head.setFromEuler(
      this.euler.set(
        0.036 + 0.085 * talk * Math.cos(phase * 5.24),
        0.22 * Math.sin(phase * 0.68) + 0.19 * p.side,
        0.046 * Math.sin(phase * 1.4),
        'YXZ',
      ),
    );
    for (let side = 0; side < 2; side++) {
      const sign = side ? 1 : -1;
      const hand = sign === p.side ? talk : 0;
      this.feet[side].set(0.132 * sign, 0.055, 0.336 + 0.073 * sign * p.side);
      this.pitch[side] = 0;
      this.stance[side] = true;
      // Place the wrist just above the tabletop. During conversation one
      // hand describes a small arc while the other rests on the table.
      this.hands[side].set(
        sign * (0.148 + hand * 0.044 * Math.sin(phase * 4.1)),
        0.854 / m.height + breathe + hand * (0.242 + 0.05 * Math.sin(phase * 3.7)),
        0.458 / m.height - hand * 0.055,
      );
    }
    return hip;
  }

  solve(m: PortMotion, time: number) {
    const p = m.person;
    const age = time / (3.57 + 1.35 * p.seed) + p.seed;
    const eyelid = age - Math.floor(age);
    this.expression.y = smooth(eyelid / 0.014) * (1 - smooth((eyelid - 0.017) / 0.029));
    const hip = p.kind === 'walker' ? this.walk(p, m, time) : this.seated(p, m, time);
    const pose = this.pose.set(identity, hip, 0, this.hands, 0, this.feet, this.style);
    for (let side = 0; side < 2; side++) {
      const ankle = side ? 14 : 11,
        wrist = side ? 8 : 5;
      if (Math.abs(this.pitch[side]) > 1e-5) {
        pose.rotations[ankle].setFromAxisAngle(xAxis, this.pitch[side]);
        this.writeJoint(ankle);
      }
      if (p.kind === 'guest') {
        pose.rotations[wrist].setFromUnitVectors(down, this.forward);
        this.writeJoint(wrist);
      }
    }
    return pose;
  }

  private writeJoint(bone: number) {
    const rest = CREW_REST[bone];
    this.pose.matrices[bone]
      .compose(this.pose.joints[bone], this.pose.rotations[bone], unit)
      .multiply(this.inverse.makeTranslation(-rest.x, -rest.y, -rest.z));
  }
}
