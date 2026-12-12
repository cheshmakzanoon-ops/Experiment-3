import type { VehicleClass } from '../simulation/vehicles.ts';
import { canvasTexture } from './geometry.ts';
import type { RiderColours } from './rider.ts';
import type { LiveryScheme } from './car-livery.ts';
import { drawGpEquipment } from './gp-equipment-print.ts';
import { gpHelmetV } from './gp-rider-helmet.ts';
import { drawWordmark, fitHeight } from './studio/brand-atlas.ts';

type Canvas = CanvasRenderingContext2D;
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Original race hide, heritage two-piece leathers and street textile kit.
 * V increases upwards on the torso, towards the cuffs on the limb charts.
 * The two channels at U = .25/.75 are the centre front and centre back. */
export function roadRiderPrints(
  family: VehicleClass,
  colours: RiderColours,
  raceNumber: number,
  team: LiveryScheme,
) {
  const classic = family === 'classic-bike';
  const street = family === 'road-bike';
  const sport = family === 'supersport';
  const race = !classic && !street;
  const primary = css(colours.primary), secondary = css(colours.secondary);
  const accent = css(colours.accent);
  const dark = classic ? '#2c2421' : '#16191e';
  const ivory = classic ? '#e6daba' : '#e4e7df';
  const thread = classic ? '#9a785a' : '#707880';
  const digits = String(raceNumber).padStart(2, '0');

  function word(c: Canvas, text: string, x: number, y: number, w: number, h: number, ink: string, flip = true) {
    const cut = { weight: .215, width: classic ? .83 : 1, slant: classic ? 0 : .12, tracking: .12 };
    c.save();
    c.translate(x, y);
    if (flip) c.scale(-1, 1);
    c.strokeStyle = ink;
    drawWordmark(c, text, 0, 0, fitHeight(text, w, h, cut), cut);
    c.restore();
  }

  function seam(c: Canvas, width = 1.3) {
    c.save();
    c.lineWidth = width * 3.2;
    c.strokeStyle = '#101419';
    c.stroke();
    c.lineWidth = width;
    c.setLineDash([3, 3]);
    c.strokeStyle = thread;
    c.stroke();
    c.restore();
  }

  const torso = canvasTexture(1024, 512, c => {
    c.fillStyle = classic ? dark : secondary;
    c.fillRect(0, 0, 1024, 512);
    for (const x of [256, 768]) {
      const back = x === 768;
      c.save();
      c.translate(x, 0);
      c.beginPath();
      c.moveTo(-184, 0);
      c.bezierCurveTo(-220, 93, -120, 163, -144, 325);
      c.lineTo(-100, 391);
      c.lineTo(100, 391);
      c.lineTo(144, 325);
      c.bezierCurveTo(120, 163, 220, 93, 184, 0);
      c.closePath();
      c.fillStyle = race ? primary : dark;
      c.fill();
      seam(c);

      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.beginPath();
        c.moveTo(104, 8);
        c.lineTo(208, 8);
        c.bezierCurveTo(200, 74, 157, 106, 141, 175);
        c.lineTo(sport ? 61 : 100, sport ? 171 : 121);
        c.quadraticCurveTo(153, 64, 104, 8);
        c.fillStyle = race ? ivory : classic ? '#453730' : '#393f47';
        c.fill();
        seam(c);
        if (classic) {
          for (let i = 0; i < 6; i++) {
            c.beginPath();
            c.moveTo(121 + i * 4, 24 + 13 * i);
            c.lineTo(182 - i * 5, 47 + 14 * i);
            seam(c, 1);
          }
        } else {
          c.beginPath();
          c.moveTo(181, 91);
          c.bezierCurveTo(149, 145, 116, 226, 151, 305);
          c.lineTo(139, 322);
          c.quadraticCurveTo(84, 190, 181, 91);
          c.fillStyle = street ? '#9aabae' : accent;
          c.fill();
        }
        c.restore();
      }

      if (back) {
        if (classic) {
          for (const [y, h, colour] of [[190, 36, primary], [230, 7, accent]] as const) {
            c.fillStyle = colour;
            c.fillRect(-256, y, 512, h);
          }
          c.beginPath();
          c.ellipse(0, 211, 105, 88, 0, 0, Math.PI * 2);
          c.fillStyle = ivory;
          c.fill();
          seam(c, 1.8);
          word(c, digits, 0, 210, 148, 107, dark);
        } else if (street) {
          c.fillStyle = primary;
          c.fillRect(-122, 131, 244, 12);
          c.fillStyle = '#97a7b0';
          c.fillRect(-120, 150, 240, 4);
          word(c, team.title, 0, 184, 190, 34, ivory);
          word(c, digits, -78, 310, 62, 30, ivory);
        } else {
          c.beginPath();
          c.moveTo(-111, sport ? 131 : 123);
          c.lineTo(110, 103);
          c.lineTo(92, 240);
          c.lineTo(-99, sport ? 212 : 250);
          c.closePath();
          c.fillStyle = sport ? dark : ivory;
          c.fill();
          word(c, digits, 0, 172, 164, 98, sport ? ivory : dark);
          word(c, team.title, 0, 279, 229, 46, ivory);
          word(c, team.partners[0], 0, 324, 156, 26, ivory);
        }
      } else {
        for (const side of [-1, 1]) {
          word(c, team.title, side * 82, 172, 119, 27, ivory);
          if (race) word(c, team.partners[1], side * 82, 208, 95, 21, ivory);
        }
        c.fillStyle = '#121417';
        c.fillRect(-6, 18, 12, 359);
        c.fillStyle = thread;
        for (let y = 26; y < 370; y += 5) c.fillRect(-3, y, 6, 2);
      }
      c.fillStyle = dark;
      c.fillRect(-256, 368, 512, 144);
      for (let i = 0; i < 7; i++) {
        c.beginPath();
        c.moveTo(-119, 374 + i * 7);
        c.quadraticCurveTo(0, 355 + i * 8, 119, 374 + i * 7);
        seam(c, 1);
      }
      c.restore();
    }
  });

  const limb = canvasTexture(1024, 512, c => {
    c.save();
    c.scale(1, .75);
    for (const sleeve of [true, false]) {
      c.save();
      c.translate(sleeve ? 0 : 512, 0);
      c.beginPath();
      c.rect(0, 0, 512, 512);
      c.clip();
      c.fillStyle = dark;
      c.fillRect(0, 0, 512, 512);
      for (const x of [0, 256, 512]) {
        c.save();
        c.translate(x, 0);
        c.beginPath();
        c.moveTo(-47, 463);
        c.bezierCurveTo(-112, 421, -81, 368, -56, 233);
        c.lineTo(-69, 71);
        c.lineTo(29, 21);
        c.bezierCurveTo(66, 195, 88, 306, 62, 426);
        c.closePath();
        c.fillStyle = race ? primary : classic ? '#43352c' : '#353940';
        c.fill();
        seam(c);
        if (race) {
          c.beginPath();
          c.moveTo(-48, 391);
          c.lineTo(-60, 324);
          c.lineTo(33, sport ? 218 : 302);
          c.lineTo(47, sport ? 143 : 271);
          c.lineTo(15, 181);
          c.lineTo(-28, 310);
          c.closePath();
          c.fillStyle = sport ? accent : ivory;
          c.fill();
        }
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.moveTo(-48, 221 + i * 11);
          c.quadraticCurveTo(0, 233 + i * 13, 41, 217 + i * 11);
          seam(c, 1.2);
        }
        c.restore();
      }
      if (classic) {
        c.fillStyle = primary;
        c.fillRect(0, 328, 512, 28);
        c.fillStyle = ivory;
        c.fillRect(0, 364, 512, 7);
      } else {
        for (const x of [124, 380]) {
          c.save();
          c.translate(x, 371);
          c.rotate(Math.PI);
          word(c, sleeve ? team.title : team.partners[0], 0, 0, 112, 26, ivory);
          c.restore();
        }
      }
      if (!sleeve) {
        c.fillStyle = dark;
        c.fillRect(0, 427, 512, 85);
      }
      c.restore();
    }
    c.restore();
    drawGpEquipment(c, colours, team);
  });

  const helmet = canvasTexture(1024, 512, c => {
    const y = (metres: number) => (1 - gpHelmetV(metres)) * 512;
    c.fillStyle = street ? secondary : classic ? ivory : primary;
    c.fillRect(0, 0, 1024, 512);
    // Wrap from the centre of the chin opening to the rear seam.
    for (const x of [256, 768]) {
      c.save();
      c.translate(x, 0);
      c.beginPath();
      c.rect(-256, 0, 512, 512);
      c.clip();
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        if (classic) {
          c.fillStyle = primary;
          c.fillRect(-1, 0, 46, 512);
          c.fillStyle = dark;
          c.fillRect(53, 0, 7, 512);
        } else {
          const sweep = x === 256 ? 1 : -1;
          const offset = sweep > 0 ? 152 : 309;
          c.beginPath();
          c.moveTo(0, offset - 90);
          c.bezierCurveTo(177, offset - 25, 125, 206, 262, 249);
          c.lineTo(262, 288);
          c.quadraticCurveTo(116, offset - 37, 0, offset + 84);
          c.closePath();
          c.fillStyle = street ? primary : sport ? ivory : secondary;
          c.fill();
          c.beginPath();
          c.moveTo(33, offset + 104);
          c.quadraticCurveTo(113, offset, 253, 314);
          c.lineTo(252, 325);
          c.quadraticCurveTo(123, offset + 6, 33, offset + 104);
          c.fillStyle = accent;
          c.fill();
        }
        c.restore();
      }
      if (x === 768) {
        c.fillStyle = dark;
        c.fillRect(-83, y(-.003), 166, 47);
        word(c, team.title, 0, y(-.016), 139, 30, ivory, false);
      } else {
        c.fillStyle = dark;
        c.fillRect(-151, y(.084), 302, 65);
        word(c, classic ? 'ORBITEL' : team.title, 0, y(.069), 186, 32, ivory, false);
      }
      c.restore();
    }
    c.fillStyle = dark;
    c.fillRect(0, y(-.116), 1024, 58);
  });
  return { torso, limb, helmet };
}
