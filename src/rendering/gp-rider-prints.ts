import { drawGpEquipment } from './gp-equipment-print.ts';
import { GP_LUMBAR_PLEATS } from './gp-rider-suit.ts';
import { canvasTexture } from './geometry.ts';
import { type LiveryScheme } from './car-livery.ts';
import { BRAND_ART, drawMark, drawWordmark, fitHeight, type Brand } from './studio/brand-atlas.ts';
import type { RiderColours } from './rider.ts';

const chalk = '#e2e5dc';
const hide = '#1c2026';
const rubber = '#181b20';
const hex = (value: number) => '#' + value.toString(16).padStart(6, '0');

function badge(c: CanvasRenderingContext2D, partner: Brand, x: number, y: number, w: number, h: number) {
  // The suit loft winds towards its front, so outside-facing type runs toward decreasing U.
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  drawMark(c, { ...BRAND_ART[partner], ink: chalk }, -w / 2, -h / 2, w, h);
  c.restore();
}

/** The torso wrap runs from the right seam across the chest, left flank and
 * airbag back to the same seam. The pale saddle stops short of the number
 * and the lower back expands into the seat of the one-piece leathers. */
export function gpTorsoPrint(colours: RiderColours, number: number, team: LiveryScheme) {
  return canvasTexture(1024, 512, c => {
    c.fillStyle = hex(colours.primary);
    c.fillRect(0, 0, 1024, 512);
    // Armhole gussets and the return under the ribs. Include the cut at both ends of U.
    for (const x of [0, 512, 1024]) {
      c.save();
      c.translate(x, 0);
      c.beginPath();
      c.moveTo(-87, 19);
      c.bezierCurveTo(-120, 85, -59, 142, -59, 212);
      c.bezierCurveTo(-62, 296, -108, 363, -142, 433);
      c.quadraticCurveTo(-104, 408, -54, 393);
      c.lineTo(0, 462);
      c.lineTo(54, 393);
      c.quadraticCurveTo(103, 408, 142, 433);
      c.bezierCurveTo(94, 339, 63, 287, 59, 212);
      c.bezierCurveTo(60, 132, 119, 77, 87, 19);
      c.closePath();
      c.fillStyle = hex(colours.secondary);
      c.fill();
      for (const sign of [-1, 1]) {
        c.save();
        c.scale(sign, 1);
        c.beginPath();
        c.moveTo(74, 88);
        c.bezierCurveTo(65, 144, 41, 176, 49, 236);
        c.quadraticCurveTo(51, 289, 92, 350);
        c.bezierCurveTo(63, 277, 48, 240, 62, 184);
        c.closePath();
        c.fillStyle = hex(colours.accent);
        c.fill();
        c.restore();
      }
      c.restore();
    }
    for (const mid of [256, 768]) {
      c.save();
      c.translate(mid, 0);
      // The two shoulders carry light hide that flows toward the collar. A narrow
      // coloured return keeps the armhole distinct when the rider is tucked.
      for (const sign of [-1, 1]) {
        c.save();
        c.scale(sign, 1);
        c.beginPath();
        c.moveTo(42, 0);
        c.lineTo(206, 0);
        c.bezierCurveTo(222, 35, 192, 89, 158, 131);
        c.bezierCurveTo(136, 157, 125, 192, 125, 217);
        c.quadraticCurveTo(109, 175, 119, 149);
        c.bezierCurveTo(151, 82, 111, 48, 42, 15);
        c.closePath();
        c.fillStyle = chalk;
        c.fill();
        c.beginPath();
        c.moveTo(180, 27);
        c.bezierCurveTo(177, 66, 157, 84, 143, 104);
        c.strokeStyle = hex(colours.primary);
        c.lineWidth = 4;
        c.stroke();
        c.restore();
      }
      // Double-seat leather extends right across the opening, including
      // the two leg cutouts, and continues down each thigh.
      c.beginPath();
      c.moveTo(-256, 389);
      c.bezierCurveTo(-149, 404, -149, 345, 0, 344);
      c.bezierCurveTo(149, 345, 149, 404, 256, 389);
      c.lineTo(256, 512);
      c.lineTo(-256, 512);
      c.closePath();
      c.fillStyle = hide;
      c.fill();
      c.strokeStyle = '#46494d';
      c.lineWidth = 1.5;
      c.stroke();
      if (mid === 768) {
        // The number sits below the crest, on one unbroken leather
        // insert. Side cuts lead over both shoulders to the sleeve caps.
        c.beginPath();
        c.moveTo(0, 24);
        c.bezierCurveTo(96, 27, 114, 66, 100, 137);
        c.lineTo(83, 204);
        c.lineTo(0, 220);
        c.lineTo(-83, 204);
        c.lineTo(-100, 137);
        c.bezierCurveTo(-114, 66, -96, 27, 0, 24);
        c.fillStyle = rubber;
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = '#54575d';
        c.stroke();
        for (const sign of [-1, 1]) {
          c.save();
          c.scale(sign, 1);
          c.beginPath();
          c.moveTo(33, 43);
          c.quadraticCurveTo(115, 58, 94, 143);
          c.lineTo(83, 164);
          c.bezierCurveTo(91, 114, 90, 68, 33, 43);
          c.closePath();
          c.fillStyle = hex(colours.accent);
          c.fill();
          c.beginPath();
          c.moveTo(18, 219);
          c.lineTo(84, 207);
          c.lineTo(124, 168);
          c.lineTo(133, 182);
          c.lineTo(94, 211);
          c.closePath();
          c.fillStyle = chalk;
          c.fill();
          c.beginPath();
          c.moveTo(0, 319);
          c.lineTo(117, 306);
          c.lineTo(155, 234);
          c.lineTo(170, 240);
          c.lineTo(139, 349);
          c.lineTo(0, 338);
          c.closePath();
          c.fillStyle = hide;
          c.fill();
          c.beginPath();
          c.moveTo(23, 320);
          c.lineTo(119, 310);
          c.lineTo(113, 320);
          c.closePath();
          c.fillStyle = hex(colours.accent);
          c.fill();
          c.restore();
        }
        badge(c, team.partners[1], 0, 90, 104, 23);
        // Transverse concertina above the seat. The bend shortens each rib
        // toward the hip and leaves an uninterrupted central sponsor panel.
        const pleats = GP_LUMBAR_PLEATS;
        for (let i = 0; i < pleats.count; i++) {
          const w = pleats.width + Math.sin(i / (pleats.count - 1) * Math.PI) * pleats.flare,
            y = pleats.first + i * pleats.pitch,
            rise = pleats.curve * w * w;
          c.beginPath();
          c.moveTo(-w, y + rise);
          c.quadraticCurveTo(0, y - rise, w, y + rise);
          c.strokeStyle = i === 0 ? '#515355' : '#32373d';
          c.lineWidth = 3;
          c.stroke();
        }
        const digits = String(number).padStart(2, '0');
        c.save();
        c.scale(-1, 1);
        const style = { weight: .22, slant: .14, width: 1.04, tracking: .08 };
        const h = fitHeight(digits, 138, 72, style);
        c.strokeStyle = rubber;
        drawWordmark(c, digits, 0, 157, h, { ...style, weight: .37 });
        c.strokeStyle = chalk;
        drawWordmark(c, digits, 0, 157, h, style);
        c.restore();
      } else {
        c.fillStyle = rubber;
        c.fillRect(-3, 48, 6, 418);
        c.fillStyle = '#9b9da0';
        for (let y = 55; y < 451; y += 6) c.fillRect(-2, y, 4, 1.8);
      }
      // Ink transfers follow the dyed hide, without a rectangular background.
      badge(c, team.title, 0, mid === 768 ? 245 : 169, 227, 49);
      badge(c, team.partners[0], -64, 290, 102, 28);
      badge(c, team.partners[1], 64, 290, 102, 28);
      c.restore();
    }
  });
}

