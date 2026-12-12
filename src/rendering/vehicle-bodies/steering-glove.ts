import { leatherGrain } from './cabin-grain.ts';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const drivingGloveMaterial = leatherGrain(new T.MeshStandardMaterial({
  name: 'Cabin stitched driving leather',
  vertexColors: true,
  roughness: 0.78,
  metalness: 0,
}),true);

/** A glove in polar wheel coordinates. +X points out from the hub and +Z
 * towards the dashboard. Curled fingers wrap around the rim cross-section.
 * Mirroring the thumb and finger register keeps left and right hands distinct. */
export function steeringGlove(side: -1 | 1, regrip = false) {
  const pieces: T.BufferGeometry[] = [];
  const fabric = 0x333940,
    grip = 0x181d23,
    pad = 0x485058,
    binding = 0xb6bfc1;
  function add(geometry: T.BufferGeometry, color: number) {
    const c = new T.Color(color);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  const V = (x: number, y: number, z: number) => new T.Vector3(x, side * y, z);
  // Cross sections carry individual seam allowances and knuckle swells.
  // Keep a welded polar seam so bent targets get continuous shading too.
  const sections = (rows: T.Vector3[][], colour: number, lining=false) => {
    const p: number[] = [], uv: number[] = [], index: number[] = [];
    const n = rows[0].length;
    const a = rows[0][0], b = rows[0][1];
    const mid = rows[0].reduce((acc,p) => acc.add(p), new T.Vector3()).divideScalar(n);
    const direction = rows.at(-1)![0].clone().sub(a);
    const reverse = a.clone().sub(mid).cross(b.clone().sub(mid)).dot(direction) < 0;
    rows.forEach((ring, j) => {
      ring.forEach((v, i) => {
        p.push(v.x,v.y,v.z);
        uv.push(i / n, j / (rows.length - 1));
        if (j === 0) return;
        const left = (j - 1) * n + i, right = (j - 1) * n + ((i + 1) % n);
        if (reverse) index.push(left,left+n,right,right,left+n,right+n);
        else index.push(left,right,left+n,right,right+n,left+n);
      });
    });
    // The wrist rotates relative to the forearm. A recessed stretch
    // membrane underneath the gauntlet keeps the joint sealed at full lock.
    if(lining) {
      const centre=p.length/3;
      p.push(mid.x,mid.y,mid.z+0.076);
      uv.push(0.5,0.5);
      for(let i=0;i<n;i++) {
        const k=(i+1)%n;
        if(reverse) index.push(centre,i,k);
        else index.push(centre,k,i);
      }
    }
    const piece = new T.BufferGeometry();
    piece.setAttribute('position', new T.Float32BufferAttribute(p,3));
    piece.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
    piece.setIndex(index);
    piece.computeVertexNormals();
    add(piece,colour);
  };
  const band = (rings: number[][], colour: number, lining=false) => {
    sections(rings.map(([cx,cy,cz,rx,ry,skew])=>Array.from({length:22},(_,i)=>{
      const a=2*Math.PI*i/22;
      const x=Math.cos(a), y=Math.sin(a);
      // Bias the back of the hand toward the index knuckle and draw in
      // the heel on the little-finger side.
      return V(cx+rx*x+0.051*y,cy+ry*y,cz+skew*y-0.06*x);
    })),colour,lining);
  };
  // Palm and gauntlet share a longitudinal contour. The lip of the cuff
  // flares around the moving sleeve and turns back under the belt.
  band([
    [0.031,-0.37,-1.51,0.55,0.59,-0.17],
    [0.034,-0.34,-1.48,0.7,0.78,-0.16],
    [0.051,-0.32,-1.41,0.74,0.78,-0.16],
    [0.069,-0.28,-1.26,0.707,0.694,-0.15],
    [0.088,-0.26,-1.17,0.647,0.64,-0.122],
    [0.126,-0.21,-1.046,0.626,0.644,-0.157],
    [0.158,-0.139,-0.96,0.636,0.706,-0.154],
    [0.247,-0.039,-0.833,0.643,0.854,-0.079],
    [0.327,0.025,-0.684,0.613,0.922,-0.039],
    [0.35,0.015,-0.546,0.54,0.906,-0.016],
    [0.42,0.016,-0.438,0.395,0.87,0],
    [0.485,0.009,-0.34,0.231,0.768,0],
    [0.532,0,-0.24,0.115,0.67,0],
  ],fabric,true);
  band([
    [0.052,-0.32,-1.408,0.739,0.776,-0.16],
    [0.058,-0.307,-1.38,0.76,0.789,-0.16],
    [0.081,-0.27,-1.166,0.695,0.677,-0.123],
    [0.087,-0.267,-1.154,0.64,0.631,-0.122],
  ],grip);
  band([
    [0.044,-0.327,-1.463,0.729,0.798,-0.16],
    [0.049,-0.321,-1.425,0.748,0.797,-0.16],
  ],binding);
  const wristCount=pieces.reduce((count,part)=>count+part.getAttribute('position').count,0);
  function tube(path: T.Vector3[], profile: number[], colour: number, flat = 1) {
    const spline = new T.CatmullRomCurve3(path);
    const n=profile.length-1;
    const frames=spline.computeFrenetFrames(n,false);
    const rings = profile.map((r,j) => {
      const v=spline.getPointAt(j/n);
      return Array.from({length:10},(_,i)=>{
        const a=2*Math.PI*i/10;
        return v.clone().addScaledVector(frames.normals[j],r*Math.cos(a))
          .addScaledVector(frames.binormals[j],r*flat*Math.sin(a));
      });
    });
    sections(rings,colour);
  }
  // Accordion panels bridge the metacarpals. Their raised edges terminate
  // in the main back panel; a separate thumb saddle folds over the spoke.
  for (let i=0;i<4;i++) {
    const y=0.63-i*0.403, short=i===3;
    tube([
      V(0.46,y*0.65-0.14,-1.055-0.1*y),
      V(0.68,y*0.87,-0.92),
      V(0.822-0.224*y*y,y,-0.704),
      V(0.73-0.11*y*y,y,-0.466),
      V(0.6,y,-0.322),
    ],[0.092,0.137,0.165,0.19,0.199,0.203,0.193,0.174,0.15,0.123,0.071].map(r=>r*(short?0.87:1)),pad);
  }
  for(const y of [-0.346,0.046,0.428]) {
    const line = [V(0.58,y*0.71-0.098,-1.061-0.108*y),V(0.734,y-0.064,-0.974),
      V(0.883-0.18*y*y,y,-0.859),V(0.926-0.12*y*y,y,-0.669),V(0.82,y,-0.512)];
    add(new T.TubeGeometry(new T.CatmullRomCurve3(line),9,0.018,5,false),binding);
  }
  const digits = pieces.length;
  for (let i = 0; i < 4; i++) {
    const y = 0.643-i*0.404;
    const size = i === 3 ? 0.167 : i === 0 ? 0.205 : 0.213;
    const end = i === 3 ? 1.98 : 2.27 + (i===1?0.124:0);
    const points=[];
    for(let j=0;j<=8;j++){
      const phi=-1.12+((end+1.12)*j)/8;
      points.push(V(0.606*Math.cos(phi)+.048*Math.sin(2*phi),y*(1-0.092*j/8),
        0.591*Math.sin(phi)));
    }
    tube(points,[0.64,1.09,1.1,1.06,0.95,1.01,0.94,0.88,0.901,0.919,0.879,0.8,0.78,0.73,0.61,0.34,0.018]
      .map(r=>size*r),grip);
  }
  const thumbStart = pieces.length;
  tube([
    V(0.05,0.32,-0.777),V(-0.21,0.492,-0.707),
    V(-0.434,0.731,-0.53),V(-0.576,0.776,-0.351),
    V(-0.653,0.718,-0.155),V(-0.647,0.605,0.077),V(-0.593,0.443,0.277),
  ],[0.21,0.36,0.375,0.36,0.327,0.3,0.26,0.258,0.249,0.239,0.237,0.235,0.22,0.2,0.172,0.09,0.016],fabric);
  tube([
    V(-0.132,0.467,-0.949),V(-0.3,0.559,-0.89),V(-0.495,0.785,-0.695),
    V(-0.658,0.847,-0.495),V(-0.748,0.82,-0.26),
  ],[0.067,0.129,0.161,0.185,0.164,0.137,0.119,0.082,0.034],pad,0.85);
  const geometry = mergeGeometries(pieces)!;
  const targets:T.BufferAttribute[]=[];
  if (regrip) {
    // Ease the ring and little fingertips furthest out of contact while
    // feeding the wheel. Move the thumb the other way. The palms and cuff
    // retain exactly the same vertices and remain on the steering plane.
    const released = geometry.getAttribute('position').clone();
    let offset = 0;
    for (const [k, part] of pieces.entries()) {
      const count = part.getAttribute('position').count;
      if (k >= digits) {
        const thumb = k >= thumbStart;
        for (let i = offset; i < offset + count; i++) {
          const x = released.getX(i),
            z = released.getZ(i);
          const opening = T.MathUtils.smoothstep(z, -0.32, 0.56);
          const slack = thumb ? -0.28 : 0.27 - 0.09 * side * released.getY(i);
          released.setX(i, x + opening * slack);
          released.setZ(i, z + opening * (thumb ? 0.12 : 0.18));
        }
      }
      offset += count;
    }
    targets.push(released as T.BufferAttribute);
  }
  // Load the leather where the thumb and finger pads bear on the rim.
  // The upper knuckles close earlier than the fingertips. For a held
  // steering angle the accelerator, brake and corner load still affect
  // this squeeze, with a full release overriding it during a hand feed.
  const squeezed=geometry.getAttribute('position').clone() as T.BufferAttribute;
  let offset=0;
  for(const [k,part] of pieces.entries()){
    const count=part.getAttribute('position').count;
    for(let i=offset;i<offset+count;i++) {
      const x=squeezed.getX(i),y=squeezed.getY(i),z=squeezed.getZ(i);
      if(k>=digits){
        const thumb=k>=thumbStart;
        const grip=T.MathUtils.smoothstep(z,-0.48,0.23);
        const curl=grip*(thumb?0.102:0.073);
        squeezed.setXYZ(i,x*(1-curl),y-(thumb?side*0.068:0.035*y)*grip,z-curl*0.65);
      } else {
        const ridge=T.MathUtils.smoothstep(x,-0.05,0.61)*T.MathUtils.smoothstep(-z,0.31,0.89);
        squeezed.setZ(i,z-0.043*ridge);
      }
    }
    offset+=count;
  }
  targets.push(squeezed);
  geometry.morphAttributes.position=targets;
  // Each target keeps the exact topology. Recalculate normals once here,
  // avoiding per-frame geometry edits or stale highlights on bent fingers.
  geometry.morphAttributes.normal=targets.map(position=>{
    const pose=new T.BufferGeometry();
    pose.setIndex(geometry.getIndex());
    pose.setAttribute('position',position);
    pose.computeVertexNormals();
    const normal=pose.getAttribute('normal');
    pose.dispose();
    return normal;
  });
  // Only finger squeeze and release are blend targets. The wrist follows
  // the actual forearm direction. Keep additive pose deltas so the two
  // independent motions compose even when the wheel is fed at full lock.
  for(const key of ['position','normal'] as const){
    const bind=geometry.getAttribute(key) as T.BufferAttribute;
    bind.setUsage(T.DynamicDrawUsage);
    for(const target of geometry.morphAttributes[key]!) {
      const delta=(target as T.BufferAttribute).array;
      for(let i=0;i<delta.length;i++) delta[i]-=bind.array[i];
    }
  }
  geometry.morphTargetsRelative=true;
  geometry.userData.wristCount=wristCount;
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),2.34);
  for (const piece of pieces) piece.dispose();
  geometry.name = 'Palm, bound cuff, wrapped fingers and thumb';
  return geometry;
}

