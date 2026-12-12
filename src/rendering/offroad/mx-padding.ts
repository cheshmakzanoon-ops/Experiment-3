import * as T from 'three';
import { Random, clamp } from '../../core/math.ts';
import { mxAuthoredGeometry } from './authored-kit.ts';

const WIDTH = 512,
  HEIGHT = 256,
  GUTTER = 4;
const PANELS = [
  { x: 0, y: 0, w: WIDTH, h: 128, metresX: 2.1, metresY: 0.58 }, // side
  { x: 0, y: 128, w: 384, h: 128, metresX: 2.1, metresY: 0.68 }, // crown
  { x: 384, y: 128, w: 128, h: 128, metresX: 0.68, metresY: 0.58 }, // end
] as const;

/** Shape the foam over the original cage. Two tie-downs indent the top
 * and long faces, the free ends roll over, and the lower skirt stays wide
 * for its six ground-fit morphs. Keep the three axis extrema unchanged. */
function tensionCover(g: T.BufferGeometry) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  function shape(x: number, y: number, z: number, out: T.Vector3) {
    const free = T.MathUtils.smoothstep(y, -0.267, -0.025);
    const end = Math.abs(z) / 1.05;
    const across = Math.abs(x) / 0.34;
    const shoulder = Math.max(0, y) / 0.29;
    const strap = Math.exp(-(((Math.abs(z) - 0.7) / 0.132) ** 2));
    const tuck = 0.103 * shoulder ** 2.8 + 0.121 * end ** 4 + 0.08 * strap;
    const fall = 0.036 * across ** 3 + 0.031 * end ** 3 + 0.032 * strap;
    return out.set(
      x * (1 - free * tuck),
      y - shoulder * fall,
      z + free * (0.127 * Math.sin(Math.PI * z / 1.05) -
        Math.sign(z) * end ** 6 * (0.042 * across ** 3 + 0.036 * shoulder ** 2)),
    );
  }
  // The cage has split vertices for UVs. Transform the continuous authored
  // normals by the local inverse transpose to keep the six panels joined.
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const v = new T.Vector3(), normal = new T.Matrix3(), e = 1e-4;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    shape(x, y, z, v);
    p.setXYZ(i, v.x, v.y, v.z);
    shape(x + e, y, z, a).sub(v);
    shape(x, y + e, z, b).sub(v);
    shape(x, y, z + e, c).sub(v);
    normal.set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert().transpose();
    v.fromBufferAttribute(n, i).applyNormalMatrix(normal);
    n.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

/** Keep the Blender cage. Its six UV islands each use the
 * full square. Give the two long sides, crown/base and end gussets their own
 * cut of cloth. Split a UV vertex only when two panels actually share it. */
