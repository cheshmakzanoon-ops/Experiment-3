import type * as T from 'three';
import type { RiderColours } from './rider.ts';
import type { LiveryScheme } from './car-livery.ts';
import { BRAND_ART, drawMark } from './studio/brand-atlas.ts';

const parts = ['plain', 'palm', 'back', 'closure', 'knuckle', 'digit', 'foot', 'shaft'] as const;
export type GpEquipmentPart = (typeof parts)[number];

/** Eight guttered leather cuts share the bottom 128 px of the limb print.
 * The grain remains on the original material and the bones retain their UV seams. */
export function gpEquipmentUv(
  geometry: T.BufferGeometry,
  part: GpEquipmentPart,
  reinforcement = false,
) {
  const uv = geometry.getAttribute('uv'),
    column = parts.indexOf(part);
  for (let i = 0; i < uv.count; i++) {
    const u = reinforcement ? 0.1 + 0.3 * uv.getX(i) : uv.getX(i);
    const v = reinforcement ? 0.72 * uv.getY(i) : uv.getY(i);
    uv.setXY(i, (column * 128 + 4 + 120 * u) / 1024, (4 + 120 * v) / 512);
  }
  return geometry;
}

/** Original dyed gauntlets and racing boots. The protective pieces turn
 * around the pattern at the same circumferential station on a rigid digit
 * and on its articulated counterpart. The underside remains grippy hide. */
