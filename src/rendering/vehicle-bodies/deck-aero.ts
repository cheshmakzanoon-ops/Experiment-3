import * as T from 'three';
import { clamp } from '../../core/math.ts';
import type { WingSheet } from './body-sheet.ts';
import type { ClosedBodyModel } from './closed-body.ts';
import { pressing, type Pt } from './loft.ts';
import { festivalRearZ } from './festival-rear.ts';
import type { Detail } from './wheel.ts';

/** Continuous moulding over the skin of the boot. The first and last rows
 * run below the painted surface. The upturned return has a rolled edge and
 * dies into the deck at both tips, including after the rear-body warp. */
export function deckSpoiler(model: ClosedBodyModel, w: WingSheet, detail: Detail) {
  const duck = w.kind === 'ducktail',
    tail = Math.max(model.zRear + 0.012, model.f.z(w.at) - w.chord),
    span = Math.min(model.s.width * w.span, model.halfWidth(tail) * 1.77),
    height = clamp(
      model.f.y(w.height) - model.surfaceY(tail, 0),
      duck ? 0.069 : 0.034,
      duck ? 0.123 : 0.066,
    ),
    rows = detail === 0 ? 24 : detail === 1 ? 14 : 6;
  const profile: Pt[] = [
    [0, -0.012],
    [0.12, 0.022],
    [0.34, 0.094],
    [0.57, 0.246],
    [0.83, 0.669],
    [0.965, 0.975],
    [0.994, 1],
    [1, 0.896],
    [0.92, 0.565],
    [0.89, -0.01],
  ];
  const positions: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const u = Math.sin((i / rows - 0.5) * Math.PI),
      x = u * span * 0.5,
      gain = 1 - u ** 8,
      start = tail + w.chord + u * u * 0.026,
      chord = w.chord * (1 - 0.19 * u ** 4);
    for (const [t, h] of profile) {
      const z = start - t * chord;
      const offset = h < 0 ? h : h * height * gain - 0.003;
      positions.push(x, model.surfaceY(z, Math.abs(x)) + offset, z);
    }
    if (i > 0)
      for (let j = 1; j < profile.length; j++) {
        const a = (i - 1) * profile.length + j - 1,
          b = a + profile.length;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Race foil, resolved along the chord. Its nose, fixed mainplane and
 * smaller flap share a watertight radiused section with a sharp trailing
 * edge. Matching normals preserve the broad reflected stripe across a wing. */
export function gtFoil(chord:number,span:number,detail:Detail,flap=false) {
  const count=[20,12,6][detail];
  const section=(x:number)=>{
    const ring:T.Vector3[]=[];
    const edge=(i:number,side:number)=>{
      const t=(1-Math.cos(Math.PI*i/count))/2;
      const depth=chord*5*(flap?0.11:0.12)*(0.2969*Math.sqrt(t)-0.126*t-0.3516*t*t+0.2843*t**3-0.1036*t**4);
      const camber=4*(flap?0.009:0.044)*t*(1-t);
      return new T.Vector3(x,camber+side*(depth+0.0008*t),-t*chord);
    };
    for(let i=0;i<=count;i++) ring.push(edge(i,1));
    for(let i=count;i>0;i--) ring.push(edge(i,-1));
    return ring;
  };
  const corners=Array.from({length:2*count+1},(_,i)=>i).filter(i=>i!==count&&i!==count+1);
  return pressing([section(-span/2),section(span/2)],corners);
}

/** Cut and radius a laminate in side elevation. Local X is distance aft
 * of the wing leading edge. All positions stay in the detachable group. */
function plate(outline: Pt[], thickness: number, detail: Detail, relief?:number) {
  const bevel = detail === 0 ? 0.0016 : 0;
  const shape = new T.Shape(outline.map(([aft, h]) => new T.Vector2(aft, h)));
  if (relief && detail===0) {
    const slot = new T.Path();
    slot.moveTo(relief*0.48,-0.026);
    slot.lineTo(relief*0.52,-0.018);
    slot.lineTo(relief*0.85,-0.018);
    slot.lineTo(relief*0.91,-0.027);
    slot.lineTo(relief*0.85,-0.035);
    slot.lineTo(relief*0.54,-0.035);
    slot.closePath();
    shape.holes.push(slot);
  }
  return new T.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  })
    .translate(0, 0, bevel - thickness / 2)
    .rotateY(Math.PI / 2);
}

export function wingEndplate(w: WingSheet, detail: Detail, race=false) {
  const c = w.chord,
    upper = w.flap ? 0.139 : 0.102,
    rear = (w.flap ? 1.38 : 1.15) * c;
  return plate(
    [
      [-0.086 * c, -0.003],
      [-0.05 * c, 0.034],
      [0.19 * c, 0.074],
      [0.55 * c, upper - 0.018],
      [rear - 0.024, upper],
      [rear, upper - 0.012],
      [rear - 0.009, 0.027],
      [rear - 0.037, 0.01],
      [rear - 0.035, -0.027],
      [rear - 0.066, -0.058],
      [0.33 * c, -0.054],
      [0.035 * c, -0.031],
    ],
    0.012,
    detail,
    race?c:undefined,
  );
}

/** Broad neck at the foot, setback at the nose of the mainplane, swept
 * leading shoulder and a short saddle landing on top of the foil. */
export function wingUpright(w: WingSheet, foot: number, rise: number, detail: Detail) {
  const c = w.chord;
  if (w.kind === 'swan-neck')
    return plate(
      [
        [foot - 0.055, -rise],
        [foot + 0.04, -rise],
        [foot + 0.012, -rise * 0.35],
        [-0.028, 0.035],
        [-0.012, 0.064],
        [0.14 * c, 0.087],
        [0.28 * c, 0.083],
        [0.4 * c, 0.062],
        [0.61 * c, 0.062],
        [0.61 * c, 0.091],
        [0.34 * c, 0.118],
        [0.14 * c, 0.123],
        [-0.023, 0.113],
        [-0.055, 0.083],
        [-0.067, 0.039],
        [foot - 0.041, -rise * 0.45],
      ],
      0.019,
      detail,
    );
  return plate(
    [
      [foot - 0.073, -rise],
      [foot + 0.061, -rise],
      [foot + 0.028, -rise * 0.78],
      [0.66 * c, 0.018],
      [0.66 * c, 0.052],
      [0.27 * c, 0.047],
      [0.25 * c, 0.016],
      [foot - 0.052, -rise * 0.86],
    ],
    0.018,
    detail,
  );
}

export function uprightSeat(model: ClosedBodyModel, w: WingSheet) {
  const x = model.s.width * w.span * (w.kind === 'swan-neck' ? 0.22 : 0.28);
  const z = Math.max(
    model.zRear + 0.087,
    model.f.z(w.at) + (w.kind === 'swan-neck' ? 0.071 : -w.chord * 0.4),
  );
  const y=model.surfaceY(z,x);
  return { x, z:model.s.gtModel?festivalRearZ(model,x,z,y):z, y };
}
