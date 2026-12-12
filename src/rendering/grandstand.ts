import {
  COHORT_SHARE,
  MAIN_STAND_OCCUPANCY,
  buildCrowdFlags,
  crowdColour,
  flagMaterial,
} from './studio/crowd-flags.ts';
import type { SecondaryGrandstands } from './secondary-grandstands.ts';
import type { StartFinishVenue } from './start-finish-venue.ts';
import { AUREL_VENUE, venuePlan, type StandSpec } from './venue-plan.ts';
import { installVenueFinish } from './venue-materials.ts';
import type { BroadcastSightlines } from './broadcast-sightlines.ts';
import { CrowdCluster } from './crowd.ts';
import { gpSpectatorFlagMaterial } from './gp-spectator-flags.ts';
import { GP_AISLE_HALF_WIDTH, installGpTerraceFinish } from './venue-kit/gp-terrace.ts';
import { installStadiumSeat, stadiumSeatGeometry } from './stadium-seat.ts';
import { grassApronOffset } from './ground-profile.ts';
import { mxRoofDeck } from './offroad/mx-roof-deck.ts';
import * as T from 'three';
import { Track, trackPoint } from '../simulation/track.ts';
import { clamp, Random } from '../core/math.ts';
import { box, mesh, rod, label, unprintedBack } from './geometry.ts';
import {
  buildGpGrandstandArchitecture,
  gpGrandstandStyle,
  gpStandFascia,
} from './venue-kit/gp-grandstand-architecture.ts';

/** Original site plan: front edges stay behind the physical barrier. Shared by
 * structure construction and vegetation exclusion, not separate random layouts. */
