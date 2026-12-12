import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The race TFT sits on the dipped inner fairing. Housing dimensions are
 * local to the display. Cable clips and the airbox harness use chassis
 * coordinates so they stay forward of the full steering sweep. */
export const GP_DISPLAY_MOUNT = new T.Vector3(0, .305, .625);
export const GP_DISPLAY_PITCH = .72;

function bezel() {
  const position: number[] = [], index: number[] = [], colour: number[] = [], uv: number[] = [];
  // Each row gives half width, half height, depth, hood projection and finish.
  // Top and side edges overhang the glass. A recessed lower edge leaves
  // the four telltale banks visible even as the rider shifts into the turn.
  const rows = [
    [.071, .0405,  .013, 0,     0x11141a],
    [.079, .0455,  .007, 0,     0x1e2227],
    [.080, .046,  -.006, .006,  0x21262b],
    [.079, .0455, -.008, .007,  0x0e1011],
    [.079, .0455, -.011, .007,  0x303539],
    [.077, .044,  -.013, .0075, 0x34393b],
    [.069, .0393, -.012, .006,  0x222626],
    [.068, .0383, -.011, 0,     0x07090b],
  ];
  const n = 12;
  for (const [row, [w,h,z,lip,tint]] of rows.entries()) {
    const edge = Math.max(.0004,(w-.068)*.5);
    const swatch = new T.Color(tint);
    const outline = [
      [w-edge,-h],[w,-h+edge],[w,h-edge],[w-edge*.38,h-edge*.38],[w-edge,h],
      [0,h],[-w+edge,h],[-w+edge*.38,h-edge*.38],[-w,h-edge],[-w,-h+edge],[-w+edge,-h],[0,-h],
    ];
    for (const [j,[x,y]] of outline.entries()) {
      const u = x/w, v = y/h;
      position.push(x,y,z - lip * (v+1)*.5);
      uv.push(.5+u*.5,.5+v*.5);
      colour.push(swatch.r,swatch.g,swatch.b);
      if (row === rows.length - 1) continue;
      const a = row*n+j, b = row*n+(j+1)%n;
      index.push(a,a+n,b,b,a+n,b+n);
    }
  }
  for (const row of [0, rows.length-1]) {
    const first = row*n, centre = position.length/3;
    position.push(0,0,rows[row][2]);
    uv.push(.5,.5);
    colour.push(.003,.003,.003);
    for (let i=0;i<n;i++) {
      const a = first+i, b = first+(i+1)%n;
      if (!row) index.push(centre,a,b);
      else index.push(centre,b,a);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position,3));
  g.setAttribute('color', new T.Float32BufferAttribute(colour,3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  g.dispose();
  return flat;
}

/** One draw including the stepped shade, turned fasteners, rubber
 * connector boots and braided harness loop. No new maps or pose state. */
export function gpInstrumentCase() {
  const pieces: T.BufferGeometry[] = [bezel()];
  const pigment = new T.Color();
  function add(g: T.BufferGeometry, tint: number) {
    pigment.setHex(tint);
    const count = g.getAttribute('position').count;
    const colour = new Float32Array(count*3);
    for (let i=0; i<count; i++) pigment.toArray(colour,3*i);
    g.setAttribute('color',new T.BufferAttribute(colour,3));
    if (g.index) {
      pieces.push(g.toNonIndexed());
      g.dispose();
    } else pieces.push(g);
  }
  function chassis(g: T.BufferGeometry) {
    const origin = GP_DISPLAY_MOUNT;
    return g.translate(-origin.x,-origin.y,-origin.z).rotateX(-GP_DISPLAY_PITCH);
  }
  for (const sign of [-1,1]) {
    // Torx sockets and rubber seats on the raised left and right rims.
    for (const y of [-.029,.029]) {
      const z = -.0125-.0075*(y+.046)/.092;
      const rim = new T.LatheGeometry([
        new T.Vector2(.00375,0), new T.Vector2(.00375,.0018),
        new T.Vector2(.0032,.0025), new T.Vector2(.0014,.0025),
        new T.Vector2(.0014,.0013),
      ],8);
      add(rim.rotateX(-Math.PI/2).translate(sign*.0732,y,z+.0009),0x8b8b82);
    }
    // The lower mounts are continuous with the carbon lip under the unit.
    add(chassis(new T.CylinderGeometry(.009,.011,.011,10)
      .translate(sign*.086,.287,.572)),0x1d2023);
    add(chassis(new T.CylinderGeometry(.006,.006,.003,6)
      .translate(sign*.086,.293,.572)),0x848681);
    // Both signal leads exit the rear of the case and loop down the
    // recessed airbox. Different lengths keep the two curves independent.
    const wire = new T.CatmullRomCurve3([
      new T.Vector3(sign*.071,.302,.618),
      new T.Vector3(sign*.079,.297,.605),
      new T.Vector3(sign*.088,.294,.585),
      new T.Vector3(sign*.075,.289,.56),
      new T.Vector3(sign*.064,.276,.551),
      new T.Vector3(sign*.066,.246,.555),
      new T.Vector3(sign*.05,.218+sign*.009,.563),
      new T.Vector3(sign*.019,.214+sign*.009,.57),
      new T.Vector3(sign*.016,.202+sign*.009,.59),
    ]);
    add(chassis(new T.TubeGeometry(wire,15,.0034,6)),sign===1?0x262a2b:0x353636);
    const at = wire.getPoint(.61);
    const boot = new T.CylinderGeometry(.0048,.0048,.011,8);
    boot.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),wire.getTangent(.61)));
    add(chassis(boot.translate(at.x,at.y,at.z)),sign===1?0x9b4423:0x606560);
  }
  const result = mergeGeometries(pieces,false)!;
  for (const g of pieces) g.dispose();
  result.name = 'Race TFT shade, fasteners and twin harness';
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}
