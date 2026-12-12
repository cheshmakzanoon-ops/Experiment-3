import * as T from 'three';
import { aeroPlate } from '../bodywork.ts';
import type { OpenWheelSheet } from './body-sheet.ts';
import type { CarMaterials } from './common.ts';
import type { BodyFrame } from './frame.ts';
import { loftRings, revolveX, roundedBox, type Pt, type Ring, type Track } from './loft.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';

/** Complete the bottom of the monocoque, bringing the tunnels up over
 * the rear axle and carrying the strakes on the actual exit contour. The
 * lateral cutbacks are measured from this car's own rear contact centres. */
export function buildFormulaFloor(
  parts: Parts,
  f: BodyFrame,
  s: OpenWheelSheet,
  model: string,
  bottom: Track,
  tail: number,
  near: boolean,
) {
  const carbon = sharedMaterials.carbonSatin();
  const narrow = model === 'fe4';
  const edge = s.sidepod + (narrow ? 0.037 : 0.054);
  const cut = Math.min(edge - 0.03, (f.trackRear - s.wheels.width[1]) * 0.5 - 0.041);
  const mouth = cut - 0.024;
  const exit = tail - 0.077;
  const scale = narrow ? 0.73 : model === 'fr3' ? 0.9 : 1;
  const throat = f.rearAxle + 0.239;
  const ramp: Pt[] = [
    [0, 0.154],
    [0.16, 0.115],
    [0.38, 0.068],
    [0.58, 0.032],
    [0.79, 0.009],
    [1, 0],
  ];
  const rings: Ring[] = [];
  const base = f.y(0.029);
  function section(z: number, w: number, h: number, up = 0) {
    const roof = Math.max(h + 0.016, bottom.at(Math.max(z, tail)) + 0.012);
    const half: Pt[] = [
      [0, h],
      [w - 0.037, h],
      [w - 0.009, h + 0.001 + up * 0.4],
      [w, h + 0.006 + up],
      [w - 0.001, h + 0.014 + up],
      [w - 0.009, h + 0.018 + up],
      [w - 0.049, h + 0.017],
      [0.207, h + 0.017],
      [0.119, roof - 0.003],
      [0, roof],
    ];
    rings.push({ z, half });
  }
  const lip: Pt[] = [];
  for (const [t, rise] of ramp) {
    const z = exit + t * (throat - exit),
      h = base + scale * rise;
    section(z, mouth + t * (cut - mouth), h);
    if (t < 0.79) lip.push([z, h + 0.007]);
  }
  section(f.rearAxle + f.radius + 0.025, cut + 0.029, base);
  section(f.rearAxle + f.radius + 0.176, edge - 0.019, base, 0.009);
  section(f.rearAxle + f.radius + 0.32, edge, base, 0.022);
  section(f.frontAxle - 1.08, edge, base, 0.021);
  section(f.frontAxle - 0.87, edge - 0.011, base, 0.012);
  section(f.frontAxle - 0.63, edge - 0.099, base, 0.006);
  section(f.frontAxle - 0.472, 0.326, base);
  parts.add(loftRings(rings, { capStart: true, capEnd: true }), carbon);
  // The central passage stays open for the rear jack saddle.
  const partitions = narrow ? [0.51, 0.96] : [0.303, 0.663, 0.96];
  for (const frac of partitions) {
    const x = frac * mouth;
    for (const side of [-1, 1]) {
      const guide: Pt[] = [
        ...lip,
        [lip.at(-1)![0] + 0.021, base + 0.002],
        [exit + 0.071, base + 0.001],
        [exit + 0.002, base + 0.027 + frac * 0.016],
      ];
      parts.add(aeroPlate(guide, frac > 0.9 ? 0.009 : 0.004), carbon, placed(side * x, 0, 0));
    }
  }
  if (!near) return;
  // Laminate edge and inlet fences curl around the front of each pod.
  for (const side of [-1, 1]) {
    const z = f.frontAxle - 0.812;
    for (let i = 0; i < (model === 'fx26' ? 3 : 2); i++) {
      const w = 0.318 + i * (edge - 0.418) * 0.5;
      parts.add(
        aeroPlate(
          [
            [0.16, 0],
            [0.121, 0.065],
            [0.021, 0.124],
            [-0.057, 0.142],
            [-0.131, 0.081],
            [-0.184, 0.014],
            [-0.191, 0.004],
          ],
          0.006,
        ),
        carbon,
        placed(side * w, base + 0.012, z - i * 0.025, 0, -0.147 * side),
      );
    }
    const start = f.rearAxle + f.radius + 0.286,
      end = f.frontAxle - 1.032;
    parts.add(
      aeroPlate(
        [
          [start, 0.026],
          [start + 0.062, 0.062],
          [end - 0.124, 0.049],
          [end, 0.023],
        ],
        0.004,
      ),
      carbon,
      placed(side * (edge - 0.018), base, 0),
    );
  }
}

/** Rolled titanium lips have a second wall and recessed bore. Keep the
 * central rain light low, visible through the gap below the beam wing. */
export function buildFormulaOutlet(
  parts: Parts,
  f: BodyFrame,
  mats: CarMaterials,
  model: string,
  tail: number,
  near: boolean,
) {
  const narrow = model === 'fe4';
  const y = f.y(narrow ? 0.319 : 0.364);
  const carbon = sharedMaterials.carbonSatin();
  const pipe = (x: number, r: number, h: number) => {
    const shell = revolveX(
      [
        [r * 0.83, 0],
        [r, 0.038],
        [r, 0.091],
        [r - 0.001, 0.094],
        [r - 0.004, 0.094],
        [r - 0.005, 0.029],
      ],
      near ? 24 : 10,
    );
    parts.add(shell.rotateY(Math.PI / 2), sharedMaterials.exhaust(), placed(x, h, tail + 0.023));
    parts.add(
      new T.CircleGeometry(r - 0.004, near ? 20 : 10),
      sharedMaterials.grille(),
      placed(x, h, tail - 0.008, 0, Math.PI),
    );
  };
  if (model === 'jf2') for (const side of [-1, 1]) pipe(side * 0.05, 0.032, y);
  else {
    pipe(0, narrow ? 0.032 : 0.041, y);
    if (near && model === 'fx26') for (const side of [-1, 1]) pipe(side * 0.067, 0.014, y - 0.013);
  }
  const light = y - (narrow ? 0.079 : 0.099);
  parts.add(roundedBox(0.108, 0.091, 0.062, 0.013, 1), carbon, placed(0, light, tail - 0.023));
  if (near) {
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        parts.add(
          roundedBox(0.023, 0.018, 0.008, 0.003, 1),
          mats.tail,
          placed(i * 0.028, light + j * 0.022, tail - 0.055),
        );
      }
  } else
    parts.add(roundedBox(0.084, 0.069, 0.008, 0.003, 1), mats.tail, placed(0, light, tail - 0.055));
}
