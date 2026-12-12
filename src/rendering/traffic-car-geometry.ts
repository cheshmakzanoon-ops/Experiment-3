import * as T from 'three';
import { VEHICLES, vehicleIndex, type VehicleDefinition } from '../simulation/vehicles.ts';
import { bodySheetFor, type ClosedSheet } from './vehicle-bodies/body-sheet.ts';

import { add, box, face, merge, patch, type Parts, type Point } from './traffic-mesh.ts';
import { trafficCabin } from './traffic-greenhouse.ts';
export const TRAFFIC_BODY_PARTS = ['paint', 'glazing', 'trim', 'lamps'] as const;
export type TrafficBodyGeometry = Record<(typeof TRAFFIC_BODY_PARTS)[number], T.BufferGeometry>;
export interface TrafficVisualProfile {
  readonly vehicle: VehicleDefinition;
  readonly index: number;
  readonly sheet: ClosedSheet;
}

/** A deliberately bounded palette. Each target uses the existing original
 * body sheet, including its actual wheelbase and cabin silhouette. New road
 * entries use the closest existing dimensions until this palette is reviewed. */
const PROFILE_IDS = [
  'rh3',
  'rs5',
  'rm8',
  'rg63',
  'rp6',
  'rr4',
  'lx12',
  'rd2',
  'eh3',
  'sc7',
] as const;
export const TRAFFIC_VISUAL_PROFILES: readonly TrafficVisualProfile[] = PROFILE_IDS.map((id) => {
  const vehicle = VEHICLES[id],
    sheet = bodySheetFor(vehicle);
  if (!sheet || sheet.kind !== 'closed') throw new Error(`Missing traffic body sheet: ${id}`);
  return { vehicle, index: vehicleIndex(id), sheet };
});

/** Four material groups, identical vertex topology for every sheet. Dimensions
 * are metres at the traffic body's ground + half-height origin, +Z forward.
 * Roadster roofs collapse intentionally; the open cockpit remains visible.
 * Wheels are separate so neither rolling nor steering deforms the body. */
