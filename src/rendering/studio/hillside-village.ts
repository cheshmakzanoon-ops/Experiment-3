import * as T from 'three';
import { trackPoint, type Track } from '../../simulation/track.ts';
import { terrainFor } from '../terrain.ts';
import { TERRAIN_SIZE, terrainSurface } from '../terrain-surface.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './shader-hooks.ts';

interface VillageStyle {
  render: readonly [number, number];
  tiles: readonly [number, number];
  pitch: number;
  hip: number;
  tower: 'belfry' | 'spire' | 'water' | 'hall';
  tree: number;
}

const styles: Readonly<Record<string, VillageStyle>> = {
  aurel: {
    render: [0xe3cfa7, 0xb99a79],
    tiles: [0xad6f4c, 0x694839],
    pitch: 0.54,
    hip: 0.28,
    tower: 'spire',
    tree: 0x344529,
  },
  vellamar: {
    render: [0xf3dfbd, 0xc2b391],
    tiles: [0xb65c39, 0x78452f],
    pitch: 0.35,
    hip: 0.5,
    tower: 'hall',
    tree: 0x416042,
  },
  'poggio-alto': {
    render: [0xd3a768, 0xe6c9a1],
    tiles: [0xad6142, 0x8b4933],
    pitch: 0.49,
    hip: 0.39,
    tower: 'belfry',
    tree: 0x29402a,
  },
  'cape-wrenna': {
    render: [0xa79c80, 0xd0c8b7],
    tiles: [0x4e5760, 0x393e44],
    pitch: 0.85,
    hip: 0,
    tower: 'spire',
    tree: 0x3b492e,
  },
  haarveld: {
    render: [0x9b6550, 0xccac88],
    tiles: [0x424547, 0x925339],
    pitch: 0.82,
    hip: 0.13,
    tower: 'water',
    tree: 0x405037,
  },
  montejaral: {
    render: [0xe1d3b8, 0xb99a6d],
    tiles: [0xbb7951, 0x754837],
    pitch: 0.31,
    hip: 0.34,
    tower: 'hall',
    tree: 0x59582e,
  },
};

interface Site {
  x: number;
  z: number;
  y: number;
  yaw: number;
}
const sites = new WeakMap<Track, Site | null>();

/** Look for a shallow shoulder of the ridge visible from the pit straight,
 * on dry land and at least 665 m from any ribbon. A deterministic survey
 * runs once per track, never per frame. The entire settlement is beyond
 * the 280 m mirror range, including the approach lanes and water tower. */