/** Aurel's authored stand sites (see venue-plan.ts for every circuit). */
export const GRANDSTANDS = AUREL_VENUE.grandstands;
export type StandSite = StandSpec;
export function standFrame(track: Track, site: StandSite) {
  const p = track.at(site.s, trackPoint()),
    lateral = site.side * (track.boundary(site.s, site.side) + 7);
  const x = p.x + p.nx * lateral,
    z = p.z + p.nz * lateral;
  const ground = (wx: number, wz: number) => {
    const near = trackPoint(),
      l = track.nearest(wx, wz, near);
    return near.y + near.bank * clamp(l, -12, 12) + grassApronOffset(track, near.s, l);
  };
  // A level deck above the highest corner. Footings reach the actual sloping
  // grass apron; buildings are not tilted to follow an arbitrary road camber.
  let base = -Infinity;
  for (const u of [-2, 11])
    for (const v of [-site.length / 2, site.length / 2])
      base = Math.max(
        base,
        ground(x + p.nx * site.side * u + p.tx * v, z + p.nz * site.side * u + p.tz * v),
      );
  return { x, z, y: base + 0.35, yaw: Math.atan2(p.tx, p.tz), ground };
}
export function inStandFootprint(
  track: Track,
  x: number,
  z: number,
  padding = 3,
  endPadding = padding,
) {
  for (const site of venuePlan(track).grandstands) {
    const p = track.at(site.s, trackPoint()),
      l = site.side * (track.boundary(site.s, site.side) + 7);
    const dx = x - p.x - p.nx * l,
      dz = z - p.z - p.nz * l;
    const u = (dx * p.nx + dz * p.nz) * site.side,
      v = dx * p.tx + dz * p.tz;
    if (u > -2 - padding && u < 11 + padding && Math.abs(v) < site.length / 2 + endPadding)
      return true;
  }
  return false;
}
export function standMaterials(track?: Track) {
  const gpStyle = track ? gpGrandstandStyle(track.circuit.id) : null;
  const national = track?.circuit.id === 'valley-ridge-mx';
  const venueLabel = national
    ? 'VALLEY RIDGE    /    MX NATIONAL'
    : gpStyle?.label ??
      (track && track.circuit.id !== 'aurel'
        ? track.circuit.name.replace(' / ', '    /    ')
        : 'A U R E L    /    GRAND CIRCUIT');
  const materials = {
    concrete: new T.MeshStandardMaterial({ color: 0x878880, roughness: 0.93 }),
    steel: new T.MeshStandardMaterial({
      color: gpStyle?.steel ?? 0x454e51,
      metalness: 0.72,
      roughness: 0.45,
    }),
    roof: new T.MeshStandardMaterial({
      color: gpStyle?.roof ?? 0xc6c9c7,
      vertexColors: national,
      metalness: 0.42,
      roughness: 0.58,
    }),
    underside: new T.MeshStandardMaterial({ color: 0x606963, roughness: 0.9 }),
    seats: installStadiumSeat(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46 })),
    people: new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    sign: unprintedBack(
      new T.MeshStandardMaterial({
        map: gpStyle && track ? gpStandFascia(track.circuit.id) : label(
          venueLabel,
          '#273536',
          '#e5e2d7',
          1024,
          128,
        ),
        roughness: 0.7,
        side: T.DoubleSide,
      }),
    ),
  };
  installVenueFinish(materials.concrete, 'stone');
  if (gpStyle) installGpTerraceFinish(materials.concrete);
  installVenueFinish(materials.steel, 'metal');
  installVenueFinish(materials.roof, 'metal');
  materials.sign.userData.venueLabel = venueLabel;
  return materials;
}
let sharedFlagMaterial: T.MeshStandardMaterial | null = null;
let sharedHeldFlagMaterial: T.MeshStandardMaterial | null = null;
/** One flag material for every stand (one program, shared uniforms). */
export function crowdFlagMaterial(held: boolean) {
  if (held) return (sharedHeldFlagMaterial ??= gpSpectatorFlagMaterial());
  return (sharedFlagMaterial ??= flagMaterial());
}
export function buildGrandstand(
  track: Track,
  props: T.Group,
  crowd: T.Group,
  site: StandSite,
  m: ReturnType<typeof standMaterials>,
  clusters?: CrowdCluster[],
  sightlines?: BroadcastSightlines,
  complex?: StartFinishVenue,
  secondary?: SecondaryGrandstands,
) {
  const frame = standFrame(track, site),
    root = new T.Group();
  root.name = `${track.circuit.name} grandstand ${site.s}m`;
  root.position.set(frame.x, frame.y, frame.z);
  root.rotation.y = frame.yaw;
  props.add(root);
  const side = site.side,
    L = site.length;
  const hero = complex?.accepts(site) ?? false;
  const authoredSecondary = secondary?.accepts(site) ?? false;
  const gpStyle = gpGrandstandStyle(track.circuit.id);
  if (hero) complex!.architecture(root, site, frame, sightlines);
  else if (authoredSecondary) {
    secondary!.architecture(root, site, frame, sightlines);
    // Keep the existing roof-edge signage and its material/texture lifecycle.
    const sign = mesh(root, new T.PlaneGeometry(L * 0.72, 0.62), m.sign, side * -1.82, 5.53, 0);
    sign.rotation.y = (-side * Math.PI) / 2;
    sign.castShadow = false;
  } else if (gpStyle) {
    buildGpGrandstandArchitecture(track, root, site, frame, m, sightlines);
  } else {
    // Terraced concrete decks with open sightlines and a continuous front walkway.
    box(root, m.concrete, side * 0.3, -0.12, 0, 2.5, 0.24, L);
    for (let row = 0; row < 8; row++)
      box(root, m.concrete, side * (1.7 + row * 0.98), row * 0.49 + 0.1, 0, 1.02, 0.2, L);
    box(root, m.concrete, side * 9.5, 3.53, 0, 1.25, 0.2, L);
    const supports = Math.ceil(L / 8);
    for (let j = 0; j <= supports; j++) {
      const z = -L / 2 + (j * L) / supports;
      // Two post lines carry the cantilever and connect to independent footings.
      for (const u of [2.1, 9.8]) {
        const wx = frame.x + Math.cos(frame.yaw) * side * u + Math.sin(frame.yaw) * z;
        const wz = frame.z - Math.sin(frame.yaw) * side * u + Math.cos(frame.yaw) * z;
        const foot = frame.ground(wx, wz) - frame.y - 0.12,
          top = u < 3 ? 5.95 : 7.65;
        box(root, m.concrete, side * u, foot + 0.17, z, 0.85, 0.34, 0.85);
        box(root, m.steel, side * u, (foot + top) / 2, z, 0.16, top - foot, 0.16);
      }
      const a = new T.Vector3(side * -1.6, 5.45, z),
        b = new T.Vector3(side * 10.65, 7.5, z);
      rod(root, m.steel, a, b, 0.08);
      rod(root, m.steel, new T.Vector3(side * 2.1, 4.6, z), b, 0.05);
      // Open triangular bracing under each roof rib, not a solid dark roof slab.
      for (let k = 0; k < 5; k++) {
        const u = -1.6 + k * 2.45,
          v = u + 2.45;
        rod(
          root,
          m.steel,
          new T.Vector3(side * u, 5.45 + (u + 1.6) * 0.167, z),
          new T.Vector3(side * v, 5.05 + (v + 1.6) * 0.167, z),
          0.021,
        );
      }
      if (j < supports) {
        const next = z + L / supports;
        rod(
          root,
          m.steel,
          new T.Vector3(side * 9.8, 1, z),
          new T.Vector3(side * 9.8, 6.1, next),
          0.04,
        );
        rod(
          root,
          m.steel,
          new T.Vector3(side * 9.8, 6.1, z),
          new T.Vector3(side * 9.8, 1, next),
          0.04,
        );
      }
    }
    // One thin pitched roof per stand with a separate shaded soffit.
    const national = track.circuit.id === 'valley-ridge-mx';
    const roof = national
      ? mesh(root, mxRoofDeck(12.8, L + 1.5, 'terrace'), m.roof, side * 4.5, 6.58, 0)
      : box(root, m.roof, side * 4.5, 6.58, 0, 12.8, 0.12, L + 1.5);
    roof.rotation.z = side * 0.166;
    sightlines?.add(roof);
    if (!national) {
      const lining = new T.PlaneGeometry(12.8, L + 1.5).rotateX(Math.PI / 2).rotateZ(side * 0.166);
      mesh(root, lining, m.underside, side * 4.5, 6.5, 0).name = 'Shaded canopy lining';
    }
    for (const u of [-1.75, 10.75])
      box(root, m.steel, side * u, 5.55 + (u + 1.75) * 0.167, 0, 0.12, 0.24, L + 1.5);
    for (let z = -L / 2; z < L / 2; z += 4) {
      box(root, m.steel, side * -0.8, 0.54, z, 0.045, 1.1, 0.045);
      box(root, m.steel, side * 10.0, 4.2, z, 0.04, 1.3, 0.04);
    }
    for (const [u, y] of [
      [-0.8, 1.05],
      [10, 4.82],
      [10, 4.27],
    ])
      box(root, m.steel, side * u, y, 0, 0.04, 0.04, L);
    // Fascia signage lives on the actual roof edge rather than a billboard above it.
    const sign = mesh(root, new T.PlaneGeometry(L * 0.72, 0.62), m.sign, side * -1.82, 5.53, 0);
    sign.rotation.y = (-side * Math.PI) / 2;
    sign.castShadow = false;
  }
  // Two access stairs; the same aisles are kept empty in seats and spectators.
  const columns = Math.floor(L / 0.65),
    rows = 8,
    instances: T.Matrix4[] = [],
    colors: T.Color[] = [],
    spectators: T.Matrix4[] = [],
    bodyColors: T.Color[] = [];
  const dummy = new T.Object3D(),
    random = new Random(821 + Math.round(site.s));
  // Moulded plastic shells on pedestals (the compact far tier: these generic
  // stands have no per-camera detail switching).
  const seatGeometry = stadiumSeatGeometry(2);
  // Weathered stadium plastic: oxblood, slate, grey and navy blocks, not toy red.
  const seatPalette = gpStyle?.seats ?? [0x6a2b28, 0x34414b, 0x7f8589, 0x26313b];
  // D21: shirts from CROWD_PALETTE (mostly dark neutrals, muted team kit) in small cohorts.
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < columns; col++) {
      const z = (col - (columns - 1) / 2) * 0.65;
      const aisle = Math.abs(Math.abs(z) - L * 0.25) < GP_AISLE_HALF_WIDTH;
      if (aisle) {
        if (!hero && !authoredSecondary && !gpStyle && col % 2 === 0)
          box(root, m.concrete, side * (1.6 + row * 0.98), row * 0.49 - 0.03, z, 0.95, 0.1, 0.63);
        continue;
      }
      dummy.position.set(side * (1.55 + row * 0.98), row * 0.49 + 0.5, z);
      dummy.rotation.set(0, side < 0 ? Math.PI : 0, 0);
      dummy.updateMatrix();
      instances.push(dummy.matrix.clone());
      const band = Math.floor((col + row * 2) / 12) % seatPalette.length;
      colors.push(new T.Color(seatPalette[band]));
      // Stable neighbouring cohorts leave believable patches of empty seats,
      // rather than an identical occupancy wall or independent confetti noise.
      // Seat matrices and the protected stair aisles are never displaced.
      const cohort = new Random(
        821 + Math.round(site.s) + Math.floor(col / 5) * 113 + Math.floor(row / 2) * 7919,
      );
      const density = hero
        ? MAIN_STAND_OCCUPANCY + cohort.next() * (1 - MAIN_STAND_OCCUPANCY)
        : 0.56 + cohort.next() * 0.25 + (1 - row / (rows - 1)) * 0.1;
      const groupColour = crowdColour(cohort.next(), cohort.next());
      if (random.next() < density) {
        spectators.push(dummy.matrix.clone());
        const colour =
          random.next() < COHORT_SHARE ? groupColour : crowdColour(random.next(), random.next());
        bodyColors.push(new T.Color(colour));
      }
    }
  const install = (
    g: T.BufferGeometry,
    material: T.Material,
    matrices: T.Matrix4[],
    color: T.Color[],
    parent: T.Group,
    name: string,
  ) => {
    const inst = new T.InstancedMesh(g, material, matrices.length);
    inst.name = name;
    matrices.forEach((matrix, i) => {
      inst.setMatrixAt(i, matrix);
      inst.setColorAt(i, color[i]);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    parent.add(inst);
  };
  if (hero) {
    complex!.seats(root, site, instances, colors, m.seats);
    seatGeometry.dispose();
  } else if (authoredSecondary) {
    secondary!.seats(root, site, instances, colors);
    seatGeometry.dispose();
  } else install(seatGeometry, m.seats, instances, colors, root, `Seats ${site.s}m`);
  const peopleRoot = new T.Group();
  peopleRoot.position.copy(root.position);
  peopleRoot.rotation.copy(root.rotation);
  crowd.add(peopleRoot);
  // Retain the authored occupancy, aisles and cohort selections. Spatial chunks avoid a
  // single giant crowd bounding box; per-chunk LOD does not rebuild spectators.
  const ordering = spectators
    .map((matrix, i) => ({ matrix, color: bodyColors[i] }))
    .sort((a, b) => a.matrix.elements[14] - b.matrix.elements[14]);
  ordering.forEach((entry, i) => {
    spectators[i] = entry.matrix;
    bodyColors[i] = entry.color;
  });
  // D21: waving team flags, one instanced draw per stand.
  // GP has its own distant fan silhouettes. On either paved discipline
  // preserve the exact seat order for the hands in the single flag draw.
  const gpAudience = !!track.gpEdges;
  const formulaSeats = !track.circuit.offroad && track.circuit.drsZones.length > 0;
  const flagBearers: T.InstancedMesh[] = [];
  const chunkSize = hero ? 64 : 128;
  for (let offset = 0; offset < spectators.length; offset += chunkSize) {
    const cluster = new CrowdCluster(
      spectators.slice(offset, offset + chunkSize),
      bodyColors.slice(offset, offset + chunkSize),
      821 + Math.round(site.s) + offset,
      m.people,
      hero ? Math.floor(offset / chunkSize) % 4 : undefined,
      gpAudience ? side : 0,
      false,
      formulaSeats ? side : 0,
      track.circuit.id === 'valley-ridge-mx' ? side : 0,
    );
    peopleRoot.add(cluster.root);
    flagBearers.push(cluster.levels[0]);
    clusters?.push(cluster);
  }
  const held = !track.circuit.offroad;
  const flags = buildCrowdFlags(
    spectators,
    Math.round(site.s),
    crowdFlagMaterial(held),
    held,
    held ? flagBearers : undefined,
  );
  if (flags) peopleRoot.add(flags);
  // All corners are measured against the nearest corridor, not just the centre.
  const point = trackPoint();
  let clearance = Infinity;
  for (const u of [-1.9, 11])
    for (const v of [-L / 2, L / 2]) {
      const x = frame.x + Math.cos(frame.yaw) * side * u + Math.sin(frame.yaw) * v,
        z = frame.z - Math.sin(frame.yaw) * side * u + Math.cos(frame.yaw) * v;
      const l = track.nearest(x, z, point);
      clearance = Math.min(clearance, Math.abs(l) - track.boundary(point.s, l < 0 ? -1 : 1));
    }
  root.userData.corridorClearance = clearance;
  return root;
}