export function trafficBodyGeometry({
  vehicle: v,
  sheet: s,
}: TrafficVisualProfile): TrafficBodyGeometry {
  const paint: Parts = [],
    glazing: Parts = [],
    trim: Parts = [],
    headlamps: Parts = [],
    stopLamps: Parts = [],
    indicators: Parts = [];
  const white = 0xffffff,
    dark = 0x172026,
    rubber = 0x15181b,
    metal = 0x9aa7af;
  const origin = v.halfExtents[1],
    y = (height: number) => height - origin;
  const hx = s.width / 2,
    front = v.wheelPositions[0][2],
    rear = v.wheelPositions[2][2];
  const nose = front + s.overhang[0],
    tail = rear - s.overhang[1],
    length = nose - tail;
  const floor = y(s.floor),
    axleY = y(v.spec.wheelRadius),
    arch = v.spec.wheelRadius + 0.045;
  const zAt = (station: number) => front - station * v.spec.wheelbase;
  const [screen, , , back] = s.cabin.map(zAt);
  const open = s.style === 'roadster' || !!s.open,
    truck = s.style === 'truck';
  // Nine semantic rings plus the cockpit and arch stations are retained for
  // all profiles. Do not deduplicate coincident stations: topology is shared.
  const rings = [
    [tail, hx * 0.88, y(s.tail)],
    [tail + s.overhang[1] * 0.24, hx * 0.96, y(s.deck)],
    [rear, hx, y(s.belt)],
    [rear + v.spec.wheelbase * 0.22, hx * 0.97, y(s.belt)],
    [(rear + front) / 2, hx * 0.96, y(s.belt)],
    [front - v.spec.wheelbase * 0.22, hx * 0.98, y(s.bonnet)],
    [front, hx, y(s.bonnet)],
    [nose - s.overhang[0] * 0.24, hx * 0.96, y(s.nose) + 0.05],
    [nose, hx * (s.noseWidth ?? 0.86), y(s.nose)],
  ];
  // Shape-preserving spline slopes keep the fender peaks tangent while
  // keeping the stamped shoulder inside the sheet's dimensional envelope.
  const slopes=rings.map((p,i)=>[1,2].map(column=>{
    const a=rings[Math.max(0,i-1)],b=rings[Math.min(rings.length-1,i+1)];
    const before=(p[column]-a[column])/(p[0]-a[0]||1);
    const after=(b[column]-p[column])/(b[0]-p[0]||1);
    return i===0?after:i===rings.length-1?before:before*after<=0?0:
      (2*before*after)/(before+after);
  }));
  const profile = (z: number) => {
    let i = 0;
    while (i < rings.length - 2 && z > rings[i + 1][0]) i++;
    const a = rings[i],
      b = rings[i + 1],
      span=b[0]-a[0], t = (z - a[0]) / span;
    const value=(k:number)=>a[k]+(b[k]-a[k])*t*t*(3-2*t)+
      span*t*(1-t)*((1-t)*slopes[i][k-1]-t*slopes[i+1][k-1]);
    let belt = value(2);
    // Low sports-car bonnets sit below the tyre crown. The fender shoulder
    // must rise over the rolled arch instead of folding its side faces back
    // down through the wheel opening.
    for (const axle of [rear, front]) {
      const d = Math.abs(z - axle),
        outer = arch + 0.018;
      if (d < outer) belt = Math.max(belt, axleY + Math.sqrt(outer * outer - d * d) + 0.018);
    }
    return { width:value(1), belt };
  };
  const stations = [...rings.map((r) => r[0]),screen,screen-.096,back,back+.095];
  for (const axle of [rear, front]) {
    stations.push(axle - arch - 0.002, axle + arch + 0.002);
    for (let i = 0; i <= 14; i++) {
      if(i!==7) stations.push(axle + Math.cos((i * Math.PI) / 14) * arch);
    }
  }
  stations.sort((a, b) => a - b);
  const shoulder = [-0.975, -0.91, -0.63, 0, 0.63, 0.91, 0.975];
  const crown = (x: number) => 0.048 * (1 - x * x) + 0.019 * (1 - x ** 12);
  // A rolled sill, shallow door scallop, highlight below the handles and
  // radiused return into the deck. The cap copies these exact edge rows.
  const flank = [
    [0, 0.924, 0.41],
    [0.105, 0.977, 0.7],
    [0.38, 0.966, 0.91],
    [0.78, 1.004, 1],
    [0.944, .996, 1],
    [1, 0.975, 1],
  ];
  const top: Point[] = [],
    topIndex: number[] = [];
  for (const z of stations) {
    const p = profile(z);
    const recess =
      truck && z < back - 0.08 && z > tail + 0.12
        ? 0.29
        : z < screen && z > back
          ? open ? 0.31 : 0.216
          : 0;
    for (const x of shoulder) {
      // The parcel shelf sits above the rear wheel tubs. Limit the
      // recess locally so the inner deck cannot cross the tyre aperture.
      const d=Math.min(Math.abs(z-front),Math.abs(z-rear));
      const clearance=d>=arch ? recess : Math.max(0,p.belt-axleY-Math.sqrt(arch*arch-d*d)-.014);
      const inset = Math.abs(x) < 0.91 ? Math.min(clearance,recess) : 0;
      top.push([x * p.width, p.belt + crown(x / 0.975) - inset, z]);
    }
  }
  for (let row = 0; row < stations.length - 1; row++)
    for (let col = 0; col < shoulder.length - 1; col++) {
      const a = row * shoulder.length + col,
        b = a + shoulder.length;
      topIndex.push(a, b, a + 1, a + 1, b, b + 1);
    }
  patch(paint, top, topIndex, white);
  for (const side of [-1, 1]) {
    const points: Point[] = [],
      index: number[] = [];
    for (const z of stations) {
      const p = profile(z);
      let sill = floor;
      for (const axle of [rear, front]) {
        const d = Math.abs(z - axle);
        if (d <= arch + 0.00001) sill = Math.max(sill, axleY + Math.sqrt(Math.max(0,arch * arch - d * d)));
      }
      const atArch = Math.min(Math.abs(z - rear), Math.abs(z - front)) <= arch + 0.00001;
      for (const [t, w] of flank)
        points.push([
          side * p.width * (atArch ? Math.max(w, 1 - 0.025 * t ** 8) : w),
          sill + (p.belt - sill) * t,
          z,
        ]);
    }
    for (let row = 0; row < stations.length - 1; row++)
      for (let col = 0; col < flank.length - 1; col++) {
        const a = row * flank.length + col,
          b = a + flank.length;
        index.push(...(side > 0 ? [a, a + 1, b + 1, a, b + 1, b] : [a, b + 1, a + 1, a, b, b + 1]));
      }
    patch(paint, points, index, white);
    // Baked rocker occlusion lives in the common colour stream, so every
    // morph keeps the same registration without nine extra GPU targets.
    const colour = paint[paint.length - 1].getAttribute('color');
    for (let i = 0; i < index.length; i++) {
      const k = flank[index[i] % flank.length][2];
      colour.setXYZ(i, k, k, k);
    }
    for (const axle of [rear, front]) {
      const lip: Point[] = [],
        well: Point[] = [],
        indices: number[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i * Math.PI) / 14;
        for (const radius of [arch, arch + 0.018]) {
          const z = axle + Math.cos(a) * radius;
          lip.push([side * (profile(z).width + 0.002), axleY + Math.sin(a) * radius, z]);
        }
        const z = axle + Math.cos(a) * arch,
          height = axleY + Math.sin(a) * arch;
        well.push(
          [side * profile(z).width, height, z],
          [side * (profile(z).width - 0.18), height, z],
        );
        if (i < 14) {
          const j = i * 2;
          indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3);
        }
      }
      const lipIndex = indices.slice();
      if (side < 0)
        for (let i = 0; i < lipIndex.length; i += 3)
          [lipIndex[i + 1], lipIndex[i + 2]] = [lipIndex[i + 2], lipIndex[i + 1]];
      patch(paint, lip, lipIndex, white);
      patch(trim, well, indices, rubber);
    }
  }
  // Join the deck, shoulder and sill at the same heights as the side
  // panels. The intermediate vertices carry real bumper curvature across the
  // pressed face rather than triangulating a flat cap from its first corner.
  for (const z of [tail, nose]) {
    const p = profile(z),
      points: Point[] = [],
      indices: number[] = [];
    const heights = flank.slice();
    if (z === tail) {
      heights.splice(2, 0, [0.22, 0.979], [0.3, 0.9775]);
      heights.splice(5,0,[.527,.986],[.675,.996]);
    }
    for (const [t, width] of heights) {
      for (const x of shoulder) {
        const across = x / 0.975;
        const top = p.belt + crown(across);
        points.push([across * width * p.width, floor + t * (top - floor), z]);
      }
    }
    for (let row = 0; row < heights.length - 1; row++)
      for (let col = 0; col < shoulder.length - 1; col++) {
        const a = row * shoulder.length + col,
          b = a + shoulder.length;
        indices.push(
          ...(z === nose ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]),
        );
      }
    patch(paint, points, indices, white);
  }
  box(trim, 0, floor + 0.024, (nose + tail) / 2, hx * 1.5, 0.045, length * 0.9, rubber);

  const { frontBaseY, pillar } = trafficCabin({ vehicle:v,sheet:s },paint,trim,glazing,profile);
  for(const side of [-1,1]) {
    const rearGap = rear + arch + 0.06,
      frontGap = front - arch - 0.06;
    const sedan = s.style === 'saloon';
    const centreGap = sedan ? T.MathUtils.clamp(pillar, rearGap + 0.26, frontGap - 0.26) : rearGap;
    for (const z of [rearGap, centreGap, frontGap]) {
      const points: Point[] = [],
        index: number[] = [];
      for (const [t, w] of flank) {
        const j = points.length;
        const zz = z + (z === frontGap ? -1 : 1) * 0.028 * (1 - t) ** 2;
        const p = profile(zz);
        for (const edge of [-1, 1])
          points.push([
            side * (p.width * w + 0.0024),
            floor + (p.belt - floor) * t,
            zz + edge * 0.0033,
          ]);
        if (j > 0) index.push(j - 2, j - 1, j, j, j - 1, j + 1);
      }
      patch(trim, points, index, 0x32393b);
    }
    for (const z of [rearGap + 0.17, centreGap + 0.17]) {
      const p = profile(z),
        x = side * (p.width * 1.003 + 0.003),
        h = floor + (p.belt - floor) * 0.81;
      box(trim, x, h, z, 0.013, 0.042, 0.16, dark);
      box(trim, x + side * 0.009, h + 0.008, z, 0.015, 0.022, 0.147, metal);
    }
    box(trim, side * hx * 0.94, frontBaseY + 0.02, screen - 0.08, 0.08, 0.035, 0.07, dark);
    add(
      paint,
      new T.SphereGeometry(1, 8, 5)
        .scale(0.048, 0.047, 0.1)
        .translate(side * hx * 0.96, frontBaseY + 0.07, screen - 0.13),
      white,
    );
    box(glazing, side * hx * 0.96, frontBaseY + 0.07, screen - 0.223, 0.075, 0.05, 0.008, 0xa3b5bf);
  }
  // A recessed bed liner on the pickup; the same topology sits under the
  // enclosed boot on the other profiles, so morph target counts stay fixed.
  const bedFront = truck ? back - 0.1 : tail + 0.2,
    bedRear = tail + 0.14;
  box(
    trim,
    0,
    truck ? y(s.deck) - 0.28 : floor + 0.05,
    (bedFront + bedRear) / 2,
    hx * 1.38,
    0.025,
    Math.max(0.02, bedFront - bedRear),
    rubber,
  );

  // Long fittings need intermediate vertices at the same curved surface as
  // the bumper. A box has just its two end vertices across a strip: its long
  // planar face can cut through the paint between them. Back faces live inside
  // the presswork. The exposed lip has a small bevel at its upper/lower edge.
  const panel = (
    parts: Parts,
    x: number,
    h: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tint: number,
    cols = 1,
  ) => {
    const direction = z > (nose + tail) * 0.5 ? 1 : -1;
    const bevel = depth >= 0.018 ? Math.min(height * 0.12, depth * 0.4) : 0;
    const rows = bevel
      ? [-height / 2, -height / 2 + bevel, height / 2 - bevel, height / 2]
      : [-height / 2, height / 2];
    const points: Point[] = [],
      index: number[] = [];
    for (let r = 0; r < rows.length; r++) {
      const inset = r === 0 || r === rows.length - 1 ? bevel : 0;
      const tuck = inset > 0 ? Math.min(width * 0.08, height * 0.21) : 0;
      for (let c = 0; c <= cols; c++) {
        points.push([
          x + (width - 2 * tuck) * (c / cols - 0.5),
          h + rows[r],
          z + direction * (depth / 2 - inset),
        ]);
        if (c < cols && r < rows.length - 1) {
          const a = r * (cols + 1) + c,
            b = a + cols + 1;
          index.push(
            ...(direction > 0 ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]),
          );
        }
      }
    }
    patch(parts, points, index, tint);
  };
  const noseY = y(s.nose),
    tailY = y(s.tail),
    frontWidth = profile(nose).width;
  panel(trim, 0, noseY - 0.23, nose + 0.012, frontWidth * 1.1, 0.21, 0.025, rubber, 8);
  for (let i = 0; i < 4; i++)
    panel(trim, 0, noseY - 0.155 - i * 0.048, nose + 0.028, frontWidth, 0.011, 0.015, 0x556168, 8);
  panel(trim, 0, floor + 0.025, nose + 0.015, frontWidth * 1.73, 0.046, 0.029, rubber, 8);
  // A folded bumper insert and a recessed registration panel give the back
  // a readable waist even when the car ahead occupies only a few dozen pixels.
  const bumperY = floor + (tailY - floor) * 0.25;
  const plateY = floor+(tailY-floor)*.647;
  const plateHalf=Math.min(.063,(tailY-floor)*.087);
  panel(trim, 0, bumperY, tail - 0.014, hx * 1.56, 0.055, 0.035, dark, 10);
  panel(trim, 0, floor + 0.048, tail - 0.009, hx * 1.3, 0.085, 0.025, rubber, 10);
  panel(trim, 0, plateY + 0.004, tail - 0.009, 0.524, 2*plateHalf+.044, 0.025, 0x252b30, 2);
  panel(trim,0,plateY+plateHalf+.023,tail-.022,.45,.008,.009,metal,2);
  // Leave the rear enamel flat, in front of the radiused bumper surface.
  patch(trim,[
    [.237,plateY-plateHalf,tail-.024],[-.237,plateY-plateHalf,tail-.024],
    [-.237,plateY+plateHalf,tail-.024],[.237,plateY+plateHalf,tail-.024],
  ],[0,1,2,0,2,3],white,[[0,0,3],[1,0,3],[1,1,3],[0,1,3]]);
  for (const side of [-1, 1]) {
    const x = side * frontWidth * 0.67;
    const inlet = side * frontWidth * 0.716;
    panel(trim, inlet, noseY - 0.256, nose + 0.012, frontWidth * 0.264, 0.139, 0.022, dark, 3);
    for (const offset of [-0.028, 0.028])
      panel(
        trim,
        inlet,
        noseY - 0.256 + offset,
        nose + 0.028,
        frontWidth * 0.228,
        0.012,
        0.008,
        0x50565b,
        3,
      );
    panel(trim, x, noseY - 0.075, nose + 0.01, 0.34, 0.13, 0.03, dark, 4);
    panel(trim, x, noseY - 0.075, nose + 0.028, 0.29, 0.09, 0.012, 0x414e55, 4);
    for (const dx of [-0.07, 0.07])
      add(
        headlamps,
        new T.SphereGeometry(1, 8, 2, 0, Math.PI * 2, 0, Math.PI / 2)
          .scale(0.03, 0.012, 0.03)
          .rotateX(Math.PI / 2)
          .translate(x + dx, noseY - 0.08, nose + 0.039),
        0xfff3db,
      );
    panel(headlamps, x, noseY - 0.035, nose + 0.038, 0.27, 0.014, 0.008, 0xf4f8ff, 4);
    panel(indicators, x + side * 0.137, noseY - 0.07, nose + 0.039, 0.018, 0.057, 0.008, 0xff8c24);
    const lightType = s.lamps.rear;
    const wide = lightType === 'bar' || lightType === 'strip';
    const lensWidth = wide ? hx * 0.61 : 0.32;
    const lensHeight = lightType === 'strip' ? 0.063 : wide ? 0.105 : 0.123;
    const rearX = side * (hx * 0.78 - lensWidth * 0.48);
    // Each blade follows both the bumper wrap and a raised outer point.
    // Keep the light signature continuous at a distance. The lower return,
    // separator and blind reflector remain visible through the smoked lens.
    const blade=(parts: Parts, tint:number, start:number, end:number, low:number, high:number, depth:number, steps:number)=>{
      const points:Point[]=[], index:number[]=[];
      for(let j=0;j<=steps;j++) {
        const u=start+(end-start)*j/steps;
        const rise=(wide?.27:.16)*u + .26*u*u;
        const scale=(wide?.91:1) - .43*Math.abs(u*2)**4;
        const x=rearX+side*lensWidth*u;
        for(const v of [low,high])
          points.push([
            x+side*lensWidth*(v-.1)*(.059+.085*u),
            tailY-.105+lensHeight*(rise+v*scale),
            tail-depth-.003*(1-u*u*4),
          ]);
        const k=j*2;
        if(j<steps) index.push(...(side>0?[k,k+1,k+2,k+1,k+3,k+2]:[k,k+2,k+1,k+1,k+2,k+3]));
      }
      patch(parts,points,index,tint);
    };
    blade(trim,dark,-.54,.54,-.73,.57,.018,9);
    blade(trim,0x671420,-.52,.5,-.64,.5,.024,9);
    blade(stopLamps,0xff1910,-.475,.446,-.275,.278,.033,9);
    blade(trim,0xf17b73,-.426,.43,.288,.328,.0335,8);
    blade(trim,0xbbbec2,-.276,.16,-.478,-.33,.031,6);
    blade(indicators,0xff8c24,.446,.498,-.39,.4,.035,2);
  }
  const topY = tailY - 0.04,
    bottomY = floor + (tailY - floor) * 0.54;
  const seam: Point[] = [],
    seams: number[] = [];
  const line = [
    [-0.75, topY],
    [-0.74, tailY - 0.21],
    [-0.7, bottomY + 0.04],
    [-0.62, bottomY],
    [-0.42, bottomY],
    [-0.21, bottomY],
    [0, bottomY],
    [0.21, bottomY],
    [0.42, bottomY],
    [0.62, bottomY],
    [0.7, bottomY + 0.04],
    [0.74, tailY - 0.21],
    [0.75, topY],
  ];
  for (let i = 0; i < line.length; i++) {
    const previous = line[Math.max(0, i - 1)],
      next = line[Math.min(line.length - 1, i + 1)];
    const dx = (next[0] - previous[0]) * hx,
      dy = next[1] - previous[1],
      scale = 0.0034 / Math.hypot(dx, dy);
    for (const side of [-1, 1])
      seam.push([
        line[i][0] * hx - dy * scale * side,
        line[i][1] + dx * scale * side,
        tail - 0.009,
      ]);
    if (i < line.length - 1)
      seams.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  patch(trim, seam, seams, 0x273034);
  // Circuit assignment is constant across every catalogue morph. Only the
  // three drive levels change per instance, preserving a single optical draw.
  const circuits = [headlamps, stopLamps, indicators];
  const vertexCounts = circuits.map((parts) =>
    parts.reduce((count, part) => count + part.getAttribute('position').count, 0),
  );
  const optics = merge(circuits.flat());
  const channels = new Uint8Array(optics.getAttribute('position').count);
  let start = 0;
  for (let circuit = 0; circuit < vertexCounts.length; circuit++) {
    channels.fill(circuit, start, start + vertexCounts[circuit]);
    start += vertexCounts[circuit];
  }
  optics.setAttribute('trafficLampCircuit', new T.BufferAttribute(channels, 1));
  const geometry = {
    paint: merge(paint),
    glazing: merge(glazing),
    trim: merge(trim),
    lamps: optics,
  };
  // Tool the end panels, grilles, sockets and individual lenses together.
  // The centre section stays broad, the corners wrap around the flank and
  // the bottom of the bumper rolls under. The panel normal follows the same
  // deformation, including where a lamp projects beyond the nominal length.
  const n = new T.Vector3(),
    noseHalf = profile(nose).width,
    tailHalf = profile(tail).width;
  for (const g of Object.values(geometry)) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        h = pos.getY(i),
        z = pos.getZ(i);
      const direction = z >= front ? 1 : z <= rear ? -1 : 0;
      if (!direction) continue;
      const end = direction > 0 ? nose : tail;
      const transition = s.overhang[direction > 0 ? 0 : 1] * 0.83;
      const t = T.MathUtils.clamp(1 - ((end - z) * direction) / transition, 0, 1);
      if (t === 0) continue;
      const weight = t * t * (3 - 2 * t);
      const u = Math.max(0, (Math.abs(x) / hx - 0.35) / 0.65);
      const lower = T.MathUtils.clamp((floor + 0.21 - h) / 0.21, 0, 1);
      const depth = (truck ? 0.15 : 0.245) * Math.min(1, transition / 0.65);
      const bumperSpan = (tailY - floor) * 0.21;
      const q = (h - floor - (tailY - floor) * 0.31) / bumperSpan;
      const bumper = direction < 0 ? Math.max(0, 1 - q * q) : 0;
      // Fade the vertical presswork before the side-panel seam so the
      // skirt and cap share their edge between the original sill stations.
      const half = direction > 0 ? noseHalf : tailHalf;
      const edge = T.MathUtils.clamp((0.91 - Math.abs(x) / half) / 0.25, 0, 1);
      const middle = edge * edge * (3 - 2 * edge);
      const press = 0.075 * lower * lower - 0.082 * bumper * bumper;
      const inset = depth * u * u + middle * press;
      pos.setZ(i, z - direction * weight * inset);
      const dzdx =
        -direction *
        weight *
        Math.sign(x) *
        ((depth * 2 * u) / (0.65 * hx) - (6 * edge * (1 - edge) * press) / (half * 0.25));
      const dzdy =
        direction *
        weight *
        middle *
        ((h > floor ? (0.15 * lower) / 0.21 : 0) - (0.328 * q * bumper) / bumperSpan);
      const dzdz = 1 - (6 * t * (1 - t) * inset) / transition;
      const nz = normal.getZ(i) / dzdz;
      n.set(normal.getX(i) - nz * dzdx, normal.getY(i) - nz * dzdy, nz).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return geometry;
}