export function mxPaddingGeometry(finish: 'race' | 'post' = 'race') {
  const g = mxAuthoredGeometry('safety-pad', 'mid');
  if (finish === 'race') tensionCover(g);
  const position = g.getAttribute('position'),
    normal = g.getAttribute('normal'),
    uv = g.getAttribute('uv');
  const source = g.index!,
    positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const variants = new Map<number, number>();
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let face = 0; face < source.count; face += 3) {
    const ia = source.getX(face),
      ib = source.getX(face + 1),
      ic = source.getX(face + 2);
    a.fromBufferAttribute(position, ia);
    b.fromBufferAttribute(position, ib).sub(a);
    c.fromBufferAttribute(position, ic).sub(a);
    b.cross(c);
    const x = Math.abs(b.x),
      y = Math.abs(b.y),
      z = Math.abs(b.z);
    const panel = finish === 'post' ? 1 : x > y && x > z ? 0 : y > z ? 1 : 2,
      tile = PANELS[panel];
    for (const i of [ia, ib, ic]) {
      const key = i * 3 + panel;
      let index = variants.get(key);
      if (index === undefined) {
        index = positions.length / 3;
        variants.set(key, index);
        positions.push(position.getX(i), position.getY(i), position.getZ(i));
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        const u = uv.getX(i);
        // Align the two compressed rows of the cage with the printed
        // straps on both long sides and the crown.
        const cloth = finish === 'race' && panel !== 2
          ? u + 0.065 * Math.sin(2 * Math.PI * (u - 0.5))
          : u;
        uvs.push(
          (tile.x + GUTTER + cloth * (tile.w - 2 * GUTTER)) / WIDTH,
          1 - (tile.y + GUTTER + (1 - uv.getY(i)) * (tile.h - 2 * GUTTER)) / HEIGHT,
        );
      }
      indices.push(index);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

function paddingPrint(pale: boolean) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Motocross canvas padding requires a 2D canvas');
  const random = new Random(pale ? 1003 : 1002);
  const base = pale ? '#dbd5c0' : '#183337',
    ink = pale ? '#203036' : '#eee8d8',
    tape = pale ? '#e55e22' : '#ea752d';
  PANELS.forEach((tile, panel) => {
    c.save();
    c.translate(tile.x, tile.y);
    c.beginPath();
    c.rect(0, 0, tile.w, tile.h);
    c.clip();
    c.fillStyle = base;
    c.fillRect(0, 0, tile.w, tile.h);
    const x = GUTTER,
      y = GUTTER,
      w = tile.w - 2 * x,
      h = tile.h - 2 * y;
    c.translate(x, y);
    c.strokeStyle = pale ? '#aba896' : '#4c5950';
    c.lineWidth = 2;
    c.strokeRect(w * 0.035, h * 0.075, w * 0.93, h * 0.85);
    c.lineWidth = 0.9;
    c.setLineDash([2.5, 2]);
    c.strokeRect(w * 0.038, h * 0.094, w * 0.924, h * 0.812);
    c.setLineDash([]);
    if (panel !== 2) {
      // Reflective fabric on opposite ends wraps up over the crown. Wider
      // than the logo, it stays visible at the far end of a rhythm lane.
      for (const sign of [-1, 1]) {
        c.save();
        c.translate(sign < 0 ? w : 0, 0);
        c.scale(sign, 1);
        c.fillStyle = sign > 0 ? tape : ink;
        c.beginPath();
        c.moveTo(-x, -y);
        c.lineTo(w * 0.22, -y);
        c.lineTo(w * 0.066, h + y);
        c.lineTo(-x, h + y);
        c.fill();
        c.fillStyle = sign > 0 ? ink : tape;
        c.beginPath();
        c.moveTo(-x, h * 0.68);
        c.lineTo(w * 0.143, -y);
        c.lineTo(w * 0.095, -y);
        c.lineTo(-x, h * 0.43);
        c.fill();
        c.restore();
      }
    }
    if (panel === 0) {
      // The visible long faces carry the event print. Leave both end caps
      // and the top panel free of stretched duplicates of the wordmark.
      c.save();
      c.translate(w * 0.5, h * 0.6);
      c.transform(1, 0, -0.23, 1, 0, 0);
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.font = '900 53px "Saira Variable", sans-serif';
      c.fillText('MOTOBOUND', 0, 0, w * 0.647);
      c.fillStyle = tape;
      c.fillRect(-w * 0.313, 5, w * 0.21, 6);
      c.fillStyle = ink;
      c.fillRect(-w * 0.091, 5, w * 0.404, 3);
      c.restore();
    }
    if (panel === 1) {
      c.save();
      c.translate(w * 0.5, h * 0.5);
      c.transform(1, 0, -0.56, 1, 0, 0);
      for (let bar = -2; bar <= 2; bar++) {
        c.fillStyle = !bar ? tape : ink;
        c.fillRect(bar * w * 0.052 - w * 0.017, -0.27 * h, w * 0.034, 0.54 * h);
      }
      c.restore();
    }
    const bands = panel < 2 ? [0.11, 0.89] : [];
    for (const u of bands) {
      c.fillStyle = pale ? '#374041' : '#172426';
      c.fillRect((u - 0.016) * w, 0, 0.032 * w, h);
      c.strokeStyle = pale ? '#bbb7a4' : '#657065';
      c.setLineDash([2, 2]);
      for (const edge of [-0.011, 0.011]) {
        c.beginPath();
        c.moveTo((u + edge) * w, 0);
        c.lineTo((u + edge) * w, h);
        c.stroke();
      }
      c.setLineDash([]);
    }
    if (panel === 2) {
      // Folded webbing handle and two reinforcement boxes on the end gusset.
      c.fillStyle = pale ? '#938f7f' : '#26332e';
      c.fillRect(w * 0.23, h * 0.36, w * 0.54, h * 0.12);
      c.strokeStyle = pale ? '#cac6b6' : '#6d766b';
      for (const at of [0.23, 0.66]) {
        c.strokeRect(w * at, h * 0.35, w * 0.11, h * 0.14);
        c.beginPath();
        c.moveTo(w * at, h * 0.35);
        c.lineTo(w * (at + 0.11), h * 0.49);
        c.moveTo(w * at, h * 0.49);
        c.lineTo(w * (at + 0.11), h * 0.35);
        c.stroke();
      }
    }
    // Damp earth darkens the portion touching the soil. Scrapes on the
    // crown are sparse, while the bottom edges carry a heavier spray.
    if (panel !== 1) {
      // Wicking follows the lower hem, including the shaded gussets.
      for (let j = 0; j < 16; j++) {
        c.fillStyle = 'rgba(43,31,23,' + (0.16 + j * 0.018).toFixed(3) + ')';
        c.fillRect(-x, h * 0.74 + j * 2, tile.w, 2);
      }
    }
    const count = panel === 0 ? 930 : 320;
    for (let i = 0; i < count; i++) {
      const px = random.next() * w,
        py = (panel === 1 ? random.next() : Math.sqrt(random.next())) * h;
      c.fillStyle =
        'rgba(53,38,23,' +
        ((panel === 1 ? 0.045 : 0.34 * (py / h) ** 2) * (0.2 + random.next())).toFixed(3) +
        ')';
      c.beginPath();
      c.ellipse(
        px,
        py,
        0.6 + random.next() ** 3 * 12,
        0.35 + random.next() * 2.2,
        random.next() - 0.5,
        0,
        2 * Math.PI,
      );
      c.fill();
    }
    c.restore();
  });
  const map = new T.CanvasTexture(canvas);
  map.name = 'MX safety padding panel print';
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Bake the sewing, handle stand-off and fabric wrinkles in panel metres.
 * The same height field shapes highlights on the printed sides and blank
 * ends. Only the surface maps change, so rain, floodlights and shadows all
 * light the same solid mesh that defines the edge of the course. */
function paddingSurface() {
  const normal = new Uint8Array(WIDTH * HEIGHT * 4);
  const rough = new Uint8Array(WIDTH * HEIGHT * 2);
  PANELS.forEach((tile, panel) => {
    const { w, h } = tile;
    const scaleX = tile.metresX / (w - 2 * GUTTER),
      scaleY = tile.metresY / (h - 2 * GUTTER);
    const heights = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = clamp((x - GUTTER) / (w - 2 * GUTTER), 0, 1),
          v = clamp((y - GUTTER) / (h - 2 * GUTTER), 0, 1);
        const edge = Math.min(
          Math.abs(Math.min(u, 1 - u) - 0.035) * tile.metresX,
          Math.abs(Math.min(v, 1 - v) - 0.075) * tile.metresY,
        );
        const hem = Math.exp(-((edge / 0.007) ** 2));
        const web =
          panel < 2
            ? 1 - T.MathUtils.smoothstep(Math.abs(Math.min(u, 1 - u) - 0.11), 0.013, 0.018)
            : 0;
        const handle =
          panel === 2
            ? T.MathUtils.smoothstep(u, 0.221, 0.247) *
              (1 - T.MathUtils.smoothstep(u, 0.753, 0.779)) *
              T.MathUtils.smoothstep(v, 0.344, 0.373) *
              (1 - T.MathUtils.smoothstep(v, 0.467, 0.494))
            : 0;
        // The cover is tight below the retaining straps; creases fan out
        // near each corner and fade over the broad, tensioned centre.
        const nearEnd = 1 - T.MathUtils.smoothstep(Math.min(u, 1 - u), 0.02, 0.33);
        const crease = Math.sin(43 * v + 24 * Math.min(u, 1 - u) + 3.6 * Math.sin(v * 5)) * nearEnd;
        const tension = Math.abs(Math.min(u, 1 - u) - 0.11);
        // The tie-down sinks into foam, raising cloth ridges on either
        // side. The straps span both the long faces and top panel.
        const compression = panel < 2 ? Math.exp(-((tension / 0.043) ** 2)) : 0;
        const gather = Math.sin(36 * v + 73 * tension + 3 * Math.sin(6 * v + u * 8));
        const fold = compression * (0.011 + 0.003 * gather);
        const fibre = Math.sin(x * 1.72 + 0.7 * Math.sin(y * 1.34)) * Math.cos(y * 1.34);
        heights[y * w + x] =
          0.0024 * hem +
          0.0026 * web +
          0.009 * handle - fold +
          (1 - web) * (0.0031 * crease + 0.0004 * fibre);
        const k = ((HEIGHT - 1 - tile.y - y) * WIDTH + tile.x + x) * 2;
        rough[k + 1] = Math.round(204 + 18 * web + 7 * fibre + (panel === 1 ? -12 : 18 * v * v));
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const l = Math.max(0, x - 1),
          r = Math.min(w - 1, x + 1);
        const t = Math.max(0, y - 1),
          b = Math.min(h - 1, y + 1);
        const dx = (heights[y * w + r] - heights[y * w + l]) / ((r - l) * scaleX);
        // V points upward in the authored UVs, y grows down the canvas.
        const dy = (heights[t * w + x] - heights[b * w + x]) / ((b - t) * scaleY);
        const inv = 1 / Math.hypot(dx, dy, 1);
        const k = ((HEIGHT - 1 - tile.y - y) * WIDTH + tile.x + x) * 4;
        normal[k] = Math.round(127.5 * (1 - dx * inv));
        normal[k + 1] = Math.round(127.5 * (1 - dy * inv));
        normal[k + 2] = Math.round(127.5 * (1 + inv));
        normal[k + 3] = 255;
      }
  });
  return { normal, rough };
}

// Both colourways and the SX dividers use the same cut and surface finish.
// Share CPU pixels; each material owns and disposes its own texture handles.
let surface: ReturnType<typeof paddingSurface> | undefined;
export function mxPaddingMaterial(pale = false) {
  const map = paddingPrint(pale);
  surface ??= paddingSurface();
  const weave = new T.DataTexture(surface.normal, WIDTH, HEIGHT);
  const roughness = new T.DataTexture(surface.rough, WIDTH, HEIGHT, T.RGFormat);
  for (const texture of [weave, roughness]) {
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  return new T.MeshStandardMaterial({
    name: 'MX stitched and scuffed canvas padding',
    color: map ? 0xffffff : pale ? 0xc4bda7 : 0x344541,
    map,
    roughness: 1,
    roughnessMap: roughness,
    normalMap: weave,
  });
}
