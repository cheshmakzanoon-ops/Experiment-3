import * as T from 'three';

/** Surface construction for procedural vehicle bodies (WP30). Bodies are
 * lofts of mirrored cross-sections: each section is a half profile (x >= 0,
 * bottom centre to top centre) of control points smoothed with a centripetal
 * Catmull-Rom spline, sampled with a FIXED number of points per control
 * segment so every vertex keeps its feature (sill, arch lip, belt, shoulder)
 * from one section to the next — no sliding or twisting. Sections are
 * evaluated densely from smooth, overshoot-free parameter tracks, so the
 * surface is smooth along the car too; normals come from the shared,
 * indexed vertices of the closed rings. */
export type Pt = readonly [number, number];

/** Monotone cubic interpolation (Fritsch-Carlson) of (t, value) keys: smooth,
 * and never overshoots between keys (no rippling bonnets). Clamped outside. */
export class Track {
  private readonly t: number[];
  private readonly v: number[];
  private readonly m: number[];
  constructor(keys: readonly (readonly [number, number])[]) {
    const sorted = [...keys].sort((a, b) => a[0] - b[0]);
    if (sorted.length < 2) throw new Error('A track needs two keys');
    this.t = sorted.map((k) => k[0]);
    this.v = sorted.map((k) => k[1]);
    const n = sorted.length,
      d: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const h = this.t[i + 1] - this.t[i];
      if (!(h > 0)) throw new Error('Track keys must be distinct');
      d.push((this.v[i + 1] - this.v[i]) / h);
    }
    const m = [d[0]];
    for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
    m.push(d[n - 2]);
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) {
        m[i] = m[i + 1] = 0;
        continue;
      }
      const a = m[i] / d[i],
        b = m[i + 1] / d[i],
        s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        m[i] = k * a * d[i];
        m[i + 1] = k * b * d[i];
      }
    }
    this.m = m;
  }
  at(x: number) {
    const { t, v, m } = this;
    if (x <= t[0]) return v[0];
    const n = t.length;
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i],
      s = (x - t[i]) / h,
      s2 = s * s,
      s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * v[i] +
      (s3 - 2 * s2 + s) * h * m[i] +
      (-2 * s3 + 3 * s2) * v[i + 1] +
      (s3 - s2) * h * m[i + 1]
    );
  }
}
/** Centripetal Catmull-Rom through `ctrl` (end tangents mirrored), sampling
 * `counts[i]` points on segment i plus the last control point. */
export function sampleProfile(ctrl: readonly Pt[], counts: readonly number[]): Pt[] {
  if (counts.length !== ctrl.length - 1) throw new Error('One sample count per segment');
  const n = ctrl.length,
    get = (i: number): Pt => {
      if (i >= 0 && i < n) return ctrl[i];
      // Reflect the neighbour: a natural end without a fabricated bulge.
      const [a, b] = i < 0 ? [ctrl[0], ctrl[1]] : [ctrl[n - 1], ctrl[n - 2]];
      return [2 * a[0] - b[0], 2 * a[1] - b[1]];
    };
  const out: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = get(i - 1),
      p1 = get(i),
      p2 = get(i + 1),
      p3 = get(i + 2);
    const knot = (a: Pt, b: Pt) => Math.max(1e-5, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5);
    const t1 = knot(p0, p1),
      t2 = t1 + knot(p1, p2),
      t3 = t2 + knot(p2, p3);
    for (let k = 0; k < counts[i]; k++) {
      const t = t1 + ((t2 - t1) * k) / counts[i];
      const lerp = (a: Pt, b: Pt, ta: number, tb: number): Pt => {
        const w = (t - ta) / (tb - ta);
        return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
      };
      const a1 = lerp(p0, p1, 0, t1),
        a2 = lerp(p1, p2, t1, t2),
        a3 = lerp(p2, p3, t2, t3),
        b1 = lerp(a1, a2, 0, t2),
        b2 = lerp(a2, a3, t1, t3);
      out.push(lerp(b1, b2, t1, t2));
    }
  }
  out.push(ctrl[n - 1]);
  return out;
}
export interface Ring {
  z: number;
  /** Half profile from the lower centre (x = 0) to the upper centre (x = 0),
   * or, for an open ring, from the left edge to the top centre. */
  half: readonly Pt[];
  /** Optional longitudinal stations across a swept half-section. */
  depths?: readonly number[];
}
export interface LoftOptions {
  /** Closed rings wrap through the bottom centre; open rings (a greenhouse
   * standing on the body) run edge to edge over the top. */
  closed?: boolean;
  capStart?: boolean;
  capEnd?: boolean;
  /** Material index of the end caps (default: the face material at j = 0). */
  capMaterial?: number;
  /** Material index for the quad between rings i, i+1 and ring samples j, j+1
   * of the LEFT half (mirrored faces share it). Groups are emitted in index
   * order; a negative index leaves the quad out (an opening in the surface). */
  material?: (zMid: number, j: number, i: number) => number;
}
/** Loft mirrored rings into one indexed, smooth-shaded geometry. Faces are
 * wound outward (+normal away from the profile's inside). */