/** Two-joint skin for the wrist. The palm stays registered on the wheel
 * while the bound edge encircles the solved forearm. Only the short wrist
 * range of the position and normal buffers needs updating, never the
 * fingers or the shared material. Everything is evaluated from bind pose. */
export class GloveWrist {
  private readonly position:T.BufferAttribute;
  private readonly normal:T.BufferAttribute;
  private readonly restP:Float32Array;
  private readonly restN:Float32Array;
  private readonly pivot:T.Vector3;
  private readonly axis:T.Vector3;
  private readonly direction=new T.Vector3();
  private readonly point=new T.Vector3();
  private readonly blend=new T.Quaternion();
  private readonly target=new T.Quaternion();
  private readonly weight:Float32Array;
  constructor(geometry:T.BufferGeometry,side:number){
    const count=geometry.userData.wristCount;
    this.position=geometry.getAttribute('position') as T.BufferAttribute;
    this.normal=geometry.getAttribute('normal') as T.BufferAttribute;
    this.restP=new Float32Array(this.position.array.subarray(0,count*3));
    this.restN=new Float32Array(this.normal.array.subarray(0,count*3));
    this.pivot=new T.Vector3(.128,-side*.096,-.616);
    this.axis=new T.Vector3(.031,-side*.37,-1.51).sub(this.pivot).normalize();
    this.weight=new Float32Array(count);
    for(let i=0;i<count;i++){
      const d=this.point.fromArray(this.restP,i*3).sub(this.pivot).dot(this.axis);
      this.weight[i]=T.MathUtils.smoothstep(d,-.13,.596);
    }
  }

