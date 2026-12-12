import { cataloguePlantingGround } from '../venue-kit/planting-ground.ts';
import type * as T from 'three';
import { clamp } from '../../core/math.ts';
import { trackPoint, type Track } from '../../simulation/track.ts';
import type { SkyPalette } from '../assets/sky-catalogue.ts';
import {
  aurelVegetationPlan,
  type AuthoredTree,
  type PlantingExclusion,
} from '../aurel-vegetation-plan.ts';
import { grassApronOffset } from '../ground-profile.ts';
import { inStandFootprint } from '../grandstand.ts';
import { grovePlan, plantingCharacter, vegetationPlan, type TreePlacement } from '../landscape.ts';
import { venuePlan } from '../venue-plan.ts';
import type { QualityPreset } from '../options.ts';
import { forestBeltPlan, FOREST_BELTS } from '../studio/forest-belts.ts';
import { terrainFor } from '../terrain.ts';
import { terrainSurface } from '../terrain-surface.ts';
import { inServiceFootprint, type ServiceSite } from '../venue-service-plan.ts';
import { PhotoForest, forestViewScale, type PhotoPlant } from './forest.ts';
import { gpBankGrass, grassPlan, TrackGrass } from './grass.ts';
import { inGpSpectatorBank, type GpBankProfile } from '../venue-kit/gp-spectator-bank-sites.ts';
import type { VegetationLibrary } from './library.ts';
import { installCircuitCanopy, installCircuitStem, VEGETATION } from './materials.ts';
import {
  MAX_SCALE,
  pickSpecies,
  plantHash,
  plantScale,
  plantTint,
  SPECIES,
  treeRole,
  type TreeRole,
} from './species.ts';

/** Turn planned trees (shape only) into photographic plants of the palette. */
export function photoPlants(
  trees: readonly TreePlacement[],
  library: VegetationLibrary,
  palette: SkyPalette,
  role?: (tree: TreePlacement) => TreeRole,
  circuitCanopy = false,
): PhotoPlant[] {
  const available = library.available,
    out: PhotoPlant[] = [];
  for (const tree of trees) {
    const r = tree.role ?? role?.(tree) ?? treeRole(tree.height, tree.width);
    const hash = plantHash(tree.x, tree.z, 17);
    const id = pickSpecies(r, palette, hash, available);
    const species = id ? library.get(id) : null;
    if (!id || !species) continue;
    const plant: PhotoPlant = {
      species: id,
      x: tree.x,
      // The trunk sinks a little into uneven ground.
      y: tree.y - 0.12,
      z: tree.z,
      scale:
        plantScale(species.info.height, tree.height, MAX_SCALE[id]) *
        (0.94 + 0.12 * plantHash(tree.x, tree.z, 3)),
      yaw: tree.yaw,
      tint: plantTint(plantHash(tree.x, tree.z, 29), palette),
    };
    if (circuitCanopy) {
      // Keep managed rows recognisable while varying the outline of trees
      // that share a photographic atlas. Conifers lean less than broadleaves.
      const upright = r === 'conifer' || r === 'upright';
      const aspect = clamp(tree.width / Math.max(0.5, tree.height) - 0.8, -0.45, 0.45);
      // Adjacent trees age in patches, interrupted by individual younger
      // stems. Hold orchard pollards near the height of their neighbours.
      const age=plantHash(tree.x,tree.z,91);
      const patch=.5+.27*Math.sin(tree.x*.048+tree.z*.031)+.23*Math.sin(tree.x*.081-tree.z*.067);
      const youth=r==='small' ? .093*(1.-age)
        : .27*(1.-patch)+.31*Math.max(0.,1.-age*2.73);
      const growth=1.-youth;
      const wide=plantHash(tree.x,tree.z,71);
      const spread=.86+.18*aspect+.42*(wide-.5);
      plant.scale*=growth;
      plant.spread=Math.min(1.14,spread/Math.sqrt(growth));
      plant.lean=(plantHash(tree.x,tree.z,73)-.5)*(upright?.084:.17);
      const warmth=plantHash(tree.x,tree.z,107);
      const [red,green,blue]=plant.tint;
      plant.tint=[
        red*(.81+.30*warmth+.65*youth),
        green*(.93+.12*warmth+.44*youth),
        blue*(1.09-.18*warmth+.17*youth),
      ];
    }
    out.push(plant);
  }
  return out;
}

/** Share of a coniferous venue's broadleaf belt trees drawn as conifers. */
const BELT_CONIFER_BIAS = 0.42;

const AUREL_ROLE: Record<string, TreeRole> = {
  'broadleaf-young': 'broadleaf',
  'broadleaf-mature': 'spreading',
  'columnar-young': 'upright',
  'columnar-mature': 'upright',
  'orchard-open': 'small',
  'orchard-row-end': 'small',
};