/** Distant alloy and tyre. Fifteen facets preserve the five-spoke phase and
 * limit silhouette deviation to 0.27 px at a 12 px projected radius. */
export function distantTrafficWheelGeometry() {
  const parts: Parts = [],
    segments = 15;
  const rotate = (r: number, x: number, i: number): Point => {
    const angle = (i * Math.PI * 2) / segments;
    return [x, Math.cos(angle) * r, Math.sin(angle) * r];
  };
  const tyre = [
    [0.69, -0.5],
    [1, -0.33],
    [1, 0.33],
    [0.69, 0.5],
  ];
  add(
    parts,
    new T.LatheGeometry(
      tyre.map(([r, x]) => new T.Vector2(r, x)),
      segments,
    ).rotateZ(Math.PI / 2),
    0x15181b,
  );
  // The hidden hub face closes the underside. Rotate each outboard
  // face about Y in the vertex shader before instancing the wheel.
  add(parts,new T.CircleGeometry(.75,10).rotateY(-Math.PI / 2).translate(-.42,0,0),0x24282b);
  const outward: Point = [1, 0, 0],
    x = 0.508;
  for (let i = 0; i < segments; i++) {
    face(
      parts,
      [rotate(0.64, x, i), rotate(0.72, x, i), rotate(0.72, x, i + 1), rotate(0.64, x, i + 1)],
      outward,
      0x909ba3,
    );
    face(parts, [[x, 0, 0], rotate(0.64, x, i), rotate(0.64, x, i + 1)], outward, 0x272d30);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5,
      points: Point[] = [];
    for (const [r, angle] of [
      [0.12, a - 0.42],
      [0.68, a + 0.052],
      [0.68, a + 0.218],
      [0.12, a + 0.42],
    ])
      points.push([0.514, r * Math.cos(angle), r * Math.sin(angle)]);
    face(parts, points, outward, 0x9aa7af);
  }
  const hub = Array.from(
    { length: 10 },
    (_, i): Point => [
      0.522,
      0.17 * Math.cos((i * Math.PI) / 5),
      0.17 * Math.sin((i * Math.PI) / 5),
    ],
  );
  face(parts, hub, outward, 0x9aa7af);
  return merge(parts);
}