/** A single existing texture contains two complete cylindrical wraps. The
 * first 512px are a sleeve, the second a trouser leg. V=0 is the armhole
 * or hip and V=1 is the cuff. All cut edges meet at the wrap seam. */
export function gpLimbPrint(colours: RiderColours, team: LiveryScheme) {
  return canvasTexture(1024, 512, c => {
    c.save();
    c.scale(1, 0.75);
    for (const sleeve of [true, false]) {
      c.save();
      c.translate(sleeve ? 0 : 512, 0);
      c.beginPath();
      c.rect(0, 0, 512, 512);
      c.clip();
      c.fillStyle = hex(colours.primary);
      c.fillRect(0, 0, 512, 512);
      for (const x of [0, 256, 512]) {
        c.save();
        c.translate(x, 0);
        c.beginPath();
        c.moveTo(-79, 512);
        c.bezierCurveTo(-59, 443, -101, 380, -88, 324);
        c.bezierCurveTo(-80, 278, -49, 267, -47, 218);
        c.quadraticCurveTo(-44, 144, -63, 83);
        c.lineTo(-54, 0);
        c.lineTo(32, 0);
        c.bezierCurveTo(18, 108, 51, 200, 71, 251);
        c.bezierCurveTo(92, 303, 57, 380, 82, 512);
        c.closePath();
        c.fillStyle = hex(colours.secondary);
        c.fill();
        // A narrow return runs in two pieces either side of the joint.
        // The flexible crook stays clean under full brake or lean.
        c.beginPath();
        c.moveTo(-52, sleeve ? 414 : 438);
        c.bezierCurveTo(-55, 364, -28, 306, 18, 263);
        c.quadraticCurveTo(-1, 309, -12, 336);
        c.lineTo(-31, 361);
        c.closePath();
        c.fillStyle = chalk;
        c.fill();
        c.beginPath();
        c.moveTo(5, 218);
        c.bezierCurveTo(-10, 161, -17, 120, -11, 55);
        c.lineTo(-38, 105);
        c.lineTo(-25, 216);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(-64, 401);
        c.bezierCurveTo(-65, 341, -27, 291, -16, 274);
        c.strokeStyle = hex(colours.accent);
        c.lineWidth = sleeve ? 5 : 7;
        c.stroke();
        // Reinforcement stitched over the outer crook. This follows
        // both sides of the hinge even at full elbow or knee flexion.
        c.beginPath();
        c.moveTo(-59, 318);
        c.bezierCurveTo(-51, 239, -46, 204, 8, 196);
        c.bezierCurveTo(48, 215, 60, 287, 24, 298);
        c.quadraticCurveTo(-22, 309, -59, 318);
        c.closePath();
        c.fillStyle = hide;
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = '#474c52';
        c.stroke();
        c.beginPath();
        c.moveTo(-44, 296);
        c.quadraticCurveTo(-5, 296, 30, 280);
        c.lineTo(23, 291);
        c.lineTo(-46, 304);
        c.fillStyle = hex(colours.accent);
        c.fill();
        c.restore();
      }
      if (!sleeve) {
        c.beginPath();
        c.moveTo(0, 426);
        for (const x of [0, 256]) {
          c.quadraticCurveTo(x + 76, 415, x + 115, 432);
          c.bezierCurveTo(x + 188, 455, x + 201, 431, x + 256, 426);
        }
        c.lineTo(512, 512);
        c.lineTo(0, 512);
        c.closePath();
        c.fillStyle = hide;
        c.fill();
        c.strokeStyle = '#454950';
        c.lineWidth = 2;
        c.stroke();
      }
      for (const x of [124, 380]) {
        // V increases away from the torso on both limb wraps.
        c.save();
        c.translate(x, sleeve ? 348 : 369);
        c.rotate(Math.PI);
        badge(c, sleeve ? team.partners[0] : team.title, 0, 0, 113, 39);
        c.restore();
      }
      c.restore();
    }
    c.restore();
    drawGpEquipment(c, colours, team);
  });
}
