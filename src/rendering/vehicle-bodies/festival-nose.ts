import * as T from 'three';
import { clamp } from '../../core/math.ts';
import type { ClosedBodyModel } from './closed-body.ts';
import type { Pt } from './loft.ts';
import { placed } from './parts.ts';
import type { Detail } from './wheel.ts';
import { tessellateBodyCurve } from './body-curvature.ts';
import { festivalRearZ, festivalSidePockets } from './festival-rear.ts';
import { sideOutlets } from './gt-trim.ts';
import { activeTailSeat } from './active-tail.ts';

/** Each original road-car front end has a smooth, monotone sweep. It
 * starts beyond the front wheel arch, so the axle, arch and collision envelope
 * remain fixed. Every exterior assembly uses the same map after construction. */
function noseProjection(model: ClosedBodyModel, x: number, z: number) {
  const sweep = model.s.frontSweep ?? 0;
  const depth = Math.max(0.3, model.s.overhang[0] - model.f.radius - 0.09);
  const t = clamp((z - model.zFront + depth) / depth, 0, 1);
  const blend = t * t * (3 - 2 * t);
  const half = model.halfWidth(model.zFront),
    h2 = half * half;
  const shape = (x * x) / (h2 + x * x);
  return {
    z: z - sweep * shape * blend,
    dx: (-sweep * blend * 2 * x * h2) / (h2 + x * x) ** 2,
    dz: 1 - (sweep * shape * 6 * t * (1 - t)) / depth,
  };
}

export function festivalNoseZ(model: ClosedBodyModel, x: number, z: number) {
  return model.s.frontSweep ? noseProjection(model, x, z).z : z;
}

/** Maximum sampled chord deviation of the curved nose, in metres. Small
 * hardware that is already straight under this map needs no extra triangles. */
const NOSE_CHORD_ERROR = [0.00045, 0.0015, 0.006] as const;

/** One deformation for painted skin, real ducts, lamp pockets and aero edges.
 * Its inverse-transpose keeps the curved shading normals consistent. The
 * position map has a positive longitudinal derivative throughout this kit. */