export interface PhotoPlantingOptions {
  track: Track;
  library: VegetationLibrary;
  palette: SkyPalette;
  services: readonly ServiceSite[];
  exclusion?: PlantingExclusion;
  /** Aurel: the authored A51-A54 layout (variants and layers). */
  aurel: boolean;
  /** Near-track planting and groves (the venue's planting zones). */
  planting: boolean;
  forestBelts: boolean;
  /** Meadow grass beyond the barriers (grass venues). */
  grass: boolean;
  /** Ground under the grass band: the venue kit's skirt or the original apron. */
  kit: { overOtherSection(x: number, z: number, s: number, margin?: number): boolean } | null;
  /** Shrub placements recorded by the venue kit's scatter (non-desert). */
  shrubs?: readonly TreePlacement[];
  spectatorBanks?: readonly GpBankProfile[];
}

/** Ground height of the original circuits' apron and terrain. */
function apronGround(track: Track) {
  const terrain = terrainFor(track),
    p = trackPoint();
  return (s: number, l: number, x: number, z: number) => {
    track.at(s, p);
    return Math.abs(l) <= p.width + 38
      ? p.y + p.bank * clamp(l, -12, 12) + grassApronOffset(track, s, l)
      : terrain.height(x, z);
  };
}
/** Role of a planned tree from the venue's planting zone at its station:
 * the zone names the intended character (cypress rows, olive groves,
 * conifer belts); its crown aspect decides otherwise. */
export function zoneRole(track: Track) {
  const zones = venuePlan(track).plantingZones;
  const conifers = zones.some((z) => z.species === 'cypress');
  const p = trackPoint();
  return (tree: TreePlacement): TreeRole => {
    track.nearest(tree.x, tree.z, p);
    const species = plantingCharacter(p.s, track.length, zones).species;
    switch (species) {
      case 'cypress':
        return 'conifer';
      case 'upright':
        return conifers ? 'conifer' : 'upright';
      case 'olive':
        return 'small';
      case 'spreading':
      case 'open-crown':
      case 'umbrella-pine':
        return 'spreading';
      case 'broadleaf':
        return tree.height < 7.5 ? 'small' : 'broadleaf';
    }
    return treeRole(tree.height, tree.width);
  };
}

