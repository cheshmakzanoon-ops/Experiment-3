import * as T from 'three';
import { canvasTexture } from './geometry.ts';
import { LIVERY_SCHEMES } from './car-livery.ts';
import { drawWordmark, fitHeight } from './studio/brand-atlas.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

const row = 32;
const width = 192;
const titleStyle = { weight: 0.192, width: 0.89, tracking: 0.096, slant: 0.185 };
const thread = LIVERY_SCHEMES.map((s) => new T.Color(s.accent));

/** One row per entrant's title sponsor. Use the same stroke font and
 * spelling as the car. The atlas is owned once by the pit presentation. */
function backPrints() {
  // Headless pose evaluation has no canvas or shader to populate.
  if (typeof document === 'undefined') return new T.Texture();
  const atlas = canvasTexture(width, row * thread.length, (c) => {
    c.strokeStyle = '#ffffff';
    LIVERY_SCHEMES.forEach(({ title }, i) => {
      const height = fitHeight(title, width - 18, row - 8, titleStyle);
      drawWordmark(c, title, width * 0.5, row * (i + 0.5), height, titleStyle);
    });
  });
  atlas.name = 'Pit overalls / screen print';
  atlas.colorSpace = T.NoColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = 4;
  return atlas;
}

// Work in the bind pose before skinning so a fold, knee or sleeve stays
// registered through the whole change. Use one attribute for thread and row.
const uniformFabric = `
{
  vec3 p = vCrewPattern;
  float y = p.y, ax = abs(p.x);
  float px = max(.0004, max(fwidth(y), fwidth(ax)) * .57);
  float rack = (1. - smoothstep(.15,.185,ax)) * suitTorso * (1. - crewSkinMask);
  float back = rack * smoothstep(.048,.074,-p.z);
  float side = smoothstep(.071,.135,ax) * rack;
  float dart = abs(y - 1.16 - ax * .86);
  float rib = 1. - smoothstep(.004, .004 + px, dart);
  float overlock = 1. - smoothstep(.001, .001 + px, abs(dart - .009));
  vec3 base = diffuseColor.rgb;
  base *= 1. - .43 * side * smoothstep(.994,1.06,y) * (1. - smoothstep(.03,.06,y - 1.16 - ax * .86));
  vec3 trim = mix(vec3(.82,.81,.75),vPitPrint.rgb,.92);
  base = mix(base, trim, side * (.84 * rib + .36 * overlock));
  // Shoulder flashes sit on the upper arm, below the fireproof yoke.
  float cuff = abs(y - 1.221 + .38 * (ax - .22));
  float tape = suitSleeve * (1. - smoothstep(.010,.010 + px,cuff));
  float holder = suitSleeve * (1. - smoothstep(.019,.019 + px,cuff));
  float badge = suitSleeve * (1. - smoothstep(.018,.018 + px,abs(y - 1.30))) * smoothstep(.247,.266,ax);
  base *= 1. - holder * .55;
  base = mix(base, trim, tape * .94);
  base = mix(base, vec3(.76,.75,.69), badge * .84);
  // Bias towards the neutral print at low exposure on very dark cloth.
  vec2 text = vec2(-p.x / .30, (1.277 - y) / .060);
  float bounded = 1. - smoothstep(.46,.5,max(abs(text.x),abs(text.y)));
  vec2 coord = vec2(.5 + text.x,(vPitPrint.a + text.y) / ${thread.length}.);
  float ink = texture2D(pitPrints,coord).a * bounded * back * (1. - smoothstep(.007,.018,px));
  float yoke = abs(y - 1.277);
  base *= 1. - .59 * back * (1. - smoothstep(.036,.036 + px,yoke));
  base = mix(base, vec3(.87,.85,.8), ink);
  // Abrasion guards on both knees have a curved welt and raised ribs.
  float knee = length(vec2((ax - .10) * 1.55,y - .532));
  float shield = suitLeg * smoothstep(.019,.060,p.z) * (1. - smoothstep(.079,.079 + px,knee));
  float roll = .5 + .5 * cos((knee - .072) * 545.);
  float welt = 1. - smoothstep(.002,.002 + px,abs(knee - .073));
  base = mix(base,vec3(.029,.032,.036) * (1. + .33 * roll + 1.32 * welt),shield);
  float resolve = 1. - smoothstep(.001,.003,px);
  roughnessFactor = mix(roughnessFactor,.55,max(max(ink,badge),max(tape,shield)));
  diffuseColor.rgb = base * (1. - .015 * resolve * sin(p.z * 2875.) * sin(p.y * 2280.));
}
`;

