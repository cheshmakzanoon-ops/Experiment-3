import * as T from 'three';
import { canvasTexture } from './geometry.ts';
import {
  BRAND_ART,
  drawMark,
  drawWordmark,
  fitHeight,
  type Brand,
  type MarkArt,
} from './studio/brand-atlas.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/**
 * The player's APX-01 hero livery layer (vehicle art 3). The base livery
 * (`car-livery.ts`) is shared by all twelve team schemes and leaves the aero in
 * loud accent colour: on the VOLTEX car the volt-green front endplates were the
 * largest, flattest shape in every screenshot and the rear endplates carried a
 * dark gradient with nothing on it. This layer is the player car's own and rides
 * the same paint material (so wetness, damage and the flake all still apply):
 *
 *  - front endplates: indigo (the secondary) with a volt top rail and, on the
 *    outer face, the title sponsor along the plate;
 *  - rear endplates: indigo with a volt top rail, the title sponsor and a partner mark;
 *  - upper blade: partner marks above and the title on the pressure face,
 *    legible from the rear when the flap is closed;
 *  - the driver's two-digit number on both intake shoulders.
 *
 * Marks are the fictional brand atlas (`brand-atlas.ts`), drawn into one RGBA
 * atlas sampled by planar projection in car space (the plates are flat and face
 * the camera sideways; the wing element is nearly flat and is seen from above).
 * Everything is object space: no UV, no extra draw call, no light.
 */
export const HERO_DECAL_ATLAS = Object.freeze({ width: 1024, height: 512 });
/** Atlas rectangles (px, top-left origin): front endplate title, rear endplate title and partner, wing strip. */
export const HERO_DECAL_RECTS = Object.freeze({
  front: Object.freeze({ x: 0, y: 0, w: 512, h: 128 }),
  rear: Object.freeze({ x: 512, y: 0, w: 512, h: 256 }),
  wing: Object.freeze({ x: 0, y: 256, w: 1024, h: 128 }),
  rearTitle: Object.freeze({ x: 0, y: 384, w: 1024, h: 128 }),
  number: Object.freeze({ x: 0, y: 128, w: 256, h: 128 }),
});
/** Car-space frame of each planar projection (m): where the plate or strip is. */
export const HERO_DECAL_FRAMES = Object.freeze({
  /** Front endplate outer face: z along the plate, y up. */
  front: Object.freeze({ z0: 2.26, z1: 2.71, y0: -0.325, y1: -0.15, xOuter: 0.965 }),
  /** Rear endplate outer face. */
  rear: Object.freeze({ z0: -2.3, z1: -1.78, y0: 0.2, y1: 0.43, xOuter: 0.835 }),
  /** Rear wing upper element, seen from above: x across, z along (reads from behind). */
  wing: Object.freeze({ x0: -0.78, x1: 0.78, z0: -2.265, z1: -2.05, y0: 0.55, y1: 0.66 }),
});
export const HERO_LIVERY_KEY = 'apx01-hero-livery-v1';

export interface HeroLiveryColours {
  secondary: string;
  accent: string;
  title: Brand | string;
  number?: number;
  partners: readonly [Brand, Brand];
}
const inked = (art: MarkArt, ink: string, accent?: string): MarkArt => ({
  ...art,
  ink,
  accent: accent ?? (art.kind === 'wordmark' ? art.accent : ink),
});
function drawAtlas(context: CanvasRenderingContext2D, colours: HeroLiveryColours) {
  const { width, height } = HERO_DECAL_ATLAS;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  const title = (box: { x: number; y: number; w: number; h: number }) => {
    const known = (BRAND_ART as Record<string, MarkArt | undefined>)[colours.title];
    if (known) drawMark(context, inked(known, '#ffffff'), box.x, box.y, box.w, box.h);
    else {
      // A player's own sponsor text: the stroke font, fitted to the box.
      context.strokeStyle = '#ffffff';
      const h = fitHeight(colours.title, box.w * 0.86, box.h * 0.5, {
        weight: 0.19,
        width: 1.04,
        slant: 0.14,
      });
      drawWordmark(context, colours.title, box.x + box.w / 2, box.y + box.h / 2, h, {
        weight: 0.19,
        width: 1.04,
        slant: 0.14,
      });
    }
  };
  const { front, rear, wing, rearTitle, number } = HERO_DECAL_RECTS;
  // The underside of the new wing presents a long, shallow face. Draw the
  // title wider here for a full-width mark from the chase camera.
  const style = { weight: 0.216, width: 1.48, slant: 0.27, tracking: 0.168, corner: 0.19 };
  const size = fitHeight(colours.title, rearTitle.w * 0.84, rearTitle.h * 0.72, style);
  context.strokeStyle = '#ffffff';
  drawWordmark(context, colours.title, rearTitle.w / 2, rearTitle.y + rearTitle.h / 2, size, style);
  const numberText = String(colours.number ?? 7).padStart(2, '0');
  const numerals = { weight: 0.23, width: 0.775, tracking: 0.14, slant: 0.19 };
  context.strokeStyle = colours.secondary;
  drawWordmark(context, numberText, number.x + 128, number.y + 64, 84, {
    ...numerals,
    weight: 0.34,
  });
  context.strokeStyle = '#ffffff';
  drawWordmark(context, numberText, number.x + 128, number.y + 64, 84, numerals);
  title(front);
  // Rear endplate: title in the upper half, the first partner under it.
  title({ x: rear.x, y: rear.y, w: rear.w, h: rear.h * 0.56 });
  drawMark(
    context,
    inked(BRAND_ART[colours.partners[0]], '#ffffff'),
    rear.x + rear.w * 0.08,
    rear.y + rear.h * 0.6,
    rear.w * 0.84,
    rear.h * 0.34,
  );
  // Wing strip: both partners, volt ink, side by side.
  drawMark(
    context,
    inked(BRAND_ART[colours.partners[1]], colours.accent),
    wing.x + wing.w * 0.115,
    wing.y + wing.h * 0.1,
    wing.w * 0.345,
    wing.h * 0.8,
  );
  drawMark(
    context,
    inked(BRAND_ART[colours.partners[0]], colours.accent),
    wing.x + wing.w * 0.54,
    wing.y + wing.h * 0.1,
    wing.w * 0.345,
    wing.h * 0.8,
  );
  context.restore();
}

