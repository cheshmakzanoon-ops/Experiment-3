import {
  applyPaintFinish,
  installPaintFinish,
  installPaintFlakes,
  PAINT_FINISHES,
  type PaintFinish,
} from './paint-finish.ts';
import * as T from 'three';
import { canvasTexture } from './geometry.ts';
import type { DecalSlot, Livery } from '../storage/livery.ts';
import { LIVERIES } from '../simulation/config.ts';
import {
  BRAND_ART,
  drawMark,
  drawWordmark,
  fitHeight,
  type Brand,
  type MarkArt,
} from './studio/brand-atlas.ts';
import { chainShaderHook, injectBefore } from './studio/shader-hooks.ts';
import { installGrazingCap } from './studio/grazing-cap.ts';

/**
 * Team liveries (D06 vehicle-paint). Each team colour from `LIVERIES` gets a
 * dark secondary, a light accent, a paint finish, a flank pattern and fictional
 * sponsors (P19). Flank art is painted into the signed UV canvas of each sidepod;
 * nose, tub, engine cover and wings get the two-tone split, spear, chevrons and
 * wing tips from `installLiveryPattern` (object space, per-material uniforms).
 */
export type FlankPattern = 'sweep' | 'split' | 'arrow' | 'minimal';
export interface LiveryScheme {
  primary: string;
  secondary: string;
  accent: string;
  finish: PaintFinish;
  pattern: FlankPattern;
  title: Brand;
  partners: readonly [Brand, Brand];
}
const hex = (value: number) => `#${value.toString(16).padStart(6, '0')}`;
const SCHEME_DETAILS: readonly Omit<LiveryScheme, 'primary'>[] = [
  {
    // Team 0 is the player's APX-01 (G15 hero livery): electric violet over an
    // indigo-black belly with a volt accent. No real team uses this scheme.
    secondary: '#0d0b24',
    accent: '#d8ff3c',
    finish: 'metallic',
    pattern: 'sweep',
    title: 'VOLTEX',
    partners: ['KESTREL TIME', 'AUREL BANK'],
  },
  {
    secondary: '#13294b',
    accent: '#8fd3ff',
    finish: 'gloss',
    pattern: 'arrow',
    title: 'NORTHLINE',
    partners: ['ORBITEL', 'VANTA'],
  },
  {
    secondary: '#06231e',
    accent: '#d7f25c',
    finish: 'metallic',
    pattern: 'sweep',
    title: 'HALCYON AIR',
    partners: ['NORDFIN', 'OBSIDIAN'],
  },
  {
    secondary: '#070c22',
    accent: '#f5c400',
    finish: 'metallic',
    pattern: 'split',
    title: 'ORBITEL',
    partners: ['MERIDIAN OIL', 'KESTREL TIME'],
  },
  {
    secondary: '#15233f',
    accent: '#36b4ff',
    finish: 'gloss',
    pattern: 'arrow',
    title: 'AUREL BANK',
    partners: ['HALCYON AIR', 'NORTHLINE'],
  },
  {
    secondary: '#0a1d4d',
    accent: '#ff8cc6',
    finish: 'metallic',
    pattern: 'sweep',
    title: 'VANTA',
    partners: ['ORBITEL', 'NORDFIN'],
  },
  {
    secondary: '#14287a',
    accent: '#ffffff',
    finish: 'gloss',
    pattern: 'split',
    title: 'NORDFIN',
    partners: ['KESTREL TIME', 'VANTA'],
  },
  {
    secondary: '#050607',
    accent: '#c9a227',
    finish: 'satin',
    pattern: 'arrow',
    title: 'OBSIDIAN',
    partners: ['AUREL BANK', 'MERIDIAN OIL'],
  },
  {
    secondary: '#0b3a35',
    accent: '#effaf7',
    finish: 'gloss',
    pattern: 'sweep',
    title: 'KESTREL TIME',
    partners: ['NORTHLINE', 'HALCYON AIR'],
  },
  {
    secondary: '#1c2126',
    accent: '#00d2be',
    finish: 'metallic',
    pattern: 'split',
    title: 'MERIDIAN OIL',
    partners: ['OBSIDIAN', 'ORBITEL'],
  },
  {
    secondary: '#10161a',
    accent: '#f6ffe6',
    finish: 'gloss',
    pattern: 'arrow',
    title: 'VANTA',
    partners: ['AUREL BANK', 'NORDFIN'],
  },
  {
    secondary: '#171717',
    accent: '#ffffff',
    finish: 'gloss',
    pattern: 'sweep',
    title: 'HALCYON AIR',
    partners: ['VANTA', 'KESTREL TIME'],
  },
];
/** One scheme per `LIVERIES` team colour (index = car id modulo the palette). */
export const LIVERY_SCHEMES: readonly LiveryScheme[] = Object.freeze(
  LIVERIES.map((primary, i) =>
    Object.freeze({ primary: hex(primary), ...SCHEME_DETAILS[i % SCHEME_DETAILS.length] }),
  ),
);
export function liveryScheme(id: number): LiveryScheme {
  if (!Number.isInteger(id) || id < 0) throw new Error('Invalid livery car id');
  return LIVERY_SCHEMES[id % LIVERY_SCHEMES.length];
}
/** The scheme a player's editable livery paints: its colours and pattern on the
 * team's finish, a darkened primary as secondary, and its own sponsor text. */
