import * as T from 'three';
import { mesh } from './geometry.ts';
import type { HeroPart, HeroShells } from './hero-shells.ts';

export interface AssemblyMaterials {
  paint: T.Material;
  carbon: T.Material;
  metal: T.Material;
  dark: T.Material;
  /** Rim and hub alloy (D12); the turned metal when absent. */
  rim?: T.Material;
  /** Painted wheel cover (D12); carbon when absent. */
  cover?: T.Material;
}
/** Static subassemblies are batched only AFTER attachment to their proper
 * damage or carrier group. Never flatten a whole car or its moving pivots. */
export function mountAuthoredWing(
  parent: T.Group,
  hero: HeroShells,
  end: 'front' | 'rear',
  materials: AssemblyMaterials,
  flap?: T.Group,
) {
  for (const [suffix, material] of [
    ['paint', materials.paint],
    ['carbon', materials.carbon],
    ['alloy', materials.metal],
  ] as const) {
    if (end === 'rear' && flap && suffix !== 'alloy') {
      const [stationary, moving] = hero.copyRearSkin(`rear_${suffix}`);
      // Keep all three reinforcing ribs and their diagonal swage clear of
      // the sponsor ink. Move each entire section, including its underside.
      // All mainplane corners are inboard of the 827 mm split.
      if (suffix === 'carbon') {
        const p = stationary.getAttribute('position');
        for (let i = 0; i < p.count; i++)
          if (Math.abs(p.getX(i)) > 0.827 && p.getY(i) > 0.24 && p.getY(i) < 0.42)
            p.setY(i, p.getY(i) + 0.178);
      }
      mesh(parent, stationary, material);
      // The rolled trailing lip carries the flap finish and moves in its draw.
      mesh(flap, moving, materials.paint);
    } else mesh(parent, hero.copy(`${end}_${suffix}`), material).name = `APX ${end} ${suffix}`;
  }
}
/** Positive-X prototypes are reflected with winding correction, not rotated
 * 180 degrees (which would incorrectly turn brake scoops towards the rear). */
export function mountAuthoredWheel(
  carrier: T.Group,
  spin: T.Group,
  hero: HeroShells,
  end: 'front' | 'rear',
  side: -1 | 1,
  materials: AssemblyMaterials,
) {
  for (const [suffix, parent, material] of [
    ['rim', spin, materials.rim ?? materials.metal],
    ['cover', spin, materials.cover ?? materials.carbon],
    ['hub', spin, materials.rim ?? materials.metal],
    ['duct', carrier, materials.carbon],
    ['upright', carrier, materials.metal],
    ['caliper', carrier, materials.dark],
  ] as const) {
    const role: HeroPart = `${end}_${suffix}`;
    const geometry = hero.copy(role, side);
    if (suffix === 'cover') seatCoverRibs(geometry, end === 'front' ? 0.155 : 0.19, side);
    mesh(parent, geometry, material).name = `APX ${role} ${side}`;
  }
}
/** Local carrier socket, shared by load/camber/steering and both LOD paths. */
export function uprightSocketX(front: boolean, side: -1 | 1) {
  if (side !== -1 && side !== 1) throw new Error('Invalid upright side');
  return -side * ((front ? 0.155 : 0.19) + 0.028);
}

/** The A61 wheel has twelve swept 1.7 mm radius ribs. A straight line from
 * hub to rim buries their middles in the convex dish. Re-seat each authored
 * cross section at the profile depth (m), leaving the lathed shell untouched.
 * The seven stations are the original 25 mm steps from author-a61-rival.py. */
function seatCoverRibs(geometry: T.BufferGeometry, half: number, side: -1 | 1) {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      z = p.getZ(i),
      x = side * p.getX(i) - half;
    const r = Math.hypot(y - 0.001, z);
    const k = Math.round((r - 0.065) / 0.025);
    const old = 0.023 - (0.007 * k) / 6;
    if (k < 0 || k > 6 || Math.abs(x - old) > 0.00175 || Math.abs(r - (0.065 + 0.025 * k)) > 0.0002)
      continue;
    const radial = Math.hypot(y, z);
    const dish =
      radial < 0.116
        ? 0.017 + (0.007 * (radial - 0.056)) / 0.06
        : radial < 0.202
          ? 0.024 - (0.007 * (radial - 0.116)) / 0.086
          : 0.017 - (0.002 * (radial - 0.202)) / 0.022;
    p.setX(i, side * (half + dish + x - old - 0.0002));
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
