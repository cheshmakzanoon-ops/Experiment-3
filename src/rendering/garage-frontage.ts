import * as T from 'three';
import { liveryScheme } from './car-livery.ts';
import { box, canvasTexture, mesh } from './geometry.ts';
import type { PaddockMaterials } from './paddock-detail.ts';
import { BRAND_ART, drawMark, drawWordmark } from './studio/brand-atlas.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** A physical garage number, separate from the number the entrant races
 * with. Row order follows boxS(id) and the adjacent timing stations. */
export function garageIdentity(id: number) {
  const team = liveryScheme(id);
  return { team, number: String(id + 1).padStart(2, '0') };
}

// All twelve bays share one sheet. Spare paint at the left is used for
// locker faces, workshop stripes and the mitred side returns of the fascia.
const WIDTH = 960,
  ROW = 96,
  HEIGHT = ROW * 12;
const FACE = { left: 88, right: 944, top: 7, bottom: 89 };
const PRIMARY = 15,
  ACCENT = 43,
  SECONDARY = 70;

function artwork(c: CanvasRenderingContext2D, id: number) {
  const { team, number } = garageIdentity(id);
  const { primary, secondary, accent, title } = team;
  const white = '#f8f6ef';
  const left = FACE.left,
    right = FACE.right,
    centre = (left + right) * 0.5;
  const base = new T.Color(primary);
  const onPaint = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b > 0.37 ? '#11171e' : white;
  c.save();
  c.translate(0, id * ROW);
  c.fillStyle = secondary;
  c.fillRect(0, 0, WIDTH, ROW);
  c.fillStyle = primary;
  c.fillRect(0, 0, 30, ROW);
  c.fillStyle = accent;
  c.fillRect(30, 0, 25, ROW);
  const stripe = (x: number, mirrored: boolean) => {
    c.save();
    c.translate(x, 0);
    c.scale(mirrored ? -1 : 1, 1);
    const field = (dx: number, colour: string) => {
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(-5, 3);
      c.lineTo(139 + dx, 3);
      if (team.pattern === 'arrow') c.lineTo(181 + dx, 48);
      if (team.pattern === 'sweep') c.quadraticCurveTo(169 + dx, 75, 234 + dx, 93);
      else c.lineTo((team.pattern === 'split' ? 208 : 138) + dx, 93);
      c.lineTo(-5, 93);
      c.closePath();
      c.fill();
    };
    field(17, accent);
    field(9, secondary);
    field(0, primary);
    c.restore();
  };
  stripe(left, false);
  stripe(right, true);
  c.fillStyle = accent;
  c.fillRect(left + 156, 7, right - left - 312, 3);
  c.fillRect(left + 189, 86, right - left - 378, 3);
  for (const x of [left + 73, right - 73]) {
    c.strokeStyle = onPaint;
    drawWordmark(c, number, x, 47.5, 53, {
      weight: 0.2,
      width: 1.01,
      slant: 0.07,
      tracking: 0.09,
      corner: 0.18,
    });
  }
  drawMark(c, { ...BRAND_ART[title], ink: white, fill: white }, centre - 216, 10, 432, 76);
  c.restore();
}

function printAtlas() {
  if (typeof document === 'undefined') {
    const m = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    m.needsUpdate = true;
    return m;
  }
  const map = canvasTexture(WIDTH, HEIGHT, (c) => {
    for (let i = 0; i < 12; i++) artwork(c, i);
  });
  map.name = 'Garage register · enamel, team identity and backlit bay numbers';
  map.anisotropy = 16;
  return map;
}

/** One finish and one texture shared by all faces and all bays. Local
 * coordinates survive the static scene merge. The workshop light pools
 * and the back-lighting are built into the finish, with no point lights. */
