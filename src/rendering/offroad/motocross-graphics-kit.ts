import * as T from 'three';
import { canvasTexture } from '../geometry.ts';
import type { RiderColours, RiderDetail } from '../rider.ts';

// Pixel rectangles in the original artwork, measured from the top left. The
// printed faces and their unprinted reverse sides share one material at every LOD.
const PANELS = {
  shroud: [0, 0, 512, 512],
  fender: [512, 0, 256, 512],
  guard: [768, 0, 128, 512],
  bar: [896, 0, 128, 384],
  handguard: [896, 384, 128, 96],
  blank: [896, 480, 28, 32],
  handguardLiner: [924, 480, 100, 32],
} as const;
type Panel = keyof typeof PANELS;

/** Each tile has a four-pixel gutter. Even the plain return retains a 2D
 * footprint for anisotropic sampling. The tail reads toward the rear tip. */
export function mapMxKitPanel(
  geometry: T.BufferGeometry,
  panel: Panel,
  printed: (index: number) => boolean,
  reverse = false,
  lined?: (index: number) => boolean,
) {
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const [x, y, w, h] = PANELS[printed(i) ? panel : lined?.(i) ? 'handguardLiner' : 'blank'];
    const u = T.MathUtils.clamp(uv.getX(i), 0, 1);
    const v = T.MathUtils.clamp(uv.getY(i), 0, 1);
    uv.setXY(i, (x + 4 + u * (w - 8)) / 1024, 1 - (y + 4 + (reverse ? v : 1 - v) * (h - 8)) / 512);
  }
  return geometry;
}

/** Original die-cut graphics. All the plastics of a machine use this sheet,
 * including the bar cover. The middle and distant models use smaller mips
 * of the same design so opponents keep their team identity on long shots. */