export function loftRings(rings: readonly Ring[], options: LoftOptions = {}) {
  const closed = options.closed ?? true,
    M = rings[0].half.length;
  if (rings.length < 2) throw new Error('A loft needs two rings');
  for (const r of rings) if (r.half.length !== M) throw new Error('Rings must share topology');
  // Full ring: left half then the mirrored right half without duplicates.
  const ringLength = closed ? 2 * M - 2 : 2 * M - 1;
  const leftIndex = (k: number) => {
    // Map ring sample k to (left-half index, side).
    if (k < M) return [k, 1] as const;
    return [closed ? 2 * M - 2 - k : 2 * M - 2 - k, -1] as const;
  };
  const positions = new Float32Array(rings.length * ringLength * 3);
  const uvs = new Float32Array(rings.length * ringLength * 2);
  const z0 = rings[0].z,
    z1 = rings[rings.length - 1].z;
  rings.forEach((ring, i) => {
    for (let k = 0; k < ringLength; k++) {
      const [j, side] = leftIndex(k);
      const [x, y] = ring.half[j];
      const o = (i * ringLength + k) * 3;
      positions[o] = x * side;
      positions[o + 1] = y;
      positions[o + 2] = ring.depths?.[j] ?? ring.z;
      uvs[(i * ringLength + k) * 2] = k / ringLength;
      uvs[(i * ringLength + k) * 2 + 1] = (ring.z - z0) / (z1 - z0 || 1);
    }
  });
  const groups = new Map<number, number[]>();
  const push = (material: number, ...v: number[]) => {
    if (material < 0) return;
    let list = groups.get(material);
    if (!list) groups.set(material, (list = []));
    list.push(...v);
  };
  const segments = closed ? ringLength : ringLength - 1;
  for (let i = 0; i < rings.length - 1; i++) {
    const zMid = (rings[i].z + rings[i + 1].z) / 2;
    for (let k = 0; k < segments; k++) {
      const k2 = (k + 1) % ringLength;
      const a = i * ringLength + k,
        b = (i + 1) * ringLength + k,
        c = i * ringLength + k2,
        d = (i + 1) * ringLength + k2;
      // Left-half segment index (mirrored faces share the left segment).
      const j = k < M - 1 ? k : 2 * M - 3 - k;
      const material = options.material?.(zMid, Math.max(0, Math.min(M - 2, j)), i) ?? 0;
      push(material, a, c, b, c, d, b);
    }
  }
  const capVertices: number[] = [];
  const cap = (ringIndex: number, forward: boolean) => {
    const ring = rings[ringIndex];
    let cy = 0;
    for (const [, y] of ring.half) cy += y;
    cy /= ring.half.length;
    const centre = positions.length / 3 + capVertices.length / 3;
    capVertices.push(0, cy, ring.z);
    for (let k = 0; k < segments; k++) {
      const a = ringIndex * ringLength + k,
        b = ringIndex * ringLength + ((k + 1) % ringLength);
      const m = options.capMaterial ?? options.material?.(ring.z, 0, ringIndex) ?? 0;
      if (forward) push(m, centre, a, b);
      else push(m, centre, b, a);
    }
  };
  if (options.capStart) cap(0, false);
  if (options.capEnd) cap(rings.length - 1, true);
  const allPositions = new Float32Array(positions.length + capVertices.length);
  allPositions.set(positions);
  allPositions.set(capVertices, positions.length);
  const allUvs = new Float32Array((allPositions.length / 3) * 2);
  allUvs.set(uvs);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(allPositions, 3));
  geometry.setAttribute('uv', new T.BufferAttribute(allUvs, 2));
  const index: number[] = [];
  for (const material of [...groups.keys()].sort((x, y) => x - y)) {
    const list = groups.get(material)!;
    geometry.addGroup(index.length, list.length, material);
    for (const v of list) index.push(v);
  }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