export function hillsideSite(track: Track): Site | null {
  if (!styles[track.circuit.id]) return null;
  if (sites.has(track)) return sites.get(track)!;
  const model = terrainFor(track),
    ground = terrainSurface(model);
  const p = track.at(150, trackPoint()),
    q = trackPoint();
  const floor = (model.seaLevel ?? -100) + 4;
  const height = (x: number, z: number) => ground.height(x, z);
  let best: Site | null = null,
    max = -Infinity;
  // The Cape has three narrow inland sightlines between the headlands.
  const cape = track.circuit.id === 'cape-wrenna';
  const bearings = cape
    ? [-68, -64, -156].map((d) => (d * Math.PI) / 180)
    : [
        0,
        -0.088,
        0.107,
        -0.195,
        0.22,
        -0.32,
        0.364,
        -0.51,
        0.49,
        -0.72,
        0.745,
        -1.01,
        1.08,
        -1.46,
        1.49,
        2.17,
        -2.04,
        Math.PI,
      ];
  for (const offset of bearings) {
    const forward = Math.cos(offset),
      across = Math.sin(offset);
    const dx = p.tx * forward + p.nx * across,
      dz = p.tz * forward + p.nz * across;
    for (let d = cape ? 800 : 830; d < 2440; d += cape ? 95 : 108) {
      const x = p.x + dx * d,
        z = p.z + dz * d;
      if (Math.max(Math.abs(x), Math.abs(z)) > TERRAIN_SIZE / 2 - 229) continue;
      const y = height(x, z);
      if (y < floor) continue;
      const gx = (height(x + 23, z) - height(x - 23, z)) / 46;
      const gz = (height(x, z + 23) - height(x, z - 23)) / 46;
      const slope = Math.hypot(gx, gz);
      if (slope > 0.31) continue;
      const elevation = (y - p.y + 7) / d;
      // Prefer the first visible ridge. A higher, distant site loses
      // priority once its silhouette clears the crowns on the valley floor.
      const score =
        Math.min(elevation, 0.095) - 0.054 * Math.abs(offset) - 0.054 * slope - d * 0.000008;
      if (score <= max) continue;
      track.nearest(x, z, q);
      if (Math.hypot(x - q.x, z - q.z) < 665) continue;
      let clear = true;
      for (let k = 1; k <= 15; k++) {
        const t = k / 16;
        const visible = p.y + 3 + (y + 6 - p.y) * t;
        if (height(p.x + t * dx * d, p.z + t * dz * d) > visible) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const yaw = slope > 0.018 ? Math.atan2(-gx, -gz) : Math.atan2(-dx, -dz);
      // Keep road and cellars above tidal ground, not just the centre.
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      for (const u of [-174, -100, 0, 100, 174])
        for (const v of [-65, 65])
          if (height(x + c * u + s * v, z - s * u + c * v) < floor) clear = false;
      if (clear) {
        max = score;
        best = { x, y, z, yaw };
      }
    }
  }
  sites.set(track, best);
  return best;
}

type Point = readonly [number, number, number];

/** Village scale is measured in metres. Wall UVs encode distance along a
 * facade and floor height. Keep the eaves' shadow and window rhythm at
 * medium distance, fade the individual shutters under minification. */
function masonry() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  material.name = 'Valley cottages · lime wash, fired brick and slate';
  chainShaderHook(material, 'hillside-masonry-v1', (shader) => {
    const varying = 'varying vec2 vBay; varying vec3 vRidgeLocal;';
    injectDeclarations(shader, 'common', varying, 'vertex');
    injectDeclarations(shader, 'common', varying, 'fragment');
    injectAfter(shader, 'begin_vertex', 'vBay=uv; vRidgeLocal=position;', 'vertex');
    injectAfter(
      shader,
      'color_fragment',
      /* glsl */ `{
      vec2 window=vBay/vec2(3.72,3.05);
      vec2 pixel=max(fwidth(window),vec2(.001));
      float visible=1.-smoothstep(.39,1.24,max(pixel.x,pixel.y));
      vec2 local=abs(fract(window)-.5);
      vec2 opening=1.-smoothstep(vec2(.187,.267)-pixel*.5,vec2(.187,.267)+pixel*.5,local);
      float stone=step(.0,vBay.y);
      float glazing=mix(.146,opening.x*opening.y,visible);
      diffuseColor.rgb*=1.-stone*(.82*glazing+.19*(1.-smoothstep(.0,1.2,vBay.y)));
      float size=length(fwidth(vRidgeLocal));
      float leaf=1.-step(-1.5,vBay.y);
      float clump=sin(dot(vRidgeLocal,vec3(2.17,.91,1.48)))+sin(dot(vRidgeLocal,vec3(-3.48,3.51,1.11)));
      diffuseColor.rgb*=1.+.19*leaf*clump*(1.-smoothstep(.27,.86,size));
    }`,
      'fragment',
    );
  });
  return material;
}

/** One batch with grounded wall footings, gables/hips, dormer wings,
 * chimneys, road embankments and a local civic silhouette. No texture
 * allocation or extra shadow pass. All heights sample the presented grid. */