/** Shared circular wheel, unit radius and unit section width, axle along X.
 * Only the positive X face carries the machined assembly. The matching
 * material turns the dish outward before applying the rolling transform. */
export function trafficWheelGeometry() {
  const parts: Parts = [],
    rubber = 0x15181b,
    dark = 0x252c30,
    metal = 0x9aa7af;
  const profile = [
    [0.665, -0.475],
    [0.88, -0.5],
    [0.97, -0.4],
    [1, -0.27],
    [1, 0.27],
    [0.97, 0.4],
    [0.88, 0.5],
    [0.665, 0.475],
  ].map(([r, x]) => new T.Vector2(r, x));
  add(parts, new T.LatheGeometry(profile, 20).rotateZ(Math.PI / 2), rubber);
  add(parts,new T.CircleGeometry(.72,16).rotateY(-Math.PI / 2).translate(-.43,0,0),dark);
  add(
    parts,
    new T.CircleGeometry(0.67, 20).rotateY((Math.PI) / 2).translate(0.394, 0, 0),
    dark,
  );
  // Only the bead seat, machined lip and inner barrel are exposed. Use
  // the saved back faces to bevel and sweep the spokes into a dished hub.
  const rim = [
    [0.606, 0.385],
    [0.62, 0.505],
    [0.675, 0.526],
    [0.715, 0.48],
  ].map(([r, x]) => new T.Vector2(r, -x));
  add(parts, new T.LatheGeometry(rim, 20).rotateZ(Math.PI / 2), metal);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5,
      points: Point[] = [],
      index: number[] = [];
    for (const [r, offset, width, dish] of [
      [0.105, 0, 0.68, 0.462],
      [0.345, 0.05, 0.135, 0.536],
      [0.648, 0.135, 0.084, 0.496],
    ]) {
      for (const edge of [-1, -0.73, 0.73, 1]) {
        const angle = a + offset + edge * width;
        points.push([
          (dish - (Math.abs(edge) === 1 ? 0.052 : 0)),
          Math.cos(angle) * r,
          Math.sin(angle) * r,
        ]);
      }
    }
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 3; i++) {
        const p = row * 4 + i;
        index.push(p,p+4,p+1,p+1,p+4,p+5);
      }
    patch(parts, points, index, metal);
  }
  add(
    parts,
    new T.CylinderGeometry(0.17, 0.17, 0.084, 8)
      .rotateZ(Math.PI / 2)
      .translate(0.465, 0, 0),
    metal,
  );
  return merge(parts);
}