function playerScheme(livery: Livery, base: LiveryScheme): LiveryScheme & { sponsor: string } {
  const secondary = new T.Color(livery.primary).lerp(new T.Color('#0a0c10'), 0.72);
  return {
    ...base,
    primary: livery.primary,
    secondary: `#${secondary.getHexString()}`,
    accent: livery.accent,
    pattern:
      livery.pattern === 'split' ? 'split' : livery.pattern === 'minimal' ? 'minimal' : 'sweep',
    sponsor: livery.sponsor,
  };
}
/** Relative luminance of an sRGB colour (0..1). */
function luminance(colour: string) {
  const c = new T.Color(colour);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** The flank UV has a signed orientation on each side. Coordinates are in the
 * same rotated panel space as the original wordmark, not screen-space overlays. */
export function drawDecal(context: CanvasRenderingContext2D, decal: DecalSlot, side: number) {
  context.save();
  context.translate((side > 0 ? 0.25 : 0.75) * 1024, 440);
  context.rotate(side > 0 ? Math.PI / 2 : -Math.PI / 2);
  context.translate(decal.x * 320, decal.y * 90);
  context.rotate((decal.rotation * Math.PI) / 180);
  context.strokeStyle = decal.color;
  const height = fitHeight(decal.text, 190 * decal.scale, 24 * decal.scale, { weight: 0.18 });
  drawWordmark(context, decal.text, 0, 0, height, { weight: 0.18 });
  context.restore();
}
const sourceCanvases = new WeakMap<T.Texture, HTMLCanvasElement>();
const pendingSkins = new WeakMap<
  T.MeshPhysicalMaterial,
  { side: number; id: number; livery?: Livery }
>();

/** Project the straight flank of the livery in physical metres. A ring UV
 * by itself pinches letters as the body narrows and rolls around the rear
 * shoulder. Keep the original parametrisation across the inlet seam, top
 * louvres and undersides. Only owned presentation geometry is remapped. */
export function fitSidepodGraphics(g: T.BufferGeometry, side: number) {
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv');
  const centre = side > 0 ? 256 : 768;
  const roll = -side * 0.08;
  const c = Math.cos(roll),
    s = Math.sin(roll);
  for (let i = 0; i < p.count; i++) {
    const h = (uv.getX(i) * 1024 - centre) * side;
    if (Math.abs(h) >= 167) continue;
    const y = p.getY(i) * c + p.getX(i) * s;
    const line = 0.127 * p.getZ(i) - 0.037;
    const projected = (y - line) / 0.00142;
    const blend = 1 - T.MathUtils.smoothstep(Math.abs(h), 61, 167);
    const fitted = h + blend * T.MathUtils.clamp(projected - h, -36, 36);
    uv.setX(i, (centre + side * fitted) / 1024);
  }
  return g;
}

/**
 * Sidepod skin frame. The A61 pod (shared, unmirrored geometry at x = +-0.53)
 * maps its length to canvas y (0 at the inlet, 1024 at the rear) and its girth
 * to canvas x: outer face of the +X pod u 0.125-0.375 (bottom to top), pod top
 * u 0.375-0.625, outer face of the -X pod u 0.875-0.625 (bottom to top). Art is
 * authored in (s, h): s along the pod from the inlet, h up from the face centre
 * line (face -128..128, top 128..384), mirrored between the two sides; text is
 * turned so it reads left to right on each side. The corner below the floor
 * line (canvas x < 64 or the inner faces) keeps the base primary.
 */
class FlankFrame {
  constructor(
    readonly context: CanvasRenderingContext2D,
    readonly side: number,
  ) {}
  x(h: number) {
    return this.side > 0 ? 256 + h : 768 - h;
  }
  path(points: readonly (readonly [number, number])[]) {
    const c = this.context;
    c.beginPath();
    points.forEach(([s, h], i) => (i ? c.lineTo(this.x(h), s) : c.moveTo(this.x(h), s)));
    c.closePath();
  }
  fill(
    points: readonly (readonly [number, number])[],
    style: string | CanvasGradient | CanvasPattern | undefined,
  ) {
    this.path(points);
    if (style !== undefined) this.context.fillStyle = style;
    this.context.fill();
  }
  line(points: readonly (readonly [number, number])[], width: number, colour: string) {
    const c = this.context;
    c.beginPath();
    points.forEach(([s, h], i) => (i ? c.lineTo(this.x(h), s) : c.moveTo(this.x(h), s)));
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.strokeStyle = colour;
    c.stroke();
  }
  /** A gradient running along the pod from s0 to s1. */
  along(s0: number, s1: number, h: number, stops: readonly [number, string][]) {
    const gradient = this.context.createLinearGradient(this.x(h), s0, this.x(h), s1);
    for (const [at, colour] of stops) gradient.addColorStop(at, colour);
    return gradient;
  }
  /** Run `draw` in a text frame centred on (s, h), reading along the pod. */
  text(s: number, h: number, draw: (context: CanvasRenderingContext2D) => void) {
    const c = this.context;
    c.save();
    if (this.side > 0) c.setTransform(0, 1, -1, 0, this.x(h), s);
    else c.setTransform(0, -1, 1, 0, this.x(h), s);
    draw(c);
    c.restore();
  }
  mark(art: MarkArt, s: number, h: number, width: number, height: number, stretch = 1) {
    this.text(s, h, (c) => {
      c.scale(1, stretch);
      drawMark(c, art, -width / 2, -height / 2, width, height);
    });
  }
}
/** A small 2x2 twill tile for exposed-carbon panels (two tows per 6 px). */
function carbonPattern(context: CanvasRenderingContext2D) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 12;
  const t = tile.getContext('2d');
  if (!t) return undefined;
  t.fillStyle = '#111316';
  t.fillRect(0, 0, 12, 12);
  t.fillStyle = '#23262b';
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) if ((i + j) % 4 < 2) t.fillRect(i * 3, (j * 3 + i * 3) % 12, 3, 3);
  return context.createPattern(tile, 'repeat') ?? undefined;
}
const inked = (art: MarkArt, ink: string): MarkArt => ({
  ...art,
  ink,
  accent: art.accent && art.kind === 'wordmark' ? art.accent : ink,
});