/** A surface of revolution about +X (wheels, hubs, mirrors' stalks...). */
export function revolveX(profile: readonly Pt[], segments: number, phase = 0) {
  // LatheGeometry revolves (x = radius, y = axial) about +Y; rotate to +X.
  const g = new T.LatheGeometry(
    profile.map(([r, a]) => new T.Vector2(Math.max(0, r), a)),
    segments,
    phase,
  );
  g.rotateZ(-Math.PI / 2);
  return g;
}
/** Extrude a closed 2-D section (in the X-Y plane) along +Z between z0, z1. */
export function prism(section: readonly Pt[], z0: number, z1: number) {
  const shape = new T.Shape(section.map(([x, y]) => new T.Vector2(x, y)));
  const g = new T.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, z0);
  return g;
}
/** A rod between two points (suspension links, tubes, frames). */
export function rodGeometry(a: T.Vector3, b: T.Vector3, radius: number, sides = 8) {
  const g = new T.CylinderGeometry(radius, radius, a.distanceTo(b), sides, 1, true);
  const q = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    b.clone().sub(a).normalize(),
  );
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
/** A swept tube through points (centripetal Catmull-Rom). */
export function tubeGeometry(
  points: readonly (readonly [number, number, number])[],
  radius: number,
  segments = 24,
  sides = 8,
) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal',
  );
  return new T.TubeGeometry(curve, segments, radius, sides, false);
}
/** A solid pressing with a constant-radius edge, used by optical elements,
 * controls, castings and bonded trim. The bevel has analytic tangent normals.
 * Matching chord pairs on the caps keep the long edge free of fan slivers
 * when the assembled bumper is curved. Dimensions are the finished extents. */
export function roundedBox(w: number, h: number, d: number, r: number, segments = 3) {
  const radius=Math.min(r*1.55,w*.485,h*.485);
  if(radius<=0 || d<=0) return new T.BoxGeometry(w,h,d);
  const bevel=Math.min(r*.64,d*.46,radius*.86);
  const steps=Math.max(1,Math.round(segments));
  const arc=2*steps, count=4*(arc+1), rings=2*(steps+1);
  const position:number[]=[],normal:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let row=0;row<rings;row++){
    const back=row<=steps;
    const angle=(row-steps-(back?0:1))*Math.PI/(steps*2);
    const nz=Math.sin(angle),radial=Math.cos(angle);
    const z=(back?-1:1)*(d*.5-bevel)+bevel*nz;
    const outer=radius-bevel*(1-radial);
    for(let corner=0;corner<4;corner++) {
      const x=(corner<2?1:-1)*(w*.5-radius);
      const y=(corner===1||corner===2?1:-1)*(h*.5-radius);
      for(let i=0;i<=arc;i++){
        const a=(corner-1+i/arc)*Math.PI*.5;
        const dx=Math.cos(a),dy=Math.sin(a),px=x+outer*dx,py=y+outer*dy;
        position.push(px,py,z);
        normal.push(radial*dx,radial*dy,nz);
        uv.push(px,py);
      }
    }
    if(row>0) for(let i=0;i<count;i++) {
      const a=(row-1)*count+i,b=(row-1)*count+(i+1)%count;
      indices.push(a,b,a+count,a+count,b,b+count);
    }
  }
  const face=(rings-1)*count;
  for(let i=0;i<count/2-1;i++){
    const left=count-1-i;
    indices.push(left,i+1,i,left,left-1,i+1);
    indices.push(face+left,face+i,face+i+1,face+left,face+i+1,face+left-1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}
/** Wing element: a cambered aerofoil section extruded across the span (X). */
export function aerofoil(
  chord: number,
  thickness: number,
  camber: number,
  span: number,
  steps = 12,
  spanSteps = 1,
) {
  const upper: Pt[] = [],
    lower: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps,
      // Cosine spacing resolves the leading edge.
      x = (1 - Math.cos(s * Math.PI)) / 2,
      t =
        5 *
        thickness *
        (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4),
      c = camber * 4 * x * (1 - x);
    // Shape X is the chord (car -Z after rotation): leading edge at z = 0.
    upper.push([x * chord, c + t * chord]);
    lower.push([x * chord, c - t * chord]);
  }
  const outline = [...upper, ...lower.reverse().slice(1, -1)];
  const shape = new T.Shape(outline.map(([z, y]) => new T.Vector2(z, y)));
  const g = new T.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, steps: spanSteps });
  // Shape X -> car Z, shape Y -> car Y, extrusion -> car X (span).
  g.rotateY(Math.PI / 2);
  g.translate(-span / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}
/** A sampled half profile moved `d` metres inward along its normals (the
 * last, centreline sample stays on the centreline). */
