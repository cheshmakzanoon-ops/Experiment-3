import * as T from 'three';
import { hash01 } from '../../simulation/open-world/noise.ts';
import { frontageBays, type Structure } from '../../simulation/open-world/placement.ts';
import { carvedGroundHeight } from '../../simulation/open-world/ground-height.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { QualityPreset } from '../options.ts';
import { installMeadowMotion, MeadowFloor } from './meadow-floor.ts';
import { studioUniforms } from '../studio/studio-frame.ts';
import { CoastalSloops, sailingCourses } from './coastal-sloops.ts';
import { CoastalFlight, gullRoutes } from './coastal-flight.ts';
import { Waysides } from './waysides.ts';
import { outerRange } from './outer-range.ts';
import { guidePostPlan, GuidePosts } from './guide-posts.ts';
import {
  portTerraces,
  coffeeService,
  terraceChair,
  terraceParasol,
  type Terrace,
} from './port-terraces.ts';
import { portGardens, portFlowers, galleryRail, type PortGarden } from './port-gardens.ts';
import { courtFootprints, courtGeometry, courtShade } from './port-contacts.ts';
import { portLifePlan } from './port-life-plan.ts';
import { PortLife } from './port-life.ts';
import {
  lintelType,
  portReturns,
  shopCanopy,
  shopTints,
  windowArch,
  type PortReturn,
} from './port-canopies.ts';
import type { TerrainStreamer } from './terrain.ts';
import { bindHarbourCloth, harbourPennant } from './harbour-pennants.ts';
import { TrackGrass, type GrassClump } from '../vegetation/grass.ts';
import { PhotoForest, type PhotoPlant } from '../vegetation/forest.ts';
import type { VegetationLibrary } from '../vegetation/library.ts';
import { VEGETATION } from '../vegetation/materials.ts';
import { SPECIES } from '../vegetation/species.ts';
import type { FestivalPracticalSocket } from './festival-practical-lights.ts';
import { FESTIVAL_MEADOW, festivalMeadowGeometry, festivalMeadowPlan } from './festival-meadow.ts';

/** Original Solvane scenery derived from the reference review's visual
 * principles: human-scale commercial detail, legible road edges, layered
 * meadow silhouettes and a working coastal town. Reference images are not
 * shipped or used as textures. Everything here is generated geometry or
 * original typography; all ground heights come from the existing world. */

const CHUNK = 256;
const UP = new T.Vector3(0, 1, 0);

