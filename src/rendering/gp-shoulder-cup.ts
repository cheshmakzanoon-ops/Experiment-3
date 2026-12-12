import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** Replaceable skid plate fixed to the humerus. Its swept cylindrical face
 * follows the deltoid with a return buried in the soft leather cradle.
 * Coordinates in the U=2..4 strip identify this part on the trim material. */
export function shoulderCup(side: number, high: boolean) {
  const n = high ? 20 : 12;
  const rings = high ? [.28, .58, .82, .95, 1, 1.04] : [.47, .82, 1, 1.04];
  const positions: number[] = [], uv: number[] = [], index: number[] = [];
  const shade: number[] = [];
  const emit = (u: number, v: number, r: number) => {
    const y = .07 + .057 * v;
    const z = .002 + .0445 * u * (1 - .12 * v) - .0075 * v;
    const rim = T.MathUtils.smoothstep(r, .8, 1) * .0028 + (r > 1 ? .022 : 0);
    const depth = Math.sqrt(1 - ((z - .002) / .071) ** 2);
    const rollover = v < 0 ? .0115 : .0042;
    const radius = .0785 - .098 * (y - .076) - rollover * v * v;
    positions.push(-side * (radius * depth - rim), y, z);
    uv.push(3 + u, v);
    // Preserve the broad machined highlight across the triangulated face.
    const normal = new T.Vector3(-side, (.098 + 2 * rollover * v / .057) * depth,
      radius * (z - .002) / (.071 * .071 * depth)).normalize();
    shade.push(...normal.toArray());
  };
  const triangle = (a: number, b: number, c: number) =>
    side > 0 ? index.push(a, b, c) : index.push(a, c, b);
  emit(0, 0, 0);
  for (const [j, r] of rings.entries()) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * i / n;
      const c = Math.cos(a), s = Math.sin(a);
      emit(r * Math.sign(c) * Math.abs(c) ** .72, r * Math.sign(s) * Math.abs(s) ** .72, r);
      const here = j * n + 1 + i, next = j * n + 1 + (i + 1) % n;
      if (j === 0) triangle(0, here, next);
      else {
        triangle(here - n, here, next);
        triangle(here - n, next, next - n);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i <= (rings.length - 2) * n; i++) {
    normal.setXYZ(i, shade[3*i], shade[3*i+1], shade[3*i+2]);
  }
  return geometry;
}

/** The same trim draw also serves the visor fasteners and boot hardware.
 * Turn off the shallow slots and screw detail as they fall below a pixel. */
export function installShoulderFinish(material: T.MeshStandardMaterial, accent: number) {
  const tint = new T.Color(accent);
  chainShaderHook(material, 'shoulder-skid-plate-v1', shader => {
    shader.uniforms.cupTint = { value: tint };
    injectDeclarations(shader, 'common', 'varying vec2 vCup;', 'vertex');
    injectAfter(shader, 'begin_vertex', 'vCup=uv;', 'vertex');
    injectDeclarations(shader, 'common', `
      varying vec2 vCup;
      uniform vec3 cupTint;
      float cupMetal;`, 'fragment');
    injectAfter(shader, 'color_fragment', `{
      cupMetal=0.;
      if (vCup.x>1.8) {
        vec2 p=vec2(vCup.x-3.,vCup.y);
        float px=max(length(fwidth(p))*.6,.002);
        float radius=pow(dot(pow(abs(p),vec2(2.78)),vec2(1.)),1./2.78);
        float lip=1.-smoothstep(.91-px,.91+px,radius);
        float face=1.-smoothstep(.84-px,.84+px,radius);
        vec3 alloy=vec3(.077,.088,.104);
        float v=p.y-.24*p.x;
        float edge=min(abs(v-.27),min(abs(v-.41),abs(v-.55)));
        float rib=1.-smoothstep(.028-px,.028+px,edge);
        float width=1.-smoothstep(.41-px,.41+px,abs(p.x+.14));
        float slot=rib*width*(1.-smoothstep(.05,.24,px));
        float bolt=length(vec2((abs(p.x)-.53)*.8,p.y+.37));
        float recess=1.-smoothstep(.074-px,.074+px,bolt);
        float stud=1.-smoothstep(.043-px,.043+px,bolt);
        float paint=1.-smoothstep(.028-px,.028+px,abs(radius-.865));
        vec3 pad=mix(vec3(.013,.015,.017),cupTint*.55,paint*lip);
        cupMetal=face*(1.-recess)*(1.-slot);
        diffuseColor.rgb=mix(pad,alloy,cupMetal)+vec3(.21)*stud;
      }
    }`, 'fragment');
    injectAfter(shader, 'roughnessmap_fragment',
      'roughnessFactor=mix(roughnessFactor,.34,cupMetal);', 'fragment');
    injectAfter(shader, 'metalnessmap_fragment',
      'metalnessFactor=mix(metalnessFactor,.56,cupMetal);', 'fragment');
  });
}