/** Paint into the original UV canvas so quality changes never restore a stale livery. */
function drawFlank(context: CanvasRenderingContext2D, side: number, id: number, livery?: Livery) {
  const size = 1024;
  const base = liveryScheme(id);
  const scheme = livery ? playerScheme(livery, base) : { ...base, sponsor: null };
  const f = new FlankFrame(context, side);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, size, size);
  context.fillStyle = scheme.primary;
  context.fillRect(0, 0, size, size);
  const { primary, secondary, accent } = scheme;
  const light = luminance(primary) > 0.5;
  const ink = light ? secondary : '#ffffff';
  const mixed = `#${new T.Color(primary).lerp(new T.Color(secondary), 0.45).getHexString()}`;
  // Pattern layer: a dark secondary field with a gradient sweep into it, and
  // a 2-3 px accent pinstripe pair along its edge.
  if (scheme.pattern === 'sweep') {
    const edge: [number, number][] = [
      [300, -180],
      [560, -60],
      [820, 70],
      [1024, 150],
    ];
    f.fill(
      [...edge, [1024, -180]],
      f.along(300, 1024, 0, [
        [0, mixed],
        [0.35, secondary],
        [1, secondary],
      ]),
    );
    f.fill(
      [
        [640, 384],
        [1024, 384],
        [1024, 150],
        [820, 70],
      ],
      f.along(640, 1024, 260, [
        [0, primary],
        [1, secondary],
      ]),
    );
    f.line(
      edge.map(([s, h]) => [s, h + 9] as [number, number]),
      5,
      accent,
    );
    f.line(
      edge.map(([s, h]) => [s, h + 20] as [number, number]),
      2.5,
      accent,
    );
  } else if (scheme.pattern === 'split') {
    f.fill(
      [
        [0, -180],
        [1024, -180],
        [1024, -18],
        [0, -18],
      ],
      f.along(0, 1024, -100, [
        [0, secondary],
        [0.6, mixed],
        [1, secondary],
      ]),
    );
    f.line(
      [
        [0, -10],
        [1024, -10],
      ],
      6,
      accent,
    );
    f.line(
      [
        [0, 4],
        [1024, 4],
      ],
      2.5,
      accent,
    );
    f.fill(
      [
        [700, 384],
        [1024, 384],
        [1024, 128],
        [860, 128],
      ],
      secondary,
    );
  } else if (scheme.pattern === 'arrow') {
    const arrow: [number, number][] = [
      [1024, 230],
      [430, 10],
      [1024, -210],
    ];
    f.fill(
      arrow,
      f.along(430, 1024, 0, [
        [0, mixed],
        [0.4, secondary],
        [1, secondary],
      ]),
    );
    f.line(arrow, 5, accent);
    f.line(
      arrow.map(([s, h]) => [s + 26, h * 0.94] as [number, number]),
      2.5,
      accent,
    );
  } else {
    f.line(
      [
        [60, -60],
        [1024, -60],
      ],
      3,
      accent,
    );
  }
  // Broad ribbon returning around the outer shoulder, with a second
  // much thinner line separated by a print gap. Clear the vent openings.
  const shoulder: [number, number][] = [
    [14, 113],
    [254, 115],
    [555, 134],
    [777, 163],
    [1024, 214],
  ];
  f.fill([...shoulder, [1024, 269], [776, 190], [560, 149], [265, 129], [32, 140]], accent);
  f.line(
    shoulder.map(([s, h]) => [s, h - 6] as [number, number]),
    2.5,
    accent,
  );
  const lower: [number, number][] = [
    [0, -65],
    [238, -63],
    [565, -57],
    [764, -4],
    [1024, 120],
  ];
  const weave = carbonPattern(context);
  f.fill([...lower, [1024, -206], [0, -206]], weave ?? '#16181b');
  f.line(lower, 6.5, accent);
  f.line(
    lower.map(([s, h]) => [s, h - 9] as [number, number]),
    2.5,
    secondary,
  );
  // Arrow over the inlet and a pair of sponsor marks on the rear backs
  // of the pods. Both top faces read across the car from the chase view.
  for (let k = 0; k < 3; k++) {
    const s = 170 + k * 50;
    f.fill(
      [
        [s, 151],
        [s + 32, 151],
        [s - 3, 256],
        [s + 32, 361],
        [s, 361],
        [s - 36, 256],
      ],
      accent,
    );
  }
  f.fill(
    [
      [633, 157],
      [703, 157],
      [737, 290],
      [667, 290],
    ],
    secondary,
  );
  drawMark(
    context,
    inked(BRAND_ART[scheme.partners[side > 0 ? 0 : 1]], '#ffffff'),
    f.x(219) - 56,
    646,
    112,
    66,
  );
  // Condensed numerals on a slanted, outlined race panel. The step at
  // the trailing corner leaves air between the plate and the wordmark.
  const number = String(livery?.number ?? id + 7).padStart(2, '0');
  const panel: [number, number][] = [
    [73, -43],
    [108, 94],
    [253, 94],
    [219, -43],
  ];
  f.fill(panel, secondary);
  f.line(
    [
      [73, -43],
      [108, 94],
      [253, 94],
    ],
    5,
    accent,
  );
  f.line(
    [
      [112, 85],
      [246, 85],
    ],
    2.5,
    accent,
  );
  f.text(161, 19, (c) => {
    c.strokeStyle = '#ffffff';
    drawWordmark(c, number, 0, 0, 78, { weight: 0.223, width: 0.72, tracking: 0.09, slant: 0.185 });
  });
  // Sponsors: the title across the middle, two partners (at least three marks).
  const title: MarkArt = scheme.sponsor
    ? {
        kind: 'wordmark',
        lines: [scheme.sponsor],
        ink,
        style: { weight: 0.19, width: 1.04, slant: 0.14 },
      }
    : inked(BRAND_ART[scheme.title], ink);
  // The pod's flat flank runs from about s 100 to 750; behind that it turns
  // down and in (the coke-bottle), so every mark sits ahead of it.
  f.mark(title, 456, 21, 382, 98, 1.09);
  f.mark(inked(BRAND_ART[scheme.partners[0]], ink), 610, 94, 176, 33, 1.12);
  f.mark(inked(BRAND_ART[scheme.partners[1]], ink), 370, 91, 172, 31, 1.12);
  context.restore();
  for (const decal of livery?.decals ?? [])
    if ((decal.side === 'left') === side > 0) drawDecal(context, decal, side);
}

