import { gpFencePostGeometry } from './gp-fence-post.ts';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, mod } from '../../core/math.ts';
import { isGpCourse } from '../../simulation/gp-corner-shape.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { BarrierKind } from '../../simulation/circuit-catalogue/venue-data.ts';
import { barrierGeometry } from '../circuit-barriers.ts';
import { registerWirePanels,wovenFence } from '../studio/wire-fabric.ts';
import { inSpan } from './plan.ts';
import { kitMesh, type VenueKitContext } from './context.ts';
import { chunks, sweep, venuePoint } from './sweep.ts';
import {
  buildGpSafetyPadding,
  gpSafetyPaddingPlan,
  type GpPaddingSite,
} from './gp-safety-padding.ts';

/** Galvanised double W-beam (armco) rail section, outward u, height v. */
/** A GP wall carrying printed boards: the same concrete profile, with its
 * station coordinate mirrored where needed so every board reads left to
 * right from the circuit side. */
function gpWallGeometry(track: VenueKitContext['track'], start: number, end: number, side: number) {
  const geometry = barrierGeometry(track, start, end, side),
    p = track.at((start + end) / 2, trackPoint()),
    // Viewer on the road looks outward (side * n); is +s on their right?
    readsRight = p.tx * -(side * p.nz) + p.tz * (side * p.nx) > 0;
  if (!readsRight) {
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, -uv.getX(i));
  }
  return geometry;
}
const W_BEAM: readonly (readonly [number, number])[] = [
  [-0.02, 0.38],
  [-0.09, 0.44],
  [-0.02, 0.5],
  [-0.09, 0.56],
  [-0.02, 0.62],
  [0.02, 0.62],
  [0.02, 0.38],
];
/** SAFER: steel tube skin over foam blocks, in front of a 1.2 m concrete wall. */
const SAFER_WALL: readonly (readonly [number, number])[] = [
  [0, -0.05],
  [0, 1.15],
  [0.12, 1.22],
  [0.55, 1.22],
  [0.55, -0.05],
];
const SAFER_SKIN: readonly (readonly [number, number])[] = [
  [-0.62, 0.05],
  [-0.62, 1.0],
  [-0.02, 1.05],
  [-0.02, 0.05],
];
/** Conveyor belt bolted across the front of a tyre wall. */
const BELT: readonly (readonly [number, number])[] = [
  [-1.33, 0.05],
  [-1.33, 0.95],
  [-1.31, 0.95],
  [-1.31, 0.05],
];
/** Canyon wall rising from the barrier line (heights jittered per row). */
const ROCK_WALL: readonly (readonly [number, number])[] = [
  [-0.2, -0.1],
  [0.3, 2.5],
  [1.1, 5.5],
  [1.4, 9],
  [2.8, 14],
  [4.5, 18],
];

/** Barrier spans by kind along the physical boundary (the line the collision
 * solver uses), in 60 m chunks so each draw is frustum-culled locally. The
 * pit-side wall is omitted beside the pit lane: the paddock stands there. */
