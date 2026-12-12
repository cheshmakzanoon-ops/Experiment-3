import type { OpenWheelSheet } from './body-sheet.ts';
import type { BodyFrame } from './frame.ts';
import { roundedBox } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';
import type { WheelAssembly } from './wheel.ts';

/** Machined lift pads, in the same frame as the jacks' contact sockets.
 * The front spans the underside of the nose blade. The rear sits in the
 * channel between the innermost strakes, just behind the gearbox. */
export function formulaLiftPoints(f: BodyFrame, s: OpenWheelSheet) {
  return {
    front: [0, f.y(0.089), f.frontAxle + s.overhang[0] - 0.195],
    rear: [0, f.y(0.108), f.rearAxle - s.overhang[1] + 0.233],
  } as const;
}

export function mountLiftPads(parts: Parts, f: BodyFrame, s: OpenWheelSheet) {
  const pads = formulaLiftPoints(f, s),
    carbon = sharedMaterials.carbonSatin();
  for (const end of ['front', 'rear'] as const) {
    const [x, y, z] = pads[end];
    const h = end === 'front' ? 0.038 : 0.069;
    parts.add(
      roundedBox(end === 'front' ? 0.12 : 0.185, h, 0.118, 0.006, 1),
      carbon,
      placed(x, y + h * 0.5, z),
    );
  }
  const [, y, z] = pads.front;
  const bridge = s.noseHeight - 0.115;
  parts.add(
    roundedBox(0.083, bridge, 0.089, 0.009, 1),
    carbon,
    placed(0, y + 0.026 + bridge * 0.5, z),
  );
}

/** The loaded tyre is a non-spinning shader surface, the rim rolls, and
 * the brake disc shares the rim's angular phase. During service cancel the
 * translation in disc-local space so the disc stays at its real bearing.
 * Outside a change this returns before traversing or writing any geometry. */
export function poseServiceWheel(wheel: WheelAssembly, axial: number, lead: number) {
  const { tyre, spin } = wheel;
  if (!axial && !lead && !spin.position.x && !spin.position.z) return;
  tyre.position.set(axial, 0, lead);
  spin.position.copy(tyre.position);
  const rotor = spin.getObjectByName('Brake disc');
  if (rotor) {
    const phase = spin.rotation.x;
    rotor.position.set(-axial, -lead * Math.sin(phase), -lead * Math.cos(phase));
  }
}