/** Original marks on a UV-conforming skin, never extracted reference artwork. */
export function flankLivery(
  paint: T.MeshPhysicalMaterial,
  side: number,
  id: number,
  deferTexture = false,
) {
  const material = paint.clone();
  delete material.userData.aurelPaintFinish;
  installPaintFinish(material);
  const finish = (paint.userData.paintFinish as PaintFinish | undefined) ?? liveryScheme(id).finish;
  installPaintFlakes(material, PAINT_FINISHES[finish].flake, PAINT_FINISHES[finish].peel);
  installGrazingCap(material);
  material.color.set(0xffffff);
  material.map = null;
  material.userData.liverySide = side;
  material.name = 'Clear-coated UV-conforming original livery';
  pendingSkins.set(material, { side, id });
  if (!deferTexture) prepareFlankTexture(material);
  return material;
}

/** A two-wheel entry shares the slot machinery with a car. Paint its Formula
 * skins only if the slot later presents that body, before texture registration. */
export function prepareFlankTexture(material: T.MeshPhysicalMaterial) {
  const pending = pendingSkins.get(material);
  if (!pending) return;
  const { side, id, livery } = pending;
  // A CPU-backed skin. apexDiagnostics() reads a skin pixel back
  // (renderer.playerPaint) to prove a repaint reached the canvas; on an
  // accelerated canvas that getImageData waits for every GPU submission queued
  // ahead of it, so one diagnostics call during session loading on a software
  // rasterizer held the main thread (and the worker's first snapshot) ~30 s.
  // The skin is drawn once and on livery edits, then uploaded as a texture.
  material.map = canvasTexture(1024, 1024, (context) => drawFlank(context, side, id, livery), {
    willReadFrequently: true,
  });
  sourceCanvases.set(material.map, material.map.image as HTMLCanvasElement);
  material.map.name = `Original MOTOBOUND car ${id + 7} ${side > 0 ? 'left' : 'right'} skin`;
  material.needsUpdate = true;
  pendingSkins.delete(material);
}
export function repaintFlank(material: T.MeshPhysicalMaterial, id: number, livery: Livery) {
  const pending = pendingSkins.get(material);
  if (pending) {
    pending.livery = livery;
    return;
  }
  if (!material.map) return;
  const canvas = sourceCanvases.get(material.map);
  const context = canvas?.getContext('2d');
  if (!context) return;
  drawFlank(context, material.userData.liverySide as number, id, livery);
  material.map.needsUpdate = true;
}

