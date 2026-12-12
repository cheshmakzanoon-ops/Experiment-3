import * as T from 'three';
import type { Structure } from '../../simulation/open-world/placement.ts';
import type { OpenWorld } from '../../simulation/open-world/world.ts';
import type { TileMeshData } from '../../workers/open-world-protocol.ts';
import { installScannedDetail } from '../ground/scanned-ground.ts';
import type { QualityPreset } from '../options.ts';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import type { VegetationLibrary } from '../vegetation/library.ts';
import { VEGETATION } from '../vegetation/materials.ts';
import { SPECIES } from '../vegetation/species.ts';
import { installMeadowMotion } from './meadow-floor.ts';
import type { TerrainStreamer } from './terrain.ts';
import { waysideHerbs, waysideScree, waysideScrub } from './wayside-geometry.ts';
import { WaysidePlan, type WaysidePatch, type WaysideRoot } from './wayside-plan.ts';

export const WAYSIDES = Object.freeze({
  patchesPerFrame: 2,
  maxPatches: 24,
  range: { low: 0, medium: 59, high: 113, ultra: 153 },
  capacity: { herbs: 494, scree: 286, broom: 176 },
});
const step = 5;
type Ground = Pick<TerrainStreamer, 'exactHeight' | 'exactSurface'>;
type Batch = T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
function batch(
  geometry: T.BufferGeometry,
  material: T.MeshStandardMaterial,
  capacity: number,
  name: string,
) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.name = 'Solvane • ' + name;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

interface Patch extends WaysidePatch {
  ready: boolean;
  tiles: (TileMeshData | null)[];
}

/** A fixed number of instance buffers follows the visible terrain. Patches
 * borrow the exact physics mesh and are invalidated by tile replacement.
 * No raycasts, per-plant nodes or requests to build terrain on the main thread. */