export function buildHillsideVillage(track: Track) {
  const site = hillsideSite(track);
  if (!site) return null;
  const style = styles[track.circuit.id];
  const ground = terrainSurface(terrainFor(track));
  const c = Math.cos(site.yaw),
    s = Math.sin(site.yaw);
  const height = (x: number, z: number) =>
    ground.height(site.x + c * x + s * z, site.z - s * x + c * z) - site.y;
  let state = 0x73145b ^ Math.round(track.length);
  const random = () => {
    state = Math.imul(state, 1664525) + 1013904223;
    return (state >>> 0) / 4294967296;
  };
  const pick = (pair: readonly [number, number]) =>
    new T.Color(pair[0]).lerp(new T.Color(pair[1]), random());
  const positions: number[] = [],
    colours: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const face = (points: readonly Point[], color: T.Color, wall = false) => {
    const first = positions.length / 3;
    const width = wall ? Math.hypot(points[1][0] - points[0][0], points[1][2] - points[0][2]) : 0;
    const bays = Math.max(1, Math.round(width / 3.72));
    const floors = wall ? Math.ceil((points[2][1] - points[0][1]) / 3.05) : 0;
    for (const [index, [x, y, z]] of points.entries()) {
      positions.push(x, y, z);
      const base = wall && y === points[0][1] ? 0.72 : 1;
      colours.push(color.r * base, color.g * base, color.b * base);
      if (wall)
        uv.push(index === 0 || index === 3 ? 0 : bays * 3.72, floors * 3.05 + y - points[2][1]);
      else uv.push(0, -1);
    }
    indices.push(first, first + 1, first + 2);
    if (points.length === 4) indices.push(first, first + 2, first + 3);
  };
  const ring = (x: number, y: number, z: number, rx: number, rz: number): Point[] => [
    [x - rx, y, z + rz],
    [x + rx, y, z + rz],
    [x + rx, y, z - rz],
    [x - rx, y, z - rz],
  ];
  const walls = (a: Point[], b: Point[], color: T.Color, lit = false) => {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face([a[i], a[j], b[j], b[i]], color, lit);
    }
  };
  const block = (
    x: number,
    z: number,
    rx: number,
    rz: number,
    base: number,
    h: number,
    color: T.Color,
  ) => {
    const top = ring(x, base + h, z, rx, rz);
    walls(ring(x, base, z, rx, rz), top, color);
    face(top, color);
  };
  const roof = (
    rim: Point[],
    x: number,
    z: number,
    rx: number,
    eave: number,
    rise: number,
    hip: number,
    color: T.Color,
  ) => {
    const reach = rx * (1 - hip);
    const r: Point = [x + reach, eave + rise, z],
      l: Point = [x - reach, eave + rise, z];
    face([rim[0], rim[1], r, l], color);
    face([rim[2], rim[3], l, r], color);
    face([rim[1], rim[2], r], color);
    face([rim[3], rim[0], l], color);
  };
  const cottage = (
    x: number,
    z: number,
    w: number,
    d: number,
    floors: number,
    extension = false,
  ) => {
    const rx = w * 0.5,
      rz = d * 0.5;
    const h = ring(x, 0, z, rx, rz).map(([u, , v]) => height(u, v));
    const low = Math.min(...h),
      high = Math.max(...h);
    if (high - low > 4.8 || high - height(x, z) > 3) return;
    const base = low - 0.63,
      eave = high + 0.43 + floors * 3.05;
    const wall = pick(style.render),
      tile = pick(style.tiles);
    const rim = ring(x, eave, z, rx, rz);
    walls(ring(x, base, z, rx, rz), rim, wall, true);
    const pitch = d * 0.5 * style.pitch * (0.92 + 0.2 * random());
    const overhang = ring(x, eave + 0.32, z, rx + 0.4, rz + 0.4);
    walls(rim, overhang, tile.clone().multiplyScalar(0.37));
    roof(overhang, x, z, rx + 0.4, eave + 0.32, pitch, style.hip, tile);
    if (!extension && random() < 0.56) {
      const chimney = x + rx * 0.51;
      block(
        chimney,
        z,
        0.46,
        0.51,
        eave + pitch * 0.55,
        pitch * 0.45 + 1.47,
        tile.clone().multiplyScalar(0.61),
      );
    }
  };
  const path = (u: number) => 5.7 * Math.sin(u * 0.025 + 0.39) + 1.8 * Math.sin(u * 0.053);
  // A winding lane with graded shoulders. Embed the outer edge into the
  // hillside to avoid slivers of daylight in front of a steep shoulder.
  const road = new T.Color(0x998d79),
    earth = new T.Color(0x71674e);
  let prior: Point[] | null = null;
  for (let i = -44; i <= 44; i++) {
    const x = i * 4,
      turn = Math.max(0, (Math.abs(x) - 149) / 27);
    const centre = path(x) + Math.sign(x) * 16 * turn * turn;
    const row: Point[] = [-3.83, -2.66, 2.66, 3.83].map((d) => {
      const z = centre + d * (1 - 0.82 * turn);
      return [x, height(x, z) + (Math.abs(d) < 3 ? 0.23 : -1.73) - 0.68 * turn ** 4, z];
    });
    if (prior)
      for (let k = 0; k < 3; k++)
        face([prior[k + 1], row[k + 1], row[k], prior[k]], k === 1 ? road : earth);
    prior = row;
  }
  for (const row of [-2, -1, 1, 2]) {
    for (let i = -8; i <= 8; i++) {
      const x = i * 17.2 + random() * 3.8 + (row % 2) * 5;
      if ((Math.abs(i) <= 1 && row === -1) || random() < (Math.abs(row) === 2 ? 0.34 : 0.13))
        continue;
      const z =
        path(x) + Math.sign(row) * (11.3 + 17.4 * (Math.abs(row) - 1)) + (random() - 0.5) * 5.1;
      const width = 7.9 + random() * 6.1;
      const use = random();
      const floors = use < 0.31 ? 1 : use > 0.82 ? 3 : 2;
      cottage(x, z, width, 7.4 + random() * 3.2, floors);
      if (random() < 0.34)
        cottage(x + width * 0.25, z + Math.sign(row) * 4.35, width * 0.48, 5, 1, true);
    }
  }
  // Interlocking lobes carry broadleaf silhouettes. Four irregular
  // rings taper a cypress to a point. Shared vertices soften the foliage,
  // while each roof, window and trunk keeps its own hard surface normal.
  const leaf = new T.Color(style.tree),
    bark = new T.Color(0x594333);
  const vertex = (x: number, y: number, z: number, shade: T.Color, light: number) => {
    const n = positions.length / 3;
    positions.push(x, y, z);
    colours.push(shade.r * light, shade.g * light, shade.b * light);
    uv.push(0, -2);
    return n;
  };
  const lobe = (
    x: number,
    y: number,
    z: number,
    h: number,
    r: number,
    shade: T.Color,
    spire: boolean,
  ) => {
    const start = positions.length / 3;
    const twist = random() * Math.PI;
    const tiers = spire
      ? [
          [0, 0.42],
          [0.34, 1],
          [0.68, 0.75],
          [0.87, 0.43],
        ]
      : [
          [0.23, 0.61],
          [0.62, 1],
        ];
    const sides = spire ? 5 : 4;
    const strip = (row: number) => start + row * sides;
    for (const [row, [level, reach]] of tiers.entries()) {
      for (let j = 0; j < sides; j++) {
        const a = (j * 2 * Math.PI) / sides + twist + row * 0.39;
        const radius = r * reach * (0.87 + 0.32 * random());
        const rise = level + (random() - 0.5) * (spire ? 0.076 : 0.24);
        vertex(
          x + Math.sin(a) * radius,
          y + h * rise,
          z + Math.cos(a) * radius,
          shade,
          0.43 + rise * 0.83 + 0.21 * random(),
        );
      }
      if (row)
        for (let j = 0; j < sides; j++) {
          const k = strip(row - 1),
            next = (j + 1) % sides;
          indices.push(k + j, k + next, k + next + sides, k + j, k + next + sides, k + j + sides);
        }
    }
    const tip = vertex(
      x + r * (random() - 0.5) * 0.91,
      y + h,
      z + r * (random() - 0.5) * 0.88,
      shade,
      1.46,
    );
    const base = vertex(x, y, z, shade, 0.39);
    for (let j = 0; j < sides; j++) {
      const k = strip(tiers.length - 1),
        next = (j + 1) % sides;
      indices.push(k + j, k + next, tip, start + next, start + j, base);
    }
  };
  for (let i = 0; i < 49; i++) {
    const x = (random() - 0.5) * 330;
    const z = (random() > 0.5 ? 1 : -1) * (42 + 19 * random());
    const y = height(x, z) - 0.94;
    const upright = style.pitch < 0.6 && random() < 0.61;
    const r = upright ? 1.06 + random() * 0.81 : 2.1 + random() * 2.36;
    const h = upright ? 9 + random() * 7 : 6 + random() * 6.7;
    const shade = leaf.clone().multiplyScalar(0.7 + 0.67 * random());
    for (let j = 0; j < 3; j++) {
      const a = (j * 2 * Math.PI) / 3,
        b = ((j + 1) * 2 * Math.PI) / 3;
      face(
        [
          [x + 0.27 * Math.sin(a), y, z + 0.27 * Math.cos(a)],
          [x + 0.27 * Math.sin(b), y, z + 0.27 * Math.cos(b)],
          [x, y + h * 0.81, z],
        ],
        bark,
      );
    }
    if (upright) lobe(x, y + h * 0.12, z, h * 0.88, r, shade, true);
    else {
      lobe(x, y + h * 0.28, z, h * 0.72, r * 0.83, shade, false);
      const turn = random() * Math.PI;
      for (const sign of [-1, 1]) {
        const a = turn + sign * 1.23;
        lobe(
          x + r * 0.75 * Math.sin(a),
          y + h * (0.17 + random() * 0.11),
          z + r * 0.81 * Math.cos(a),
          h * (0.46 + 0.18 * random()),
          r * 0.61,
          shade,
          false,
        );
      }
    }
  }
  const x = 1,
    z = path(1) - 12,
    low = height(x, z) - 3;
  const stone = pick(style.render).multiplyScalar(1.24),
    tile = pick(style.tiles);
  if (style.tower === 'water') {
    // A cylindrical water tower behind the brick gables. The dark
    // radial joints and rolled rim break up the silhouette on the heath.
    const shell = (r: number, h: number): Point[] =>
      Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        return [x + r * Math.sin(a), low + h, z + r * Math.cos(a)];
      });
    const iron = tile.clone().multiplyScalar(0.58);
    const lower = shell(5.66, 0),
      neck = shell(4.17, 25),
      ledge = shell(7.53, 31);
    const tank = shell(7.55, 40),
      eave = shell(8, 40.77);
    walls(lower, neck, stone, true);
    walls(neck, ledge, iron);
    walls(ledge, tank, stone);
    walls(tank, eave, tile);
    for (const h of [31, 38]) walls(shell(7.72, h), shell(7.72, h + 0.56), iron);
    for (let j = 0; j < 10; j++) face([eave[j], eave[(j + 1) % 10], [x, low + 44, z]], tile);
    block(x, z, 0.83, 0.83, low + 43, 1.83, iron);
  } else {
    const top = low + (style.tower === 'hall' ? 22 : 27);
    cottage(x + 11, z, 17, 11, 3);
    const base = ring(x, low, z, 4.3, 4.3),
      rim = ring(x, top, z, 3.71, 3.71);
    walls(base, rim, stone, true);
    block(x, z, 4.26, 4.26, top, 1.12, tile);
    for (const u of [-1, 1])
      for (const v of [-1, 1]) block(x + 2.8 * u, z + 2.8 * v, 0.88, 0.88, top + 1.12, 4.5, stone);
    const eave = top + 5.65;
    block(x, z, 4.18, 4.18, eave - 0.33, 0.46, stone);
    roof(
      ring(x, eave, z, 4.26, 4.26),
      x,
      z,
      4.26,
      eave,
      style.tower === 'spire' ? 12.7 : 5.6,
      0.92,
      tile,
    );
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const village = new T.Mesh(geometry, masonry());
  village.name = 'Hillside village · ' + track.circuit.short;
  village.position.set(site.x, site.y, site.z);
  village.rotation.y = site.yaw;
  return village;
}