export function insetProfile(half: readonly Pt[], d: number): Pt[] {
  return half.map(([x, y], k) => {
    const a = half[Math.max(0, k - 1)],
      b = half[Math.min(half.length - 1, k + 1)];
    const tx = b[0] - a[0],
      ty = b[1] - a[1],
      l = Math.hypot(tx, ty) || 1;
    const nx = ty / l,
      ny = -tx / l;
    return [k === half.length - 1 ? 0 : Math.max(0, x - nx * d), y - ny * d] as const;
  });
}
/** Reverse the winding of an indexed geometry in place (an inner lining
 * built from an outward loft) and recompute its normals. */
export function flipWinding(geometry: T.BufferGeometry) {
  const index = geometry.getIndex();
  if (!index) throw new Error('flipWinding needs an indexed geometry');
  const a = index.array;
  for (let i = 0; i + 2 < a.length; i += 3) {
    const t = a[i + 1];
    a[i + 1] = a[i + 2];
    a[i + 2] = t;
  }
  index.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/** A closed pressing with a hard normal at each fold and a continuous normal
 * around the sweep. Metre coordinates keep the carbon weave continuous along a band. */
export function pressing(sections: T.Vector3[][], radiused: readonly number[] = []) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const last = sections.length - 1,
    count = sections[0].length;
  const mid = (ring: T.Vector3[]) =>
    ring.reduce((a, b) => a.add(b), new T.Vector3()).divideScalar(ring.length);
  const direction = mid(sections[last]).sub(mid(sections[0]));
  const normal = new T.Vector3(),
    cross = new T.Vector3();
  const first = sections[0],
    center = mid(first);
  for (let j = 0; j < count; j++) {
    const a = first[j].clone().sub(center),
      b = first[(j + 1) % count].clone().sub(center);
    normal.add(cross.crossVectors(a, b));
  }
  const positive = normal.dot(direction) > 0;
  const triangle = (a: number, b: number, c: number) => {
    if (positive) index.push(a, b, c);
    else index.push(c, b, a);
  };
  const vertex = (p: T.Vector3, u: number, t: number) => {
    const i = position.length / 3;
    position.push(p.x, p.y, p.z);
    uv.push(u, t);
    return i;
  };
  for (let j = 0; j < count; j++) {
    const k = (j + 1) % count;
    let distance = 0;
    for (let i = 0; i <= last; i++) {
      const a = sections[i][j],
        b = sections[i][k];
      if (i > 0) distance += a.distanceTo(sections[i - 1][j]);
      const l = vertex(a, distance, 0),
        r = vertex(b, distance, a.distanceTo(b));
      if (i > 0) {
        triangle(l - 2, r - 2, l);
        triangle(r - 2, r, l);
      }
    }
  }
  // Triangulate the real section, including a concave return underneath a lip.
  const axes = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
  const axis = axes.indexOf(Math.max(...axes));
  const project = (p: T.Vector3) =>
    axis === 0
      ? new T.Vector2(p.y, p.z)
      : axis === 1
        ? new T.Vector2(p.z, p.x)
        : new T.Vector2(p.x, p.y);
  for (const i of [0, last]) {
    const ring = sections[i],
      path = ring.map(project),
      offset = position.length / 3;
    for (let j = 0; j < count; j++) vertex(ring[j], path[j].x, path[j].y);
    for (const tri of T.ShapeUtils.triangulateShape(path, [])) {
      const [a, b, c] = tri;
      const outward =
        ring[b].clone().sub(ring[a]).cross(ring[c].clone().sub(ring[a])).dot(direction) *
        (i === 0 ? -1 : 1);
      if (outward > 0) index.push(offset + a, offset + b, offset + c);
      else index.push(offset + c, offset + b, offset + a);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Almost all pressings have hard folds. Let the builder explicitly join
  // selected strip normals around a rolled corner, preserving both UV islands
  // and the sharp join at the ends. The strips are stored in corner order.
  if (radiused.length) {
    const n = geometry.getAttribute('normal');
    for (const edge of radiused) {
      for (let i = 0; i <= last; i++) {
        const a = 2 * ((last + 1) * edge + i);
        const b = 2 * ((last + 1) * ((edge + count - 1) % count) + i) + 1;
        normal.fromBufferAttribute(n, a).add(cross.fromBufferAttribute(n, b)).normalize();
        n.setXYZ(a, normal.x, normal.y, normal.z);
        n.setXYZ(b, normal.x, normal.y, normal.z);
      }
    }
  }
  return geometry;
}