/** Body paint: finish, flakes and orange peel for team `id`. */
export function installTeamPaint(paint: T.MeshPhysicalMaterial, id: number) {
  const scheme = liveryScheme(id);
  applyPaintFinish(paint, scheme.finish);
  installPaintFlakes(
    paint,
    PAINT_FINISHES[scheme.finish].flake,
    PAINT_FINISHES[scheme.finish].peel,
  );
  installLiveryPattern(paint, scheme);
  installGrazingCap(paint);
  return paint;
}

interface PatternUniforms {
  liverySecondary: T.IUniform<T.Color>;
  liveryAccent: T.IUniform<T.Color>;
}
const patterns = new WeakMap<T.Material, PatternUniforms>();
/** Body livery in car space (`vPaintPosition`): secondary below a split line
 * that runs low along the nose and rises along the engine cover, an accent
 * pinstripe on it, an accent spear down the nose, three chevrons on the engine
 * cover, accent front-wing tips and two-tone rear endplates. Filtered edges. */
const LIVERY_PATTERN_GLSL = `{
  vec3 lp = vPaintPosition;
  vec3 lpw = fwidth(lp) + 1e-5;
  float rearWing = step(lp.z, -1.74) * max(step(0.3, lp.y), step(0.35, abs(lp.x)));
  float frontWing = step(2.22, lp.z);
  float body = (1.0 - smoothstep(0.345, 0.36, abs(lp.x))) * (1.0 - rearWing) * (1.0 - frontWing);
  float split = mix(mix(0.18,-0.036, smoothstep(-1.95, -0.55, lp.z)),
    mix(-0.035, -0.13, smoothstep(0.6, 2.3, lp.z)), smoothstep(-0.7, -0.3, lp.z));
  float lower = body * (1.-smoothstep(split - lpw.y, split + lpw.y, lp.y));
  float pin = body * (1.0 - smoothstep(0.004, 0.004 + lpw.y, abs(lp.y - split - 0.012)));
  float spearHalf = mix(0.075, 0.012, smoothstep(0.7, 2.2, lp.z));
  float spear = body * step(0.45, lp.z) * smoothstep(split + 0.03, split + 0.03 + lpw.y, lp.y) *
    (1.0 - smoothstep(spearHalf, spearHalf + lpw.x, abs(lp.x)));
  float chevron = (lp.z + 1.3 * abs(lp.x) + 0.78) / 0.12;
  float chevronW = fwidth(chevron) + 1e-4;
  float chevronF = fract(chevron);
  float chevrons = body * step(0.0, chevron) * step(chevron, 3.0) *
    smoothstep(split + 0.05, split + 0.05 + lpw.y, lp.y) *
    smoothstep(0.0, chevronW, chevronF) * (1.0 - smoothstep(0.4, 0.4 + chevronW, chevronF));
  // A pair of sweeps follows the engine cover into the swan necks.
  float engine = body * step(lp.z,-.535);
  float ridge = lp.y - (.375+.39*(lp.z+.88)) + .43*abs(lp.x);
  float ridgeWidth=max(fwidth(ridge)*.5,1e-4);
  float sash = 1.-smoothstep(.017-ridgeWidth,.017+ridgeWidth,abs(ridge));
  float trim = 1.-smoothstep(.005-ridgeWidth,.005+ridgeWidth,abs(ridge+.033));
  float crown=engine*clamp(sash+trim,0.,1.);
  // Twin diagonal bars across each outer chord, with a broader field
  // on the tip. Only the front stack lies in this interval.
  float frontBlade=frontWing*step(abs(lp.x),.956);
  float swash=abs(lp.x)+.47*(lp.z-2.43);
  float swashW=.5*fwidth(swash)+1e-4;
  float cut=1.-smoothstep(.092-swashW,.092+swashW,abs(swash-.704));
  float rule=1.-smoothstep(.012-swashW,.012+swashW,abs(swash-.575));
  float field=frontBlade*smoothstep(.83-swashW,.83+swashW,swash);
  float wingTip=max(frontBlade*(cut+rule),frontWing*smoothstep(.92,.92+lpw.x,abs(lp.x)));
  // Match the accent tape to the swept trailing edge of the moving flap.
  // Evaluate in the same closed-wing space as the sponsor print.
  float span2 = lp.x*lp.x / (.82*.82);
  float trailing = -2.15 + (-.121*(1.-.16*span2*span2)-.03*span2)*.99595 + .001708*span2;
  float tape = step(.57, lp.y) * step(abs(lp.x),.823) * (1.-smoothstep(.009-lpw.z,.009+lpw.z,lp.z-trailing));
  float plate = rearWing * smoothstep(0.74, 0.74 + lpw.x, abs(lp.x));
  float plateLow = plate * (1.-smoothstep(0.43 - lpw.y, 0.43 + lpw.y, lp.y));
  float platePin = plate * (1.0 - smoothstep(0.005, 0.005 + lpw.y, abs(lp.y - 0.445)));
  diffuseColor.rgb = mix(diffuseColor.rgb, liverySecondary, clamp(lower + plateLow + field, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, liveryAccent, clamp(pin + spear + chevrons + crown + wingTip + platePin + tape, 0.0, 1.0));
}`;
/** Install the body livery on `material` with its own colour uniforms (the
 * zero-uniform pigment finish is untouched). Returns false when already present. */
