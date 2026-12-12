import * as T from 'three';
import { expect, it } from 'vitest';
import { FormulaCrewPosture } from '../src/rendering/formula-crew-posture.ts';
import { CREW_REST } from '../src/rendering/people-asset.ts';
import { CrewPose, type CrewPoseStyle } from '../src/rendering/crew-pose.ts';

function style(): CrewPoseStyle {
  return {
    pelvis: new T.Vector3(0.014, 0, 0.01),
    torso: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.49),
    head: new T.Quaternion(),
    arms: [new T.Vector3(-0.8, -0.25, -0.3), new T.Vector3(0.8, -0.25, -0.3)],
    legs: [new T.Vector3(0, 0, 1), new T.Vector3(0, 0, 1)],
  };
}

it('loads both arms continuously as a mechanic reaches past the relaxed elbow at a moving hub', () => {
  const fit = new FormulaCrewPosture(),
    pose = new CrewPose();
  const actor = new T.Matrix4().makeRotationY(-1.31).setPosition(1.288, -0.62, 1.82);
  const inverse = actor.clone().invert();
  let previous = 0.56,
    largestJump = 0;
  for (let j = 0; j < 180; j++) {
    const frame = style(),
      forward = 0.38 + j * 0.001;
    const wrists = [3, 6].map((joint) =>
      CREW_REST[joint]
        .clone()
        .sub(CREW_REST[0])
        .applyQuaternion(frame.torso)
        .add(frame.pelvis)
        .add(new T.Vector3(0, 0.2, forward))
        .applyMatrix4(actor),
    );
    const h = fit.fit('gun', 1.6, 0.56, 0.8, inverse, wrists, frame);
    expect(h).toBeLessThanOrEqual(previous + 1e-8);
    largestJump = Math.max(largestJump, Math.abs(h - previous));
    pose.set(actor, h, 0.5, wrists, 0.12, undefined, frame);
    for (const i of [0, 1]) {
      expect(pose.reachable[i]).toBe(true);
      const wrist = pose.endpoint(i === 0 ? 4 : 7, CREW_REST[i === 0 ? 5 : 8], new T.Vector3());
      expect(wrist.distanceTo(wrists[i])).toBeLessThan(1e-6);
    }
    previous = h;
  }
  expect(previous).toBeLessThan(0.47);
  expect(largestJump).toBeLessThan(0.0026);
});

it('looks down at the working hands, returning to the authored gaze on a seek or signal duty', () => {
  const solver = new FormulaCrewPosture();
  const sample = (clock: number, release = false) => {
    const key = style();
    const h = solver.fit(
      release ? 'release' : 'install',
      clock,
      0.42,
      0.6,
      new T.Matrix4(),
      [new T.Vector3(-0.2, 0.46, 0.56), new T.Vector3(0.2, 0.46, 0.56)],
      key,
    );
    return { head: key.head.toArray(), h };
  };
  const initial = sample(0),
    busy = sample(2.1);
  expect(busy.head[0]).toBeGreaterThan(0.1);
  expect(sample(5.2)).toEqual(initial);
  expect(sample(2.1, true)).toEqual(initial);
  expect(sample(2.1)).toEqual(busy);
});