export function warpFestivalNose(
  geometry: T.BufferGeometry,
  model: ClosedBodyModel,
  detail: Detail = 0,
) {
  if (!model.s.frontSweep) return;
  const start = model.f.frontAxle + model.f.radius + 0.09;
  geometry.computeBoundingBox();
  if (geometry.boundingBox!.max.z <= start) return;
  const sweep = model.s.frontSweep,
    depth = Math.max(0.3, model.s.overhang[0] - model.f.radius - 0.09),
    halfSquared = model.halfWidth(model.zFront) ** 2;
  tessellateBodyCurve(
    geometry,
    (x, z) => {
      const t = clamp((z - model.zFront + depth) / depth, 0, 1);
      return z - ((sweep * x * x) / (halfSquared + x * x)) * t * t * (3 - 2 * t);
    },
    (z) => z > start,
    NOSE_CHORD_ERROR[detail],
  );
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal');
  const n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const warp = noseProjection(model, position.getX(i), position.getZ(i));
    if (warp.z === position.getZ(i) && warp.dx === 0 && warp.dz === 1) continue;
    position.setZ(i, warp.z);
    if (normal) {
      n.set(
        normal.getX(i) - (warp.dx * normal.getZ(i)) / warp.dz,
        normal.getY(i),
        normal.getZ(i) / warp.dz,
      ).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  position.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export interface FestivalLampPocket {
  side: number;
  width: number;
  depth: number;
  base: T.Matrix4;
  inverse: T.Matrix4;
  /** Counter-clockwise in local X/Z; local +Y is the outward normal. */
  outline: Pt[];
  role?: 'deck' | 'actuator';
}

/** Cooling louvres empty into the space behind the screen. The EH-3's
 * pair of smaller, sealed slots carry the moving air brake supports. */
export function festivalDeckPockets(model: ClosedBodyModel): FestivalLampPocket[] {
  if(!model.forwardCanopy) return [];
  const electric=!!model.s.signature;
  const front=model.f.z(model.s.cabin[3]);
  const mid=model.zRear+(front-model.zRear)*0.653;
  const seat=activeTailSeat(model.f,model.s);
  const pockets:FestivalLampPocket[]=[];
  for(const side of [-1,1]) {
    const add=(role:'deck'|'actuator',x:number,z:number,width:number,depth:number)=>{
      const base=placed(side*x,model.surfaceY(z,x),z);
      const a=role==='deck'?0.276:0.446;
      const outline:Pt[]=[
        [-a,-0.5],[a,-0.5],[a+0.052,-0.443],[0.5,0.39],
        [0.43,0.5],[-0.43,0.5],[-0.5,0.39],[-a-0.052,-0.443],
      ].map(([u,v])=>[width*u,depth*v]);
      pockets.push({side,width,depth,base,inverse:base.clone().invert(),outline,role});
    };
    add('deck',electric?0.472:0.389,mid,electric?0.144:0.226,electric?0.343:0.435);
    if(electric) {
      const actual=festivalRearZ(model,seat.x,seat.z,seat.y);
      add('actuator',seat.x,seat.z+0.02-(actual-seat.z),0.072,0.153);
    }
  }
  return pockets;
}

/** The SC7's twin outlets sit ahead of the windscreen/cowl transition. Their
 * base is horizontal; each visible piece follows the evaluated bonnet height
 * independently, so a rigid plate cannot bridge the curved fender surface. */
export function festivalBonnetPockets(model: ClosedBodyModel): FestivalLampPocket[] {
  if (!model.s.bondedHeadlamps || !model.s.frontSweep || !model.s.bonnetVents) return [];
  const z = model.f.frontAxle + Math.min(0.23, model.s.overhang[0] * 0.25),
    width = model.forwardCanopy ? 0.18 : 0.235,
    depth = model.forwardCanopy ? 0.324 : 0.28;
  return [-1, 1].map((side) => {
    const x = side * model.halfWidth(z) * (model.forwardCanopy?0.405:0.47),
      base = placed(x, model.surfaceY(z, Math.abs(x)), z);
    const outline: Pt[] = [
      [-0.5, -0.4],
      [-0.42, -0.5],
      [0.42, -0.5],
      [0.5, -0.4],
      [0.38, 0.5],
      [-0.38, 0.5],
    ].map(([u, v]) => [u * width, v * depth]);
    return { side, width, depth, base, inverse: base.clone().invert(), outline };
  });
}

/** Original bonded lamp outlines, informed by the separate lamp housing and
 * white guide in references 091/099. Dimensions are authored, not measured. */
export function festivalLampPockets(model: ClosedBodyModel): FestivalLampPocket[] {
  if (!model.s.bondedHeadlamps || !model.s.frontSweep) return [];
  const race=!!model.s.gtModel;
  const z = model.zFront - (race ? 0.243 : model.forwardCanopy ? 0.214 : 0.18),
    half = model.halfWidth(z);
  const width = race?0.418:model.forwardCanopy ? 0.434 : 0.37;
  const depth = race?0.231:model.forwardCanopy ? 0.205 : 0.17;
  return [-1, 1].map((side) => {
    const x = side * half * (model.forwardCanopy?0.645:0.66),
      ax = Math.abs(x);
    const dz = (model.surfaceY(z + 0.015, ax) - model.surfaceY(z - 0.015, ax)) / 0.03;
    const dx = (model.surfaceY(z, ax + 0.015) - model.surfaceY(z, Math.max(0, ax - 0.015))) / 0.03;
    const base = placed(x, model.surfaceY(z, ax), z, -Math.atan(dz), 0, side * Math.atan(dx));
    const contour = race ? [
      [-0.497,0.022],[-0.459,0.242],[-0.32,0.363],[-0.06,0.419],
      [0.305,0.402],[0.456,0.332],[0.486,0.168],[0.471,-0.288],
      [0.382,-0.434],[0.19,-0.454],[-0.192,-0.329],[-0.398,-0.181],
    ] : model.forwardCanopy ? [
      [-0.492,0.116],[-0.413,0.338],[-0.302,0.422],[-0.073,0.432],
      [0.124,0.385],[0.334,0.245],[0.467,0.05],[0.487,-0.103],
      [0.44,-0.292],[0.342,-0.422],[0.199,-0.47],[-0.02,-0.409],
      [-0.213,-0.293],[-0.409,-0.119],
    ] : [
      [-0.5, -0.33],
      [-0.43, 0.35],
      [0.29, 0.47],
      [0.5, 0.08],
      [0.4, -0.46],
    ];
    const outline:Pt[]=contour.map(([u,v])=>[side*u*width,v*depth]);
    const area = outline.reduce((sum, p, i) => {
      const q = outline[(i + 1) % outline.length];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0);
    if (area < 0) outline.reverse();
    return { side, width, depth, base, inverse: base.clone().invert(), outline };
  });
}

/** Follow the actual curved fender along the aperture's projection normal,
 * ensuring the lens reveal meets the clipped body instead of floating above. */
export function festivalLampEdge(
  model: ClosedBodyModel,
  pocket: FestivalLampPocket,
  point: Pt,
  offset = 0,
) {
  let y = 0;
  const world = new T.Vector3();
  const error = (height: number) => {
    world.set(point[0], height, point[1]).applyMatrix4(pocket.base);
    return world.y - model.surfaceY(world.z, Math.abs(world.x));
  };
  for (let k = 0; k < 5; k++) {
    const e = error(y),
      derivative = (error(y + 0.001) - e) / 0.001;
    if (Math.abs(derivative) < 0.05) break;
    y = clamp(y - e / derivative, -0.08, 0.08);
  }
  return world.set(point[0], y + offset, point[1]).applyMatrix4(pocket.base);
}

/** Surface-following rubber reveal and the inner wall of the physical pocket.
 * Both merge into existing trim/optics batches; the pane adds no new material. */
export function festivalLampReveal(
  model: ClosedBodyModel,
  pocket: FestivalLampPocket,
  wall = false,
) {
  const positions: number[] = [],
    indices: number[] = [];
  // Short chords and a 3.5% flange let the rubber return overlap
  // the cut edge, even on a steep fender and the coarser mid-LOD hood.
  // The lower edge of the gasket follows that same surface before the
  // wall drops to the independently oriented projector carrier.
  const rim:Pt[]=[];
  pocket.outline.forEach(([x,z],i)=>{
    const [bx,bz]=pocket.outline[(i+1)%pocket.outline.length];
    const n=Math.max(1,Math.ceil(Math.hypot(bx-x,bz-z)/0.031));
    for(let j=0;j<n;j++) rim.push([x+(bx-x)*j/n,z+(bz-z)*j/n]);
  });
  for(const [x,z] of rim) {
    const flange=festivalLampEdge(model,pocket,[x*0.929,z*0.929],-0.005);
    const edge = wall ? flange : festivalLampEdge(model,pocket,[x*1.035,z*1.035],0.001);
    const inner = wall ? new T.Vector3(x*0.89,-0.049,z*0.89).applyMatrix4(pocket.base) : flange;
    positions.push(...edge.toArray(),...inner.toArray());
  }
  for(let i=0;i<rim.length;i++) {
    const a=i*2,b=((i+1)%rim.length)*2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function festivalLampPane(model: ClosedBodyModel, pocket: FestivalLampPocket) {
  const crown=model.forwardCanopy ? 0.004 : 0;
  const points = [festivalLampEdge(model, pocket, [0, 0], 0.001+crown)];
  const indices: number[] = [];
  const n=pocket.outline.length;
  for(const scale of crown?[0.43,0.75,0.95]:[0.95]){
    const first=points.length;
    for(const [x,z] of pocket.outline)
      points.push(festivalLampEdge(model,pocket,[x*scale,z*scale],0.001+crown*(1-(scale/0.95)**2)));
    for(let i=0;i<n;i++){
      const a=first+i,b=first+(i+1)%n;
      if(first===1) indices.push(0,b,a);
      else indices.push(a-n,b,a,a-n,b-n,b);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      points.flatMap((p) => p.toArray()),
      3,
    ),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Subtract the two convex lamp apertures from the actual loft triangles.
 * Sequential half-plane clipping retains disjoint outside fragments and
 * interpolates position, normal and UV at every intersection. Underbody faces
 * fall outside the local height band and remain intact. */
export function cutFestivalBodyPockets(geometry: T.BufferGeometry, model: ClosedBodyModel) {
  const pockets = [
    ...festivalLampPockets(model),
    ...festivalBonnetPockets(model),
    ...festivalDeckPockets(model),
    ...festivalSidePockets(model),
    ...sideOutlets(model),
  ];
  if (!pockets.length) return;
  const position = Array.from(geometry.getAttribute('position').array);
  const normal = Array.from(geometry.getAttribute('normal').array);
  const uv = Array.from(geometry.getAttribute('uv').array);
  const sourceIndex = geometry.getIndex();
  if (!sourceIndex) throw new Error('A lamp pocket requires the indexed body loft');
  const indices: number[] = [],
    groups: { start: number; count: number; materialIndex: number }[] = [];
  // Reject whole triangles outside the conservative world-space bounds
  // before creating local-space vertices. Almost the entire shell is well
  // clear of any opening. Small groups at the lip still use exact clipping.
  const bounds = pockets.map(pocket=>{
    const radius = new T.Vector3(pocket.width*0.55,0.085,pocket.depth*0.55);
    const box = new T.Box3(radius.clone().negate(), radius).applyMatrix4(pocket.base);
    return [box.min.toArray(),box.max.toArray()] as const;
  });
  type Vertex = { id: number; local: T.Vector3 };
  const vertex = (id: number, inverse: T.Matrix4): Vertex => ({
    id,
    local: new T.Vector3(position[id * 3], position[id * 3 + 1], position[id * 3 + 2]).applyMatrix4(
      inverse,
    ),
  });
  const intersection = (a: Vertex, b: Vertex, t: number): Vertex => {
    const id = position.length / 3;
    for (let c = 0; c < 3; c++) {
      position.push(position[a.id * 3 + c] + t * (position[b.id * 3 + c] - position[a.id * 3 + c]));
      normal.push(normal[a.id * 3 + c] + t * (normal[b.id * 3 + c] - normal[a.id * 3 + c]));
    }
    const length = Math.hypot(normal[id * 3], normal[id * 3 + 1], normal[id * 3 + 2]);
    if (length > 0) for (let c = 0; c < 3; c++) normal[id * 3 + c] /= length;
    for (let c = 0; c < 2; c++)
      uv.push(uv[a.id * 2 + c] + t * (uv[b.id * 2 + c] - uv[a.id * 2 + c]));
    return { id, local: a.local.clone().lerp(b.local, t) };
  };
  const subtract = (triangle: number[], pocket: FestivalLampPocket): number[][] => {
    let inside = triangle.map((id) => vertex(id, pocket.inverse));
    if (
      inside.every((v) => v.local.y < -0.085) ||
      inside.every((v) => v.local.y > 0.085) ||
      inside.every((v) => v.local.x < -pocket.width * 0.55) ||
      inside.every((v) => v.local.x > pocket.width * 0.55) ||
      inside.every((v) => v.local.z < -pocket.depth * 0.55) ||
      inside.every((v) => v.local.z > pocket.depth * 0.55)
    )
      return [triangle];
    const retained: number[][] = [];
    for (let edge = 0; edge < pocket.outline.length && inside.length; edge++) {
      const a = pocket.outline[edge],
        b = pocket.outline[(edge + 1) % pocket.outline.length];
      const distance = (v: Vertex) =>
        (b[0] - a[0]) * (v.local.z - a[1]) - (b[1] - a[1]) * (v.local.x - a[0]);
      const next: Vertex[] = [],
        outside: Vertex[] = [];
      for (let i = 0; i < inside.length; i++) {
        const p = inside[i],
          q = inside[(i + 1) % inside.length],
          dp = distance(p),
          dq = distance(q);
        if (dp >= -1e-10) next.push(p);
        if (dp <= 1e-10) outside.push(p);
        if ((dp > 1e-10 && dq < -1e-10) || (dp < -1e-10 && dq > 1e-10)) {
          const cut = intersection(p, q, dp / (dp - dq));
          next.push(cut);
          outside.push(cut);
        }
      }
      for (let i = 1; i < outside.length - 1; i++) {
        const a = outside[0],
          b = outside[i],
          c = outside[i + 1];
        if (b.local.clone().sub(a.local).cross(c.local.clone().sub(a.local)).lengthSq() > 1e-18)
          retained.push([a.id, b.id, c.id]);
      }
      inside = next;
    }
    return retained;
  };
  for (const group of geometry.groups) {
    const start = indices.length;
    for (let k = group.start; k < group.start + group.count; k += 3) {
      let triangles = [[sourceIndex.getX(k), sourceIndex.getX(k + 1), sourceIndex.getX(k + 2)]];
      const [a,b,c]=triangles[0];
      pockets: for(let p=0;p<pockets.length;p++){
        const [min,max]=bounds[p];
        for(let axis=0;axis<3;axis++){
          const x=position[a*3+axis], y=position[b*3+axis], z=position[c*3+axis];
          if(Math.min(x,y,z)>max[axis] || Math.max(x,y,z)<min[axis]) continue pockets;
        }
        triangles=triangles.flatMap(t=>subtract(t,pockets[p]));
      }
      for (const triangle of triangles) indices.push(...triangle);
    }
    if (indices.length > start)
      groups.push({
        start,
        count: indices.length - start,
        materialIndex: group.materialIndex ?? 0,
      });
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.clearGroups();
  for (const group of groups) geometry.addGroup(group.start, group.count, group.materialIndex);
}