const rectUv = (r: { x: number; y: number; w: number; h: number }) =>
  `vec4(${(r.x / HERO_DECAL_ATLAS.width).toFixed(5)}, ${(1 - (r.y + r.h) / HERO_DECAL_ATLAS.height).toFixed(5)}, ${(r.w / HERO_DECAL_ATLAS.width).toFixed(5)}, ${(r.h / HERO_DECAL_ATLAS.height).toFixed(5)})`;
const F = HERO_DECAL_FRAMES;
export const HERO_LIVERY_GLSL = `{
  vec3 hp = vPaintPosition;
  vec3 hpw = fwidth(hp) + 1e-5;
  float hx = abs(hp.x);
  float hFlip = hp.x >= 0.0 ? -1.0 : 1.0;
  vec3 heroPaint = diffuseColor.rgb;
  // Front endplates (both faces and the edge): indigo with a volt top rail.
  float fPlate = step(2.2, hp.z) * step(0.93, hx);
  float fRail = fPlate * smoothstep(-0.135 - hpw.y, -0.135 + hpw.y, hp.y);
  heroPaint = mix(heroPaint, heroSecondary, fPlate);
  heroPaint = mix(heroPaint, heroAccent, fRail);
  // Rear endplates: the same, with the rail on the plate's upper third.
  float rPlate = step(hp.z, -1.74) * step(0.78, hx) * step(hp.y, 0.7);
  float rRail = rPlate * (1.0 - smoothstep(0.012, 0.012 + hpw.y, abs(hp.y - 0.445)));
  heroPaint = mix(heroPaint, heroSecondary, rPlate);
  heroPaint = mix(heroPaint, heroAccent, rRail);
  vec4 decal = vec4(0.0);
  // Front endplate title on the outer face; text reads forward on the car's left, reversed side kept legible.
  vec2 fUv = vec2((hp.z - ${F.front.z0.toFixed(3)}) / ${(F.front.z1 - F.front.z0).toFixed(3)}, (hp.y - ${F.front.y0.toFixed(3)}) / ${(F.front.y1 - F.front.y0).toFixed(3)});
  // The top of each plate falls steeply toward the leading edge. Fit
  // the baseline to that slope so even the first and last letters clear.
  fUv.y=.5+(hp.y+.243+.106*(hp.z-2.48))/.128;
  fUv.x = hFlip > 0.0 ? fUv.x : 1.0 - fUv.x;
  float outward = step(0.7, vHeroN.x * (hp.x >= 0.0 ? 1.0 : -1.0));
  float fIn = outward * step(2.2, hp.z) * step(${F.front.xOuter.toFixed(3)}, hx) * step(0.0, fUv.x) * step(fUv.x, 1.0) * step(0.0, fUv.y) * step(fUv.y, 1.0);
  vec4 fRect = ${rectUv(HERO_DECAL_RECTS.front)};
  vec4 fTex = texture2D(heroDecals, fRect.xy + fUv * fRect.zw);
  decal = mix(decal, fTex, fIn);
  vec2 rUv = vec2((hp.z - ${F.rear.z0.toFixed(3)}) / ${(F.rear.z1 - F.rear.z0).toFixed(3)}, (hp.y - ${F.rear.y0.toFixed(3)}) / ${(F.rear.y1 - F.rear.y0).toFixed(3)});
  rUv.x = hFlip > 0.0 ? rUv.x : 1.0 - rUv.x;
  float rIn = outward * step(hp.z, -1.74) * step(${F.rear.xOuter.toFixed(3)}, hx) * step(0.0, rUv.x) * step(rUv.x, 1.0) * step(0.0, rUv.y) * step(rUv.y, 1.0);
  vec4 rRect = ${rectUv(HERO_DECAL_RECTS.rear)};
  vec4 rTex = texture2D(heroDecals, rRect.xy + rUv * rRect.zw);
  decal = mix(decal, rTex, rIn);
  // Follow the cambered wing's two distinct print faces. The title
  // baseline follows the spanwise rise of the pressure face. Its optical
  // height includes the slope of the closed blade, in car coordinates.
  float span2 = hp.x*hp.x/(.82*.82);
  float top = step(0.5, vHeroN.y);
  float face = step(vHeroN.y,-.18);
  float blade = step(.509,hp.y)*step(hp.y,.69)*step(hx,.821)*step(-2.295,hp.z)*step(hp.z,-1.995);
  float nameplate = blade*face;
  float titleHeight = (hp.y+.184*(hp.z+2.15)-(.537+.034*span2)) / max(.105-.059*span2,.04);
  vec2 wUv = vec2((${F.wing.x1.toFixed(3)}-hp.x)/${(F.wing.x1 - F.wing.x0).toFixed(3)}, mix(titleHeight,(hp.z - ${F.wing.z0.toFixed(3)}) / ${(F.wing.z1 - F.wing.z0).toFixed(3)},top));
  float wIn = blade*(face+top)*step(0.,wUv.x)*step(wUv.x,1.)*step(0.,wUv.y)*step(wUv.y,1.);
  vec4 wRect = mix(${rectUv(HERO_DECAL_RECTS.rearTitle)},${rectUv(HERO_DECAL_RECTS.wing)},top);
  vec4 wTex = texture2D(heroDecals, wRect.xy + wUv * wRect.zw);
  heroPaint=mix(heroPaint,heroSecondary,nameplate*.52);
  // Matched end stripes and the small gap between them follow both
  // blade faces, including during hydraulic actuation.
  float swipe=hx+.26*(hp.z+2.15);
  float band=smoothstep(.60-hpw.x,.60+hpw.x,swipe)*
     (1.-smoothstep(.638-hpw.x,.638+hpw.x,swipe)+smoothstep(.667-hpw.x,.667+hpw.x,swipe));
  heroPaint=mix(heroPaint,heroAccent,blade*band);
  decal = mix(decal, wTex, wIn);
  // Intake shoulders. The airbox is narrower than the engine fairing,
  // so the plate is signed by the normal and clipped at the rear bulkhead.
  vec2 numberUv=vec2((hp.z+.948)/.406,(hp.y-.229)/.184);
  numberUv.x=hFlip>0.?numberUv.x:1.-numberUv.x;
  float numberIn=step(.32,abs(vHeroN.x))*step(.07,hx)*step(hx,.27)*
      step(0.,numberUv.x)*step(numberUv.x,1.)*step(0.,numberUv.y)*step(numberUv.y,1.);
  float square=abs(numberUv.x-.5-.12*(numberUv.y-.5));
  float panel=numberIn*(1.-smoothstep(.421,.444,square));
  heroPaint=mix(heroPaint,heroSecondary,panel);
  vec4 numberRect=${rectUv(HERO_DECAL_RECTS.number)};
  vec4 numberTex=texture2D(heroDecals,numberRect.xy+numberUv*numberRect.zw);
  decal=mix(decal,numberTex,numberIn);
  heroPaint = mix(heroPaint, decal.rgb, decal.a);
  diffuseColor.rgb = heroPaint;
}`;

