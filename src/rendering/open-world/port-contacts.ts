import * as T from 'three';
import {
  gridHeight,
  TILE_STEP,
  type TerrainCarver,
} from '../../simulation/open-world/terrain-tiles.ts';
import { terraceChair, type Terrace } from './port-terraces.ts';
import type { PortGarden } from './port-gardens.ts';
import type { PortReturn } from './port-canopies.ts';

type Footprint = {
  x: number;
  z: number;
  yaw: number;
  width: number;
  depth: number;
  opacity: number;
};

/** Ambient contact for the space under a canopy, the base of a plant
 * trough, and the furniture that touches paving. The sun is still cast by
 * the real silhouette, including the moving scallops of the cloth. */
export function courtFootprints(
  cafes: readonly Terrace[],
  gardens: readonly PortGarden[],
  faces: readonly PortReturn[],
  troughs: readonly Pick<Footprint, 'x' | 'z' | 'yaw'>[],
) {
  const result: Footprint[] = [];
  const shade = (
    site: Pick<Footprint, 'x' | 'z' | 'yaw'>,
    width: number,
    depth: number,
    opacity: number,
    offset = 0,
  ) => {
    const { x, z, yaw } = site;
    result.push({
      x: x + Math.sin(yaw) * offset,
      z: z + Math.cos(yaw) * offset,
      yaw,
      width,
      depth,
      opacity,
    });
  };
  for (const table of cafes) {
    shade(table, 4.9, 4.9, 0.32);
    shade(table, 2.07, 2.56, 0.31);
    shade(table, 0.91, 0.91, 0.62);
    for (const side of [-1, 1]) {
      const chair = terraceChair(table, side);
      shade(chair, 1.16, 1.18, 0.47);
    }
  }
  for (const garden of gardens) {
    shade(garden, 5.3, 3.92, 0.51, -0.23);
    shade(garden, 3.98, 2.07, 0.65);
    shade(garden, 2.93, 1.27, 0.35, -0.94);
  }
  for (const trough of troughs) shade(trough, 1.97, 1.17, 0.56);
  for (const { building, centre, yaw } of faces) {
    const site = { x: centre.x, z: centre.z, yaw };
    shade(site, 2 * building.hz + 0.92, 2.16, 0.37);
    if ((building.style >>> 12) % 7 !== 0) shade(site, 2 * building.hz + 1.62, 4.7, 0.19, 0.61);
  }
  return result;
}

interface Corner {
  x: number;
  z: number;
  u: number;
  v: number;
}

/** Sutherland–Hodgman clipping in the footprint's own frame. By clipping
 * each terrain triangle separately we preserve its exact diagonal at the
 * foot of the building and avoid drawing a whole tile per chair. */
function clip(poly: Corner[], axis: 'u' | 'v', sign: number) {
  const output: Corner[] = [];
  let prev = poly[poly.length - 1];
  for (const point of poly) {
    const a = prev[axis] * sign,
      b = point[axis] * sign;
    if (a < 1 !== b < 1) {
      const k = (1 - a) / (b - a);
      output.push({
        x: prev.x + (point.x - prev.x) * k,
        z: prev.z + (point.z - prev.z) * k,
        u: prev.u + (point.u - prev.u) * k,
        v: prev.v + (point.v - prev.v) * k,
      });
    }
    if (b < 1) output.push(point);
    prev = point;
  }
  return output;
}

/** Bake once into one lightweight draw. The contact material contains no
 * absolute light direction and therefore also works on overcast evenings.
 * Sample repeated cells together at the exact contact-grid resolution. */
export function courtGeometry(carver: TerrainCarver, stamps: readonly Footprint[]) {
  const xyz: number[] = [],
    coords: number[] = [],
    color: number[] = [],
    index: number[] = [];
  const cells = new Map<number, Float32Array>();
  const step = TILE_STEP,
    block = 4;
  for (const { x, z, yaw, width, depth, opacity } of stamps) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const reachX = (Math.abs(c) * width + Math.abs(s) * depth) / 2;
    const reachZ = (Math.abs(s) * width + Math.abs(c) * depth) / 2;
    const vertex = (u: number, v: number): Corner => ({
      x: u,
      z: v,
      u: (2 * ((u - x) * c - (v - z) * s)) / width,
      v: (2 * ((u - x) * s + (v - z) * c)) / depth,
    });
    for (let i = Math.floor((x - reachX) / step); i * step < x + reachX; i++) {
      for (let j = Math.floor((z - reachZ) / step); j * step < z + reachZ; j++) {
        const dx = i * step,
          dz = j * step;
        const a = vertex(dx, dz),
          b = vertex(dx + step, dz),
          d = vertex(dx, dz + step),
          e = vertex(dx + step, dz + step);
        for (const triangle of [
          [a, d, e],
          [a, e, b],
        ]) {
          let poly = clip(clip(triangle, 'u', 1), 'u', -1);
          poly = clip(clip(poly, 'v', 1), 'v', -1);
          if (poly.length < 3) continue;
          const bx = Math.floor(i / block) * block,
            bz = Math.floor(j / block) * block;
          const key = bx * 65536 + bz;
          let heights = cells.get(key);
          if (!heights) {
            heights = carver.build(bx * step, bz * step, step, block).heights;
            cells.set(key, heights);
          }
          const start = xyz.length / 3;
          for (const p of poly) {
            const y = gridHeight(heights, block + 1, p.x / step - bx, p.z / step - bz, step);
            xyz.push(p.x, y + 0.004, p.z);
            coords.push(p.u, p.v);
            color.push(1, 1, 1, opacity);
          }
          for (let k = 2; k < poly.length; k++) index.push(start, start + k - 1, start + k);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export function courtShade() {
  const material = new T.MeshBasicMaterial({
    color: 0x201a16,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.name = 'Port Ilse • furniture and storefront contact';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCourt;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
vCourt=uv;
vColor.a*=1.-smoothstep(62.,102.,distance(position,cameraPosition));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCourt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 p=abs(vCourt);
diffuseColor.a*=(1.-smoothstep(.08,1.,p.x))*(1.-smoothstep(.08,1.,p.y));`,
      );
  };
  return material;
}