class GeometryBatch {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly color: number[] = [];
  readonly indices: number[] = [];
  private readonly p = new T.Vector3();
  private readonly n = new T.Vector3();
  private readonly normalMatrix = new T.Matrix3();
  private readonly c = new T.Color();
  add(geometry: T.BufferGeometry, transform: T.Matrix4, tint: number, tile?: number) {
    const positions = geometry.getAttribute('position'),
      normals = geometry.getAttribute('normal');
    const uvs = geometry.getAttribute('uv'),
      colors = geometry.getAttribute('color');
    const offset = this.position.length / 3;
    this.normalMatrix.getNormalMatrix(transform);
    this.c.setHex(tint);
    for (let i = 0; i < positions.count; i++) {
      this.p.fromBufferAttribute(positions, i).applyMatrix4(transform);
      this.n.fromBufferAttribute(normals, i).applyMatrix3(this.normalMatrix).normalize();
      this.position.push(this.p.x, this.p.y, this.p.z);
      this.normal.push(this.n.x, this.n.y, this.n.z);
      let u = uvs?.getX(i) ?? 0,
        v = uvs?.getY(i) ?? 0;
      if (tile !== undefined) {
        // Three different aspect ratios share the 1024×512 atlas. Leave
        // two pixels of colour bleed around each rectangle for filtering.
        const plaque = tile >= 32,
          blade = tile >= 16 && !plaque;
        const width = plaque ? 128 : blade ? 64 : 256;
        const height = plaque ? 64 : blade ? 128 : 80;
        const x = (tile % (1024 / width)) * width;
        const y = plaque ? 448 : blade ? 320 : Math.floor(tile / 4) * 80;
        u = (x + 2 + u * (width - 4)) / 1024;
        v = 1 - (y + 2 + (1 - v) * (height - 4)) / 512;
      }
      this.uv.push(u, v);
      this.color.push(
        this.c.r * (colors?.getX(i) ?? 1),
        this.c.g * (colors?.getY(i) ?? 1),
        this.c.b * (colors?.getZ(i) ?? 1),
      );
    }
    if (geometry.index)
      for (let i = 0; i < geometry.index.count; i++)
        this.indices.push(offset + geometry.index.getX(i));
    else for (let i = 0; i < positions.count; i++) this.indices.push(offset + i);
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.indices);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

const SHOP_NAMES = [
  ['ILSE MOTOR CLUB', 'COASTAL DRIVES · EST. 1986'],
  ['NORTH PIER', 'COFFEE · KITCHEN · RECORDS'],
  ['SOLVANE', 'COAST FESTIVAL'],
  ['VALE WORKSHOP', 'SERVICE · PARTS · REPAIR'],
  ['BLUE HOUR', 'RECORDS & LATE COFFEE'],
  ['ASHVALE', 'BAKERY · PROVISIONS'],
  ['SALT & STONE', 'COASTAL GOODS'],
  ['PORT ILSE', 'VISITOR INFORMATION'],
  ['THORNWOOD', 'OUTDOOR EQUIPMENT'],
  ['THE LOFT', 'ROOMS BY THE WATER'],
  ['TIDE CYCLES', 'WORKSHOP & RENTALS'],
  ['KESTREL', 'MOTOR SUPPLY'],
  ['QUAYSIDE', 'FISH MARKET'],
  ['EASTERN LINE', 'DESIGN STUDIO'],
  ['VARDA', 'GUIDES & OUTFITTERS'],
  ['MOTOBOUND', 'FESTIVAL DRIVERS CLUB'],
] as const;

// Pale integrated hues of the original atlas backgrounds and warm lettering.
// The lights are restrained practical spill, not a replacement sign texture.
const SHOP_BLADES = [
  'CLUB',
  'CAFE',
  'LIVE',
  'AUTO',
  'VINYL',
  'BAKE',
  'SALT',
  'INFO',
  'HIKE',
  'INN',
  'CYCLE',
  'MOTOR',
  'FISH',
  'ART',
  'GUIDE',
  'CLUB',
] as const;

const SHOP_LIGHT_COLORS = [
  0xb1d8cb, 0xffe5b9, 0xffbca2, 0xbdd4e8, 0xd1dfb8, 0xffd3a0, 0xffe9cb, 0xb4dbe3,
] as const;

/** One small atlas, authored at runtime: no individual sign textures and no
 * remote image dependency. The fallback allows geometry inspection in Node. */
function signAtlas(streets: readonly { name: string }[]) {
  if (typeof document === 'undefined') {
    const t = new T.DataTexture(new Uint8Array([52, 82, 88, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Solvane sign atlas needs a 2D canvas context');
  const colors = [
    '#173b40',
    '#ddd2b5',
    '#b44c3c',
    '#303d4b',
    '#476858',
    '#9e743e',
    '#e4ded0',
    '#274f60',
  ];
  SHOP_NAMES.forEach(([name, sub], i) => {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 80;
    const pale = i % 8 === 1 || i % 8 === 6;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y, 256, 80);
    ctx.strokeStyle = pale ? '#4d655b' : '#dccca7';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 5, y + 6, 246, 68);
    ctx.fillStyle = pale ? '#1e3937' : '#f5efdc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Anamorphic layout: the painted board is much wider than its tile.
    ctx.save();
    ctx.translate(x + 128, y);
    ctx.scale(0.38, 1);
    ctx.font =
      i % 3 === 0
        ? 'bold 40px serif'
        : i % 3 === 1
          ? 'italic bold 40px serif'
          : 'bold 34px sans-serif';
    ctx.fillText(name, 0, 33, 490);
    ctx.font = '600 12px sans-serif';
    ctx.fillText(sub, 0, 60, 410);
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sign * 271, 39, 12, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sign * 271, 39, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
  SHOP_BLADES.forEach((word, i) => {
    const x = i * 64,
      y = 320;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y, 64, 128);
    ctx.strokeStyle = ctx.fillStyle = i % 8 === 1 || i % 8 === 6 ? '#233e39' : '#fff1c9';
    ctx.strokeRect(x + 5, y + 5, 54, 118);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 23px sans-serif';
    const spacing = 91 / word.length;
    for (let j = 0; j < word.length; j++)
      ctx.fillText(word[j], x + 32, y + 15 + (j + 0.5) * spacing);
    ctx.fillRect(x + 24, y + 111, 16, 2);
  });
  streets.forEach(({ name }, i) => {
    const x = i * 128;
    ctx.fillStyle = '#123f57';
    ctx.fillRect(x, 448, 128, 64);
    ctx.strokeStyle = ctx.fillStyle = '#f6efdd';
    ctx.lineWidth = 1.65;
    ctx.strokeRect(x + 5, 453, 118, 54);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('PORT ILSE', x + 64, 465);
    ctx.font = 'bold 24px serif';
    ctx.fillText(name.toUpperCase(), x + 64, 488, 105);
    for (const dx of [11, 114]) {
      ctx.fillStyle = '#b5aa8b';
      ctx.fillRect(x + dx, 462, 3, 4);
    }
  });
  const texture = new T.CanvasTexture(canvas);
  texture.name = 'Original Solvane commercial sign atlas';
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A working boat with a swept, chine-defined hull. Width and sheer change
 * at every station; it is not a scaled box pretending to be a hull. */
function workboatHull() {
  const positions: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const stations = [
    [-4.6, 1.18, 1.0],
    [-3.1, 1.57, 1.05],
    [-1, 1.62, 1.1],
    [1.2, 1.51, 1.22],
    [3.3, 0.97, 1.47],
    [4.7, 0.06, 1.74],
  ];
  const row = [
    [-1, 1],
    [-0.87, 0.1],
    [-0.2, -0.67],
    [0.2, -0.67],
    [0.87, 0.1],
    [1, 1],
  ];
  const cream = new T.Color(0xd5cbb5),
    navy = new T.Color(0x294a50);
  for (let s = 0; s < stations.length; s++) {
    const [z, w, sheer] = stations[s];
    for (let k = 0; k < row.length; k++) {
      const [x, y] = row[k];
      positions.push(x * w, y > 0.5 ? sheer : y, z);
      const c = k === 2 || k === 3 ? navy : cream;
      colors.push(c.r, c.g, c.b);
      if (s && k) {
        const i = s * row.length + k;
        index.push(i - 7, i - 6, i - 1, i - 1, i - 6, i);
      }
    }
  }
  // Flat stern and a deck that follows the sheer, instead of leaving the
  // hull as a hollow, double-sided shell.
  index.push(0, 4, 1, 0, 5, 4, 1, 3, 2, 1, 4, 3);
  for (let s = 1; s < stations.length; s++) {
    const i = s * row.length;
    index.push(i - 6, i + 5, i - 1, i - 6, i, i + 5);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type BatchKind = 'stone' | 'metal' | 'glass' | 'sign' | 'bulb' | 'cloth';
type StaticChunk = { kind: BatchKind; batch: GeometryBatch };

export class HorizonDressing {
  readonly root = new T.Group();
  readonly lightSockets: FestivalPracticalSocket[] = [];
  readonly stats = {
    chunks: 0,
    triangles: 0,
    shopSigns: 0,
    meadowClumps: 0,
    meadowPlanMs: 0,
    planters: 0,
    terraceTables: 0,
    streetPlaques: 0,
    canopies: 0,
    galleries: 0,
    courtyardGardens: 0,
    boats: 0,
    lanterns: 0,
  };
  private readonly atlas: T.Texture;
  private readonly materials: Record<BatchKind, T.MeshStandardMaterial>;
  private readonly clothDepth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
  });
  private readonly clothDistance = new T.MeshDistanceMaterial({ side: T.DoubleSide });
  private batchScope = '';
  private authoredBoats = false;
  useAuthoredBoats() {
    this.authoredBoats = true;
  }
  private readonly chunks = new Map<string, StaticChunk>();
  private readonly primitives = {
    box: new T.BoxGeometry(1, 1, 1),
    cylinder: new T.CylinderGeometry(1, 1, 1, 8),
    sphere: new T.SphereGeometry(1, 8, 5),
    plane: new T.PlaneGeometry(1, 1),
    ring: new T.TorusGeometry(1, 0.19, 6, 18),
  };
  private readonly transform = new T.Matrix4();
  private readonly orientation = new T.Quaternion();
  private readonly position = new T.Vector3();
  private readonly scale = new T.Vector3();
  private readonly meadow = new T.Group();
  private readonly meadowChunks: { mesh: T.InstancedMesh; center: T.Vector3; radius: number }[] =
    [];
  private readonly meadowGeometry = festivalMeadowGeometry();
  private readonly meadowMaterial = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.94,
  });
  private readonly groundCover?: MeadowFloor;
  private readonly guides: GuidePosts;
  private readonly gulls?: CoastalFlight;
  private readonly sloops?: CoastalSloops;
  private readonly waysides?: Waysides;
  private readonly watershed?: ReturnType<typeof outerRange>;
  private readonly residents: PortLife;
  private readonly court = courtShade();
  private readonly gardens: PortGarden[];
  private readonly meadowRange = { value: 110 };
  private readonly clumps: GrassClump[] = [];
  private photoGrass: TrackGrass | null = null;
  private photoPocket: PhotoForest | null = null;
  private readonly pocketPlants: { x: number; y: number; z: number; yaw: number }[] = [];
  private lanterns: T.Points | null = null;
  private readonly lanternTime = { value: 0 };
  private readonly eye = new T.Vector3();
  private readonly staticMeshes: T.Mesh[] = [];
  private nextLightGroup = 0;

  constructor(
    readonly world: OpenWorld,
    readonly structures: readonly Structure[],
    terrain?: TerrainStreamer,
  ) {
    this.root.name = 'Solvane Horizon reference art pass';
    const port = portReturns(world, structures);
    this.atlas = signAtlas(port.streets);
    this.materials = {
      cloth: new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.93,
        side: T.DoubleSide,
      }),
      stone: new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.78,
        side: T.DoubleSide,
      }),
      metal: new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.4,
        metalness: 0.72,
      }),
      glass: new T.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.12,
        metalness: 0.25,
      }),
      sign: new T.MeshStandardMaterial({
        map: this.atlas,
        emissiveMap: this.atlas,
        emissive: 0xffffff,
        emissiveIntensity: 0.015,
        roughness: 0.46,
        metalness: 0.12,
        side: T.DoubleSide,
      }),
      bulb: new T.MeshStandardMaterial({
        color: 0xffe1a7,
        vertexColors: true,
        emissive: 0xffc579,
        emissiveIntensity: 0.04,
        roughness: 0.32,
      }),
    };
    bindHarbourCloth(this.materials.cloth, true);
    bindHarbourCloth(this.clothDepth, false);
    bindHarbourCloth(this.clothDistance, false);
    const arches = [windowArch(false), windowArch(true)];
    this.shopfronts(arches);
    const terraces = portTerraces(world, structures);
    const people = portLifePlan(world, structures, terraces);
    this.residents = new PortLife(people, terrain);
    this.gardens = portGardens(world, structures, port.faces, terraces);
    const flowers = portFlowers();
    this.sideStreets(port.faces, flowers, arches);
    for (const arch of arches) arch.dispose();
    this.courtGardens(flowers);
    flowers.dispose();
    this.terraces(terraces, people);
    const contacts = courtFootprints(terraces, this.gardens, port.faces, this.pocketPlants);
    if (contacts.length) {
      const geometry = courtGeometry(world.carver, contacts);
      const contact = new T.Mesh(geometry, this.court);
      contact.name = this.court.name;
      contact.matrixAutoUpdate = false;
      contact.userData.horizonDetailKind = 'contact';
      this.stats.triangles += geometry.index!.count / 3;
      this.staticMeshes.push(contact);
      this.root.add(contact);
    }
    this.root.add(this.residents.root);
    this.harbourStrings();
    this.batchScope = 'legacy-boats ';
    this.coastalBoats();
    this.batchScope = '';
    this.buildMeadow();
    this.makeLanterns();
    for (const [key, chunk] of this.chunks) {
      const g = chunk.batch.finish();
      const mesh = new T.Mesh(g, this.materials[chunk.kind]);
      mesh.name = `Solvane ${key}`;
      if (chunk.kind === 'cloth') {
        mesh.customDepthMaterial = this.clothDepth;
        mesh.customDistanceMaterial = this.clothDistance;
        g.boundingBox!.expandByScalar(0.78);
        g.boundingSphere!.radius += 0.78;
      }
      mesh.userData.horizonDetailKind = chunk.kind;
      mesh.userData.legacyBoat = key.startsWith('legacy-boats ');
      mesh.castShadow = chunk.kind !== 'sign' && chunk.kind !== 'bulb';
      mesh.receiveShadow = chunk.kind !== 'bulb';
      mesh.matrixAutoUpdate = false;
      this.stats.triangles += (g.index?.count ?? 0) / 3;
      this.root.add(mesh);
      this.staticMeshes.push(mesh);
    }
    this.stats.chunks = this.chunks.size;
    this.chunks.clear();
    this.root.add(this.meadow);
    this.guides = new GuidePosts(guidePostPlan(world, structures));
    this.root.add(this.guides.mesh);
    if (terrain) {
      if (world.region.id === 'solvane') {
        this.sloops = new CoastalSloops(sailingCourses(world));
        this.root.add(this.sloops.root);
        this.gulls = new CoastalFlight(gullRoutes(world));
        this.root.add(this.gulls.mesh);
        this.waysides = new Waysides(world, structures, terrain);
        this.root.add(this.waysides.root);
        this.watershed = outerRange(world);
        this.root.add(this.watershed);
      }
      this.groundCover = new MeadowFloor(world, structures, terrain);
      this.root.add(this.groundCover.mesh);
    }
    for (const geometry of Object.values(this.primitives)) geometry.dispose();
  }

  private batch(kind: BatchKind, x: number, z: number) {
    const key = `${this.batchScope}${kind} ${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = { kind, batch: new GeometryBatch() };
      this.chunks.set(key, chunk);
    }
    return chunk.batch;
  }
  private part(
    kind: BatchKind,
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    yaw = 0,
    tile?: number,
  ) {
    this.orientation.setFromAxisAngle(UP, yaw);
    this.transform.compose(
      this.position.set(x, y, z),
      this.orientation,
      this.scale.set(sx, sy, sz),
    );
    this.batch(kind, x, z).add(shape, this.transform, color, tile);
  }
  private box(
    kind: BatchKind,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    yaw = 0,
  ) {
    this.part(kind, this.primitives.box, x, y, z, sx, sy, sz, color, yaw);
  }
  private beam(kind: BatchKind, a: T.Vector3, b: T.Vector3, radius: number, color: number) {
    const length = a.distanceTo(b);
    this.orientation.setFromUnitVectors(UP, this.position.copy(b).sub(a).normalize());
    this.position.copy(a).add(b).multiplyScalar(0.5);
    this.transform.compose(this.position, this.orientation, this.scale.set(radius, length, radius));
    this.batch(kind, a.x, a.z).add(this.primitives.cylinder, this.transform, color);
  }

  private shopfronts(arches: T.BufferGeometry[]) {
    const p = trackPoint();
    for (const s of this.structures) {
      if (s.kind !== 'shop' && s.kind !== 'block' && s.kind !== 'terminal') continue;
      if (s.frontSide === undefined) this.world.network.nearest(s.x, s.z, p);
      const c = Math.cos(s.heading),
        n = Math.sin(s.heading);
      const side = s.frontSide ?? ((p.x - s.x) * -n + (p.z - s.z) * c >= 0 ? 1 : -1);
      const at = (lx: number, y: number, lz: number) =>
        new T.Vector3(s.x + lx * c - lz * n, y, s.z + lx * n + lz * c);
      const frontage = Math.min(s.hx * 1.62, 9.2),
        front = side * (s.hz + 0.105);
      const signY = s.base + 2.83,
        sign = at(0, signY, front);
      const yaw = -s.heading + (side < 0 ? Math.PI : 0);
      const lintel = lintelType(s);
      if (lintel >= 0) {
        const bays = frontageBays(s.hx * 2);
        for (let i = 0; i < bays; i++) {
          const centre = at(
            s.hx * (((i + 0.5) * 2) / bays - 1),
            s.base + (1.84 * (s.height - 0.6)) / s.floors + 0.035,
            side * s.hz,
          );
          this.part(
            'stone',
            arches[lintel],
            centre.x,
            centre.y,
            centre.z,
            2.145,
            1,
            1,
            lintel === 1 ? 0xe0cdb2 : 0xcaad86,
            yaw,
          );
        }
      }
      this.part(
        'sign',
        this.primitives.plane,
        sign.x,
        sign.y,
        sign.z,
        frontage,
        0.63,
        1,
        0xffffff,
        yaw,
        s.style % SHOP_NAMES.length,
      );
      this.stats.shopSigns++;
      // Blades are perpendicular to the shopfront, so both approaches can
      // read them. Two brackets return to the pier between frontage bays.
      if (s.frontSide !== undefined && (s.style >>> 9) % 5 < 2) {
        const column = (s.hx - 0.29) * (s.style & 1 ? 1 : -1);
        const height = 1.65 + ((s.style >>> 15) % 5) * 0.24;
        const bottom = s.base + 3.64,
          width = height * 0.41;
        const standOff = 0.28,
          depth = side * (s.hz + standOff + width / 2);
        const centre = at(column, bottom + height / 2, depth);
        this.box('metal', centre.x, centre.y, centre.z, 0.114, height, width, 0x414849, -s.heading);
        for (const level of [0.16, 0.86]) {
          const y = bottom + height * level;
          const foot = at(column, y, side * (s.hz + 0.04));
          this.box('metal', foot.x, foot.y, foot.z, 0.19, 0.23, 0.09, 0x59615e, -s.heading);
          const arm = at(column, y, side * (s.hz + standOff * 0.57));
          this.box(
            'metal',
            arm.x,
            arm.y,
            arm.z,
            0.065,
            0.075,
            standOff + 0.04,
            0x384046,
            -s.heading,
          );
        }
        for (const face of [-1, 1]) {
          const panel = at(column + face * 0.059, centre.y, depth);
          this.part(
            'sign',
            this.primitives.plane,
            panel.x,
            panel.y,
            panel.z,
            width - 0.032,
            height - 0.045,
            1,
            0xffffff,
            (face * Math.PI) / 2 - s.heading,
            SHOP_NAMES.length + (s.style % SHOP_NAMES.length),
          );
        }
      }
      // Position the light on the upper part of the actual sign, just beyond
      // its plane. Aiming outward/down clears its own wall and shallow canopy;
      // the destination uses the same carved ground as the visible forecourt.
      const outward = new T.Vector3(-n * side, 0, c * side);
      const source = sign.clone().addScaledVector(outward, 0.015);
      source.y += 0.17;
      const target = sign.clone().addScaledVector(outward, 4.8);
      target.y = carvedGroundHeight(this.world.carver, target.x, target.z) + 0.08;
      this.lightSockets.push({
        position: source,
        target,
        color: SHOP_LIGHT_COLORS[s.style % SHOP_LIGHT_COLORS.length],
        kind: 'storefront',
        group: this.nextLightGroup++,
      });
      // A timber backboard and copper drip edge sit above the doors.
      // Leave the projecting fabric hood to the street furniture kit.
      const backing = at(0, signY, side * (s.hz + 0.042));
      this.box(
        'stone',
        backing.x,
        backing.y,
        backing.z,
        frontage + 0.1,
        0.72,
        0.113,
        0x433d34,
        -s.heading,
      );
      const lip = at(0, signY + 0.34, side * (s.hz + 0.099));
      this.box('metal', lip.x, lip.y, lip.z, frontage + 0.16, 0.048, 0.187, 0x766e5a, -s.heading);
      // Sill-side wall lamps and service boxes are all on the collision-
      // backed facade rather than placed in the usable road/shoulder.
      for (const sideX of [-1, 1]) {
        const lamp = at(sideX * (s.hx - 0.7), s.base + 3.5, side * (s.hz + 0.15));
        this.box('metal', lamp.x, lamp.y, lamp.z, 0.2, 0.38, 0.18, 0x3f4d50, -s.heading);
        this.box(
          'bulb',
          lamp.x,
          lamp.y - 0.1,
          lamp.z + side * 0.025,
          0.14,
          0.14,
          0.19,
          0xffffff,
          -s.heading,
        );
      }
      if ((s.style & 3) === 0) {
        const equipment = at(s.hx - 0.5, s.base + 1.28, side * (s.hz + 0.1));
        this.box(
          'metal',
          equipment.x,
          equipment.y,
          equipment.z,
          0.46,
          0.7,
          0.2,
          0x929b96,
          -s.heading,
        );
      }
      if (s.style % 3 === 0) {
        // Small planted forecourt pockets, entirely within the facade's
        // existing setback. Each base samples the carved terrain instead
        // of assuming all buildings and road shoulders have equal height.
        const planter = at(-s.hx + 1.5, 0, side * (s.hz + 0.43));
        const ground = carvedGroundHeight(this.world.carver, planter.x, planter.z);
        this.box(
          'stone',
          planter.x,
          ground + 0.25,
          planter.z,
          1.28,
          0.54,
          0.58,
          0x82847a,
          -s.heading,
        );
        this.box(
          'stone',
          planter.x,
          ground + 0.532,
          planter.z,
          1.1,
          0.025,
          0.43,
          0x343a27,
          -s.heading,
        );
        for (const lx of [-0.3, 0.24]) {
          const plant = at(-s.hx + 1.5 + lx, ground + 0.51, side * (s.hz + 0.43));
          this.part(
            'stone',
            this.meadowGeometry,
            plant.x,
            plant.y,
            plant.z,
            0.72,
            0.5,
            0.5,
            0x94a279,
            -s.heading + lx * 4,
          );
        }
        this.pocketPlants.push({ x: planter.x, y: ground + 0.49, z: planter.z, yaw: -s.heading });
        this.stats.planters++;
      }
    }
  }

  private sideStreets(
    faces: readonly PortReturn[],
    flowers: T.BufferGeometry,
    arches: T.BufferGeometry[],
  ) {
    const gallery = galleryRail();
    const canvas = shopTints.map((colour, i) => shopCanopy(colour, i % 4 !== 3));
    for (const { building: s, centre, yaw, bays, street, nearEnd, tint } of faces) {
      const c = Math.cos(yaw),
        n = Math.sin(yaw);
      const at = (u: number, v: number, w: number) =>
        new T.Vector3(centre.x + c * u + n * w, centre.y + v, centre.z - n * u + c * w);
      const plaque = at(nearEnd * (s.hz - 1.15), 3.618, 0.044);
      this.part(
        'sign',
        this.primitives.plane,
        plaque.x,
        plaque.y,
        plaque.z,
        1.43,
        0.47,
        1,
        0xffffff,
        yaw,
        32 + street,
      );
      const casing = at(nearEnd * (s.hz - 1.15), 3.618, 0.016);
      this.box('stone', casing.x, casing.y, casing.z, 1.49, 0.519, 0.049, 0xd8cdb3, yaw);
      this.stats.streetPlaques++;
      const span = (s.hz * 2) / bays;
      const lintel = lintelType(s);
      if ((s.style >>> 9) % 4 === 0) {
        // Copper rainwater head and downpipe run outboard of the corner
        // pier. Keep the lowest elbow behind the pavement line.
        const u = -nearEnd * (s.hz - 0.167);
        const top = at(u, s.height - 0.36, 0.163),
          end = at(u, 0.22, 0.163);
        end.y = carvedGroundHeight(this.world.carver, end.x, end.z) + 0.186;
        this.beam('metal', end, top, 0.053, 0x63776c);
        const drain = at(u, 0, 0.258);
        drain.y = end.y - 0.185;
        this.beam('metal', end, drain, 0.061, 0x483f36);
        this.box('metal', top.x, top.y, top.z, 0.24, 0.291, 0.21, 0x75675b, yaw);
        for (let k = 1; k < s.floors; k++) {
          const collar = at(u, k * 3.2 + 0.331, 0.104);
          this.box('metal', collar.x, collar.y, collar.z, 0.162, 0.062, 0.24, 0x6e695d, yaw);
        }
      }
      for (let i = 0; i < bays; i++) {
        const u = (i - (bays - 1) * 0.5) * span;
        if (lintel >= 0) {
          const head = at(u, (1.84 * (s.height - 0.6)) / s.floors + 0.035, 0);
          this.part(
            'stone',
            arches[lintel],
            head.x,
            head.y,
            head.z,
            2.145,
            1,
            1,
            lintel === 1 ? 0xe0cdb2 : 0xcaad86,
            yaw,
          );
        }
        // Keep the room over the street name clear, then stagger the
        // flowering balconies without cutting through the open shutters.
        if (s.floors > 1 && i !== (nearEnd === 1 ? bays - 1 : 0) && (s.style + i) % 3 !== 0) {
          const floor = s.floors >= 3 && (i + s.style) % 2 ? 2 : 1;
          const level = (floor * (s.height - 0.6)) / s.floors + 0.598;
          const deck = at(u, level, 0.013);
          const width = Math.min(2.68, span - 0.53);
          this.part('stone', gallery, deck.x, deck.y, deck.z, width, 1, 0.812, 0xffffff, yaw);
          this.stats.galleries++;
          if ((i + s.style) % 5 === 1) {
            const box = at(u, level + 0.706, 0.877);
            this.box('stone', box.x, box.y, box.z, 1.19, 0.258, 0.245, 0x986247, yaw);
            for (const offset of [-0.31, 0.26]) {
              const flower = at(u + offset, level + 0.802, 0.865);
              this.part(
                'stone',
                flowers,
                flower.x,
                flower.y,
                flower.z,
                0.88,
                0.98,
                0.61,
                0xffffff,
                yaw,
              );
            }
          }
        }
        if ((s.style >>> 12) % 7 === 0 || ((s.style >>> 7) % 3 === 0 && i % 2)) continue;
        const bay = at(u, 3.055, 0.012);
        this.part('cloth', canvas[tint], bay.x, bay.y, bay.z, span - 0.204, 1, 1.13, 0xffffff, yaw);
        const bar = at(u, 2.797, 1.112);
        this.box('metal', bar.x, bar.y, bar.z, span - 0.173, 0.036, 0.037, 0x4e524e, yaw);
        this.stats.canopies++;
      }
    }
    gallery.dispose();
    for (const g of canvas) g.dispose();
  }

  private courtGardens(flowers: T.BufferGeometry) {
    for (const { x, y, z, yaw, seed } of this.gardens) {
      const c = Math.cos(yaw),
        n = Math.sin(yaw);
      const part = (
        u: number,
        v: number,
        w: number,
        width: number,
        height: number,
        depth: number,
        tint: number,
      ) =>
        this.box(
          'stone',
          x + c * u + n * w,
          y + v,
          z - n * u + c * w,
          width,
          height,
          depth,
          tint,
          yaw,
        );
      const pale = seed > 0.5 ? 0xbab099 : 0xaba494;
      // Low limestone planter with a timber bench facing the café.
      part(0, 0.108, 0, 3.13, 0.46, 1.39, pale);
      part(0, 0.346, 0, 3.25, 0.122, 1.49, 0xd6c8ae);
      part(0, 0.403, 0, 2.98, 0.031, 1.21, 0x4d392b);
      for (const side of [-1, 1]) {
        part(side * 0.818, 0.165, -0.957, 0.064, 0.516, 0.424, 0x344039);
        part(side * 0.818, 0.622, -0.752, 0.056, 0.615, 0.057, 0x3d4741);
        part(0, 0.463, -0.967 + side * 0.107, 2.01, 0.065, 0.197, 0x9d7451);
        part(0, 0.78 + side * 0.087, -0.796, 2.01, 0.11, 0.052, 0xb4895d);
        for (let i = 0; i < 2; i++) {
          const u = side * (0.573 + 0.617 * i);
          const v = (seed - 0.5) * 0.44 * side;
          this.part(
            'stone',
            flowers,
            x + c * u + n * v,
            y + 0.412,
            z - n * u + c * v,
            1.14,
            1.16,
            1.26,
            0xffffff,
            yaw + side * i,
          );
        }
      }
      this.stats.courtyardGardens++;
    }
  }

  private terraces(tables: readonly Terrace[], people: ReturnType<typeof portLifePlan>) {
    const cup = coffeeService();
    const canvas = terraceParasol();
    const iron = 0x454e4c;
    for (const table of tables) {
      const { x, y, z, yaw, shade } = table;
      this.stats.terraceTables++;
      // The decorative furniture shares the shop batches and their range
      // limits. Caps and chairs retain their silhouette in the sun pass.
      const pole = (h: number, r: number, height: number, tint: number) =>
        this.part('stone', this.primitives.cylinder, x, y + h, z, r, height, r, tint, yaw);
      pole(0.05, 0.31, 0.15, iron);
      pole(1.52, 0.036, 2.99, 0x69533f);
      pole(0.764, 0.49, 0.078, 0xb29468);
      pole(2.98, 0.081, 0.12, 0x66584a);
      this.part('cloth', canvas, x, y, z, 1, 1, 1, shade, yaw);
      // A shallow rain cap forms the ventilating gap at the crown.
      pole(2.897, 0.31, 0.102, 0xe5d6ac);
      for (const side of [-1, 1]) {
        const chair = terraceChair(table, side);
        const angle = chair.yaw - Math.PI;
        const c = Math.cos(angle),
          s = Math.sin(angle);
        if (people.some((p) => p.kind === 'guest' && p.x === chair.x && p.z === chair.z)) {
          this.part(
            'stone',
            cup,
            x + c * 0.292 + s * 0.134,
            y + 0.804,
            z - s * 0.292 + c * 0.134,
            1,
            1,
            1,
            0xffffff,
            angle,
          );
        }
        const slat = (
          u: number,
          v: number,
          w: number,
          width: number,
          height: number,
          depth: number,
          tint: number,
        ) =>
          this.box(
            'stone',
            chair.x + c * u + s * w,
            y + v,
            chair.z - s * u + c * w,
            width,
            height,
            depth,
            tint,
            angle,
          );
        for (const hand of [-1, 1]) {
          slat(hand * 0.19, 0.201, -0.19, 0.042, 0.54, 0.044, iron);
          slat(hand * 0.19, 0.41, 0.19, 0.042, 0.95, 0.044, iron);
          slat(0, 0.467, hand * 0.106, 0.49, 0.047, 0.202, 0x936644);
          slat(0, 0.77 + hand * 0.061, 0.19, 0.49, 0.107, 0.049, 0xac8058);
        }
      }
    }
    cup.dispose();
    canvas.dispose();
  }

  private harbourStrings() {
    // Hanging decoration over Harbour Front uses wall-height anchors. Its
    // lowest point is >7 m above the road, with no post in a driving lane.
    const net = this.world.network,
      p = trackPoint();
    const candidates = net.edges.filter((e) => e.roadClass === 'town' && e.road.id === 'harbour');
    for (const edge of candidates) {
      for (let s = 95; s < edge.length - 30; s += 170) {
        net.at(edge.offset + s, p);
        const half = edge.spec.halfWidth + edge.spec.shoulder + 1.15;
        const lightGroup = this.nextLightGroup++;
        let previous: T.Vector3 | null = null;
        for (let k = 0; k <= 20; k++) {
          const t = k / 20,
            l = (t * 2 - 1) * half;
          const y = p.y + 9.2 - 1.15 * Math.sin(t * Math.PI);
          const position = new T.Vector3(p.x + p.nx * l, y, p.z + p.nz * l);
          if (previous) this.beam('metal', previous, position, 0.016, 0x4c5656);
          previous = position;
          if (k % 2 === 1) {
            this.part(
              'bulb',
              this.primitives.sphere,
              position.x,
              position.y - 0.14,
              position.z,
              0.09,
              0.12,
              0.09,
              0xffffff,
            );
            if (k === 5 || k === 9 || k === 15) {
              // These sockets coincide with existing suspended bulbs; only
              // one bulb on each string can occupy a reusable lighting slot.
              const source = position.clone();
              source.y -= 0.14;
              this.lightSockets.push({
                position: source,
                target: new T.Vector3(
                  source.x,
                  carvedGroundHeight(this.world.carver, source.x, source.z) + 0.08,
                  source.z,
                ),
                color: 0xffd29b,
                kind: 'festoon',
                group: lightGroup,
              });
            }
          } else if (k > 0 && k < 20) {
            const spacing = (2 * half) / 20;
            const riseAt = (station: number) =>
              ((p.y + 9.2 - 1.15 * Math.sin((station * Math.PI) / 20) - y) * 0.32) / spacing;
            const triangle = harbourPennant(riseAt(k - 1), riseAt(k + 1));
            const colors = [0xd7c497, 0x3d7374, 0xad5c44, 0xd0d5c3];
            this.part(
              'cloth',
              triangle,
              position.x,
              position.y,
              position.z,
              1,
              1,
              1,
              colors[(k / 2) % colors.length],
              Math.atan2(-p.nz, p.nx),
            );
            triangle.dispose();
          }
        }
      }
    }
  }

  private coastalBoats() {
    // Beyond the existing coastal surface, never on a road or river mouth.
    // Search the real field for water so an authored coordinate cannot put
    // the hull floating above land after a region-data change.
    for (let boat = 0; boat < 3; boat++) {
      const x = 670 + boat * 69;
      let z = -2720;
      while (z > -3300 && this.world.field.height(x, z) > this.world.region.seaLevel - 1.25) z -= 8;
      if (this.world.field.height(x, z) > this.world.region.seaLevel - 1.25) continue;
      const y = this.world.region.seaLevel - 0.03;
      const yaw = -0.28 + boat * 0.31,
        c = Math.cos(yaw),
        n = Math.sin(yaw);
      const at = (lx: number, ly: number, lz: number) =>
        new T.Vector3(x + lx * c + lz * n, y + ly, z - lx * n + lz * c);
      const hull = workboatHull();
      this.part('stone', hull, x, y, z, 1, 1, 1, 0xffffff, yaw);
      hull.dispose();
      const box = (
        kind: BatchKind,
        lx: number,
        ly: number,
        lz: number,
        sx: number,
        sy: number,
        sz: number,
        color: number,
      ) => {
        const p = at(lx, ly, lz);
        this.box(kind, p.x, p.y, p.z, sx, sy, sz, color, yaw);
      };
      box('stone', 0, 1.09, -1.35, 2.6, 0.15, 4.5, 0x72634c);
      box('stone', 0, 1.85, 0.28, 1.9, 1.55, 2.35, 0xc9c7b9);
      box('metal', 0, 2.67, 0.28, 2.17, 0.13, 2.66, 0x4b6265);
      box('glass', 0, 2.12, 1.465, 1.48, 0.59, 0.025, 0x1e3940);
      for (const side of [-1, 1]) {
        box('glass', side * 0.96, 2.13, 0.48, 0.025, 0.58, 1.25, 0x25434a);
        for (let k = 0; k < 5; k++) {
          const lz = -3.9 + k * 1.55,
            width = k < 3 ? 1.55 : 1.1;
          this.beam(
            'metal',
            at(side * width, 1.17, lz),
            at(side * width, 1.88, lz),
            0.026,
            0x929c99,
          );
          if (k < 4)
            this.beam(
              'metal',
              at(side * width, 1.88, lz),
              at(side * (k < 2 ? 1.55 : 1.1), 1.88, lz + 1.55),
              0.022,
              0xa2aca7,
            );
        }
        for (const lz of [-3.15, -1.8, 1.8]) {
          const fender = at(side * 1.6, 0.82, lz);
          this.part(
            'stone',
            this.primitives.sphere,
            fender.x,
            fender.y,
            fender.z,
            0.2,
            0.43,
            0.2,
            0x3c4847,
          );
          this.beam('metal', at(side * 1.5, 1.85, lz), at(side * 1.6, 1.06, lz), 0.014, 0xb0a488);
        }
      }
      this.beam('metal', at(0, 2.7, 0.12), at(0, 6.5, 0.12), 0.055, 0xabb6ad);
      this.beam('metal', at(-1.8, 4.8, 0.12), at(1.8, 4.8, 0.12), 0.033, 0xaab3aa);
      for (const lz of [-4.2, 4.15])
        this.beam('metal', at(0, 6.15, 0.12), at(0, 1.9, lz), 0.014, 0x756e58);
      for (const side of [-1, 1])
        this.beam('metal', at(0, 5.25, 0.12), at(side * 1.4, 1.9, -1), 0.016, 0x756e58);
      box('metal', 0, 5.1, 0.12, 1.25, 0.13, 0.24, 0xd7ddd5);
      const lamp = at(0, 6.55, 0.12);
      this.part(
        'bulb',
        this.primitives.sphere,
        lamp.x,
        lamp.y,
        lamp.z,
        0.065,
        0.09,
        0.065,
        0xffffff,
      );
      const ring = at(0, 1.83, -0.92);
      this.part(
        'stone',
        this.primitives.ring,
        ring.x,
        ring.y,
        ring.z,
        0.37,
        0.37,
        0.37,
        0xcc673e,
        yaw,
      );
      // Crate stack and a small rope net on the aft working deck.
      for (let k = 0; k < 4; k++)
        box(
          'stone',
          -0.7 + (k % 2) * 0.76,
          1.42 + Math.floor(k / 2) * 0.44,
          -2.8,
          0.68,
          0.42,
          0.85,
          boat % 2 ? 0x5e847b : 0x9c874b,
        );
      for (let k = 0; k < 8; k++)
        this.beam(
          'metal',
          at(-1.2, 1.27, -3.9 + k * 0.16),
          at(1.2, 1.27, -3.9 + k * 0.16),
          0.011,
          0x776e50,
        );
      this.stats.boats++;
    }
  }

  private buildMeadow() {
    const groups = new Map<string, GrassClump[]>(),
      started = performance.now(),
      plan = festivalMeadowPlan(this.world, this.structures);
    this.stats.meadowPlanMs = performance.now() - started;
    for (const clump of plan) this.clumps.push(clump);
    for (const clump of this.clumps) {
      const key = `${Math.floor(clump.x / FESTIVAL_MEADOW.chunk)},${Math.floor(clump.z / FESTIVAL_MEADOW.chunk)}`;
      const group = groups.get(key);
      if (group) group.push(clump);
      else groups.set(key, [clump]);
    }
    installMeadowMotion(this.meadowMaterial, this.meadowRange, false);
    const transform = new T.Object3D(),
      color = new T.Color();
    for (const [key, clumps] of groups) {
      // Stable spatially interleaved ordering makes lower quality tiers a
      // thinner version of the whole verge, never a missing half of a chunk.
      clumps.sort(
        (a, b) =>
          hash01(Math.round(a.x * 20), Math.round(a.z * 20), 4391) -
          hash01(Math.round(b.x * 20), Math.round(b.z * 20), 4391),
      );
      const mesh = new T.InstancedMesh(this.meadowGeometry, this.meadowMaterial, clumps.length);
      mesh.userData.fullCount = clumps.length;
      mesh.name = `Solvane meadow ${key}`;
      clumps.forEach((clump, i) => {
        transform.position.set(clump.x, clump.y, clump.z);
        transform.rotation.set(0, clump.yaw, 0);
        transform.scale.set(clump.width, clump.height, clump.width);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.setColorAt(
          i,
          color.setRGB(
            0.86 + clump.tint * 0.25,
            0.87 + clump.tint * 0.16,
            0.73 + clump.tint * 0.24,
          ),
        );
      });
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      const sphere = mesh.boundingSphere!;
      sphere.radius += 0.25; // Wind-tip displacement, in world metres.
      this.meadowChunks.push({ mesh, center: sphere.center.clone(), radius: sphere.radius });
      this.meadow.add(mesh);
    }
    this.stats.meadowClumps = this.clumps.length;
  }

  /** Reuse the repository's licensed photographic meadow atlas when the
   * high/ultra vegetation library is available; procedural blades remain a
   * complete, independently working fallback. The library owns textures. */
  usePhotoVegetation(library: VegetationLibrary) {
    this.waysides?.setLibrary(library);
    const shrub = library.get(SPECIES.shrub);
    if (shrub && !this.photoPocket) {
      this.photoPocket = new PhotoForest(library);
      const plants: PhotoPlant[] = this.pocketPlants.map((plant, i) => ({
        ...plant,
        species: SPECIES.shrub,
        scale: 0.42 / Math.max(0.1, shrub.info.radius),
        tint: [0.93 + (i % 5) * 0.015, 0.97, 0.85] as const,
      }));
      this.photoPocket.add(plants, {
        label: 'Port Ilse flowering planters',
        shadows: false,
        chunk: CHUNK,
      });
      const rowan = library.get(SPECIES.rowan) ?? library.get(SPECIES.linden);
      if (rowan) {
        const courtyard: PhotoPlant[] = this.gardens.map((g) => ({
          species: rowan.id,
          x: g.x,
          y: g.y + 0.32,
          z: g.z,
          scale: g.treeHeight / rowan.info.height,
          spread: 0.87 + 0.32 * g.seed,
          lean: (g.seed - 0.5) * 0.12,
          yaw: g.yaw + g.seed * 5.26,
          tint: [1.52, 1.78, 1.33],
        }));
        this.photoPocket.add(courtyard, {
          label: 'Port Ilse courtyard rowans',
          shadows: true,
          chunk: 128,
        });
      }
      this.root.add(this.photoPocket.root);
    }
    const species = library.get(SPECIES.grass);
    if (!species?.grass || this.photoGrass) return false;
    const tiles = species.grass.tiles;
    const plan = this.clumps.map((clump) => ({
      ...clump,
      tile: Math.floor(clump.tint * tiles) % tiles,
    }));
    this.photoGrass = new TrackGrass(species, plan);
    this.root.add(this.photoGrass.root);
    this.meadow.visible = false;
    return true;
  }

  private makeLanterns() {
    const positions: number[] = [];
    for (let i = 0; i < 32; i++) {
      const r = hash01(i, 5, 7342),
        angle = i * 2.399963;
      positions.push(
        660 + Math.cos(angle) * (10 + r * 23),
        12 + r * 34,
        -2740 + Math.sin(angle) * 22,
      );
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += 8;
    const material = new T.PointsMaterial({
      color: 0xffc276,
      size: 1.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.solvaneLanternTime = this.lanternTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float solvaneLanternTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
transformed.y += sin(solvaneLanternTime * 0.17 + position.x) * 2.1;
transformed.x += sin(solvaneLanternTime * 0.11 + position.z) * 2.7;`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float lanternRadius = length((gl_PointCoord - 0.5) * vec2(1.0, 0.83));
diffuseColor.a *= (1.0 - smoothstep(0.17, 0.5, lanternRadius));
if (diffuseColor.a < 0.01) discard;`,
      );
    };
    material.customProgramCacheKey = () => 'solvane-lantern-evening-v1';
    this.lanterns = new T.Points(geometry, material);
    this.lanterns.name = 'Port Ilse evening lanterns';
    this.lanterns.visible = false;
    this.root.add(this.lanterns);
    this.stats.lanterns = positions.length / 3;
  }

  update(
    time: number,
    night: number,
    camera: T.Camera,
    preset: QualityPreset,
    density = 1,
    car: T.Vector3 | null = null,
    reducedMotion = false,
  ) {
    this.lanternTime.value = time;
    this.materials.sign.emissiveIntensity = 0.015 + night * 0.78;
    this.materials.bulb.emissiveIntensity = 0.04 + night * 4.5;
    if (this.lanterns) {
      this.lanterns.visible = night > 0.08;
      (this.lanterns.material as T.PointsMaterial).opacity = night * 0.9;
    }
    camera.getWorldPosition(this.eye);
    this.groundCover?.update(this.eye, preset, density);
    this.waysides?.update(this.eye, preset, density);
    const wind = studioUniforms.studioWind.value;
    this.sloops?.update(
      this.eye,
      reducedMotion ? 0 : time,
      preset,
      reducedMotion ? 0 : wind.x,
      reducedMotion ? 0 : wind.y,
    );
    this.gulls?.update(this.eye, reducedMotion ? 0 : time, preset);
    this.guides?.update(this.eye, preset, night);
    this.residents?.update(camera, preset, reducedMotion ? 0 : time, car);
    // Small storefront hardware has no silhouette value kilometres away.
    // Cull by chunk bounds as well as the camera frustum; the collision-
    // backed building shells and their skyline remain in Buildings.
    const detailDistance =
      preset === 'low' ? 160 : preset === 'medium' ? 250 : preset === 'high' ? 360 : 500;
    for (const mesh of this.staticMeshes) {
      const sphere = mesh.geometry.boundingSphere!;
      const reach =
        mesh.userData.horizonDetailKind === 'contact'
          ? 102
          : mesh.userData.horizonDetailKind === 'sign'
            ? detailDistance * 1.18
            : detailDistance;
      mesh.visible =
        !(this.authoredBoats && mesh.userData.legacyBoat) &&
        this.eye.distanceTo(sphere.center) - sphere.radius < reach;
    }
    const distance = FESTIVAL_MEADOW.range[preset];
    this.meadowRange.value = distance;
    for (const chunk of this.meadowChunks) {
      chunk.mesh.count = Math.ceil(
        (chunk.mesh.userData.fullCount as number) * FESTIVAL_MEADOW.density[preset],
      );
      chunk.mesh.visible = this.eye.distanceTo(chunk.center) - chunk.radius < distance;
    }
    if (this.photoGrass) {
      const photoDistance = VEGETATION.grass[preset];
      this.photoGrass.update(camera, photoDistance);
      this.photoGrass.root.visible = photoDistance > 0;
      // A high-to-low quality change keeps the bounded geometry fallback;
      // loading a photographic library must not permanently erase the verge.
      this.meadow.visible = photoDistance <= 0;
    } else this.meadow.visible = true;
    this.photoPocket?.update(camera, preset);
  }

  dispose() {
    this.groundCover?.dispose();
    this.guides.dispose();
    this.gulls?.dispose();
    this.sloops?.dispose();
    this.waysides?.dispose();
    this.watershed?.geometry.dispose();
    this.watershed?.material.dispose();
    this.residents.dispose();
    this.court.dispose();
    this.photoGrass?.dispose();
    this.photoGrass = null;
    this.photoPocket?.dispose();
    this.photoPocket = null;
    for (const mesh of this.staticMeshes) mesh.geometry.dispose();
    for (const chunk of this.meadowChunks) chunk.mesh.dispose();
    this.meadowChunks.length = 0;
    this.meadowGeometry.dispose();
    this.meadowMaterial.dispose();
    if (this.lanterns) {
      this.lanterns.geometry.dispose();
      (this.lanterns.material as T.Material).dispose();
    }
    this.clothDepth.dispose();
    this.clothDistance.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
    this.atlas.dispose();
    this.root.clear();
    this.root.removeFromParent();
  }
}