/** The decal atlas and colour uniforms of one player car. */
export class HeroLivery {
  readonly texture: T.CanvasTexture;
  readonly uniforms = {
    heroSecondary: { value: new T.Color() },
    heroAccent: { value: new T.Color() },
    heroDecals: { value: null as T.Texture | null },
  };
  private canvas: HTMLCanvasElement;
  constructor(private colours: HeroLiveryColours) {
    this.texture = canvasTexture(HERO_DECAL_ATLAS.width, HERO_DECAL_ATLAS.height, (c) =>
      drawAtlas(c, colours),
    );
    this.texture.name = 'APX-01 hero livery decal atlas';
    this.texture.userData.dynamic = true;
    this.canvas = this.texture.image as HTMLCanvasElement;
    this.uniforms.heroDecals.value = this.texture;
    this.uniforms.heroSecondary.value.set(colours.secondary);
    this.uniforms.heroAccent.value.set(colours.accent);
  }
  /** A livery edit: new colours and sponsor text, same texture object. */
  repaint(colours: HeroLiveryColours) {
    this.colours = colours;
    this.uniforms.heroSecondary.value.set(colours.secondary);
    this.uniforms.heroAccent.value.set(colours.accent);
    const context = this.canvas.getContext('2d');
    if (!context) return;
    drawAtlas(context, colours);
    this.texture.needsUpdate = true;
  }
  /** Chain the layer on a car paint material (after its base livery pattern). */
  install(material: T.Material) {
    const own = this.uniforms;
    const installed = chainShaderHook(material, HERO_LIVERY_KEY, (shader) => {
      Object.assign(shader.uniforms, own);
      // The object-space normal tells an outer face (decal) from the inner face of the same plate.
      injectDeclarations(shader, 'common', 'varying vec3 vHeroN;', 'vertex');
      injectAfter(shader, 'begin_vertex', 'vHeroN = normal;', 'vertex');
      injectDeclarations(
        shader,
        'common',
        'varying vec3 vHeroN;\nuniform vec3 heroSecondary;\nuniform vec3 heroAccent;\nuniform sampler2D heroDecals;',
        'fragment',
      );
      injectAfter(shader, 'color_fragment', HERO_LIVERY_GLSL, 'fragment');
    });
    // Shader uniforms are invisible to scene traversal of material map slots.
    if (installed) material.addEventListener('dispose', () => this.dispose());
    return installed;
  }
  dispose() {
    if (!this.uniforms.heroDecals.value) return;
    this.uniforms.heroDecals.value = null;
    this.texture.dispose();
  }
}