export function installLiveryPattern(
  material: T.MeshPhysicalMaterial,
  colours: { secondary: string; accent: string },
) {
  installPaintFinish(material);
  let uniforms = patterns.get(material);
  if (!uniforms) {
    uniforms = {
      liverySecondary: { value: new T.Color() },
      liveryAccent: { value: new T.Color() },
    };
    patterns.set(material, uniforms);
  }
  setLiveryPattern(material, colours);
  const own = uniforms;
  return chainShaderHook(material, 'livery-pattern-v1', (shader) => {
    shader.uniforms.liverySecondary = own.liverySecondary;
    shader.uniforms.liveryAccent = own.liveryAccent;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform vec3 liverySecondary;\nuniform vec3 liveryAccent;',
    );
    injectBefore(shader, 'map_fragment', LIVERY_PATTERN_GLSL, 'fragment');
  });
}
/** Recolour an installed body livery (sRGB CSS colours). */
export function setLiveryPattern(
  material: T.Material,
  colours: { secondary: string; accent: string },
) {
  const uniforms = patterns.get(material);
  if (!uniforms) return false;
  uniforms.liverySecondary.value.set(colours.secondary);
  uniforms.liveryAccent.value.set(colours.accent);
  return true;
}
/** The secondary a player livery derives from its primary. */
export function playerSecondary(primary: string) {
  return `#${new T.Color(primary).lerp(new T.Color('#0a0c10'), 0.72).getHexString()}`;
}
