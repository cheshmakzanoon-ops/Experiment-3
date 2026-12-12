import * as T from 'three';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';

/** Nine-metre auxiliary sloop. Cross-sections define the hull, stem,
 * cabin trunk and cockpit. Separate luff and leech dimensions drive both
 * the cut of the canvas and the changing curvature under wind. */
export function sloopGeometry() {
  const p: number[] = [],
    c: number[] = [],
    controls: number[] = [],
    index: number[] = [];
  const pigment = new T.Color();
  const vertex = (
    x: number,
    y: number,
    z: number,
    paint: number,
    dye = 0,
    chord = 0,
    camber = 0,
    slope = 0,
  ) => {
    const i = p.length / 3;
    p.push(x, y, z);
    pigment.setHex(paint);
    c.push(pigment.r, pigment.g, pigment.b);
    controls.push(dye, chord, camber, slope);
    return i;
  };
  const quad = (a: number, b: number, d: number, e: number) => index.push(a, b, d, a, d, e);
  const stations = [
    [-4.08, 0.84, 0.94],
    [-3.56, 1.24, 0.93],
    [-2.27, 1.535, 0.872],
    [-0.58, 1.62, 0.84],
    [1.38, 1.33, 0.873],
    [2.84, 0.844, 0.97],
    [3.91, 0.367, 1.14],
    [4.62, 0.03, 1.22],
  ];
  const cream = 0xe6e1cd,
    teak = 0xb9915e,
    metal = 0x8c958e;
  const sections = [
    [-0.94, 0.99, teak, 0],
    [-1, 0.938, cream, 0],
    [-0.986, 0.84, 0xd9d6ca, 1],
    [-0.934, 0.22, 0xb8bec4, 1],
    [-0.825, 0.15, cream, 0],
    [-0.529, -0.49, 0x364649, 0],
    [0, -0.91, 0x333d41, 0],
    [0.529, -0.49, 0x364649, 0],
    [0.825, 0.15, cream, 0],
    [0.934, 0.22, 0xb8bec4, 1],
    [0.986, 0.84, 0xd9d6ca, 1],
    [1, 0.938, cream, 0],
    [0.94, 0.99, teak, 0],
  ];
  stations.forEach(([z, width, height], i) => {
    sections.forEach(([x, h, paint, dye], j) => {
      const k = vertex(width * x, h * height, z - (h < 0 ? 0.14 : 0), paint, dye);
      const count = sections.length;
      if (i && j) quad(k - count - 1, k - count, k, k - 1);
    });
    const a = i * sections.length,
      b = a + sections.length - 1;
    if (i) quad(a - sections.length, a, b, b - sections.length);
    if (i === 0 || i === stations.length - 1) {
      const center = vertex(0, 0.246, z, 0x878e8f, 1);
      for (let j = 0; j < sections.length; j++)
        index.push(center, a + j, a + ((j + 1) % sections.length));
    }
  });
  // Raised coachroof and a lowered, dark companionway.
  const cabin = [
    [-1.62, 1.05, 1.42],
    [-0.9, 1.13, 1.57],
    [0.81, 0.98, 1.45],
    [2.05, 0.67, 1.18],
  ];
  const companion = p.length / 3;
  cabin.forEach(([z, width, height], row) => {
    for (const [i, [u, h, tint]] of [
      [-1, 0.825, cream],
      [-0.89, 0.926, cream],
      [-0.784, 0.981, 0x273d42],
      [-0.75, 1, cream],
      [0, 1.034, cream],
      [0.75, 1, cream],
      [0.784, 0.981, 0x273d42],
      [0.89, 0.926, cream],
      [1, 0.825, cream],
    ].entries()) {
      const k = vertex(u * width, h === 0.825 ? h : h * height, z, tint);
      if (i && row) quad(k - 10, k - 1, k, k - 9);
    }
  });
  for (const row of [0, cabin.length - 1]) {
    const k = companion + 9 * row;
    const center = vertex(0, 1.02, cabin[row][0], 0x524337);
    for (let i = 0; i < 8; i++) index.push(center, k + i, k + i + 1);
    index.push(center, k + 8, k);
  }
  const rod = (a: T.Vector3, b: T.Vector3, r: number, paint: number, moving = false) => {
    const axis = b.clone().sub(a).normalize();
    const x = new T.Vector3().crossVectors(axis, new T.Vector3(1, 0, 0)).normalize();
    const z = new T.Vector3().crossVectors(x, axis);
    const pt = new T.Vector3();
    const start = p.length / 3;
    for (const end of [a, b])
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        pt.copy(end)
          .addScaledVector(x, Math.cos(angle) * r)
          .addScaledVector(z, Math.sin(angle) * r);
        vertex(pt.x, pt.y, pt.z, paint, 0, moving ? 0.54 - pt.z : 0);
      }
    for (let i = 0; i < 6; i++) {
      const a = start + i,
        b = start + ((i + 1) % 6);
      quad(a, b, b + 6, a + 6);
    }
  };
  const mast = new T.Vector3(0, 11.83, 0.54);
  rod(new T.Vector3(0, 1.26, 0.54), mast, 0.062, cream);
  rod(new T.Vector3(0, 1.997, 0.54), new T.Vector3(0, 2.296, -3.63), 0.057, metal, true);
  rod(mast, new T.Vector3(0, 1.2, 4.34), 0.016, metal);
  rod(mast, new T.Vector3(0, 0.93, -4.03), 0.016, metal);
  for (const side of [-1, 1]) {
    for (const h of [5.35, 8.47]) {
      rod(new T.Vector3(0, h, 0.54), new T.Vector3(side * 1.07, h + 0.07, 0.54), 0.024, metal);
    }
    rod(mast, new T.Vector3(side * 1.39, 0.824, 0.34), 0.015, metal);
    rod(
      new T.Vector3(side * 1.18, 0.91, -1.46),
      new T.Vector3(side * 0.89, 0.95, -3.7),
      0.068,
      teak,
    );
  }
  for (const main of [true, false]) {
    const strips = 12,
      columns = 7;
    const start = p.length / 3;
    for (let j = 0; j <= strips; j++) {
      const v = j / strips;
      const chord = (main ? 3.64 : 3.72) * (1 - v) + (main ? 0.26 : 0.062);
      const front = main ? 0.5 : 4.164 - 3.08 * v;
      for (let i = 0; i <= columns; i++) {
        const u = i / columns;
        const y = main
          ? 2.1 + 9.24 * v + u * 0.283 * (1 - v)
          : 1.352 + 8.74 * v + u * 0.585 * (1 - v);
        const coloured = main ? j === 8 || j === 9 || j === 0 : j === 1;
        const fabric = j === 3 || j === 6 || j === 10 || i === columns || !i ? 0xd3cfbf : 0xf3f1e7;
        const offset = chord * u;
        const fullness = 0.115 * Math.sin(u * Math.PI) * chord;
        vertex(
          0,
          y,
          front - offset,
          fabric,
          coloured ? 1 : 0,
          offset,
          fullness,
          0.115 * Math.PI * Math.cos(u * Math.PI),
        );
        const a = start + j * (columns + 1) + i;
        if (i && j) quad(a - columns - 2, a - columns - 1, a, a - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setAttribute('clothCut', new T.Float32BufferAttribute(controls, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function trimSails(material: T.MeshStandardMaterial) {
  chainShaderHook(material, 'festival-sail-trim-v1', (shader) => {
    injectAfter(
      shader,
      'common',
      `
attribute vec4 clothCut;
attribute vec3 sailPressure;
`,
      'vertex',
    );
    injectAfter(
      shader,
      'color_vertex',
      'vColor.rgb = mix(color.rgb,vColor.rgb,clothCut.x);',
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `
if (clothCut.y>0.) {
  float billow=clothCut.z*sailPressure.y;
  transformed.x += sin(sailPressure.x)*clothCut.y+billow;
  transformed.z += (1.-cos(sailPressure.x))*clothCut.y;
  transformed.x += sailPressure.z*clothCut.z*sin(position.y*4.1+position.z*2.46);
}
`,
      'vertex',
    );
    injectAfter(
      shader,
      'beginnormal_vertex',
      `
if (clothCut.y>0.) {
  float angle=sailPressure.x + sailPressure.y*clothCut.w;
  objectNormal.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*objectNormal.xz;
}
`,
      'vertex',
    );
  });
}
