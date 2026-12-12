import * as T from 'three';
import { expect, it } from 'vitest';
import { batchScene } from '../src/rendering/geometry.ts';
import { liveryScheme } from '../src/rendering/car-livery.ts';
import { garageIdentity } from '../src/rendering/garage-frontage.ts';
import { buildGarageBay, paddockMaterials } from '../src/rendering/paddock-detail.ts';
import { impostorMaterial, installCircuitStem } from '../src/rendering/vegetation/materials.ts';
import { buildGalleryObservers, galleryPlan } from '../src/rendering/gallery-observers.ts';
import { buildHillsideVillage, hillsideSite } from '../src/rendering/studio/hillside-village.ts';
import { terrainFor } from '../src/rendering/terrain.ts';
import { terrainSurface } from '../src/rendering/terrain-surface.ts';
import { AUREL, VELLAMAR, CIRCUITS } from '../src/simulation/circuits.ts';
import { Track, trackPoint } from '../src/simulation/track.ts';
import { registerWirePanels, wovenFence } from '../src/rendering/studio/wire-fabric.ts';
import { sweep } from '../src/rendering/venue-kit/sweep.ts';
import {
  barrierGeometry,
  barrierMaterials,
  buildBarrierChunk,
} from '../src/rendering/circuit-barriers.ts';
import { VINYL, vinylGeometry, vinylModules } from '../src/rendering/studio/trackside-branding.ts';
import { installGpWallPrint } from '../src/rendering/venue-kit/gp-wall-print.ts';
import { PANEL_PRINT_GLSL } from '../src/rendering/studio/panel-print.ts';
import { installCircuitFinish } from '../src/rendering/circuit-finish.ts';
import { installTerrainFinish } from '../src/rendering/studio/terrain-finish.ts';
import { VENUE_THEMES } from '../src/rendering/venue-kit/theme.ts';

function compile(m: T.Material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}

it.each([AUREL, VELLAMAR])(
  'keeps sponsor vinyl on the substrate through the $short bends',
  (circuit) => {
    const track = new Track('clear', false, undefined, circuit);
    const modules = vinylModules(track, () => false);
    // Derive the concrete chords from the scene-build schedule independently
    // of the sign plan. At each join the vinyl is attached 6 mm toward the
    // racing surface, including the inside of the turn through the lap seam.
    const chunks = Math.ceil(track.length / 80);
    const count = Math.ceil(track.length / chunks / 3.8);
    const pitch = track.length / (chunks * count);
    expect(modules).toHaveLength(chunks * count * 2);
    for (const module of modules) {
      const ordinal = Math.round(module.a / pitch);
      if (
        Math.abs(module.a - 0.008 - ordinal * pitch) > 1e-6 ||
        Math.abs(module.b + 0.008 - (ordinal + 1) * pitch) > 1e-6
      )
        throw new Error('Vinyl crosses a concrete chord');
    }
    const sample = modules.filter((_, i) => i % 47 === 0 || i < 6);
    const layer = vinylGeometry(track, sample);
    try {
      const positions = layer.getAttribute('position');
      const p = trackPoint(),
        panel = new T.Vector3(),
        slab = new T.Vector3();
      for (const [i, module] of sample.entries()) {
        const side = module.span.side;
        const wall = barrierGeometry(track, module.a, module.b, side);
        const surface = wall.getAttribute('position');
        for (const [j, s] of [module.a, module.b].entries()) {
          // Vertex 3 and 8 on the slab are the front and rear shoulder
          // breaks at 55 cm. Surface indices are duplicated per edge.
          panel.fromBufferAttribute(positions, (2 * i + j) * VINYL.profile.length + 2);
          const corner = side === -1 ? 3 : 8;
          slab.fromBufferAttribute(surface, corner * 4 + j * 2);
          track.at(s, p);
          const inward = new T.Vector3(-side * p.nx, 0, -side * p.nz);
          expect(panel.sub(slab).dot(inward)).toBeCloseTo(0.006, 3);
        }
        wall.dispose();
      }
    } finally {
      layer.dispose();
    }
  },
);

it('filters GP panel joins from the unwrapped wall station and releases its atlas', () => {
  const m = new T.MeshStandardMaterial();
  expect(installGpWallPrint(m)).toBe(true);
  const shader = compile(m);
  expect(shader.fragmentShader).toContain(PANEL_PRINT_GLSL);
  expect(shader.fragmentShader).toContain('dFdx(vGpWallMetres)');
  expect(shader.fragmentShader).toContain('normal=apexPanelNormal(');
  let releases = 0;
  shader.uniforms.gpWallBoards.value.addEventListener('dispose', () => {
    releases++;
  });
  m.dispose();
  expect(releases).toBe(1);
});