/** The four morph batches use one common GPU index for all ten bodies. Weld
 * only corners identical in every target and base attribute. A collapsed
 * roadster roof, hard glass edge or different lamp circuit stays independent. */
function indexTrafficCorners(geometry: T.BufferGeometry) {
  const morphs = [geometry.morphAttributes.position!, geometry.morphAttributes.normal!];
  const attributes = [
    ...Object.values(geometry.attributes),
    ...morphs.flat(),
  ] as T.BufferAttribute[];
  const count = attributes[0].count;
  const hashes = new Uint32Array(count).fill(2166136261);
  for (const { array, itemSize } of attributes) {
    const words =
      array instanceof Float32Array
        ? new Uint32Array(array.buffer, array.byteOffset, array.length)
        : array;
    for (let v = 0; v < count; v++)
      for (let k = 0; k < itemSize; k++)
        hashes[v] = Math.imul(hashes[v] ^ words[v * itemSize + k], 16777619);
  }
  const equal = (a: number, b: number) => {
    for (const { array, itemSize } of attributes)
      for (let k = 0; k < itemSize; k++)
        if (array[a * itemSize + k] !== array[b * itemSize + k]) return false;
    return true;
  };
  const buckets = new Map<number, number[]>(),
    sources: number[] = [];
  const index = count > 0xffff ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    let bucket = buckets.get(hashes[i]);
    if (!bucket) buckets.set(hashes[i], (bucket = []));
    let slot = bucket.find((candidate) => equal(i, sources[candidate]));
    if (slot === undefined) {
      slot = sources.length;
      sources.push(i);
      bucket.push(slot);
    }
    index[i] = slot;
  }
  const pack = (attribute: T.BufferAttribute) => {
    const { array, itemSize } = attribute;
    const compact = array.slice(0, sources.length * itemSize);
    for (let i = 0; i < sources.length; i++)
      for (let k = 0; k < itemSize; k++)
        compact[i * itemSize + k] = array[sources[i] * itemSize + k];
    return new T.BufferAttribute(compact, itemSize, attribute.normalized);
  };
  for (const [name, field] of Object.entries(geometry.attributes))
    geometry.setAttribute(name, pack(field as T.BufferAttribute));
  for (const fields of morphs)
    for (let i = 0; i < fields.length; i++) fields[i] = pack(fields[i] as T.BufferAttribute);
  geometry.setIndex(new T.BufferAttribute(index, 1));
}