export class Waysides {
  readonly root = new T.Group();
  private readonly plan: WaysidePlan;
  private patches: Patch[] = [];
  private readonly reach = { value: 0 };
  private readonly herbs: Batch;
  private readonly scree: Batch;
  private readonly scrub: Batch;
  private photo?: { cards: Batch; impostors: Batch; height: number; diameter: number };
  private readonly placement = new T.Matrix4();
  private readonly scale = new T.Vector3();
  private readonly tint = new T.Color();
  private readonly center = new T.Vector3().setScalar(Infinity);
  private lastPreset?: QualityPreset;
  private amount = 0;
  constructor(
    world: OpenWorld,
    structures: readonly Structure[],
    private readonly ground: Ground,
  ) {
    this.plan = new WaysidePlan(world, structures, ground);
    const foliage = () =>
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.87 });
    this.herbs = batch(waysideHerbs(), foliage(), WAYSIDES.capacity.herbs, 'flowering margins');
    this.scrub = batch(waysideScrub(), foliage(), WAYSIDES.capacity.broom, 'gorse');
    this.scree = batch(
      waysideScree(),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 }),
      WAYSIDES.capacity.scree,
      'limestone scree',
    );
    installMeadowMotion(this.herbs.material, this.reach, false);
    installMeadowMotion(this.scrub.material, this.reach, false);
    chainShaderHook(this.herbs.material, 'festival-florets-v1', (shader) => {
      // Keep green stems independent of the flower colours.
      injectAfter(
        shader,
        'color_vertex',
        'vColor.rgb = mix(color.rgb,vColor.rgb,step(.51,color.g));',
        'vertex',
      );
    });
    installScannedDetail(this.scree.material, 'rock', {
      strength: 0.84,
      chroma: 0.56,
      relief: 1.17,
    });
    this.scree.castShadow = true;
    this.root.name = 'Solvane • waysides';
    this.root.add(this.herbs, this.scrub, this.scree);
  }

  /** Borrow the flowering shrub's natural-scale cards and distant impostor.
   * Omit the hidden woody trunk mesh inside each waist-high hedge. */
  setLibrary(library: VegetationLibrary) {
    if (this.photo) return;
    const shrub = library.get(SPECIES.shrub);
    if (!shrub?.cards || !shrub.cardMaterial || !shrub.impostorMaterial) return;
    const cards = batch(shrub.cards, shrub.cardMaterial, WAYSIDES.capacity.broom, 'broom crowns');
    cards.castShadow = !!shrub.cardDepth;
    if (shrub.cardDepth) cards.customDepthMaterial = shrub.cardDepth;
    if (shrub.cardDistance) cards.customDistanceMaterial = shrub.cardDistance;
    const impostors = batch(
      shrub.impostor,
      shrub.impostorMaterial,
      WAYSIDES.capacity.broom,
      'broom silhouettes',
    );
    this.photo = { cards, impostors, height: shrub.info.height, diameter: shrub.info.radius * 2 };
    this.root.add(cards, impostors);
    this.lastPreset = undefined;
  }

  private put(mesh: Batch, root: WaysideRoot, width: number, height: number, sink: number) {
    if (mesh.count === mesh.instanceMatrix.count) return;
    this.placement
      .makeRotationY(root.yaw)
      .scale(this.scale.set(width, height, width))
      .setPosition(root.x, root.y - sink, root.z);
    mesh.setMatrixAt(mesh.count, this.placement);
    mesh.setColorAt(mesh.count++, this.tint);
  }
  private write(root: WaysideRoot, preset: QualityPreset) {
    const { x, y, z, height, width, seed, hue } = root;
    const d2 = (x - this.center.x) ** 2 + (y - this.center.y) ** 2 + (z - this.center.z) ** 2;
    const range = this.reach.value;
    if (d2 > (range + 5) ** 2) return;
    if (root.kind === 'herbs') {
      if (seed > this.amount) return;
      this.tint.setHex(hue < 0.24 ? 0xb59ce4 : hue < 0.63 ? 0xffd04c : 0xfffaed);
      this.put(this.herbs, root, width, height, 0.036);
      return;
    }
    const fade = 1 - T.MathUtils.smoothstep(Math.sqrt(d2), 0.78 * range, range);
    if (fade < 0.02) return;
    if (root.kind === 'scree') {
      this.tint.setRGB(0.265 + 0.07 * seed, 0.243 + 0.089 * seed, 0.218 + 0.14 * seed);
      this.put(this.scree, root, width * fade, height * fade, 0);
      return;
    }
    if (seed > this.amount) return;
    if (this.photo) {
      const { cards, impostors, height: h, diameter } = this.photo;
      if (impostors.count === WAYSIDES.capacity.broom) return;
      this.tint.setRGB(1.38 + 0.74 * hue, 1.75 + 0.42 * seed, 1.18 - 0.25 * hue);
      const w = (width * fade) / diameter,
        v = (height * fade) / h;
      this.put(impostors, root, w, v, 0.127);
      if (d2 < (VEGETATION.near[preset] + step * 2) ** 2) this.put(cards, root, w, v, 0.127);
    } else {
      this.tint.setRGB(1 + 0.27 * hue, 0.91 + 0.21 * seed, 0.96 - 0.14 * hue);
      this.put(this.scrub, root, width, height, 0.086);
    }
  }

  update(eye: T.Vector3, preset: QualityPreset, density: number) {
    const range = WAYSIDES.range[preset];
    const amount = T.MathUtils.clamp(density, 0, 1);
    // Stones remain when vegetation density is reduced.
    this.root.visible = range > 0;
    if (!range) {
      this.patches.length = 0;
      this.lastPreset = undefined;
      return;
    }
    let changed = this.lastPreset !== preset || this.amount !== amount;
    this.amount = amount;
    this.reach.value = range;
    if (changed || this.center.distanceToSquared(eye) > step ** 2) {
      const next = this.plan.nearby(eye.x, eye.y, eye.z, range).slice(0, WAYSIDES.maxPatches);
      const old = this.patches;
      this.patches = next.map((p) => {
        const kept = old.find((q) => q.strip === p.strip);
        return kept ?? { ...p, ready: false, tiles: [] };
      });
      this.center.copy(eye);
      this.lastPreset = preset;
      changed = true;
    }
    let budget = WAYSIDES.patchesPerFrame;
    for (const p of this.patches) {
      const { x, z } = p.strip;
      // A 28 m strip plus either shoulder can reach into four adjacent
      // 256 m tiles. Never retain roots on a demoted or morphed surface.
      let any = false;
      for (let i = 0; i < 4; i++) {
        const tile = this.ground.exactSurface(x + (i & 1 ? 29 : -29), z + (i & 2 ? 29 : -29));
        if (tile) any = true;
        if (p.tiles[i] === tile) continue;
        p.tiles[i] = tile;
        p.ready = false;
        p.roots.length = 0;
        changed = true;
      }
      if (!p.ready && any && budget > 0) {
        this.plan.populate(p);
        p.ready = true;
        budget--;
        changed = true;
      }
    }
    if (!changed) return;
    for (const child of this.root.children) (child as Batch).count = 0;
    for (const patch of this.patches) for (const root of patch.roots) this.write(root, preset);
    for (const child of this.root.children) {
      const mesh = child as Batch;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  dispose() {
    this.patches.length = 0;
    for (const mesh of [this.herbs, this.scree, this.scrub]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    // The shared photographic library owns its geometries and materials.
    this.photo?.cards.dispose();
    this.photo?.impostors.dispose();
    this.root.clear();
  }
}