  /** End of the visible sleeve is slightly inside the heel of the glove. */
  fit(mesh:T.Mesh,elbow:T.Vector3,end:T.Vector3) {
    const radius=mesh.scale.x;
    end.copy(this.pivot).applyQuaternion(mesh.quaternion).multiplyScalar(radius).add(mesh.position);
    const direction=this.direction.subVectors(elbow,end).normalize();
    end.addScaledVector(direction,radius*.36);
    direction.applyQuaternion(this.blend.copy(mesh.quaternion).invert());
    this.target.setFromUnitVectors(this.axis,direction);
    const step=3*this.weight.length;
    for(let j=0;j<step;j+=3){
      const t=this.weight[j/3];
      if(t===0) continue;
      const {x,y,z,w}=this.target;
      this.blend.set(t*x,t*y,t*z,1+t*(w-1)).normalize();
      this.point.fromArray(this.restP,j).sub(this.pivot).applyQuaternion(this.blend).add(this.pivot)
        .toArray(this.position.array,j);
      this.point.fromArray(this.restN,j).applyQuaternion(this.blend).toArray(this.normal.array,j);
    }
    this.position.clearUpdateRanges();
    this.position.addUpdateRange(0,step);
    this.position.needsUpdate=true;
    this.normal.clearUpdateRanges();
    this.normal.addUpdateRange(0,step);
    this.normal.needsUpdate=true;
    return end;
  }
}