/** Native morph targets keep body, glass, trim and lamps at four draws.
 * The standard shadow path reads the same per-instance morphTexture. */
export function trafficMorphGeometry() {
  const base = trafficBodyGeometry(TRAFFIC_VISUAL_PROFILES[0]);
  for (const part of TRAFFIC_BODY_PARTS) {
    base[part].morphAttributes.position = [];
    base[part].morphAttributes.normal = [];
  }
  for (const profile of TRAFFIC_VISUAL_PROFILES.slice(1)) {
    const variant = trafficBodyGeometry(profile);
    for (const part of TRAFFIC_BODY_PARTS) {
      const g = variant[part],
        target = base[part];
      if (g.getAttribute('position').count !== target.getAttribute('position').count)
        throw new Error(`Traffic morph topology changed: ${profile.vehicle.id}/${part}`);
      target.morphAttributes.position!.push(g.getAttribute('position'));
      target.morphAttributes.normal!.push(g.getAttribute('normal'));
      // Attribute data is retained by the base; no GPU resources were created
      // for this temporary geometry object.
      g.dispose();
    }
  }
  for (const part of TRAFFIC_BODY_PARTS) {
    indexTrafficCorners(base[part]);
    base[part].computeBoundingBox();
    base[part].computeBoundingSphere();
  }
  return base;
}