export function mxKitTexture(colours: RiderColours, model: string, detail: RiderDetail) {
  const scale = detail === 'high' ? 1 : detail === 'mid' ? 0.5 : 0.25;
  const ink = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;
  const base = ink(colours.primary),
    dark = ink(colours.secondary),
    accent = ink(colours.accent);
  const paper = '#ebe9dc',
    charcoal = '#212329';
  const size = model === 'mx250' ? '250' : '450';
  const pattern = colours.team?.pattern ?? 'sweep',
    teamName = colours.team?.title ?? 'MOTOBOUND';
  const texture = canvasTexture(1024 * scale, 512 * scale, (c) => {
    c.scale(scale, scale);
    c.fillStyle = base;
    c.fillRect(0, 0, 1024, 512);
    const polygon = (fill: string, points: readonly number[]) => {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      c.closePath();
      c.fill();
    };
    const tile = (panel: Panel, draw: () => void) => {
      const [x, y, w, h] = PANELS[panel];
      c.save();
      c.translate(x, y);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      draw();
      c.restore();
    };
    tile('shroud', () => {
      // The lower duct and the intake shoulder remain exposed when
      // the rider squeezes the shroud. Step the cut lines around them.
      polygon(dark, [0, 7, 242, 23, 155, 102, 91, 107, 0, 193]);
      polygon(accent, [0, 20, 218, 26, 161, 42, 0, 37]);
      polygon(paper, [11, 204, 101, 114, 152, 109, 81, 137]);
      polygon(dark, [0, 260, 156, 162, 293, 125, 145, 185]);
      polygon(dark, [61, 389, 179, 403, 289, 345, 211, 422, 80, 500]);
      polygon(accent, [94, 437, 174, 412, 115, 462, 51, 470]);
      // Tonal screened print under the opaque die-cut team vinyl.
      c.save();
      c.globalAlpha = 0.32;
      for (let i = 0; i < 11; i++) {
        const x = 56 + 14 * i;
        polygon(dark, [x, 179, x + 9, 179, x + 91, 58 + i * 6, x + 87, 58 + i * 6]);
        polygon(paper, [x, 355, x + 7, 355, x + 31, 525 - i * 10, x + 27, 525 - i * 10]);
      }
      c.restore();
      if (pattern === 'arrow') {
        polygon(paper, [0, 183, 175, 120, 278, 167, 512, 42, 512, 304, 243, 379, 113, 328, 0, 376]);
        polygon(dark, [0, 220, 173, 147, 273, 193, 512, 65, 512, 246, 238, 347, 112, 299, 0, 351]);
        polygon(accent, [0, 237, 107, 191, 154, 212, 72, 210, 0, 252]);
        polygon(accent, [304, 178, 449, 93, 412, 143, 512, 102, 405, 165, 422, 132]);
      } else if (pattern === 'split') {
        polygon(paper, [0, 73, 184, 132, 0, 472]);
        polygon(dark, [0, 477, 185, 126, 512, 129, 512, 261, 205, 337, 86, 512, 0, 512]);
        polygon(accent, [47, 487, 205, 158, 512, 153, 512, 171, 216, 177, 73, 481]);
      } else if (pattern === 'minimal') {
        polygon(dark, [55, 221, 424, 126, 441, 244, 77, 350]);
        polygon(accent, [61, 350, 441, 245, 441, 255, 60, 361]);
      } else {
        polygon(paper, [0, 265, 174, 262, 369, 110, 512, 85, 512, 266, 273, 329, 158, 409, 0, 407]);
        polygon(dark, [0, 289, 178, 279, 370, 134, 512, 113, 512, 233, 305, 286, 158, 385, 0, 381]);
        polygon(accent, [80, 304, 196, 284, 386, 153, 509, 135, 447, 164, 370, 177, 190, 300]);
      }
      c.save();
      c.translate(224, 263);
      c.rotate(-0.29);
      c.textAlign = 'center';
      c.font = 'italic 900 64px "Saira Variable", sans-serif';
      c.fillStyle = paper;
      c.lineJoin = 'round';
      c.lineWidth = 7;
      c.strokeStyle = charcoal;
      c.strokeText('MX', -67, 0, 94);
      c.strokeText(size, 31, 0, 125);
      c.fillText('MX', -67, 0, 94);
      c.fillText(size, 31, 0, 125);
      c.font = '800 18px "Saira Variable", sans-serif';
      c.fillText(teamName, 2, 24, 184);
      c.restore();
    });
    tile('fender', () => {
      // The arrow sweeps around the crown. A strip of moulded plastic stays
      // visible on either side, even at the wider rear shoulder.
      for (const side of [-1, 1]) {
        c.save();
        c.translate(128, 0);
        c.scale(side, 1);
        polygon(dark, [7, 68, 52, 119, 102, 131, 116, 431, 78, 369, 63, 248, 28, 155]);
        polygon(paper, [10, 76, 58, 136, 99, 149, 103, 171, 51, 151]);
        polygon(accent, [60, 176, 98, 190, 104, 300, 88, 264, 84, 207]);
        for (let i = 0; i < 8; i++) {
          const y = 264 + 13 * i;
          polygon(i < 3 ? paper : accent, [78 + i, y, 103, y + 27, 106, y + 35, 80 + i, y + 9]);
        }
        polygon(dark, [4, 249, 24, 171, 17, 392, 6, 479]);
        polygon(paper, [11, 286, 20, 222, 15, 367, 11, 417]);
        c.restore();
      }
      // Carry the shoulder pinstripes around the nose; the rider sees this
      // upper end of the atlas beyond the number plate from the cockpit.
      polygon(dark, [15, 8, 57, 12, 128, 63, 199, 12, 241, 8, 160, 81, 128, 107, 97, 81]);
      polygon(paper, [41, 13, 62, 15, 128, 67, 194, 15, 215, 13, 128, 81]);
      polygon(accent, [67, 25, 93, 41, 128, 68, 163, 41, 189, 25, 128, 76]);
      if (pattern === 'arrow') {
        for (const y of [255, 310, 359])
          polygon(paper, [36, y, 128, y + 38, 220, y, 204, y + 21, 128, y + 55, 52, y + 21]);
      } else if (pattern === 'split') {
        polygon(paper, [141, 112, 168, 129, 143, 482, 121, 473]);
        polygon(accent, [132, 184, 139, 175, 119, 450, 112, 467]);
      }
      c.fillStyle = paper;
      c.font = 'italic 900 27px "Saira Variable", sans-serif';
      c.textAlign = 'center';
      c.fillText(size, 128, 212, 55);
    });
    tile('guard', () => {
      polygon(paper, [8, 82, 118, 47, 118, 406, 28, 469]);
      polygon(dark, [9, 117, 117, 78, 116, 372, 32, 437]);
      polygon(accent, [2, 352, 120, 261, 118, 283, 7, 375]);
      for (let i = 0; i < 5; i++) {
        const y = i * 12;
        polygon(i < 3 ? accent : paper, [25, 393 + y, 109, 323 + y, 110, 329 + y, 28, 403 + y]);
      }
      c.translate(78, 219);
      c.rotate(-Math.PI / 2);
      c.font = 'italic 900 25px "Saira Variable", sans-serif';
      c.textAlign = 'center';
      c.fillStyle = paper;
      c.fillText(teamName, 0, 0, 170);
    });
    tile('handguard', () => {
      polygon(paper, [0, 58, 34, 66, 88, 45, 126, 20, 128, 28, 87, 62, 37, 81, 0, 76]);
      polygon(dark, [0, 62, 35, 71, 87, 52, 128, 25, 128, 33, 86, 68, 31, 86, 0, 79]);
      polygon(accent, [16, 75, 38, 77, 67, 68, 54, 76, 34, 82]);
    });
    tile('handguardLiner', () => {
      // Co-moulded dark rubber under the vent flanges and at the exposed
      // outer hook. The strip is a cue for the lid's depth from the bars.
      polygon(dark, [0, 28, 8, 19, 38, 18, 84, 12, 97, 4, 100, 8, 100, 32, 0, 32]);
      polygon(charcoal, [10, 26, 29, 21, 73, 18, 64, 26]);
      polygon(accent, [16, 24, 37, 21, 69, 18, 49, 22]);
      polygon(dark, [0, 8, 19, 6, 61, 8, 85, 4, 78, 8, 31, 10]);
      for (let k = 0; k < 4; k++) {
        const x = 67 + 4 * k;
        polygon(k < 2 ? paper : base, [x, 19, x + 2, 18, x + 5, 25, x + 3, 25]);
      }
    });
    tile('bar', () => {
      c.fillStyle = charcoal;
      c.fillRect(0, 0, 128, 384);
      for (const y of [22, 350]) {
        c.fillStyle = accent;
        c.fillRect(3, y, 122, 5);
        c.fillStyle = base;
        c.fillRect(3, y + 7, 122, 8);
      }
      // Folded vinyl closure behind the crossbar. The three seam rows
      // share the cover's cylindrical UVs and stay clear of the wordmark.
      for (const x of [8, 14, 113]) {
        c.fillStyle = '#373a40';
        c.fillRect(x, 4, 2, 376);
        c.fillStyle = '#5d6265';
        for (let y = 4; y < 378; y += 6) c.fillRect(x, y, 1, 3);
      }
      c.translate(65, 192);
      c.rotate(-Math.PI / 2);
      c.fillStyle = paper;
      c.textAlign = 'center';
      c.font = 'italic 900 33px "Saira Variable", sans-serif';
      c.fillText(teamName, 0, 12, 252);
    });
  }, { willReadFrequently: true });
  texture.name = `${model} die-cut racing plastics (${detail})`;
  return texture;
}