/** A rival's tag reuses the existing opaque nose plaque, including the
 * entry number and individual team colours. Keep it on all three wing
 * representations and on the outer side of the two rear endplates. */
export function installRivalBadges(paint: T.MeshPhysicalMaterial, identity: T.CanvasTexture) {
  chainShaderHook(paint, 'formula-grid-badges-v1', (shader) => {
    shader.uniforms.gridIdentity = { value: identity };
    injectDeclarations(shader, 'common', 'varying vec3 vGridNormal;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vGridNormal=normal;', 'vertex');
    injectDeclarations(
      shader,
      'common',
      'uniform sampler2D gridIdentity; varying vec3 vGridNormal;',
      'fragment',
    );
    injectAfter(
      shader,
      'color_fragment',
      `{
      vec3 p=vPaintPosition;
      float span2=p.x*p.x/(.82*.82);
      float titleHeight=(p.y+.184*(p.z+2.15)-(.537+.034*span2))/max(.105-.059*span2,.04);
      // Keep the same vertical scale on foreshortened and longer names.
      vec2 bladeUV=vec2(.5-p.x/1.21,.5+.53*(titleHeight-.5));
      float flap=step(p.z,-2.027)*step(-2.292,p.z)*step(.512,p.y)*
        step(vGridNormal.y,-.18)*step(abs(bladeUV.x-.5),.5)*step(abs(titleHeight-.5),.5);
      vec2 sideUV=vec2(.5-sign(p.x)*(p.z+2.074)/.42,.5+(p.y-.336)/.24);
      float sideTag=step(.82,abs(p.x))*step(.73,vGridNormal.x*sign(p.x))*
        step(abs(sideUV.x-.5),.5)*step(abs(sideUV.y-.5),.36);
      vec3 pressureTag=texture2D(gridIdentity,bladeUV).rgb;
      vec3 outerTag=texture2D(gridIdentity,sideUV).rgb;
      diffuseColor.rgb=mix(mix(diffuseColor.rgb,pressureTag,flap),outerTag,sideTag);
    }`,
      'fragment',
    );
  });
}

/** Printed ink under clearcoat is dielectric even over a metallic base.
 * Keep the flake response on the coloured panels, and soften the lobe on
 * screen-printed light markings without adding light or a second layer. */
export function installPrintFinish(paint: T.MeshPhysicalMaterial) {
  chainShaderHook(paint, 'formula-transfer-ink-v1', (shader) => {
    injectAfter(
      shader,
      'metalnessmap_fragment',
      `{
      float whiteInk=smoothstep(.32,.76,min(min(diffuseColor.r,diffuseColor.g),diffuseColor.b));
      metalnessFactor*=1.-whiteInk;
      roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.29),whiteInk);
    }`,
      'fragment',
    );
  });
}
