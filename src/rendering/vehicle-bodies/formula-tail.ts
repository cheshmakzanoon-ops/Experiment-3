import * as T from 'three';
import { aeroPlate, wingElement } from '../bodywork.ts';
import type { OpenWheelSheet } from './body-sheet.ts';
import type { BuiltLod, CarMaterials } from './common.ts';
import type { BodyFrame } from './frame.ts';
import type { Pt } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';
import type { Detail } from './wheel.ts';

/** The high part has a moulded return. At race distance preserve the
 * silhouette, omitting the edge radius and its two extra bevel rings. */
function cheek(outline: readonly Pt[], thickness: number, rounded: boolean) {
  if (rounded) return aeroPlate(outline, thickness);
  const shape = new T.Shape(outline.map(([z, y]) => new T.Vector2(-z, y)));
  const g = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  return g.translate(0, 0, -thickness * 0.5).rotateY(Math.PI / 2);
}

/** Modern single-seater rear assemblies. Wing, journals, actuator fairings,
 * beam and gearbox stays live on the same breakaway group. Measurements
 * start at the centreline leading edge of the fixed mainplane. */
export function buildFormulaTail(
  rear: Parts,
  lod: BuiltLod,
  frame: BodyFrame,
  sheet: OpenWheelSheet,
  mats: CarMaterials,
  model: string,
  adjustable: boolean,
  detail: Detail,
) {
  const carbon = sharedMaterials.carbon();
  const { behind = 0.42, height = 0.92, span = 1, chord = 0.36 } = sheet.rearWingAt ?? {};
  const mainY = frame.y(height),
    mainZ = frame.rearAxle - behind;
  const tier = detail === 0 ? 'high' : detail === 1 ? 'mid' : 'far';
  const wide = model === 'jf2',
    twin = model === 'fx26',
    school = model === 'fe4';
  const tipRise = wide ? 0.033 : twin ? 0.045 : 0.016;
  const incidence = school ? 0.14 : 0.183;
  const seat = (x: number, y: number, z: number, rx = 0, rz = 0) =>
    placed(x, mainY + y, mainZ + z, rx, 0, rz);
  const main = wingElement(
    span + 0.004,
    chord,
    -0.022,
    0.021,
    twin ? 0.034 : 0.019,
    -tipRise,
    tier,
  );
  rear.add(main.translate(0, 0, -chord * 0.5), carbon, seat(0, 0, 0, incidence));

  // Keep the bearing axis straight as the sections taper. A positive
  // incidence raises the trailing edge; DRS backs off that incidence.
  const angle = 0.55,
    depth = 0.2,
    journal = 0.176;
  const lead = school ? 0.24 : 0.3;
  const pinY = 0.09 + journal * Math.sin(angle);
  const pinZ = -lead - journal * Math.cos(angle);
  const flap = wingElement(span - 0.012, depth, -0.009, 0.011, 0, 0, tier);
  flap.translate(0, 0, journal - depth * 0.5).rotateX(angle);
  if (adjustable) {
    // The shadow proxy streams a flat triangle list. Batch the two bearing
    // cheeks into that same moving part so their silhouettes move with it.
    const rotating = new Parts();
    rotating.add(flap, carbon);
    if (detail < 2)
      for (const side of [-1, 1]) {
        rotating.add(
          cheek(
            [
              [-0.014, -0.008],
              [-0.011, 0.013],
              [0.009, 0.015],
              [0.055, -0.019],
              [0.079, -0.046],
              [0.028, -0.024],
            ],
            0.012,
            detail === 0,
          ),
          carbon,
          placed(side * (span * 0.5 - 0.012), 0, 0),
        );
      }
    const [movable] = rotating.build(new T.Group(), true);
    movable.name = 'Drag reduction upper element';
    movable.position.set(0, mainY + pinY, mainZ + pinZ);
    lod.flap = movable;
  } else rear.add(flap, carbon, seat(0, pinY, pinZ));

  const root = frame.y(school ? 0.38 : 0.435) - mainY;
  const sweep = wide ? 0.068 : twin ? 0.113 : 0.041;
  const plate: Pt[] = [
    [0.024, -0.016],
    [-0.019, 0.081],
    [-0.133, 0.109],
    [-0.217, 0.149],
    [pinZ + 0.083, 0.207],
    [pinZ - 0.043, 0.21],
    [pinZ - 0.051, 0.119],
    [pinZ + 0.016, -0.006],
    [-0.31, -0.111],
    [-0.246 - sweep, root + 0.087],
    [-0.18 - sweep, root - 0.034],
    [0.025, root - 0.008],
    [0.044, root + 0.052],
    [-0.041, -0.133],
  ];
  for (const side of [-1, 1]) {
    const x = side * (span * 0.5 + 0.006);
    rear.add(cheek(plate, 0.012, detail === 0), mats.paint, seat(x, 0, 0));
    if (detail === 2) continue;
    // Leading pinstripe follows the concave waist of the endplate.
    const face = x + side * (detail === 0 ? 0.008 : 0.006);
    rear.add(
      cheek(
        [
          [-0.015, 0.029],
          [-0.115, 0.069],
          [pinZ + 0.105, 0.157],
          [pinZ + 0.052, 0.154],
          [-0.165, 0.016],
          [-0.054, -0.036],
        ],
        0.002,
        false,
      ),
      mats.accent,
      seat(face, 0, 0),
    );
    for (let i = 0; i < (twin ? 3 : 2); i++) {
      const z = -0.07 - i * 0.063;
      rear.add(
        cheek(
          [
            [z, root + 0.005],
            [z - 0.025, root + 0.003],
            [z - 0.065, root + 0.146],
            [z - 0.018, root + 0.071],
          ],
          0.003,
          false,
        ),
        carbon,
        seat(face, 0, 0),
      );
    }
    if (adjustable) {
      // Seat the hinge through the inboard edge of the rotating skin.
      rear.add(
        new T.CylinderGeometry(0.014, 0.014, 0.036, detail === 0 ? 16 : 8),
        carbon,
        seat(x - side * 0.005, pinY, pinZ, 0, Math.PI * 0.5),
      );
      if (detail === 0)
        rear.add(
          new T.CylinderGeometry(0.007, 0.007, 0.006, 8),
          mats.accent,
          seat(x + side * 0.014, pinY, pinZ, 0, Math.PI * 0.5),
        );
    }
    if (detail === 0) {
      // Three pressure relief lips stepped across the rear cutaway.
      for (let i = 0; i < 3; i++) {
        const h = 0.012 + i * 0.021;
        rear.add(
          cheek(
            [
              [-0.384, h],
              [-0.288, h + 0.033],
              [-0.317, h + 0.027],
              [-0.392, h - 0.006],
            ],
            0.005,
            false,
          ),
          carbon,
          seat(face, 0, 0),
        );
      }
    }
  }
  if (detail === 2) return;
  // The beam spans into the feet of both endplates. The two-tier car
  // carries a second, narrower blade tucked beneath the gearbox.
  const beamTier = detail === 0 ? 'mid' : 'far';
  rear.add(
    wingElement(span + 0.002, 0.202, -0.011, 0.014, 0.012, -0.009, beamTier),
    carbon,
    seat(0, root, -0.109, 0.115),
  );
  if (twin)
    rear.add(
      wingElement(span + 0.002, 0.125, -0.006, 0.008, 0.012, -0.006, beamTier),
      carbon,
      seat(0, root + 0.061, -0.177, 0.247),
    );
  const base = frame.y(0.4) - mainY;
  for (const x of wide || school ? [0] : [-0.083, 0.083]) {
    rear.add(
      cheek(
        [
          [0.099, base],
          [0.016, base],
          [-0.062, -0.131],
          [-0.115, -0.044],
          [-0.184, -0.007],
          [-0.089, -0.005],
          [-0.034, -0.059],
          [0.012, -0.169],
        ],
        0.019,
        detail === 0,
      ),
      carbon,
      seat(x, 0, 0),
    );
  }
}
