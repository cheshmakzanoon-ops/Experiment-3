import * as T from 'three';
import { clamp } from '../../core/math.ts';
import { tessellateBodyCurve } from './body-curvature.ts';
import type { ClosedBodyModel } from './closed-body.ts';
import type { CarMaterials } from './common.ts';
import { pressing, roundedBox, tubeGeometry, type Pt } from './loft.ts';
import { addGTRearHardware } from './gt-trim.ts';
import { cabinLegend } from './cabin-fittings.ts';
import { sharedMaterials } from './materials.ts';
import { Parts, placed } from './parts.ts';
import type { Detail } from './wheel.ts';
import type { FestivalLampPocket } from './festival-nose.ts';

/** Rear shoulder construction follows the same original dimensions at every
 * LOD. It starts behind the rear tyre envelope; neither axle nor contact pose
 * is changed. References 018/099 motivate the wrapped, layered construction,
 * not these authored shapes or dimensions. */
export function festivalBumperSeam(model: ClosedBodyModel) {
  return model.f.y(model.s.style === 'supercar' ? 0.38 : 0.49);
}

function rearProfile(model: ClosedBodyModel) {
  const top = festivalBumperSeam(model),
    height = top - model.control(model.zRear)[0][1],
    amplitude = model.s.style === 'supercar' ? 0.032 : 0.038,
    reach = model.s.style === 'supercar' ? 0.017 : 0,
    shoulder = Math.max(0.2,model.f.y(model.s.tail - 0.21)-top);
  return { top, height, amplitude, reach, shoulder };
}

function rearProjection(model: ClosedBodyModel) {
  const sweep = model.s.rearSweep ?? 0,
    depth = Math.max(0.3, model.s.overhang[1] - model.f.radius - 0.09),
    halfSquared = model.halfWidth(model.zRear) ** 2,
    profile = rearProfile(model);
  return (x: number, y: number, z: number) => {
    const t = clamp((model.zRear + depth - z) / depth, 0, 1),
      blend = t * t * (3 - 2 * t),
      shape = (x * x) / (halfSquared + x * x),
      u = clamp((profile.top - y) / profile.height, 0, 1),
      bumper = -profile.amplitude * 16 * u * u * (1 - u) ** 2,
      v = clamp((y-profile.top)/profile.shoulder,0,1),
      offset = sweep * shape + bumper - profile.reach*v*v*(3-2*v);
    return {
      z: z + offset * blend,
      dx: (sweep * blend * 2 * x * halfSquared) / (halfSquared + x * x) ** 2,
      dy: ((profile.amplitude * 32 * u * (1 - u) * (1 - 2 * u)) / profile.height - profile.reach*6*v*(1-v)/profile.shoulder)*blend,
      dz: 1 - (offset * 6 * t * (1 - t)) / depth,
    };
  };
}

export function festivalRearZ(
  model: ClosedBodyModel,
  x: number,
  z: number,
  y = model.f.y(model.s.tail),
) {
  return model.s.rearSweep ? rearProjection(model)(x, y, z).z : z;
}

/** The skin, lamp optics, exhausts and trim share one deformation. Applying
 * its inverse-transpose to normals keeps the smooth shoulder reflection
 * continuous while leaving the hard edges of separate parts intact. */