export function workshopMaterial() {
  const material = new T.MeshStandardMaterial({ roughness: 0.53, metalness: 0.094 });
  material.name = 'Garage identity and workshop finish';
  chainShaderHook(material, 'garage-frontage-v1', (shader) => {
    const vary = 'varying vec3 vGarage;';
    injectDeclarations(shader, 'common', vary + ' attribute vec3 garageLocal;', 'vertex');
    injectDeclarations(shader, 'common', vary, 'fragment');
    injectAfter(shader, 'begin_vertex', 'vGarage=garageLocal;', 'vertex');
    // Paint returns use a constant texel. A zero UV gradient does not
    // define an anisotropy axis, so request that swatch's base mip directly.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #ifdef USE_MAP
        vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
        vec4 enamel=vGarage.z<.5?textureGrad(map,vMapUv,dx,dy):textureLod(map,vMapUv,0.);
        diffuseColor*=enamel;
      #endif
    `,
    );
    injectAfter(
      shader,
      'color_fragment',
      /* glsl */ `
      float garageGlow=0.;
      vec2 section=vGarage.xy;
      vec2 footprint=max(vec2(.0001),fwidth(section));
      if(vGarage.z<.5){
        // Each painted header is backed by a pair of fluorescent tubes.
        float edge=abs(section.y);
        float trough=.78+.22*cos(14.2*section.y);
        float gasket=smoothstep(.341-footprint.y,.364+footprint.y,edge);
        diffuseColor.rgb*=1.-.62*gasket;
        garageGlow=.34*trough;
      } else if(vGarage.z<1.5){
        // Frosted optical diffusers sit in recessed steel housings.
        diffuseColor.rgb=vec3(.88,.935,1.);
        garageGlow=2.94;
      } else if(vGarage.z<2.5){
        // Epoxy floor, joints and a pair of service stripes just inside
        // the cabinets. Light falls off across the central work area.
        vec2 d=abs(section-vec2(-.9,0.));
        float pool=(1.-smoothstep(.06,2.94,abs(d.y-2.79)))*(1.-smoothstep(3.4,6.1,d.x));
        vec2 seam=abs(fract(section/1.57+.5)-.5)*1.57;
        vec2 tile=smoothstep(.006-footprint,.012+footprint,seam);
        float stripes=1.-smoothstep(.026-footprint.y,.035+footprint.y,abs(d.y-2.14));
        float tracks=1.-smoothstep(.04,.19,abs(d.y-.89));
        vec3 floorCoat=mix(vec3(.042,.05,.061),vec3(.182,.211,.225),pool);
        floorCoat=mix(floorCoat,vec3(.732,.56,.18),stripes*.78);
        floorCoat*=1.-.39*tracks*(1.-smoothstep(-3.,3.8,section.x));
        diffuseColor.rgb=floorCoat*(.77+.23*tile.x*tile.y);
        garageGlow=.16+.58*pool;
      } else if(vGarage.z<3.5){
        // Removable workshop panels. Face joints, kick plate and team
        // stripe follow local metres even on a curved or mirrored pit lane.
        float joint=abs(fract(section.x/1.17+.5)-.5)*1.17;
        float line=1.-smoothstep(.008-footprint.x,.014+footprint.x,joint);
        float pool=1.-smoothstep(2.31,5.52,abs(section.x+.9));
        float high=smoothstep(.21,2.45,section.y);
        float band=1.-smoothstep(.16-footprint.y,.19+footprint.y,abs(section.y-1.98));
        vec3 ceramic=mix(vec3(.046,.054,.06),vec3(.47,.5,.53),smoothstep(.15,.29,section.y));
        diffuseColor.rgb=mix(ceramic,diffuseColor.rgb,band)*(.61+.39*high)*(1.-.28*line);
        garageGlow=.092+.535*pool*high;
      }
    `,
      'fragment',
    );
    injectAfter(
      shader,
      'emissivemap_fragment',
      'totalEmissiveRadiance+=diffuseColor.rgb*garageGlow;',
      'fragment',
    );
  });
  return material;
}

const enum Finish {
  Sign,
  Light,
  Floor,
  Wall,
  Paint,
}

/** The centre of every garage stays open. Graphics are physically seated
 * against a rolled-edge steel sign carrier. The rear plate sits inside
 * the shell and the side lights and tools stay outboard of the bay. */
export function dressGarage(root: T.Group, m: PaddockMaterials, id: number) {
  const material = m.workshop;
  // Towers and timing stations can use the same palette without allocating
  // the garage sheet. The atlas belongs to this paddock for its lifetime.
  if (!material.map) {
    const map = printAtlas();
    material.map = map;
    material.addEventListener('dispose', () => map.dispose());
  }
  const finish = (o: T.Mesh, kind: Finish, swatch = PRIMARY) => {
    const g = o.geometry,
      positions = g.getAttribute('position'),
      uv = g.getAttribute('uv');
    const data = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
    o.castShadow = false;
    const floor = kind === Finish.Floor,
      wall = kind === Finish.Wall;
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i),
        py = positions.getY(i);
      const x = floor || wall ? px * Math.cos(o.rotation.y) + o.position.x : px;
      data.setXYZ(i, x, wall ? py + o.position.y : py, kind);
      if (kind === Finish.Sign) {
        const u = FACE.left + (FACE.right - FACE.left) * uv.getX(i);
        const v = FACE.bottom + (FACE.top - FACE.bottom) * uv.getY(i);
        uv.setXY(i, u / WIDTH, 1 - (id * ROW + v) / HEIGHT);
      } else uv.setXY(i, swatch / WIDTH, 1 - ((id + 0.5) * ROW) / HEIGHT);
    }
    g.setAttribute('garageLocal', data);
    return o;
  };
  const sign = (x: number, y: number, width: number, h: number) => {
    const panel = mesh(root, new T.PlaneGeometry(width, h), material, x, y, 0);
    panel.rotation.y = -Math.PI / 2;
    panel.name = 'Backlit garage ' + garageIdentity(id).number;
    finish(panel, Finish.Sign);
  };
  root.userData.garageIdentity = garageIdentity(id);
  // Clear under the lip down to 3.02 m. Do not lower the roller door.
  box(root, m.steel, -6.694, 3.475, 0, 0.224, 0.86, 7.985);
  box(root, m.cladding, -6.75, 3.94, 0, 0.37, 0.07, 8.067);
  box(root, m.interior, -6.749, 3.064, 0, 0.294, 0.079, 7.99);
  sign(-6.815, 3.492, 7.888, 0.764);
  sign(6.081, 2.379, 6.324, 0.615);
  for (const side of [-1, 1]) {
    // Side returns and rolled-edge roller guides.
    finish(box(root, material, -6.66, 1.54, side * 4.124, 0.066, 2.937, 0.142), Finish.Paint);
    finish(
      box(root, material, -6.698, 0.72, side * 4.124, 0.018, 0.159, 0.148),
      Finish.Paint,
      ACCENT,
    );
    finish(box(root, material, -6.79, 3.017, side * 2.13, 0.103, 0.031, 3.285), Finish.Light);
    const wall = mesh(root, new T.PlaneGeometry(11.97, 3.29), material, -0.24, 1.724, side * 3.937);
    if (side > 0) wall.rotation.y = Math.PI;
    finish(wall, Finish.Wall);
    const z = side * 2.9;
    finish(box(root, material, -0.91, 3.389, z, 6.972, 0.034, 0.103), Finish.Light);
    finish(box(root, material, 2.081, 1.245, z, 0.048, 0.193, 1.043), Finish.Paint);
    // Removable lockers with recessed lower kick plates and slim pulls.
    if ((side > 0 ? 1 : 0) !== id % 3) {
      box(root, m.interior, 5.485, 0.149, z, 1.05, 0.177, 1.312);
      box(root, m.steel, 5.485, 1.319, z, 1.055, 2.211, 1.309);
      for (const door of [-1, 1]) {
        finish(
          box(root, material, 4.936, 1.319, z + door * 0.327, 0.071, 2.158, 0.626),
          Finish.Paint,
          door === 1 ? PRIMARY : SECONDARY,
        );
        box(root, m.cladding, 4.871, 1.286, z + door * 0.11, 0.061, 0.461, 0.037);
      }
    }
  }
  const floor = mesh(root, new T.PlaneGeometry(12.411, 7.857), material, -0.19, 0.056, 0);
  floor.rotation.x = -Math.PI / 2;
  finish(floor, Finish.Floor);
}