export function drawGpEquipment(
  c: CanvasRenderingContext2D,
  colours: RiderColours,
  team: LiveryScheme,
) {
  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
  const primary = hex(colours.primary),
    secondary = hex(colours.secondary),
    accent = hex(colours.accent);
  const ivory = '#d6d7cd',
    dark = '#202227',
    edge = '#45494b';
  const patch = (points: number[][], fill: string, stroke?: string) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1.3;
      c.stroke();
    }
  };
  const stitch = (points: number[][]) => {
    c.save();
    c.setLineDash([2.4, 2.1]);
    c.strokeStyle = '#a1a29a';
    c.lineWidth = 0.9;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.restore();
  };
  parts.forEach((part, i) => {
    c.save();
    c.translate(i * 128, 384);
    c.beginPath();
    c.rect(0, 0, 128, 128);
    c.clip();
    c.fillStyle = dark;
    c.fillRect(0, 0, 128, 128);
    if (part === 'palm') {
      patch(
        [
          [0, 0],
          [85, 0],
          [75, 22],
          [61, 41],
          [49, 54],
          [0, 59],
        ],
        secondary,
      );
      patch(
        [
          [69, 69],
          [99, 47],
          [126, 55],
          [126, 110],
          [101, 113],
          [77, 93],
        ],
        '#51483e',
        '#3c3936',
      );
      patch(
        [
          [8, 88],
          [34, 78],
          [64, 91],
          [71, 107],
          [52, 120],
          [3, 116],
        ],
        '#383a39',
      );
      stitch([
        [72, 71],
        [99, 51],
        [120, 57],
      ]);
    } else if (part === 'back') {
      c.fillStyle = primary;
      c.fillRect(0, 0, 128, 128);
      patch(
        [
          [0, 3],
          [34, 9],
          [49, 45],
          [48, 64],
          [22, 95],
          [0, 119],
        ],
        ivory,
      );
      patch(
        [
          [128, 3],
          [107, 11],
          [92, 38],
          [89, 72],
          [104, 105],
          [128, 122],
        ],
        secondary,
      );
      patch(
        [
          [62, 49],
          [76, 34],
          [65, 82],
          [35, 108],
        ],
        accent,
      );
      stitch([
        [3, 119],
        [25, 92],
        [51, 64],
        [52, 48],
        [37, 8],
      ]);
      drawMark(c, { ...BRAND_ART[team.title], ink: ivory }, 41, 68, 44, 18);
    } else if (part === 'closure') {
      patch(
        [
          [1, 13],
          [121, 7],
          [126, 24],
          [117, 112],
          [12, 118],
          [2, 103],
        ],
        secondary,
        edge,
      );
      patch(
        [
          [0, 29],
          [29, 19],
          [80, 18],
          [57, 35],
          [0, 49],
        ],
        accent,
      );
      drawMark(c, { ...BRAND_ART[team.title], ink: ivory }, 39, 45, 59, 35);
      stitch([
        [12, 110],
        [110, 104],
        [119, 29],
      ]);
    } else if (part === 'knuckle') {
      for (let k = 0; k < 4; k++) {
        const y = 5 + 30 * k,
          w = k === 3 ? 28 : 34;
        patch(
          [
            [10, y + 7],
            [27, y],
            [w + 17, y + 3],
            [w + 24, y + 12],
            [w + 14, y + 22],
            [19, y + 26],
            [9, y + 19],
          ],
          ivory,
          '#666a67',
        );
        patch(
          [
            [22, y + 5],
            [w + 12, y + 5],
            [w + 18, y + 9],
            [27, y + 11],
          ],
          '#a7aca9',
        );
        for (let j = 0; j < 2; j++)
          patch(
            [
              [27 + j * 10, y + 14],
              [33 + j * 10, y + 13],
              [31 + j * 10, y + 17],
              [26 + j * 10, y + 18],
            ],
            dark,
          );
      }
    } else if (part === 'digit') {
      patch(
        [
          [5, 127],
          [8, 62],
          [15, 14],
          [26, 2],
          [48, 4],
          [61, 21],
          [57, 81],
          [46, 127],
        ],
        primary,
      );
      for (const [y, h] of [
        [15, 30],
        [56, 21],
        [89, 28],
      ]) {
        patch(
          [
            [16, y + 5],
            [26, y],
            [45, y + 1],
            [53, y + 6],
            [48, y + h],
            [26, y + h + 1],
            [15, y + h - 6],
          ],
          ivory,
          edge,
        );
        patch(
          [
            [20, y + 4],
            [28, y + 1],
            [43, y + 3],
            [47, y + 6],
            [25, y + 9],
          ],
          '#adb0aa',
        );
      }
      stitch([
        [10, 124],
        [13, 60],
        [20, 11],
      ]);
    } else {
      // The UV gutters trim the wrap to 4..124. Centres are exactly
      // sixty texels apart, with mirrored front/instep directions.
      const shaft = part === 'shaft';
      for (const x of [4,64,124]) {
        c.save();
        c.translate(x,0);
        if (x === 64) c.scale(-1,1);
        if (shaft) {
          // An outer brace cups the calf over a flexible ankle gaiter.
          patch([[-23,112],[-18,65],[-6,27],[6,20],[24,44],[26,102],[16,120]],primary);
          patch([[-26,95],[-16,73],[-5,56],[16,52],[19,92],[11,119],[-11,121]],secondary);
          patch([[-12,75],[4,58],[13,57],[7,89],[-5,107],[-17,112]],ivory);
          patch([[-12,92],[4,72],[9,69],[5,92],[-6,103]],primary);
          patch([[4,39],[25,51],[32,66],[32,117],[11,113],[16,68]],'#383b3f',dark);
          for (let j=0;j<4;j++) {
            const h=60+j*10;
            patch([[18,h],[29,h+4],[29,h+7],[18,h+4]],'#181a1e');
          }
          patch([[-31,65],[-10,49],[6,36],[8,44],[-13,64],[-31,75]],accent);
          patch([[-31,40],[-13,32],[8,11],[8,22],[-14,44],[-31,49]],'#3f4347');
          patch([[-31,8],[-5,8],[16,26],[31,38],[31,7],[23,0],[-31,0]],dark);
          for (let j=0;j<4;j++) {
            const h=13+j*6;
            patch([[9,h],[25,h+8],[31,h+9],[31,h+12],[23,h+12],[9,h+3]],'#505254');
          }
          stitch([[-22,111],[-15,80],[-5,61],[13,56]]);
          c.fillStyle='#17191e';
          c.fillRect(-31,114,62,14);
          c.fillStyle=edge;
          c.fillRect(-31,112,62,2);
        } else {
          // Dark articulated counter around the ankle. The saddle of
          // reinforced hide follows the upper edge of the traction sole.
          patch([[-31,101],[-30,49],[-8,34],[19,39],[25,90],[16,118]],secondary);
          patch([[-31,8],[-23,4],[3,6],[18,19],[11,48],[5,67],[-9,56],[-18,40],[-31,37]],'#3d4041');
          patch([[-29,31],[-24,14],[-5,14],[8,25],[13,47],[5,68],[-4,57],[-11,36]],ivory);
          patch([[-23,22],[-9,20],[5,31],[9,55],[-2,47],[-8,31]],primary);
          patch([[-15,66],[1,55],[8,46],[8,58],[-12,79],[-26,84]],accent);
          patch([[-28,122],[-25,99],[-9,75],[6,72],[13,87],[12,117]],'#292c31',dark);
          patch([[-19,117],[-15,94],[-5,82],[3,82],[8,107],[8,121]],edge);
          patch([[9,35],[14,48],[14,106],[5,111],[4,78]],'#17191d');
          stitch([[-20,32],[-9,37],[-6,48],[1,58],[7,61]]);
          for(let j=0;j<3;j++) {
            const h=61+j*7;
            patch([[-30,h-2],[-20,h-1],[-16,h+4],[-31,h+2]],edge);
          }
        }
        c.restore();
      }
      if (shaft) drawMark(c, { ...BRAND_ART[team.title], ink: ivory }, 35, 98, 18, 11);
    }
    c.restore();
  });
}