export function warpFestivalRear(
  geometry: T.BufferGeometry,
  model: ClosedBodyModel,
  detail: Detail,
) {
  if (!model.s.rearSweep) return;
  const start = model.f.rearAxle - model.f.radius - 0.09;
  geometry.computeBoundingBox();
  if (geometry.boundingBox!.min.z >= start) return;
  const bumperProfile = rearProfile(model),
    project = rearProjection(model),
    supercar = model.s.style === 'supercar',
    tolerance = [supercar ? 0.0025 : 0.0015, 0.003, 0.008][detail];
  tessellateBodyCurve(
    geometry,
    (x, z, y) => project(x,y,z).z,
    (z) => z < start,
    // A 1.5–2.5 mm near-LOD chord is subpixel in the normal chase view. Tiny
    // specular pieces retain their authored normals without over-tessellating
    // every long rear trim strip to a fraction of a millimetre.
    tolerance,
    true,
    // The SC7's short bumper crown needs denser chords than its broad rear
    // shoulder. Refine only that band; refining every rear trim piece to this
    // precision would waste geometry outside the visible curvature.
    supercar
      ? (_x, y) =>
          y < bumperProfile.top + 0.008 && y > bumperProfile.top - bumperProfile.height - 0.008
            ? [0.0006, 0.001, 0.004][detail]
            : tolerance
      : undefined,
  );
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal'),
    n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    const warp = project(position.getX(i), position.getY(i), position.getZ(i));
    position.setZ(i, warp.z);
    if (normal) {
      n.set(
        normal.getX(i) - (warp.dx * normal.getZ(i)) / warp.dz,
        normal.getY(i) - (warp.dy * normal.getZ(i)) / warp.dz,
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

export interface FestivalTailPocket {
  side: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Counter-clockwise outline in the rear face's X/Y plane. */
  outline: Pt[];
}

function counterClockwise(points: Pt[]) {
  const area = points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  return area < 0 ? points.reverse() : points;
}

/** Two tapered lamps leave a painted bridge across the rear face. Their
 * outline is cut from the actual cap; the lens does not sit on solid paint. */
export function festivalTailPockets(model: ClosedBodyModel): FestivalTailPocket[] {
  if (!model.s.rearSweep) return [];
  const supercar = model.s.style === 'supercar',
    height = supercar ? 0.095 : 0.12,
    y = Math.min(model.f.y(model.s.tail) - 0.14, model.topY(model.zRear) - height * 0.72),
    available = Math.min(
      model.sideX(model.zRear, y - height * 0.5),
      model.sideX(model.zRear, y + height * 0.5),
    ),
    width = available * 0.63;
  const housing = model.s.tailHousing;
  if (model.s.gtModel && housing !== 'circle') {
    // Race lamps are inset across the full shoulder. The mid-engine shells
    // kick sharply upward; long bonnets use a deeper squared-off two-step.
    const w=available*(supercar?0.682:0.636), h=supercar?0.092:0.109;
    const rim=supercar ? [
      [-0.502,0.185],[-0.45,-0.12],[-0.317,-0.399],[-0.216,-0.483],
      [0.276,-0.455],[0.389,-0.30],[0.502,0.257],[0.452,0.438],
      [0.232,0.494],[-0.294,0.353],[-0.488,0.311],
    ] : [
      [-0.5,-0.08],[-0.437,-0.38],[-0.191,-0.47],[0.39,-0.481],
      [0.488,-0.314],[0.497,0.284],[0.418,0.482],[-0.406,0.383],[-0.481,0.255],
    ];
    return [-1,1].map(side=>{
      const x=side*available*0.587;
      const outline=counterClockwise(rim.map(([u,v])=>[x+side*u*w,y+v*h]));
      return { side, x, y, width:w, height:h, outline };
    });
  }
  if (housing === 'circle') {
    const pockets: FestivalTailPocket[] = [];
    for (const side of [-1, 1])
      for (const [offset, radius] of [
        [0.76, 0.066],
        [0.51, 0.053],
      ]) {
        const x = side * available * offset;
        const outline: Pt[] = Array.from({ length: 20 }, (_, i) => {
          const a = (i * 2 * Math.PI) / 20;
          return [x + radius * Math.cos(a), y + radius * Math.sin(a)];
        });
        pockets.push({ side, x, y, width: 2 * radius, height: 2 * radius, outline });
      }
    return pockets;
  }
  if (housing) {
    const bridge = housing === 'bridge';
    const w =
      available * (bridge ? 1.76 : housing === 'triple' ? 0.68 : housing === 'split' ? 0.55 : 0.83);
    const h =
      housing === 'triple'
        ? 0.134
        : housing === 'split'
          ? 0.128
          : housing === 'bridge'
            ? 0.075
            : 0.084;
    return (bridge ? [0] : [-1, 1]).map((side) => {
      const x = side * available * (housing === 'split' ? 0.62 : 0.51);
      const points: Pt[] = [
        [-0.5, -0.14],
        [-0.46, -0.44],
        [-0.28, -0.5],
        [0.39, -0.41],
        [0.5, -0.13],
        [0.49, 0.24],
        [0.39, 0.5],
        [-0.32, 0.43],
        [-0.48, 0.32],
      ];
      // Mirror the optic towards its shoulder. The sedan's single bridge
      // has symmetric radiused ends at the same shutter height.
      if (bridge) {
        points.splice(
          0,
          points.length,
          [-0.5, -0.15],
          [-0.47, -0.5],
          [0.47, -0.5],
          [0.5, -0.15],
          [0.5, 0.15],
          [0.47, 0.5],
          [-0.47, 0.5],
          [-0.5, 0.15],
        );
      }
      return {
        side,
        x,
        y,
        width: w,
        height: h,
        outline: counterClockwise(points.map(([u, v]) => [x + (side || 1) * u * w, y + v * h])),
      };
    });
  }
  return [-1, 1].map((side) => {
    const x = side * available * 0.6;
    const profile = supercar
      ? [
          [-0.5, -0.04], [-0.49, -0.21], [-0.418, -0.36],
          [-0.28, -0.449], [-0.105, -0.472], [0.077, -0.44],
          [0.204, -0.362], [0.34, -0.182], [0.445, 0.017],
          [0.49, 0.19], [0.5, 0.321], [0.482, 0.421],
          [0.425, 0.49], [0.283, 0.49], [0.07, 0.43],
          [-0.18, 0.363], [-0.408, 0.317], [-0.473, 0.242],
        ]
      : [
          [-0.5, -0.34], [-0.42, -0.5], [0.3, -0.5], [0.5, -0.12],
          [0.47, 0.24], [0.3, 0.5], [-0.46, 0.44],
        ];
    const outline = counterClockwise(
      profile.map(([u, v]) => [x + side * u * width, y + v * height]),
    );
    return { side, x, y, width, height, outline };
  });
}

/** A moulded optical guide with a curved reflecting face, bevels and a
 * return wall. Section heights and depth are interpolated together so the
 * pointed end of the optic never tears away from the fold behind it. */
export function opticalGuide(
  sections: readonly (readonly [x: number, y: number, z: number, height: number])[],
  thickness: number,
) {
  return pressing(sections.map(([x, y, z, h]) => [
    new T.Vector3(x, y + 0.5 * h, z + thickness),
    new T.Vector3(x, y + 0.5 * h, z + thickness * 0.32),
    new T.Vector3(x, y + 0.28 * h, z + thickness * 0.06),
    new T.Vector3(x, y - 0.26 * h, z),
    new T.Vector3(x, y - 0.5 * h, z + thickness * 0.24),
    new T.Vector3(x, y - 0.5 * h, z + thickness),
  ]));
}

/** The white glass, retainer, curved return, guide and silvered facets
 * occupy separate depths inside the painted opening. Both blades share
 * the car's brake circuit. The white optic retains its own reverse feed. */
function addSweptOptics(
  parts: Parts,
  pocket: FestivalTailPocket,
  z: number,
  mats: CarMaterials,
  detail: Detail,
  electric: boolean,
) {
  const { side, width, height } = pocket;
  const point = (u:number, v:number, d:number, h:number) =>
    [pocket.x + side * width * u, pocket.y + v * height, z + d, h] as const;
  parts.add(rearRing(pocket, z, 0.947, 0.903, 0.008, 0.012), sharedMaterials.steel());
  const spine = [
    point(-0.443, 0.044, 0.012, electric ? 0.0135 : 0.003),
    point(-0.32, 0.026, 0.016, 0.013),
    point(-0.16, 0.004, 0.021, 0.015),
    point(0, 0, 0.024, 0.018),
    point(0.108, 0.023, 0.021, 0.017),
    point(0.205, 0.069, 0.018, 0.014),
    point(0.305, 0.155, 0.015, 0.01),
    point(0.429, 0.274, 0.012, 0.002),
  ];
  const eyebrow = [
    point(-0.398, 0.19, 0.018, 0.001),
    point(-0.177, 0.207, 0.014, 0.004),
    point(0.028, 0.244, 0.013, 0.006),
    point(0.242, 0.302, 0.013, 0.008),
    point(0.373, 0.343, 0.012, 0.006),
    point(0.435, 0.32, 0.012, 0.002),
  ];
  parts.add(opticalGuide(spine, 0.009), mats.tail);
  parts.add(opticalGuide(eyebrow, 0.006), mats.tail);
  parts.add(opticalGuide([
    point(-0.403,-0.201,0.023,0.002),
    point(-0.238,-0.297,0.022,0.006),
    point(-0.066,-0.312,0.021,0.008),
    point(0.106,-0.249,0.019,0.009),
    point(0.235,-0.139,0.018,0.005),
    point(0.353,0.035,0.016,0.001),
  ],0.006), electric ? sharedMaterials.chrome() : mats.tail);
  if (detail === 0) {
    // The silvered backing and fine prism rake remain visible through the
    // clear cover in daylight even when the primary guide is dim.
    parts.add(opticalGuide(spine.map(([x,y,d,h])=>[x,y-0.001,d+0.007,h+0.006]), 0.006),sharedMaterials.steel());
    for(let k=0;k<13;k++) {
      const u=-0.07+k*0.022, x=pocket.x+side*width*u;
      parts.add(
        new T.BoxGeometry(0.0035,0.028,0.012),
        sharedMaterials.steel(),
        placed(x,pocket.y+height*0.018,z+0.04,0.29,0.16*side,-0.68*side),
      );
    }
  }
  addPocketReverseOptic(parts,pocket,undefined,z+0.026,detail,mats.reverse ?? sharedMaterials.chrome());
}

function rearRing(
  pocket: FestivalTailPocket,
  z: number,
  outerScale: number,
  innerScale: number,
  outerDepth: number,
  innerDepth: number,
) {
  const positions: number[] = [],
    indices: number[] = [];
  for (const [x, y] of pocket.outline) {
    const dx = x - pocket.x,
      dy = y - pocket.y;
    positions.push(
      pocket.x + dx * outerScale,
      pocket.y + dy * outerScale,
      z + outerDepth,
      pocket.x + dx * innerScale,
      pocket.y + dy * innerScale,
      z + innerDepth,
    );
  }
  for (let i = 0; i < pocket.outline.length; i++) {
    const a = i * 2,
      b = ((i + 1) % pocket.outline.length) * 2;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function rearPane(pocket: FestivalTailPocket, z: number, scale: number) {
  const shape = new T.Shape(
    pocket.outline.map(
      ([x, y]) =>
        new T.Vector2(pocket.x + (x - pocket.x) * scale, pocket.y + (y - pocket.y) * scale),
    ),
  );
  const geometry = new T.ShapeGeometry(shape).translate(0, 0, z);
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Short flutes behind a common clear outer lens. Five vertices per facet keep
 * the alternating highlights visible under sky light with the bulb switched off. */
export function addReversingOptic(
  parts: Parts,
  material: T.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  detail: Detail,
) {
  const columns =
    detail === 0 ? Math.max(3, Math.min(9, Math.round(width / 0.018))) : detail === 1 ? 3 : 1;
  const positions: number[] = [],
    indices: number[] = [];
  for (let column = 0; column < columns; column++) {
    const left = x + width * (column / columns - 0.5),
      right = left + width / columns;
    const base = positions.length / 3,
      half = height * 0.5;
    positions.push(
      left,
      y - half,
      z,
      left,
      y + half,
      z,
      right,
      y + half,
      z,
      right,
      y - half,
      z,
      (left + right) * 0.5,
      y,
      z - Math.min(0.0028, height * 0.14),
    );
    for (let k = 0; k < 4; k++) indices.push(base + k, base + ((k + 1) % 4), base + 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  const facets = g.toNonIndexed();
  g.dispose();
  facets.computeVertexNormals();
  parts.add(facets, material);
}

function addPocketReverseOptic(
  parts: Parts,
  p: FestivalTailPocket,
  housing: ClosedBodyModel['s']['tailHousing'],
  z: number,
  detail: Detail,
  material: T.Material,
) {
  if (housing === 'circle') {
    // The near lens is domed inside the red annulus. At distance its visible area
    // and attachment centre survive on a single outward-facing disc.
    if (detail === 2 && p.width < 0.12)
      parts.add(
        new T.CircleGeometry(p.width * 0.235, 8).rotateY(Math.PI),
        material,
        placed(p.x, p.y, z),
      );
    return;
  }
  if (housing) {
    for (const side of p.side ? [p.side] : [-1, 1])
      addReversingOptic(
        parts,
        material,
        p.x - side * p.width * 0.26,
        p.y - p.height * 0.33,
        z,
        p.width * (p.side ? 0.22 : 0.12),
        p.height * 0.13,
        detail,
      );
  } else
    addReversingOptic(
      parts,
      material,
      p.x - p.side * p.width * 0.27,
      p.y - 0.016,
      z,
      p.width * 0.18,
      0.014,
      detail,
    );
}

/** Flat-backed road sheets place their optics directly on the closing panel.
 * Use the same centres and projected widths for the stamped and distant shells. */
export function addFlatReversingOptics(
  parts: Parts,
  model: ClosedBodyModel,
  material: T.Material,
  detail: Detail,
) {
  const { f, s } = model;
  const half = model.halfWidth(model.zRear) * 0.8;
  const y = Math.min(f.y(s.tail) - 0.13, model.topY(model.zRear) - 0.06);
  const z = model.zRear - (detail === 2 ? 0.019 : 0.023);
  if (s.lamps.rear === 'round') {
    // Near assemblies already have an inner dome surrounded by a red annulus.
    if (detail === 2) {
      for (const side of [-1, 1])
        parts.add(
          new T.CircleGeometry(0.047 * 0.63, 8).rotateY(Math.PI),
          material,
          placed(side * (half * 0.74 - 0.15), y, z),
        );
    }
    return;
  }
  const twin = s.lamps.rear === 'twin';
  const width = twin ? 0.24 : half * (s.lamps.rear === 'strip' ? 1.8 : 1.7);
  const height = twin ? 0.085 : s.lamps.rear === 'strip' ? 0.036 : 0.06;
  const centre = twin ? half * 0.74 - width * 0.26 : width * 0.28;
  for (const side of [-1, 1])
    addReversingOptic(
      parts, material, side * centre, y - height * 0.29, z,
      width * (twin ? 0.19 : 0.09), height * 0.15, detail,
    );
}

/** Far body shells have a closed rear cap. Locate their small white lenses at
 * the corresponding near optic centres and bring them onto the cap face. */
export function addFarReversingOptics(parts: Parts, model: ClosedBodyModel, material: T.Material) {
  const z = model.zRear - 0.019;
  if (model.s.loadFloor !== undefined) {
    const y = model.f.y(model.s.tail - 0.255),
      x = model.sideX(model.zRear - 0.006, y) * 0.85;
    for (const side of [-1, 1])
      addReversingOptic(
        parts,
        material,
        side * x,
        y,
        z,
        model.halfWidth(model.zRear) * 0.085,
        0.028,
        2,
      );
    return;
  }
  if (!model.s.rearSweep) {
    addFlatReversingOptics(parts, model, material, 2);
    return;
  }
  for (const p of festivalTailPockets(model))
    addPocketReverseOptic(parts, p, model.s.tailHousing, z, 2, material);
}

/** Lenses, internal light guides and reflector partitions sit at separate
 * depths within the cap. All emitters follow the existing per-car brake state. */
function addRoadLightElements(
  parts: Parts,
  p: FestivalTailPocket,
  housing: NonNullable<ClosedBodyModel['s']['tailHousing']>,
  z: number,
  mats: CarMaterials,
  detail: Detail,
) {
  if (housing === 'circle') {
    const count = detail === 0 ? 24 : 14;
    parts.add(
      new T.TorusGeometry(p.width * 0.432, 0.0035, 5, count),
      sharedMaterials.chrome(),
      placed(p.x, p.y, z + 0.01),
    );
    parts.add(
      new T.TorusGeometry(p.width * 0.325, 0.007, 6, count),
      mats.tail,
      placed(p.x, p.y, z + 0.017),
    );
    parts.add(
      new T.SphereGeometry(p.width * 0.235, count, 6).scale(1, 1, 0.26),
      p.width < 0.12 && mats.reverse ? mats.reverse : mats.tail,
      placed(p.x, p.y, z + 0.028),
    );
    return;
  }
  const side = p.side || 1;
  if (housing === 'triple' || housing === 'split') {
    const count = housing === 'triple' ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const cx = p.x + side * ((i + 0.5) / count - 0.5) * p.width * 0.76;
      const w = (p.width * 0.68) / count;
      const trace: [number, number, number][] = [
        [cx - side * w * 0.39, p.y + p.height * 0.22, z + 0.019],
        [cx - side * w * 0.3, p.y - p.height * 0.23, z + 0.02],
        [cx + side * w * 0.28, p.y - p.height * 0.21, z + 0.02],
        [cx + side * w * 0.39, p.y + p.height * 0.23, z + 0.019],
      ];
      parts.add(
        tubeGeometry(trace, housing === 'triple' ? 0.007 : 0.005, detail === 0 ? 13 : 8, 5),
        mats.tail,
      );
      parts.add(
        roundedBox(w * 0.62, 0.012, 0.009, 0.003, 1),
        mats.tail,
        placed(cx, p.y + p.height * 0.1, z + 0.031),
      );
    }
    return;
  }
  const half = p.width / 2;
  for (const row of [-1, 1]) {
    const trace: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const u = (i / 8) * 2 - 1;
      const kick = housing === 'bridge' ? Math.abs(u) ** 3 : Math.max(0, side * u) ** 3;
      trace.push([p.x + u * half * 0.86, p.y + row * p.height * 0.165 + kick * 0.005, z + 0.018]);
    }
    parts.add(
      tubeGeometry(trace, row === 1 ? 0.005 : 0.0038, detail === 0 ? 22 : 12, 5),
      mats.tail,
    );
  }
  const cells = housing === 'bridge' ? 8 : 4;
  for (let i = 0; i < cells; i++) {
    const u = ((i + 0.5) / cells) * 2 - 1;
    parts.add(
      roundedBox((half * 1.5) / cells, 0.008, 0.007, 0.002, 1),
      mats.tail,
      placed(p.x + u * half * 0.81, p.y - 0.001, z + 0.032),
    );
  }
}
/** Twin light guides step out from a dark carrier. The internal rake,
 * return and outer chamfer have independent depths for chase-camera parallax. */
function addGTLight(
  parts: Parts, pocket:FestivalTailPocket, model:ClosedBodyModel,
  mats:CarMaterials, detail:Detail,
) {
  const {side,width,height}=pocket,z=model.zRear;
  const mid=model.s.style==='supercar';
  const ledge=(coords:number[][],thickness:number,material:T.Material)=>{
    const path=coords.map(([u,v,d,h])=>[pocket.x+side*width*u,pocket.y+height*v,z+d,h] as const);
    parts.add(opticalGuide(path,thickness),material);
  };
  parts.add(rearRing(pocket,z,0.942,0.903,0.006,0.012),sharedMaterials.steel());
  const brow=mid?[
    [-0.41,0.211,0.017,0.001],[-0.235,0.15,0.012,0.01],[-0.06,0.127,0.012,0.013],
    [0.26,0.176,0.015,0.018],[0.417,0.272,0.012,0.008],
  ]:[
    [-0.41,0.135,0.013,0.003],[-0.285,0.197,0.014,0.013],
    [0.25,0.267,0.014,0.017],[0.38,0.241,0.013,0.014],[0.423,0.15,0.012,0.008],
  ];
  const blade=mid?[
    [-0.353,-0.11,0.017,0.001],[-0.243,-0.218,0.015,0.01],
    [-0.151,-0.244,0.012,0.016],[0.155,-0.231,0.012,0.019],
    [0.272,-0.15,0.016,0.016],[0.389,0.126,0.015,0.004],
  ]:[
    [-0.41,0.02,0.015,0.003],[-0.28,-0.182,0.017,0.015],
    [-0.164,-0.224,0.015,0.018],[0.29,-0.206,0.015,0.019],
    [0.413,-0.149,0.012,0.008],
  ];
  ledge(brow,0.009,mats.tail);
  ledge(blade,0.01,mats.tail);
  ledge([[0.175,0.01,0.02,0.004],[0.302,0.028,0.014,0.006],[0.36,0.106,0.019,0.002]],0.005,sharedMaterials.chrome());
  if(detail===0) {
    for(const row of [brow,blade]) {
      ledge(row.map(([u,v,d,h])=>[u,v,d+0.006,h+0.008]),0.008,sharedMaterials.steel());
    }
    for(let i=0;i<12;i++){
      const x=pocket.x+side*width*(i*0.024-0.172);
      parts.add(new T.BoxGeometry(0.0035,0.034,0.01), sharedMaterials.steel(),
        placed(x,pocket.y,z+0.039,0.23,0.16*side,-0.51*side));
    }
  }
}

export function addFestivalTailLights(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
  cover: T.Material,
  optics: T.Material,
) {
  const z = model.zRear;
  for (const pocket of festivalTailPockets(model)) {
    parts.add(rearRing(pocket, z, 1.015, 0.95, -0.0005, 0.008), sharedMaterials.trim());
    parts.add(rearRing(pocket, z, 0.95, 0.87, 0.008, 0.05), optics);
    parts.add(rearPane(pocket, z + 0.051, 0.9), optics);
    const housing = model.s.tailHousing;
    if (housing) {
      addRoadLightElements(parts, pocket, housing, z, mats, detail);
      if (mats.reverse)
        addPocketReverseOptic(parts, pocket, housing, z + 0.025, detail, mats.reverse);
      parts.add(rearPane(pocket, z + 0.003, 0.96), cover);
      continue;
    }
    if (model.s.gtModel) {
      addGTLight(parts,pocket,model,mats,detail);
      parts.add(rearPane(pocket,z+0.0025,0.96),cover);
      continue;
    }
    if (model.s.style === 'supercar') {
      addSweptOptics(parts,pocket,z,mats,detail,!!model.s.signature);
      parts.add(rearPane(pocket,z+0.003,0.96),cover);
      continue;
    }
    const guide: [number, number, number][] = [
      [-0.39, 0.26],
      [0.23, 0.27],
      [0.35, 0.1],
      [0.33, -0.06],
      [0.21, -0.27],
      [-0.36, -0.27],
    ].map(([u, v]) => [
      pocket.x + pocket.side * pocket.width * u,
      pocket.y + pocket.height * v,
      z + 0.021,
    ]);
    parts.add(tubeGeometry(guide, 0.005, detail === 0 ? 26 : 14, 5), mats.tail);
    const cells = detail === 0 ? 8 : 4;
    for (let k = 0; k < cells; k++)
      parts.add(
        roundedBox((pocket.width * 0.56) / cells, 0.012, 0.008, 0.002, 1),
        mats.tail,
        placed(
          pocket.x + pocket.side * pocket.width * (((k + 0.5) / cells) * 0.6 - 0.33),
          pocket.y + 0.002,
          z + 0.032,
        ),
      );
    addPocketReverseOptic(
      parts,
      pocket,
      undefined,
      z + 0.026,
      detail,
      mats.reverse ?? sharedMaterials.chrome(),
    );
    parts.add(rearPane(pocket, z + 0.003, 0.96), cover);
  }
}

/** The original registration mounting well is cut into the rear skin. RH3
 * locates it on the hatch; SC7 places it below the engine cooling outlet. */
export function festivalRegistrationPocket(model: ClosedBodyModel): FestivalTailPocket | null {
  if (!model.s.rearSweep || model.s.gtModel) return null;
  const supercar = model.s.style === 'supercar',
    width = supercar ? 0.6 : 0.64,
    height = supercar ? 0.16 : 0.19,
    y = model.f.y(
      model.s.tailHousing
        ? Math.min(0.7, model.s.tail - 0.34)
        : supercar
          ? 0.49
          : model.s.tail - 0.35,
    ),
    outline = counterClockwise(
      [
        [-0.5, -0.3],
        [-0.44, -0.5],
        [0.44, -0.5],
        [0.5, -0.3],
        [0.5, 0.28],
        [0.42, 0.5],
        [-0.42, 0.5],
        [-0.5, 0.28],
      ].map(([u, v]) => [u * width, y + v * height]),
    );
  return { side: 0, x: 0, y, width, height, outline };
}

/** A deep painted mounting well and separate bumper crown give the rear its
 * panel hierarchy. All pieces join the existing paint/trim/metal batches. */
export function addFestivalRearBodywork(
  parts: Parts,
  model: ClosedBodyModel,
  mats: CarMaterials,
  detail: Detail,
) {
  if(model.s.gtModel) {
    addGTRearHardware(parts,model,mats,detail);
    return;
  }
  const pocket = festivalRegistrationPocket(model);
  if (!pocket) return;
  const z = model.zRear;
  if (model.s.style === 'supercar') {
    const signature = !!model.s.signature;
    const name = signature ? 'EH-3' : 'SC-7';
    const y = model.f.y(signature ? 0.64 : 0.66);
    const mark = (height:number) => cabinLegend(name, height,detail===0?0.0057:0)
      .applyMatrix4(new T.Matrix4().makeShear(0,0,-0.21,0,0,0))
      .scale(1.34,1,1);
    parts.add(mark(0.039),sharedMaterials.trim(),placed(0,y-0.002,z-0.003));
    parts.add(mark(0.035),sharedMaterials.steel(),placed(0,y,z-0.005));
  }
  parts.add(rearRing(pocket, z, 1.006, 0.82, -0.0005, 0.056), mats.paint);
  parts.add(rearPane(pocket, z + 0.058, 0.86), sharedMaterials.plastic());
  parts.add(
    roundedBox(pocket.width * 0.76, pocket.height * 0.638, 0.006, 0.004, 1),
    sharedMaterials.trim(),
    placed(0, pocket.y - 0.004, z + 0.047),
  );
  parts.add(
    roundedBox(pocket.width * 0.73, pocket.height * 0.562, 0.004, 0.003, 1),
    sharedMaterials.steel(),
    placed(0, pocket.y - 0.004, z + 0.042),
  );
  for (const side of [-1, 1])
    parts.add(
      new T.SphereGeometry(0.003, 6, 4),
      sharedMaterials.chrome(),
      placed(side * pocket.width * 0.31, pocket.y + pocket.height * 0.14, z + 0.038),
    );

  const seamY = festivalBumperSeam(model),
    half = model.sideX(z, seamY) * 0.97,
    bumperLine: [number, number, number][] = [];
  for (let k = 0; k <= 12; k++) {
    const u = (k / 12) * 2 - 1;
    bumperLine.push([u * half, seamY + Math.abs(u) ** 4 * 0.025, z - 0.0012]);
  }
  if(!model.s.signature)
    parts.add(tubeGeometry(bumperLine, 0.0016, detail === 0 ? 40 : 20, 4), sharedMaterials.trim());

  if (model.s.style === 'supercar') {
    // A concealed sheet return closes the lower cap/side junction. Their
    // independently triangulated outer faces can use different boundary
    // chords; this 4 mm deep underlap prevents sky showing through a subpixel
    // seam without covering the external shoulder or bumper highlight.
    const vertices: number[] = [],
      indices: number[] = [],
      floor = model.control(z)[0][1],
      rows = detail === 0 ? 18 : 9;
    for (const side of [-1, 1]) {
      const first = vertices.length / 3;
      for (let k = 0; k <= rows; k++) {
        const y = floor + 0.002 + (k / rows) * (seamY + 0.04 - floor),
          edge = model.sideX(z, y);
        vertices.push(side * (edge + 0.003), y, z + 0.004);
        vertices.push(side * (edge - 0.012), y, z + 0.004);
      }
      for (let k = 0; k < rows; k++) {
        const a = first + k * 2,
          b = a + 2;
        if (side > 0) indices.push(a, a + 1, b, b, a + 1, b + 1);
        else indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const returnSheet = new T.BufferGeometry();
    returnSheet.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    returnSheet.setIndex(indices);
    returnSheet.computeVertexNormals();
    parts.add(returnSheet, mats.paint);
  }

  if (model.s.style !== 'supercar') {
    const top = model.topY(z) - 0.03,
      bottom = seamY + 0.045,
      width = Math.min(model.sideX(z, top) * 0.95, model.sideX(z, bottom) * 0.9),
      hatchLine: [number, number, number][] = [
        [-width, top, z - 0.0012],
        [-width, bottom + 0.12, z - 0.0012],
        [-width * 0.98, bottom + 0.025, z - 0.0012],
        [-width * 0.91, bottom, z - 0.0012],
        [0, bottom, z - 0.0012],
        [width * 0.91, bottom, z - 0.0012],
        [width * 0.98, bottom + 0.025, z - 0.0012],
        [width, bottom + 0.12, z - 0.0012],
        [width, top, z - 0.0012],
      ];
    parts.add(tubeGeometry(hatchLine, 0.0015, detail === 0 ? 72 : 36, 4), sharedMaterials.trim());
  }
}

/** SC7 duct: a forward taper opening into the rear haunch, with its entire
 * edge evaluated on the curved skin. Local Y is the outward side normal;
 * local X/Z span longitudinal distance and height. */
export function festivalSidePockets(model: ClosedBodyModel): FestivalLampPocket[] {
  if (!model.s.rearSweep || !model.s.sideIntake) return [];
  const width = 0.56,
    depth = model.s.signature ? 0.31 : 0.28,
    z = model.f.rearAxle + model.f.radius + 0.39,
    y = model.f.y(model.s.belt) - 0.071;
  return [-1, 1].map((side) => {
    const x = side * model.sideX(z, y),
      base = new T.Matrix4().makeBasis(
        new T.Vector3(0, 0, side),
        new T.Vector3(side, 0, 0),
        new T.Vector3(0, 1, 0),
      );
    base.setPosition(x, y, z);
    const outline = counterClockwise(
      [
        [-0.5, 0.27], [-0.421,-0.365], [-0.351,-0.475], [-0.21,-0.49],
        [0.121,-0.402], [0.425,-0.255], [0.485,-0.19], [0.49,-0.128],
        [0.441,-0.02], [0.223,0.181], [-0.065,0.382], [-0.3,0.5], [-0.431,0.457],
      ].map(([u, v]) => [side * u * width, v * depth]),
    );
    return { side, width, depth, base, inverse: base.clone().invert(), outline };
  });
}

export function festivalSidePoint(
  model: ClosedBodyModel,
  pocket: FestivalLampPocket,
  point: Pt,
  inset = 0,
) {
  const p = new T.Vector3(point[0], 0, point[1]).applyMatrix4(pocket.base);
  p.x = pocket.side * (model.sideX(p.z, p.y) - inset);
  return p;
}

/** Sample the stamped perimeter on short chords. The shoulder can move
 * inboard almost a centimetre between stations on the return to the sill.
 * The clipping polygon itself stays convex and free of collinear points. */
function sideReveal(pocket:FestivalLampPocket,detail:Detail) {
  const result:Pt[]=[];
  pocket.outline.forEach(([x,y],i)=>{
    const [u,v]=pocket.outline[(i+1)%pocket.outline.length];
    const n=Math.ceil(Math.hypot(x-u,y-v)/(detail===0?0.033:0.054));
    for(let k=0;k<n;k++) result.push([x+(u-x)*k/n,y+(v-y)*k/n]);
  });
  return result;
}

/** Hooded side inlet with a rolled flange, pressure vanes and deep screen. */
export function addFestivalSideDucts(
  parts: Parts,
  model: ClosedBodyModel,
  detail: Detail,
  optics: T.Material,
) {
  for (const pocket of festivalSidePockets(model)) {
    const edge = sideReveal(pocket,detail);
    const ring = (start:number, end:number, lip:number, depth:number) => {
      const vertices: number[] = [],
        indices: number[] = [];
      for (const point of edge) {
        const a = festivalSidePoint(
            model,
            pocket,
            [point[0] * start,point[1] * start],
            lip,
          ),
          b = festivalSidePoint(
            model,
            pocket,
            [point[0] * end, point[1] * end],
            depth,
          );
        vertices.push(...a.toArray(), ...b.toArray());
      }
      for (let i = 0; i < edge.length; i++) {
        const a = i * 2,
          b = ((i + 1) % edge.length) * 2;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    };
    parts.add(ring(1.018,0.981,-0.002,-0.003),sharedMaterials.carbonSatin());
    parts.add(ring(0.981,0.914,-0.003,0.009),sharedMaterials.trim());
    parts.add(ring(0.914,0.795,0.009,0.076),sharedMaterials.plastic());
    const center = festivalSidePoint(model, pocket, [0, 0], 0.076),
      positions = center.toArray(),
      indices: number[] = [];
    for (const p of edge)
      positions.push(
        ...festivalSidePoint(model, pocket, [p[0] * 0.85, p[1] * 0.85], 0.076).toArray(),
      );
    for (let i = 0; i < edge.length; i++)
      indices.push(0, ((i + 1) % edge.length) + 1, i + 1);
    const floor = new T.BufferGeometry();
    floor.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    floor.setIndex(indices);
    floor.computeVertexNormals();
    parts.add(floor, optics);
    for (const row of [-1, 1]) {
      const n = detail===0?10:5;
      const sections = Array.from({length:n+1},(_,i)=>{
        const t=i/n;
        const u = -0.39 + t*(row>0?0.761:0.748);
        const v = row*0.15*(1-0.72*t)-0.143*t;
        const point:Pt=[pocket.side*u*pocket.width,v*pocket.depth];
        const outer=festivalSidePoint(model,pocket,point,0.026+0.016*t);
        const inner=festivalSidePoint(model,pocket,point,0.068);
        const offset=(v:T.Vector3,y:number)=>new T.Vector3(v.x,v.y+y,v.z);
        return [offset(outer,-0.004),offset(outer,0.004),offset(inner,0.013),offset(inner,0.006)];
      });
      parts.add(pressing(sections), sharedMaterials.carbonSatin());
      if(detail===0)
        parts.add(tubeGeometry(sections.map(r=>r[1].toArray()),0.0017,n,4),sharedMaterials.steel());
    }
  }
}
