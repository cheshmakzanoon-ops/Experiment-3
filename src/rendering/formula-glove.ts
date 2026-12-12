import * as T from 'three';
import { mesh } from './geometry.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';
import type { DriverDesign } from './studio/helmet-livery.ts';

/** Sewn knuckle band and flexible bellows at the thumb joint. Both sets
 * move on the hand they belong to. Keep the tip's control contact clear. */
export function mountGloveFolds(
  fixed: T.Group,
  thumb: T.Group,
  side: number,
  padded: T.Material,
  glove: T.Material,
) {
  // A scalloped pad following the line of the distal metacarpals.
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.0155;
    const y = 0.034 + 0.001 * (1 - i) - Math.abs(x) * 0.09;
    const knuckle = mesh(
      fixed,
      new T.SphereGeometry(1, 10, 6),
      padded,
      side * x,
      y,
      -0.0345 + Math.abs(x) * 0.15,
    );
    knuckle.scale.set(0.0073, 0.0053, 0.0031);
    knuckle.rotation.z = -side * 0.16;
  }
  for (const y of [0.003, 0.008, 0.013]) {
    const points = [];
    const u = T.MathUtils.smoothstep(y, -0.01, 0.037);
    const r = 0.013 - 0.002 * T.MathUtils.smoothstep(y, 0.005, 0.015);
    for (let j = 0; j <= 8; j++) {
      const a = -1.01 + j * 0.25;
      points.push(
        new T.Vector3(
          -side * 0.012 * u + r * Math.sin(a),
          y + 0.0014 * Math.sin(a) * side,
          0.007 * u - (0.82 * r + 0.0003) * Math.cos(a),
        ),
      );
    }
    mesh(thumb, new T.TubeGeometry(new T.CatmullRomCurve3(points), 8, 0.00072, 4, false), glove);
  }
}

/** All measurements are in the assembled hand frame, millimetres. The
 * sheened outer fabric, rubberised bellows and back panel use one weave.
 * Retain the shell colour as a dye, not a glossy painted surface. */
export function installGloveFinish(
  glove: T.MeshStandardMaterial,
  panel: T.MeshStandardMaterial,
  design: DriverDesign,
) {
  const accent = { value: new T.Color(design.accent) };
  for (const material of [glove, panel]) {
    const reinforcement = material === panel;
    chainShaderHook(
      material,
      reinforcement ? 'glove-reinforcement-v1' : 'glove-flex-v1',
      (shader) => {
        shader.uniforms.gloveThread = accent;
        injectDeclarations(shader, 'common', 'varying vec3 vSew;', 'vertex');
        injectAfter(shader, 'begin_vertex', 'vSew=position*1000.;', 'vertex');
        injectDeclarations(
          shader,
          'common',
          'varying vec3 vSew; uniform vec3 gloveThread;',
          'fragment',
        );
        const section = reinforcement
          ? `
        // Tiled holes in the reinforcement and two rows of lock stitches.
        float inside=step(abs(p.x),23.)*step(abs(p.y+5.),35.)*step(abs(p.z+36.),14.);
        float edgeY=p.y+10.-.18*abs(p.x);
        float px=max(fwidth(edgeY),.05);
        float border=(1.-smoothstep(.37,.37+px,abs(edgeY)))*(1.-smoothstep(0.,px,edgeY));
        float gather=1.-smoothstep(.09,.19,length(fract(p.xy/3.1)-.5));
        float resolve=1.-smoothstep(.55,2.4,px);
        float seam=1.-smoothstep(.24,.24+px*.7,abs(abs(edgeY+4.)-1.38));
        float dash=mix(.6,step(.34,fract(p.x*.29)),resolve);
        vec3 guardDye=mix(diffuseColor.rgb,vec3(.013,.017,.022),.68);
        guardDye*=1.-.6*gather*resolve;
        guardDye=mix(guardDye,gloveThread,.7*border);
        guardDye=mix(guardDye,vec3(.64,.66,.61),.68*seam*dash*resolve);
        diffuseColor.rgb=mix(diffuseColor.rgb,guardDye,inside);
      `
          : `
        // Charcoal suede on the wraparound grip, saturated colour at the
        // fingers, and reflective thread across the raised knuckle welt.
        float crown=smoothstep(18.,35.,-p.z);
        float fingers=smoothstep(-3.,10.,p.z);
        float crossbar=p.y+.63*abs(p.x);
        float px=max(.1,fwidth(crossbar));
        float upper=(1.-smoothstep(1.7,1.7+px,abs(crossbar-20.)))*crown*step(abs(p.x),19.);
        float lower=(1.-smoothstep(.89,.89+px,abs(crossbar-6.)))*crown*step(abs(p.x),19.);
        float tip=smoothstep(26.,32.,p.y)*(1.-smoothstep(41.,45.,p.y));
        vec3 dye=diffuseColor.rgb;
        vec3 suede=mix(vec3(.013,.019,.024),dye,.19);
        diffuseColor.rgb=mix(suede,dye*.63,clamp(.44*crown+.48*fingers+.5*tip,0.,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,gloveThread*.77,upper);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.7,.72),lower);
      `;
        injectAfter(shader, 'color_fragment', '{ vec3 p=vSew;\n' + section + '\n}', 'fragment');
      },
    );
  }
}