it('uses oblique relief in both landscapes and local field boundaries for each', () => {
  for (const gp of [false, true]) {
    const m = new T.MeshStandardMaterial();
    installCircuitFinish(m, 'terrain');
    installTerrainFinish(m, gp, gp ? VENUE_THEMES['tuscan-hills'] : undefined);
    const frag = compile(m).fragmentShader;
    expect(frag).toContain('transpose(frame)*n.yz');
    expect(frag).toContain(gp ? 'gpFieldBearing' : 'float vineyard');
    expect(frag).toContain('fwidth(strataPhase)');
    expect(frag).toContain('vec3 apexCanopyHeight');
    expect(frag).toContain('* crownSurface;');
    m.dispose();
  }
});

for (const id of [
  'aurel',
  'vellamar',
  'poggio-alto',
  'montejaral',
  'haarveld',
  'cape-wrenna',
] as const) {
  it('grounds a village and places balcony guests behind the ' + id + ' rail', () => {
    const t = new Track('clear', false, undefined, CIRCUITS[id]);
    const site = hillsideSite(t)!;
    const village = buildHillsideVillage(t)!;
    const gallery = buildGalleryObservers(t);
    const plan = galleryPlan(t);
    try {
      expect(site).toBeTruthy();
      const road = trackPoint();
      t.nearest(site.x, site.z, road);
      expect(Math.hypot(site.x - road.x, site.z - road.z)).toBeGreaterThanOrEqual(665);
      expect(village.position.y).toBeCloseTo(terrainSurface(terrainFor(t)).height(site.x, site.z));
      expect(village.geometry.boundingSphere!.radius).toBeLessThan(219);
      expect(village.geometry.index!.count / 3).toBeLessThan(5000);
      expect(village.castShadow).toBe(false);
      expect(plan.local.length).toBe(12);
      expect(gallery.children).toHaveLength(2);
      const lod = gallery.children[0] as T.LOD;
      expect(lod.levels.map((stop) => stop.distance)).toEqual([0, 40, 226]);
      const guests = lod.levels[1].object as T.InstancedMesh;
      const close = lod.levels[0].object as T.InstancedMesh;
      expect(close.count).toBe(guests.count);
      expect(close.instanceMatrix.array).toEqual(guests.instanceMatrix.array);
      expect(close.geometry.getAttribute('spectatorPhase').array).toEqual(
        guests.geometry.getAttribute('spectatorPhase').array,
      );
      const drapes = gallery.children[1] as T.Mesh;
      const style = guests.geometry.getAttribute('spectatorStyle');
      expect(guests.count).toBe(28);
      expect(guests.castShadow || drapes.castShadow).toBe(false);
      expect(
        (guests.geometry.index!.count * guests.count + drapes.geometry.index!.count) / 3,
      ).toBeLessThan(20000);
      expect(
        (close.geometry.index!.count * close.count + drapes.geometry.index!.count) / 3,
      ).toBeLessThan(40000);
      expect(compile(guests.material as T.Material).vertexShader).toContain(
        '#define GP_CROWD_GAZE',
      );
      expect(compile(drapes.material as T.Material).vertexShader).toContain('studioWind');
      const inverse = plan.local.map((bay) => bay.clone().invert());
      const previous: T.Vector3[] = [];
      for (let i = 0; i < guests.count; i++) {
        const matrix = new T.Matrix4();
        guests.getMatrixAt(i, matrix);
        const feet = new T.Vector3(-0.36, -0.3, 0).applyMatrix4(matrix);
        expect(style.getZ(i)).toBe(1);
        const bay = inverse
          .map((m) => feet.clone().applyMatrix4(m))
          .sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0];
        expect(bay.y).toBeCloseTo(plan.floor, 4);
        expect(bay.x - plan.rail).toBeGreaterThan(0.4);
        expect(bay.x - plan.rail).toBeLessThan(0.62);
        for (const other of previous) expect(other.distanceTo(feet)).toBeGreaterThan(0.61);
        previous.push(feet);
      }
    } finally {
      const materials = new Set<T.Material>();
      for (const group of [gallery, village])
        group?.traverse((mesh) => {
          if (!(mesh instanceof T.Mesh)) return;
          mesh.geometry.dispose();
          materials.add(mesh.material as T.Material);
          if (mesh instanceof T.InstancedMesh) mesh.dispose();
        });
      for (const material of materials) material.dispose();
    }
  });
}

it('keeps minified bark present in both colour and depth', () => {
  const color = new T.Texture(),
    normal = new T.Texture();
  const { material, depth } = impostorMaterial(
    { color, normal },
    { columns: 4, rows: 2, views: 8, height: 14, halfWidth: 4 },
    14,
    'woodland',
  );
  for (const [m, kind] of [
    [material, 'standard'],
    [depth, 'depth'],
  ] as const) {
    expect(installCircuitStem(m)).toBe(true);
    expect(installCircuitStem(m)).toBe(false);
    const shader = { ...T.ShaderLib[kind], uniforms: {} } as T.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader, {} as T.WebGLRenderer);
    const f = shader.fragmentShader;
    expect(shader.vertexShader).toContain('vStem=vec3(position.x*vegImpostor.w');
    expect(f).toContain('diffuseColor.a=max(diffuseColor.a,stemBark);');
    expect(f.indexOf('float stemPixel')).toBeLessThan(f.indexOf('#include <alphatest_fragment>'));
    expect(f.includes('vec3 stemNormal')).toBe(kind === 'standard');
    m.dispose();
  }
  color.dispose();
  normal.dispose();
});

