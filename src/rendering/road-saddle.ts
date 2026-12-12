import * as T from 'three';
import type { BikeMaterials } from './bike.ts';
import type { RiderDetail } from './rider.ts';
import { sampleProfile } from './profile-sampling.ts';

/** [Z, seat pan, cushion crown, half width], in the sprung frame. The
 * roadster steps up to the pillion. The classic ends at its painted hump. */
const ROADSTER = [
  [-.633, .283, .302, .056],
  [-.593, .279, .319, .093],
  [-.515, .257, .318, .115],
  [-.454, .238, .287, .125],
  [-.375, .224, .265, .128],
  [-.279, .218, .26, .117],
  [-.187, .211, .265, .09],
  [-.116, .207, .242, .053],
];
const CLASSIC = [
  [-.564, .277, .303, .086],
  [-.517, .253, .296, .118],
  [-.46, .225, .267, .123],
  [-.398, .216, .253, .119],
  [-.288, .214, .25, .111],
  [-.185, .209, .252, .095],
  [-.104, .206, .26, .057],
];

/** A closed foam pad with a rolled perimeter. The transverse pleats of
 * the vintage saddle flatten at the shoulders of the upholstery. */
export function roadSaddle(classic: boolean, detail: RiderDetail) {
  const profile = classic ? CLASSIC : ROADSTER;
  const zs = profile.map(row => row[0]);
  const curves = [1, 2, 3].map(j => profile.map(row => row[j]));
  const sides = detail === 'high' ? 24 : detail === 'mid' ? 16 : 8;
  const steps = detail === 'high' ? (classic ? 44 : 28) : detail === 'mid' ? 18 : 8;
  const positions: number[] = [], uv: number[] = [], index: number[] = [];
  const signPow = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = T.MathUtils.lerp(zs[0], zs[zs.length - 1], t);
    const [floor, crown, width] = curves.map(curve => sampleProfile(zs, curve, z));
    const relief = classic && detail === 'high'
      ? .0022 * Math.sin(t * Math.PI * 22) * T.MathUtils.smoothstep(t, .08, .22)
        * (1 - T.MathUtils.smoothstep(t, .84, .98))
      : 0;
    for (let j = 0; j <= sides; j++) {
      const angle = ((j / sides) * 2 - .5) * Math.PI;
      const c = Math.cos(angle), s = Math.sin(angle);
      const across = signPow(c, .68);
      const bolster = classic ? 0 : .007 * Math.max(0, s) * Math.abs(across) ** 1.55;
      const piping = .0016 * Math.exp(-(((s - .26) / .21) ** 2));
      positions.push(
        across * (width + piping),
        T.MathUtils.lerp(floor, crown, (1 + signPow(s, .55)) * .5) + bolster
          + relief * T.MathUtils.smoothstep(s, .23, .82),
        z,
      );
      uv.push(j / sides, t);
      if (i === steps || j === sides) continue;
      const a = i * (sides + 1) + j, b = a + sides + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  for (const end of [0, 1]) {
    const station = profile[end * (profile.length - 1)];
    const start = end * steps * (sides + 1);
    const centre = positions.length / 3;
    positions.push(0, (station[1] + station[2]) * .5, station[0]);
    uv.push(.5, .5);
    for (let j = 0; j < sides; j++) {
      const a = start + j;
      if (end) index.push(centre, a, a + 1);
      else index.push(centre, a + 1, a);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.name = classic ? 'Pleated café saddle' : 'Sculpted roadster dual seat';
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  const a = new T.Vector3(), b = new T.Vector3();
  for (let i = 0; i <= steps; i++) {
    const k = i * (sides + 1);
    a.fromBufferAttribute(normals, k).add(b.fromBufferAttribute(normals, k + sides)).normalize();
    normals.setXYZ(k, a.x, a.y, a.z);
    normals.setXYZ(k + sides, a.x, a.y, a.z);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

function tailBlade(rim: boolean, high: boolean) {
  const shape = new T.Shape();
  shape.moveTo(0, -.012);
  shape.lineTo(.042, -.004);
  shape.quadraticCurveTo(.05, 0, .052, .012);
  shape.lineTo(0, .006);
  shape.lineTo(-.052, .012);
  shape.quadraticCurveTo(-.05, 0, -.042, -.004);
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: rim ? .017 : .005,
    bevelSize: rim ? .0025 : .0008,
    bevelThickness: .001,
    bevelSegments: high ? 2 : 1,
    curveSegments: high ? 5 : 2,
  });
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 4.5 * p.getX(i) ** 2);
  g.computeVertexNormals();
  return g;
}

function roundLens(rim: boolean, sides: number) {
  const profile = rim
    ? [[.029, -.012], [.035, -.007], [.035, .008], [.033, .012], [.028, .012]]
    : [[.031, .003], [.031, .013], [.027, .018], [.022, .019],
      [.022, .017], [.019, .021], [.013, .021], [.013, .020], [.009, .022], [0, .023]];
  return new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), sides)
    .rotateX(-Math.PI / 2);
}

/** The bezel sits into the painted shell and the lens turns with the
 * sprung frame. Use the existing brake-light emitter for both designs. */
export function fitRoadSeatAndLamp(
  sprung: T.Group, classic: boolean, detail: RiderDetail,
  materials: Pick<BikeMaterials, 'seat' | 'aluminium' | 'lamp' | 'dark'>,
) {
  const seat = new T.Mesh(roadSaddle(classic, detail), materials.seat);
  seat.name = seat.geometry.name;
  seat.castShadow = seat.receiveShadow = true;
  sprung.add(seat);
  const high = detail === 'high';
  for (const rim of [true, false]) {
    if (rim && detail === 'far') continue;
    const geometry = classic
      ? roundLens(rim, high ? 24 : detail === 'mid' ? 14 : 8)
      : tailBlade(rim, high);
    const material = rim ? (classic ? materials.aluminium : materials.dark) : materials.lamp;
    const part = new T.Mesh(geometry, material);
    part.position.set(0, classic ? .361 : .302, classic ? -.722 : rim ? -.671 : -.675);
    part.name = rim ? 'Tail light bezel' : 'Profiled stop lens';
    part.castShadow = part.receiveShadow = rim;
    sprung.add(part);
  }
}

/** Two faceted red chevrons sit just ahead of the tail opening. The
 * reflective carrier is formed by the same lower shell as the recess. */
export function sportStopLens(high: boolean) {
  const p: number[] = [], uv: number[] = [], index: number[] = [];
  const segments = high ? 12 : 6;
  const section = [
    [1, 0], [.92, -.0025], [.7, -.0037], [.18, -.0041], [-.72, -.0036],
    [-1, -.0024], [-1, 0],
  ];
  for (const side of [-1, 1]) {
    const first = p.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = side * (.003 + .032 * t);
      const y = -.004 + .012 * t * t;
      const width = .0078 * (1 - .41 * t);
      const reflector = high && !(i % 2) ? .00057 : 0;
      for (const [s, depth] of section) {
        p.push(x, y + width * s, depth + (depth < 0 ? reflector : 0));
        uv.push(.5 + x * 12, .5 + s * .5);
      }
    }
    const stride = section.length;
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j + 1 < stride; j++) {
        const a = first + i * stride + j, b = a + stride;
        if (side === 1) index.push(a, b, a + 1, b, b + 1, a + 1);
        else index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    for (let end = 0; end <= 1; end++) {
      const a = first + end * stride * segments;
      for (let i = 1; i + 1 < stride; i++) {
        if ((end === 1) === (side > 0)) index.push(a, a + i + 1, a + i);
        else index.push(a, a + i, a + i + 1);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