export class PitOveralls {
  private readonly atlas = backPrints();
  private readonly streams: T.InstancedBufferAttribute[] = [];
  install(geometry: T.BufferGeometry, material: T.MeshStandardMaterial, capacity: number) {
    const stream = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    stream.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('pitPrint', stream);
    this.streams.push(stream);
    chainShaderHook(material, 'pit-overalls-v1', (shader) => {
      shader.uniforms.pitPrints = { value: this.atlas };
      injectDeclarations(
        shader,
        'common',
        'attribute vec4 pitPrint; varying vec4 vPitPrint;',
        'vertex',
      );
      injectAfter(shader, 'color_vertex', 'vPitPrint = pitPrint;', 'vertex');
      injectDeclarations(
        shader,
        'common',
        'uniform sampler2D pitPrints; varying vec4 vPitPrint;',
        'fragment',
      );
      injectAfter(shader, 'roughnessmap_fragment', uniformFabric, 'fragment');
    });
  }
  dress(detail: number, actor: number, car: number) {
    const row = car % thread.length;
    const tint = thread[row];
    this.streams[detail].setXYZW(actor, tint.r, tint.g, tint.b, row + 0.5);
  }
  upload(detail: number, count: number) {
    const stream = this.streams[detail];
    stream.clearUpdateRanges();
    if (count) {
      stream.addUpdateRange(0, count * 4);
      stream.needsUpdate = true;
    }
  }
  dispose() {
    this.atlas.dispose();
  }
}

/** Keep the role dye on the shell. The rubber gasket, optical shield and
 * anodised hinge must retain their own albedo under every instance tint. */
export function installPitVisor(material: T.MeshStandardMaterial) {
  chainShaderHook(material, 'pit-visor-v1', (shader) => {
    const parts = 'varying vec3 vPitShell; varying vec3 vPitGrade;';
    injectDeclarations(shader, 'common', parts, 'vertex');
    injectDeclarations(shader, 'common', parts, 'fragment');
    injectAfter(
      shader,
      'color_vertex',
      `
      vPitShell = position;
      vPitGrade = vec3(step(.76,color.r),step(.6,color.r) * (1.-step(.51,color.b)),1.-step(.04,color.r));
    `,
      'vertex',
    );
    injectAfter(
      shader,
      'metalnessmap_fragment',
      `
    {
      float paint = vPitGrade.x;
      float hinge = vPitGrade.y;
      float rubber = vPitGrade.z * (1. - vCrewLens);
      vec3 p = vPitShell;
      float px = max(.0003, max(fwidth(p.x),fwidth(p.y)) * .56);
      // Sweep twin crown rails around the temple, then behind the ear.
      float crown = abs(p.x) - .034 + .20 * p.z;
      float cap = smoothstep(.038,.074,p.y);
      float tape = 1. - smoothstep(.006,.006 + px,abs(crown));
      float keyline = 1. - smoothstep(.001,.001 + px,abs(crown - .012));
      vec3 base = diffuseColor.rgb;
      base *= 1. - cap * paint * .67 * (1. - smoothstep(-.022,-.014,crown));
      base = mix(base,vec3(.81,.83,.8),paint * cap * (tape * .89 + keyline * .63));
      float bottom = smoothstep(.054,.092,-p.y - p.z * .15);
      base *= 1. - .31 * paint * bottom;
      // The backing is smoked. Vary tint with height, and leave the
      // reflected scene to the real light probes and surface normal.
      float mask = clamp(vCrewLens,0.,1.);
      float edge = smoothstep(.033,.045,abs(p.y+.003));
      vec3 smoked = mix(vec3(.012,.023,.036),vec3(.023,.048,.072),smoothstep(-.045,.018,p.y));
      base = mix(base,smoked * (1. - .65 * edge),mask);
      base = mix(base,vec3(.019,.021,.026),rubber);
      diffuseColor.rgb = mix(base,vec3(.51,.41,.22),hinge);
      metalnessFactor = clamp(.08 + .4 * mask + .78 * hinge - .07 * rubber,0.,1.);
      roughnessFactor = mix(roughnessFactor,.135,mask);
      roughnessFactor = mix(roughnessFactor,.235,paint + hinge);
      roughnessFactor = mix(roughnessFactor,.74,rubber);
    }
    `,
      'fragment',
    );
  });
}
