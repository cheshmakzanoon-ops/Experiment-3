import * as T from 'three';
import { aeroPlate } from '../bodywork.ts';
import type { OpenWheelSheet } from './body-sheet.ts';
import type { BodyFrame } from './frame.ts';
import { roundedBox, type Ring } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import type { Link } from './open-wheel.ts';
import { Parts, placed } from './parts.ts';

const jointHeight = (s: OpenWheelSheet) => Math.min(0.093, 0.53 * s.wheels.rimRadius);
const jointX = (s: OpenWheelSheet, wheel: number) =>
  (wheel % 2 ? -1 : 1) * (s.wheels.width[wheel < 2 ? 0 : 1] * 0.5 - 0.017);

/** Intersect a horizontal pick-up line with the actual station, including
 * the narrowing nose and the rise over the gearbox. Keep a small shoulder
 * above the pin rather than letting an upper arm pierce the paint. */
function shoulder(section: Ring, y: number) {
  let x = 0;
  const { half } = section;
  for (let i = 1; i < half.length; i++) {
    const [x0, y0] = half[i - 1],
      [x1, y1] = half[i];
    if (y0 === y1 || (y - y0) * (y - y1) > 0) continue;
    x = Math.max(x, x0 + ((x1 - x0) * (y - y0)) / (y1 - y0));
  }
  return x;
}

export function buildFormulaArms(
  parts: Parts,
  f: BodyFrame,
  sheet: OpenWheelSheet,
  station: (z: number) => Ring,
  near: boolean,
) {
  const links: Link[] = [];
  const carbon = sharedMaterials.carbonSatin();
  for (let wheel = 0; wheel < 4; wheel++) {
    const front = wheel < 2,
      side = wheel % 2 ? 1 : -1;
    const zHub = front ? f.frontAxle : f.rearAxle;
    const yHub = front ? f.hubFront : f.hubRear;
    for (const dz of front ? [0.204, -0.259] : [0.236, -0.161]) {
      const z = zHub + dz,
        section = station(z);
      const top = section.half.at(-1)![1] - 0.044;
      const bottom = section.half[0][1] + 0.038;
      // Upper and lower wishbones must retain their vertical order on
      // both ends. Each pair converges at one rotating spherical joint.
      for (const direction of [1, -1]) {
        const y = T.MathUtils.clamp(yHub + (direction > 0 ? 0.102 : -0.07), bottom, top);
        const x = side * shoulder(section, y);
        links.push({
          wheel,
          inboard: new T.Vector3(x, y, z),
          offset: new T.Vector3(jointX(sheet, wheel), direction * jointHeight(sheet), 0),
        });
        if (near) {
          parts.add(roundedBox(0.048, 0.041, 0.057, 0.009, 1), carbon, placed(x, y, z));
          parts.add(
            new T.CylinderGeometry(0.009, 0.009, 0.047, 8),
            carbon,
            placed(x + side * 0.01, y, z),
          );
        }
      }
    }
  }
  return links;
}

/** One carrier per hub. Only steering, camber and suspension travel move
 * this casting. The rim, brake disc and locking nut rotate around its bore. */
export function mountFormulaUpright(
  pivot: T.Group,
  sheet: OpenWheelSheet,
  wheel: number,
  near: boolean,
) {
  const x = jointX(sheet, wheel),
    h = jointHeight(sheet);
  const half = sheet.wheels.width[wheel < 2 ? 0 : 1] * 0.5;
  const side = wheel % 2 ? 1 : -1;
  const steel = sharedMaterials.steel();
  const casting = new Parts();
  const shape = near
    ? aeroPlate(
        [
          [-0.013, -h],
          [-0.023, -h * 0.57],
          [-0.041, -0.022],
          [-0.041, 0.03],
          [-0.018, h],
          [0.011, h],
          [0.034, 0.027],
          [0.03, -0.029],
          [0.012, -h],
        ],
        0.023,
      )
    : new T.BoxGeometry(0.023, h * 2, 0.041);
  casting.add(shape, steel, placed(x, 0, 0));
  const shaft = side * half * 0.18 - x;
  casting.add(
    new T.CylinderGeometry(0.031, 0.032, Math.abs(shaft), near ? 14 : 8),
    steel,
    placed(x + shaft * 0.5, 0, 0, 0, 0, Math.PI / 2),
  );
  if (near) {
    for (const sign of [-1, 1]) {
      casting.add(new T.SphereGeometry(0.019, 10, 6), steel, placed(x, sign * h, 0));
      casting.add(
        new T.CylinderGeometry(0.011, 0.011, 0.046, 8),
        steel,
        placed(x, sign * h, 0, Math.PI / 2),
      );
    }
    casting.add(
      new T.CylinderGeometry(0.045, 0.046, 0.034, 16),
      steel,
      placed(x, 0, 0, 0, 0, Math.PI / 2),
    );
    casting.add(
      new T.CylinderGeometry(0.021, 0.021, 0.041, 12),
      steel,
      placed(x, 0, 0, 0, 0, Math.PI / 2),
    );
  }
  const [carrier] = casting.build(pivot, near);
  carrier.name = 'Steered upright';
}