export class PhotoPlanting {
  readonly forest: PhotoForest;
  grass: TrackGrass | null = null;
  constructor(
    readonly options: PhotoPlantingOptions,
    group: T.Object3D,
  ) {
    this.forest = new PhotoForest(options.library);
    try {
      this.build(group);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  private build(group: T.Object3D) {
    const options = this.options;
    const { track, library, palette, services, exclusion } = options;
    const planted = terrainSurface(terrainFor(track));
    const ground = (x: number, z: number) => planted.height(x, z);
    const circuitCanopy = !track.circuit.offroad;
    if (circuitCanopy) {
      for (const tree of library.trees) {
        if (tree.cardMaterial) installCircuitCanopy(tree.cardMaterial,true);
        if (tree.impostorMaterial) {
          installCircuitCanopy(tree.impostorMaterial,true);
          if(tree.trunk){
            installCircuitStem(tree.impostorMaterial);
            if(tree.impostorDepth)installCircuitStem(tree.impostorDepth);
          }
        }
      }
    }
    const plants = (sites: readonly TreePlacement[], role: (t: TreePlacement) => TreeRole, hills=false) => {
      const result=photoPlants(sites, library, palette, role, circuitCanopy);
      // Keep near roots on the mown apron. Beyond it, use the exact
      // displayed terrain diagonal in both valleys and coastal cuttings.
      if(hills && circuitCanopy)
        for(const p of result)p.y=ground(p.x,p.z)-.14;
      return result;
    };
    let trees = 0;
    if (options.aurel) {
      const sites = aurelVegetationPlan(track, services, exclusion);
      const layer = (name: AuthoredTree['layer']) => sites.filter((t) => t.layer === name);
      const role = (t: TreePlacement) => AUREL_ROLE[(t as AuthoredTree).variant] ?? 'broadleaf';
      this.forest.add(
        plants([...layer('near'), ...layer('orchard')], role),
        {
          label: 'Near',
          shadows: true,
          ground,
        },
      );
      this.forest.add(plants(layer('grove'), role, true), {
        label: 'Grove',
        shadows: false,
        chunk: 240,
        ground,
      });
      this.forest.add(plants(layer('treeline'), role, true), {
        label: 'Treeline',
        shadows: false,
        chunk: 500,
      });
      trees = layer('near').length + layer('orchard').length;
      group.userData.orchardTrees = layer('orchard').length;
      group.userData.groveTrees = layer('grove').length;
      group.userData.treelineTrees = layer('treeline').length;
    } else if (options.planting) {
      const near = vegetationPlan(track, 7109, services, exclusion);
      const { groves, treeline } = grovePlan(track, 40913, services);
      const role = zoneRole(track);
      this.forest.add(plants(near, role), {
        label: 'Near',
        shadows: true,
        ground,
      });
      this.forest.add(plants(groves, role, true), {
        label: 'Grove',
        shadows: false,
        chunk: 240,
        ground,
      });
      this.forest.add(plants(treeline, role, true), {
        label: 'Treeline',
        shadows: false,
        chunk: 500,
      });
      trees = near.length;
      group.userData.groveTrees = groves.length;
      group.userData.treelineTrees = treeline.length;
    }
    if (options.forestBelts) {
      const belts = forestBeltPlan(track, services, exclusion);
      // Venues planted with conifer rows (the forest theme) keep conifers the
      // majority of their woodland too: about two in three instead of 40 %.
      const coniferous = venuePlan(track).plantingZones.some((z) => z.species === 'cypress');
      this.forest.add(
        plants(belts, (t) =>
          (t as (typeof belts)[number]).conifer ||
          (coniferous && plantHash(t.x, t.z, 61) < BELT_CONIFER_BIAS)
            ? 'conifer'
            : treeRole(t.height, t.width),
        ),
        { label: 'Forest belt', shadows: false, chunk: FOREST_BELTS.bucket, ground },
      );
      group.userData.forestBeltTrees = belts.length;
    }
    // Flowering shrubs: the kit's scatter shrubs plus a sprinkle beyond the barriers.
    const shrub = library.get(SPECIES.shrub);
    if (shrub) {
      const shrubs = [...(options.shrubs ?? []), ...(options.grass ? this.edgeShrubs() : [])];
      this.forest.add(
        shrubs.map((t) => ({
          species: SPECIES.shrub,
          x: t.x,
          y: t.y - 0.05,
          z: t.z,
          scale: clamp(t.height / Math.max(0.3, shrub.info.height), 0.7, 2.2),
          yaw: t.yaw,
          tint: plantTint(plantHash(t.x, t.z, 41), palette),
        })),
        { label: 'Shrubs', shadows: true, chunk: 160 },
      );
    }
    group.userData.treeCount = trees;
    group.userData.photoPlants = this.forest.plants;
    group.add(this.forest.root);
    const grass = library.get(SPECIES.grass);
    if (options.grass && grass?.grass) {
      const ground = options.kit ? cataloguePlantingGround(track) : apronGround(track);
      const tiles = grass.grass.tiles,
        green = Math.ceil(tiles / 2);
      const banks = options.spectatorBanks ?? [];
      const sites = banks.map((bank) => bank.site);
      const dry =
        palette === 'arid' || palette === 'desert' ? 0.85 : palette === 'flat' ? 0.3 : 0.06;
      const clumps = grassPlan(track, {
        ground,
        allow: (x, z) =>
          (sites.length === 0 || !inGpSpectatorBank(sites, x, z, 0.4)) &&
          !inStandFootprint(track, x, z, 2) &&
          !inServiceFootprint(services, x, z, 2) &&
          !(exclusion?.(x, z, 1) ?? false),
        tiles,
        green,
        // Late-summer clumps show bare soil at their foot: dry venues only,
        // a sprinkle elsewhere.
        dry,
      });
      for (const bank of banks) clumps.push(...gpBankGrass(bank, tiles, green, dry));
      this.grass = new TrackGrass(grass, clumps);
      group.add(this.grass.root);
      group.userData.grassClumps = clumps.length;
    }
  }

  /** Occasional flowering shrubs 2-10 m beyond the barrier line. */
  private edgeShrubs(): TreePlacement[] {
    const { track, services, exclusion } = this.options;
    const p = trackPoint(),
      q = trackPoint(),
      out: TreePlacement[] = [];
    const ground = this.options.kit ? cataloguePlantingGround(track) : apronGround(track);
    for (let k = 0, s = 0; s < track.length; k++, s = k * 11) {
      track.at(s, p);
      for (const side of [-1, 1] as const) {
        if (plantHash(k, side, 0x5b) > 0.32) continue;
        const l = side * (track.boundaryAt(p, side) + 2 + 8 * plantHash(k, side, 0x5c));
        const x = p.x + p.nx * l,
          z = p.z + p.nz * l;
        const nl = track.nearest(x, z, q);
        if (Math.abs(nl) < track.boundaryAt(q, nl < 0 ? -1 : 1) + 1.5) continue;
        if (
          inStandFootprint(track, x, z, 4) ||
          inServiceFootprint(services, x, z, 4) ||
          (exclusion?.(x, z, 3) ?? false)
        )
          continue;
        const height = 0.9 + 1.1 * plantHash(k, side, 0x5d);
        out.push({
          x,
          y: ground(q.s, nl, x, z),
          z,
          height,
          width: height * 1.4,
          yaw: plantHash(k, side, 0x5e) * 6.283,
        });
      }
    }
    return out;
  }

  update(camera: T.Camera, preset: QualityPreset, density = 1, height = 1080) {
    const scale = this.options.track.circuit.id === 'valley-ridge-mx' ? forestViewScale(camera,height) : 1;
    this.forest.update(camera, preset, density, scale);
    this.grass?.update(camera, VEGETATION.grass[preset]);
  }
  diagnostics() {
    return {
      ...this.forest.diagnostics(),
      grassClumps: this.grass?.clumps ?? 0,
    };
  }
  dispose() {
    this.forest.dispose();
    this.grass?.dispose();
  }
}
