import * as T from 'three';
import { canvasTexture } from '../geometry.ts';
import { PANEL_PRINT_GLSL } from '../studio/panel-print.ts';
import { BRAND_ART, drawMark } from '../studio/brand-atlas.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';

/** Printed advertising boards on GP venue walls (REF_018/031/037/056: the
 * walls are lined with continuous partner boards, never bare concrete).
 * Boards are 8 m long with a 0.25 m joint, 0.78 m tall above a 0.12 m
 * plinth. Each board's partner comes from its own station, so held frames
 * and replays are exact. Original fictional partners only. */
export const GP_WALL_BOARD = Object.freeze({ length: 8, joint: 0.25, base: 0.12, height: 0.78 });

const BOARDS = [
  ['MOTOBOUND', '#a9262b', '#f1efe8'],
  ['ORBITEL', '#1d3f80', '#f1efe8'],
  ['SLICK 18', '#151719', '#efc23a'],
  ['MERIDIAN OIL', '#e6e3da', '#1b2a33'],
] as const;

function boardAtlas() {
  if (typeof document === 'undefined') {
    const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
    return blank;
  }
  const texture = canvasTexture(2048, 512, (c) => {
    BOARDS.forEach(([name, ground, ink], b) => {
      const top = (3 - b) * 128;
      // The 16:1 atlas row maps to a 10.26:1 physical sheet. Compose in
      // 128 px per board height so circles and lettering keep their aspect.
      const repeat = (GP_WALL_BOARD.length / 2) * 128 / GP_WALL_BOARD.height;
      const art = { ...BRAND_ART[name], ink, fill: '#faf6ee' };
      c.fillStyle = ground;
      c.fillRect(0, top, 2048, 128);
      c.save();
      c.translate(0, top);
      c.scale(1024 / repeat, 1);
      c.fillStyle = ink;
      // Separate the wet splash line from the cap box. Use the house
      // wordmark twice, with the full em height below the upper return.
      c.fillRect(0, 7, 2*repeat, b === 2 ? 5 : 2.5);
      c.fillRect(0, 118, 2*repeat, 2.5);
      for (const x of [0,repeat]) drawMark(c,art,x+6,10,repeat-12,108);
      c.restore();
    });
  });
  texture.wrapS = T.RepeatWrapping;
  texture.anisotropy = 16;
  texture.userData.textureBudgetScale = 2;
  return texture;
}

/** Install the board print on a wall material whose geometry carries
 * uv = (station / 5, height / 5), oriented to read from the circuit. */
export function installGpWallPrint(material: T.MeshStandardMaterial) {
  const atlas = boardAtlas();
  material.userData.gpWallPrint = atlas;
  material.addEventListener('dispose', () => atlas.dispose());
  return chainShaderHook(material, 'gp-wall-print-v3', (shader) => {
    shader.uniforms.gpWallBoards = { value: atlas };
    injectDeclarations(shader, 'common', 'varying vec2 vGpWallMetres;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vGpWallMetres = uv * 5.;', 'vertex');
    injectDeclarations(
      shader,
      'common',
      'uniform sampler2D gpWallBoards;\nvarying vec2 vGpWallMetres;\n'+PANEL_PRINT_GLSL,
      'fragment',
    );
    const b = GP_WALL_BOARD,
      pitch = (b.length + b.joint).toFixed(3);
    injectAfter(
      shader,
      'color_fragment',
      `{
  float along = vGpWallMetres.x / ${pitch};
  float board = floor(along);
  float local = fract(along) * ${pitch};
  // A partner occupies a run of three full boards. Uniform spacing
  // between sheets keeps the print register continuous past zero metres.
  float run = floor(board / 3.);
  float row = mod(run + 1. + 2. * floor(run / 7.), 4.);
  vec2 boardUv = vec2(local / ${b.length.toFixed(1)}, (vGpWallMetres.y - ${b.base.toFixed(2)}) / ${b.height.toFixed(2)});
  float covered = step(local, ${b.length.toFixed(1)}) * step(0., boardUv.y) * step(boardUv.y, 1.);
  // Derivatives across a row change must follow the wall, not the
  // discontinuous jump through the atlas, especially down the straight.
  vec2 printScale=vec2(1./${b.length.toFixed(1)},.25/${b.height.toFixed(2)});
  vec2 atlasUv=vec2(boardUv.x,(row+clamp(boardUv.y,.022,.978))/4.);
  vec4 print=textureGrad(gpWallBoards,atlasUv,dFdx(vGpWallMetres)*printScale*.86,dFdy(vGpWallMetres)*printScale*.86);
  vec2 p=vec2(vGpWallMetres.x,vGpWallMetres.y-${b.base.toFixed(2)});
  // Use the continuous pitch so physical edge returns line up with the gap.
  apexPanelPrint(p,vec2(${pitch},${b.height.toFixed(2)}),covered,print.rgb);
  // Printed vinyl over concrete: slightly darker where the plinth splashes it.
  diffuseColor.rgb = mix(diffuseColor.rgb, print.rgb * (.86 + .14 * smoothstep(.0, .3, boardUv.y)), covered);
}`,
      'fragment',
    );
    injectAfter(shader,'normal_fragment_maps','normal=apexPanelNormal(normal,-vViewPosition,panelHeight);','fragment');
    injectAfter(shader,'roughnessmap_fragment','roughnessFactor=clamp(roughnessFactor+panelGloss,.29,1.);','fragment');
  });
}