export function buildBarrierChunk(kit: VenueKitContext, from: number, to: number) {
  const track = kit.track,
    m = kit.materials,
    p = trackPoint(),
    L = track.length,
    gp = isGpCourse(track);
  const solids = new Map<T.Material, T.BufferGeometry[]>();
  const push = (material: T.Material, g: T.BufferGeometry) => {
    const list = solids.get(material);
    if (list) list.push(g);
    else solids.set(material, [g]);
  };
  const posts: T.Matrix4[] = [],
    tyres: T.Matrix4[] = [],
    fencePosts: T.Matrix4[] = [];
  const padding: GpPaddingSite[] = [];
  const fence: T.BufferGeometry[] = [];
  const mat = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  for (const span of kit.meta.dressing.barriers) {
    const [a0, b0] = [span.from, span.to];
    const a = Math.max(a0, from),
      b = Math.min(b0, to);
    if (b - a < 0.5) continue;
    const side = span.side;
    const pitWall = (s: number) =>
      side === track.pit.side && track.isPitSection(mod(s, L)) && Math.abs(track.pitOffset(s)) > 3;
    for (const [c0, c1] of chunks(a, b, 20)) {
      if (pitWall((c0 + c1) / 2)) continue;
      const kind: BarrierKind = span.kind;
      if (kind === 'concrete' || kind === 'tyre') {
        // A 20 m endpoint chord cuts inside tight GP bends and can hide
        // covers which correctly follow the physical boundary. Retain the
        // existing concrete profile, but sample its tyre-wall backing at
        // the catalogue's two-metre setback scale. All pieces still merge
        // into the original material draw and 60 m culling chunk.
        const backing = kind === 'tyre' && isGpCourse(track) ? chunks(c0, c1, 2) : [[c0, c1]];
        for (const [start, end] of backing)
          if (kind === 'concrete' && isGpCourse(track))
            push(m.gpWall, gpWallGeometry(track, start, end, side));
          else push(m.concrete, barrierGeometry(track, start, end, side));
      }
      if (kind === 'safer') {
        push(m.concrete, sweep(track, c0, c1, side, SAFER_WALL, { step: 5 }));
        push(m.saferFoam, sweep(track, c0, c1, side, SAFER_SKIN, { step: 5 }));
      }
      if (kind === 'armco') {
        for (const h of [0, 0.36]) {
          const rail = W_BEAM.map(([u, v]) => [u, v + h] as const);
          push(m.steel, sweep(track, c0, c1, side, rail, { step: 4 }));
        }
        for (let s = c0; s < c1; s += 2) {
          const pos = venuePoint(track, s, side * (track.boundary(s, side) + 0.08), 0.5, p);
          q.setFromAxisAngle(up, Math.atan2(p.tx, p.tz));
          posts.push(mat.compose(pos, q, new T.Vector3(1, 1, 1)).clone());
        }
      }
      if (kind === 'tyre') {
        if (isGpCourse(track)) padding.push(...gpSafetyPaddingPlan(kit, c0, c1, side));
        else {
          // Two-deep wall of bolted tyre stacks (one instance per four-high
          // stack) in front of the concrete, faced with a conveyor belt.
          for (let s = c0; s < c1; s += 0.64)
            for (const depth of [-0.38, -1.0]) {
              track.at(mod(s, L), p);
              const l = side * (track.boundaryAt(p, side) + depth);
              const pos = venuePoint(track, s, l, 0.48, p);
              tyres.push(mat.compose(pos, q.identity(), new T.Vector3(1, 1, 1)).clone());
            }
          push(m.tyreBand, sweep(track, c0, c1, side, BELT, { step: 4 }));
        }
      }
      if (kind === 'rock') push(m.rock, sweep(track, c0, c1, side, ROCK_WALL, { step: 3 }));
      // Catch fence over concrete, tyre and SAFER walls at speed and by stands.
      if (kind === 'concrete' || kind === 'safer' || kind === 'tyre') {
        const lean = kind === 'safer' ? 0.25 : 0.23;
        const base = kind === 'safer' ? 1.22 : 0.96;
        const fabric = sweep(track, c0, c1, side, [[lean, base], [lean, 4], [lean - 0.45, 4.5]], { step: 4 });
        if (gp) {
          // Locate all tension ropes in metres from the elbow, including the
          // inclined top return, irrespective of the concrete base height.
          const uv = fabric.getAttribute('uv');
          for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) - (4 - base));
        }
        registerWirePanels(fabric,c1-c0);
        fence.push(fabric);
        const bays = Math.ceil((c1 - c0) / 4);
        for (let i = 0; i < bays; i++) {
          // The wire itself uses evenly spaced rows. A four-metre stride on
          // a shorter end panel would put a post inside the chord of a bend.
          const s = c0 + (i / bays) * (c1 - c0);
          const lateral = side * (track.boundary(s, side) + lean);
          const pos = venuePoint(track, s, lateral, gp ? 0 : 2.6, p);
          if (gp) q.setFromAxisAngle(up, Math.atan2(side * p.nz, -side * p.nx));
          else q.identity();
          mat.compose(pos, q, unitScale);
          if (gp) {
            const tip = clamp(lateral - side * 0.45, -12, 12);
            mat.elements[1] += (p.bank * (tip - clamp(lateral, -12, 12))) / 0.45;
          }
          fencePosts.push(mat.clone());
        }
      }
    }
  }
  const group = new T.Group();
  group.name = `Venue kit barriers ${Math.round(from)}-${Math.round(to)} m`;
  const covers = buildGpSafetyPadding(kit, padding);
  if (covers) group.add(covers);
  for (const [material, list] of solids) {
    const g = mergeGeometries(list, false)!;
    list.forEach((x) => x.dispose());
    group.add(kitMesh(g, material, `${material.name || 'barrier'} ${Math.round(from)} m`));
  }
  if (fence.length) {
    const g = mergeGeometries(
      fence.map((f) => {
        // The filtered wire shader reads metres as uv * 5.
        const uv = f.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5);
        return f;
      }),
      false,
    )!;
    for (const piece of fence) piece.dispose();
    const mesh = kitMesh(g, fenceMaterial(gp), 'Venue kit catch fence', false);
    mesh.receiveShadow = false;
    group.add(mesh);
  }
  kit.add(group);
  const detail = new T.Group();
  detail.name = `Venue kit barrier detail ${Math.round(from)} m`;
  const instanced = (
    geometry: T.BufferGeometry,
    material: T.Material,
    list: T.Matrix4[],
    name: string,
  ) => {
    if (!list.length) return;
    const im = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((x, i) => im.setMatrixAt(i, x));
    im.computeBoundingSphere();
    im.name = name;
    im.castShadow = true;
    im.receiveShadow = true;
    detail.add(im);
  };
  instanced(postGeometry(), m.steel, posts, 'Armco posts');
  instanced(tyreGeometry(), m.tyre, tyres, 'Tyre wall');
  // GP venues: galvanised catch-fence posts (REF_044/045), not painted dark.
  instanced(
    gp ? (gpPost ??= gpFencePostGeometry()) : fencePostGeometry(),
    gp ? m.steel : m.darkSteel,
    fencePosts,
    'Catch-fence posts',
  );
  if (detail.children.length) kit.detail(detail, 520);
}
const unitScale = new T.Vector3(1, 1, 1);
let fenceShared: T.Material | null = null, gpFence: T.Material | null = null, gpPost: T.BufferGeometry | null = null;
function fenceMaterial(gp: boolean) {
  return gp ? (gpFence ??= wovenFence(true)) : (fenceShared ??= wovenFence());
}
let posts: T.BufferGeometry | null = null,
  tyre: T.BufferGeometry | null = null,
  fencePost: T.BufferGeometry | null = null;
const postGeometry = () => (posts ??= new T.BoxGeometry(0.1, 1.05, 0.15));
/** A stack of four tyres: grooved cylinder, 40 triangles. */
const tyreGeometry = () => (tyre ??= new T.CylinderGeometry(0.31, 0.31, 0.96, 10, 4, false));
const fencePostGeometry = () => (fencePost ??= new T.CylinderGeometry(0.05, 0.05, 3.6, 6));

/** Barrier spans that cover lap distance `s` on `side` (diagnostics/tests). */
export function barrierKindAt(kit: VenueKitContext, s: number, side: 1 | -1) {
  for (const span of kit.meta.dressing.barriers)
    if (span.side === side && inSpan(span, s, kit.track.length)) return span.kind;
  return null;
}
