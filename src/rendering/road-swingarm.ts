import * as T from 'three';
import type { BikeMaterials } from './bike.ts';
import type { RiderDetail } from './rider.ts';
import { sampleProfile } from './profile-sampling.ts';

type Finish = Pick<BikeMaterials, 'steel' | 'dark' | 'carbon' | 'aluminium' | 'wheel'>;
type Frame = 'sport' | 'classic' | 'street';

const station = [0, .1, .23, .34, .44, .56, .70, .86, 1];
const axis = [.073, .073, .08, .106, .138, .156, .156, .155, .155];
const height = [.032, .026, .024, .025, .029, .036, .039, .031, .024];
const camber = [0, -.003, -.007, -.01, -.004, .006, .018, .01, 0];

/** Pivot and rear axle are the centres of the first and final rings.
 * Both spar shoulders flare after the rider's heel, passing through the
 * clear space between the tight and slack runs of the chain. */
function roadSpar(arm: number, side: number, frame: Frame, detail: RiderDetail) {
  const classic = frame === 'classic', sport = frame === 'sport';
  const rings = detail === 'high' ? 18 : detail === 'mid' ? 12 : 7;
  const sides = detail === 'high' ? 12 : 8;
  const vertices: number[] = [], uv: number[] = [], index: number[] = [];
  const exponent = classic ? 1 : sport ? .42 : .6;
  const curve = (x: number) => Math.sign(x) * Math.abs(x) ** exponent;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const x = side * sampleProfile(station, axis, t);
    const y = sampleProfile(station, camber, t) * (classic ? .25 : sport ? 1 : .75);
    const h = classic ? .017 : sampleProfile(station, height, t) * (sport ? 1 : .87);
    const width = classic ? .017 : h * .24 + .01;
    for (let j = 0; j < sides; j++) {
      const angle = (j * 2 * Math.PI) / sides;
      vertices.push(x + width * curve(Math.cos(angle)), y + h * curve(Math.sin(angle)), -arm * t);
      uv.push(j / sides, t);
      if (i === rings) continue;
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    const e = rings * sides;
    index.push(0, j, j + 1, e, e + j + 1, e + j);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A folded steel/carbon upper guard, pitched to the upper drive run and
 * relieved around the classic's pair of externally mounted shock bodies. */
function chainGuard(arm: number, classic: boolean) {
  const begin = .415, end = classic ? .69 : 1.036;
  const top = (t: number) => .065 + .061 * t;
  const shape = new T.Shape();
  shape.moveTo(arm * begin, top(begin) - .021);
  shape.lineTo(arm * begin, top(begin) - .004);
  shape.lineTo(arm * (begin + .034), top(begin + .034));
  shape.lineTo(arm * (end - .034), top(end - .034));
  shape.lineTo(arm * end, top(end) - .005);
  shape.lineTo(arm * (end - .02), top(end) - .016);
  for (const t of [end - .11, begin + .095]) {
    const tab = classic ? .014 : .033;
    shape.lineTo(arm * (t + .035), top(t) - .023);
    shape.lineTo(arm * (t + .01), tab);
    shape.lineTo(arm * (t - .018), tab);
    shape.lineTo(arm * (t - .035), top(t) - .027);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape, {
    depth: .003, bevelEnabled: false,
  }).rotateY(Math.PI / 2).translate(.137, 0, 0);
}

export function roadSwingarm(arm: number, frame: Frame, detail: RiderDetail, m: Finish) {
  const body = new T.Group();
  const classic = frame === 'classic', high = detail === 'high';
  const sides = high ? 14 : 8;
  const casting = classic ? m.steel : frame === 'sport' ? m.wheel : m.aluminium;
  body.name = classic ? 'Twin shock tubular rear fork' : 'Tapered road swingarm';
  const part = (name: string, geometry: T.BufferGeometry, mat: T.Material, x=0, y=0, z=0) => {
    const mesh = new T.Mesh(geometry, mat);
    mesh.name = name;
    mesh.position.set(x,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    body.add(mesh);
    return mesh;
  };
  const cross = (r: number, length: number, n=sides) =>
    new T.CylinderGeometry(r,r,length,n).rotateZ(Math.PI/2);
  for (const side of [-1,1]) {
    part('Road rear fork spar', roadSpar(arm, side, frame, detail), casting);
    if (detail === 'far') continue;
    part('Swingarm journal', cross(.033,.033), m.aluminium, side*.073);
    part('Rear axle boss', cross(.026,.04), casting, side*.155, 0, -arm);
    const block = new T.Shape();
    block.moveTo(-.018, -.017);
    block.lineTo(.028, -.017);
    block.quadraticCurveTo(.044, -.016, .044, 0);
    block.quadraticCurveTo(.044, .016, .028, .017);
    block.lineTo(-.018,.017);
    block.closePath();
    const eye = new T.Path();
    eye.absarc(0,0,.012,0,Math.PI*2,true);
    block.holes.push(eye);
    part('Rear axle adjuster',
      new T.ExtrudeGeometry(block, {depth:.007, bevelEnabled:false, curveSegments:high ? 5:3})
        .rotateY(-Math.PI/2),
      m.aluminium, side * .175 + .0035, 0, -arm);
    part('Rear axle nut', cross(.016,.012,6), m.steel, side*.183, 0,-arm);
    if (!high) continue;
    part('Axle bore', cross(.009,.0012), m.dark, side*.189, 0,-arm);
    part('Axle adjuster bolt', new T.CylinderGeometry(.0034,.0034,.05,6).rotateX(Math.PI/2),
      m.steel, side*.174,.004,-arm+.057);
    part('Adjuster locknut', new T.CylinderGeometry(.005,.005,.006,6).rotateX(Math.PI/2),
      m.steel, side*.174,.004,-arm+.055);
    if (classic)
      part('Rear spring pedestal', cross(.02,.033), casting, side*.155,.012,-arm*.84);
  }
  if (detail !== 'far') {
    part('Rear axle', cross(.011,.363), m.steel,0,0,-arm);
    if (!classic) {
      part('Boxed shock bridge', cross(.017,.145), casting,0,-.02,-arm*.12);
      for (const side of [-1,1])
        part('Swingarm bridge lug', cross(.021,.012), m.aluminium,side*.03,-.02,-arm*.12);
    }
    const finish = classic ? m.steel : m.carbon;
    part('Upper drive guard', chainGuard(arm,classic), finish);
    const a = .46, b = classic ? .653 : 1;
    const length = Math.hypot(arm, .061);
    part('Folded guard crown', new T.BoxGeometry(.039,.003,length*(b-a)),finish,.119,
      .064 + .061*(a+b)*.5, -arm*(a+b)*.5).rotation.x = Math.atan2(.061, arm);
  }
  return body;
}
