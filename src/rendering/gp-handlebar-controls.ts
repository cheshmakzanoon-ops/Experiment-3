import * as T from 'three';
import type { RiderDetail } from './rider.ts';

/** Cylindrical axis is local Y, matching the bar. The inboard flange, twin
 * retaining grooves, fine diamonds and an off-centre mould mark share a draw. */
export function gpGripGeometry(side: number, detail: RiderDetail) {
  const count = detail === 'high' ? 24 : 16;
  const rows: [number, number][] = [
    [-0.06, 0.0105],
    [-0.06, 0.016],
    [-0.057, 0.018],
    [-0.054, 0.0165],
    [-0.052, 0.0158],
    [-0.05, 0.0168],
  ];
  const knurls = detail === 'high' ? 12 : 6;
  for (let i = 1; i <= knurls; i++) rows.push([-0.05 + (0.093 * i) / knurls, 0.0168]);
  rows.push(
    [0.046, 0.0158],
    [0.048, 0.0168],
    [0.053, 0.017],
    [0.054, 0.0215],
    [0.058, 0.022],
    [0.06, 0.02],
    [0.06, 0.0105],
  );
  const geom = new T.LatheGeometry(
    rows.map(([y, r]) => new T.Vector2(r, y)),
    count,
  );
  const pos = geom.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const row = i % rows.length,
      column = Math.floor(i / rows.length);
    const [y, radius] = rows[row];
    const knurled = row >= 6 && row < 6 + knurls && (row + column) % 2 === 0;
    const mark = side < 0 && y >= 0.053 && column === count / 2;
    const relief = (knurled ? 0.00072 : 0) + (mark ? 0.0013 : 0);
    const scale = 1 + relief / radius;
    pos.setXYZ(i, pos.getX(i) * scale, y, pos.getZ(i) * scale);
  }
  geom.computeVertexNormals();
  // Keep the axis/winding right handed when mirroring the inboard flange.
  if (side < 0) geom.rotateZ(Math.PI);
  return geom;
}

/** Fixed right-hand protector. Both ends clear the rotating grip and the
 * foremost brake-lever tip. Coordinates are in the steering-head frame. */
export function gpLeverGuard(detail: RiderDetail) {
  const path = new T.CatmullRomCurve3([
    new T.Vector3(-0.359, -0.07, -0.063),
    new T.Vector3(-0.378, -0.075, -0.057),
    new T.Vector3(-0.385, -0.072, -0.018),
    new T.Vector3(-0.381, -0.06, 0.034),
    new T.Vector3(-0.375, -0.049, 0.064),
    new T.Vector3(-0.356, -0.043, 0.075),
  ]);
  return new T.TubeGeometry(
    path,
    detail === 'high' ? 16 : 8,
    0.0055,
    detail === 'high' ? 8 : 5,
    false,
  );
}

/** One steering-frame datum for the grip, bored end weight, lever perch,
 * throttle axis and the bar stock right through the master-cylinder clamp. */
export function roadControlLayout(side: number, upright: boolean) {
  const rise = upright ? .1 : 0, spread = upright ? .07 : 0;
  const grip = new T.Vector3(side * (.3 + spread), -.06 + rise, -.05);
  const rotation = new T.Quaternion().setFromEuler(
    new T.Euler(0, side*.22, Math.PI/2-side*.18),
  );
  const axis = new T.Vector3(0,-side,0).applyQuaternion(rotation);
  const along = (distance:number) => grip.clone().addScaledVector(axis,distance);
  const atX = (distance:number) => along((side*distance-grip.x)/axis.x);
  const lever = new T.Vector3(side*(.211+spread), -.034+rise,.03);
  return { grip, rotation, axis, lever, along, atX };
}

/** Either clip-on is a straight through-tube. The one-piece roadster bar
 * sweeps up from two central saddles and returns square to each grip.
 * The two halves meet under the central clamp. */
export function handlebarStock(side: number, upright: boolean, detail:RiderDetail) {
  const frame = roadControlLayout(side,upright);
  const end = frame.along(.064);
  const sides = detail === 'high' ? 10 : 6;
  if (!upright) {
    const start = frame.atX(.102);
    const centre = start.clone().lerp(end,.5);
    return new T.CylinderGeometry(.0104,.0104,start.distanceTo(end),sides,1,true)
      .applyQuaternion(frame.rotation).translate(centre.x,centre.y,centre.z);
  }
  const controls = [
    new T.Vector3(0,.048,.014), new T.Vector3(.063*side,.048,.014),
    new T.Vector3(.105*side,.052,.015), new T.Vector3(.152*side,.067,.014),
    new T.Vector3(.182*side,.071,.003), frame.atX(.223),frame.atX(.266),end,
  ];
  return new T.TubeGeometry(new T.CatmullRomCurve3(controls),
    detail==='high' ? 21: detail==='mid' ? 14:8, .0104, sides);
}

export function switchCluster() {
  const rings = [
    [.0104,-.016],[.018,-.016],[.022,-.013],[.023,.008],
    [.0215,.013],[.018,.016],[.0104,.016],
  ];
  return new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),12);
}

export function leverBracket() {
  // This fixed lug runs from under the handlebar to the projecting
  // hinge pin. A wider heel blends into the clamping boss.
  const profile = [
    [-.017,-.066],[.017,-.066],[.019,-.052],[.01,.001],
    [.006,.01],[-.007,.01],[-.012,.002],[-.02,-.052],
  ];
  const shape = new T.Shape(profile.map(([x,z])=>new T.Vector2(x,z)));
  return new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false}).rotateX(Math.PI/2);
}

export function barEndWeight() {
  const turning = [
    [.009,-.0055],[.017,-.0055],[.019,-.004],[.019,.0035],
    [.016,.006],[.005,.006],[.005,.0005],[.001,.0005],
  ];
  return new T.LatheGeometry(turning.map(([r,y])=>new T.Vector2(r,y)),10);
}
