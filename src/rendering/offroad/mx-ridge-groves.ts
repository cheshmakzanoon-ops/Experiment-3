import { Random } from '../../core/math.ts';

/** Copses on the near spur and the high southern divide. Coordinates are
 * relative to the venue centroid. The trees and the understory baked into
 * the terrain must sample the same layout independently of build order. */
export function mxRidgeGroves(
  south: boolean,
  tree: (x: number, z: number, conifer: boolean, height: number) => void,
) {
  const random = new Random(south ? 29404 : 31028);
  for (let clump = 0; clump < 25; clump++) {
    const along = (((clump * 7) % 25) - 12) * (south ? 54 : 31);
    const depth = (random.next() - 0.5) * 78;
    const pine = random.next() > 0.21;
    for (let i = 0; i < 5; i++) {
      const young = i % 2 === 1;
      const station = along + (random.next() - 0.5) * 47;
      const shoulder = depth + random.next() * 25 - (young ? 32 : 0);
      const x = south ? station : 497 + 0.21 * station + 36 * Math.sin(station / 138) + shoulder;
      const z = !south ? station : -1320 - 0.22 * station - 105 * Math.sin(station / 284) - shoulder;
      const h = young ? 8 + random.next() * 11 : 17 + random.next() * 13;
      tree(x, z, young ? random.next() > 0.48 : pine, h);
    }
  }
}