it('aligns all physical bays to the entrant art and batches a single luminous register', () => {
  const group = new T.Group(),
    palette = paddockMaterials();
  const released: T.Texture[] = [];
  try {
    expect(palette.workshop.map).toBeNull();
    for (let i = 0; i < 12; i++) {
      const bay = new T.Group();
      buildGarageBay(bay, palette, i);
      const art = garageIdentity(i);
      expect(art.team).toEqual(liveryScheme(i));
      expect(art.number).toBe(String(i + 1).padStart(2, '0'));
      expect(bay.userData.garageIdentity).toEqual(art);
      const front = bay.getObjectByName('Backlit garage ' + art.number) as T.Mesh;
      expect(front.position.x).toBeLessThan(-6.8);
      expect(front.material).toBe(palette.workshop);
      expect(front.rotation.y).toBeCloseTo(-Math.PI / 2);
      const uv = front.geometry.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) {
        expect(Math.floor((1 - uv.getY(j)) * 12)).toBe(i);
        expect(uv.getX(j)).toBeGreaterThan(0.08);
      }
      bay.position.set(20, 0, 6 + i * 9);
      group.add(bay);
    }
    const atlas = palette.workshop.map!;
    atlas.addEventListener('dispose', () => released.push(atlas));
    const shader = compile(palette.workshop);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance+=diffuseColor.rgb*garageGlow;');
    batchScene(group, new Set());
    group.updateMatrixWorld(true);
    const batches = group.children.filter(
      (o) => o instanceof T.Mesh && o.material === palette.workshop,
    ) as T.Mesh[];
    expect(batches.length).toBe(2);
    for (const batch of batches) {
      expect(batch.castShadow).toBe(false);
      expect(batch.geometry.getAttribute('garageLocal').count).toBe(
        batch.geometry.getAttribute('position').count,
      );
    }
    // Each centreline ray reaches the interior rear wall. The projecting
    // carrier must stay above the registered clear height of 2.96 m.
    for (let i = 0; i < 12; i++)
      for (const y of [0.12, 1.5, 2.96]) {
        const ray = new T.Raycaster(new T.Vector3(11, y, 6 + i * 9), new T.Vector3(1, 0, 0));
        expect(ray.intersectObject(group, true)[0].point.x).toBeGreaterThan(26);
      }
  } finally {
    group.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    Object.values(palette).forEach((m) => m.dispose());
  }
  expect(released).toHaveLength(1);
});

it('registers chain-link ties to physical post centres and measures sloped returns', () => {
  const track = new Track();
  const root = new T.Group(),
    palette = barrierMaterials();
  const gp = wovenFence(true);
  const test = sweep(track, 68, 79, 1, [
    [0.23, 1.22],
    [0.23, 4],
    [-0.22, 4.5],
  ]);
  try {
    registerWirePanels(test, 11);
    const panel = test.getAttribute('fencePanel');
    expect(panel.count).toBe(12);
    for (let j = 0; j < 4; j++) {
      expect(panel.getX(3 * j)).toBe(j);
      expect(panel.getY(3 * j)).toBeCloseTo(-2.78, 4);
      expect(panel.getY(3 * j + 1)).toBe(0);
      expect(panel.getY(3 * j + 2)).toBeCloseTo(Math.hypot(0.45, 0.5), 4);
      expect(panel.getZ(3 * j)).toBeCloseTo(11 / 3);
    }
    buildBarrierChunk(track, root, 60, 80, palette);
    const net = root.children.find(
      (m) => m instanceof T.Mesh && m.material === palette.fence,
    ) as T.Mesh;
    expect(net.castShadow || net.receiveShadow).toBe(false);
    expect(net.geometry.getAttribute('fencePanel').count).toBe(
      net.geometry.getAttribute('position').count,
    );
    for (const m of [gp, palette.fence]) {
      const f = compile(m).fragmentShader;
      expect(f).toContain('float weaveHeight=vWirePanel.y');
      expect(f).toContain('wireCoverage(diamond.x)');
      expect(f).toContain('vec3 barrel=');
      expect(f.includes('fenceCable(')).toBe(m === gp);
      expect(m.forceSinglePass).toBe(true);
    }
  } finally {
    test.dispose();
    gp.dispose();
    root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    Object.values(palette).forEach((m) => m.dispose());
  }
});
