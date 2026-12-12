import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { cabinLegend } from './cabin-fittings.ts';
import type { CabinLayout } from './cabin.ts';
import { roundedBox } from './loft.ts';

/** All original wheel components turn in one draw. The surface attribute
 * keeps leather, cast alloy and switch plastic physically distinct. */
const wheelMaterial = new T.MeshStandardMaterial({
  name: 'Cabin steering leather, alloy and switches',
  vertexColors: true,
});
wheelMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nattribute vec4 wheelFinish; varying vec4 vWheelFinish;',
    )
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWheelFinish=wheelFinish;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vWheelFinish;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // Rim UVs are continuous through both seams. Average the perforations
      // and crossed binding stitches before a pitch falls below two pixels.
      vec2 wrap = vWheelFinish.zw;
      float grip = step(-0.5,wrap.x);
      vec2 pores = wrap * vec2(230.,24.);
      vec2 span = fwidth(pores);
      pores.x += 0.5*mod(floor(pores.y),2.);
      float hole = 1.-smoothstep(.085,.24,length(fract(pores)-.5));
      hole = grip * mix(hole,.07,smoothstep(.18,.53,max(span.x,span.y)));
      float hem = abs(wrap.y-.585);
      vec2 thread = wrap.x * 132. + vec2(1.,-1.) * (wrap.y-.585)*9.;
      vec2 stitch = abs(fract(thread)-.5);
      float welt = (1.-smoothstep(.018,.044,hem)) * grip;
      float yarn = (1.-smoothstep(.046,.15,min(stitch.x,stitch.y))) * welt;
      yarn = mix(yarn,.24*welt,smoothstep(.22,.63,span.x));
      diffuseColor.rgb *= 1.-.57*hole-.46*welt;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.36,.32,.26),.62*yarn);`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=vWheelFinish.x+.16*hole+.06*welt;',
    )
    .replace(
      '#include <metalnessmap_fragment>',
      '#include <metalnessmap_fragment>\nmetalnessFactor=vWheelFinish.y;',
    );
};
wheelMaterial.customProgramCacheKey = () => 'festival-driving-wheel-v2';

interface Finish {
  color: number;
  roughness: number;
  metalness: number;
}
const rubber = { color: 0x24282b, roughness: 0.72, metalness: 0 };
const leather = { color: 0x353432, roughness: 0.55, metalness: 0 };
const wood = { color: 0x805231, roughness: 0.33, metalness: 0 };
const metal = { color: 0x9da4a6, roughness: 0.31, metalness: 0.82 };
const satin = { color: 0x676d70, roughness: 0.41, metalness: 0.61 };
const key = { color: 0x474b4d, roughness: 0.56, metalness: 0 };
const marking = { color: 0xb8c1bb, roughness: 0.48, metalness: 0.04 };

function plate(shape: T.Shape, depth: number, bevel: number, compact = false) {
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: !compact,
    bevelSegments: 2,
    steps: 1,
    bevelThickness: bevel,
    bevelSize: bevel,
    curveSegments: compact ? 2 : 8,
  });
}

function spoke(radius: number, classic: boolean, lower: boolean, compact = false) {
  const shape = new T.Shape(),
    w = classic ? 0.012 : lower ? 0.016 : 0.021;
  shape.moveTo(0.025, -w);
  shape.quadraticCurveTo(radius * 0.61, -w * 0.87, radius * 0.92, -w * 0.67);
  shape.quadraticCurveTo(radius * 1.02, 0, radius * 0.92, w * 0.8);
  shape.quadraticCurveTo(radius * 0.65, w * 0.75, 0.031, w * 1.25);
  shape.lineTo(0.025, -w);
  if (classic && !compact) {
    for (const [fraction, size] of [
      [0.47, 0.005],
      [0.64, 0.0045],
      [0.8, 0.0038],
    ]) {
      const hole = new T.Path();
      hole.absellipse(fraction * radius, 0, size * 1.55, size, 0, Math.PI * 2, true, 0);
      shape.holes.push(hole);
    }
  } else if (!classic && lower && !compact) {
    const hole = new T.Path();
    hole.absellipse(radius * 0.63, 0, radius * 0.16, 0.005, 0, Math.PI * 2, true, 0);
    shape.holes.push(hole);
  }
  return plate(shape, classic ? 0.003 : 0.006, classic ? 0.0006 : 0.0014, compact);
}

function airbag(radius: number, wide: boolean) {
  const s = new T.Shape(),
    hw = radius * (wide ? 0.52 : 0.43),
    hh = radius * 0.36;
  s.moveTo(-hw * 0.73, hh);
  s.quadraticCurveTo(0, hh * 1.13, hw * 0.73, hh);
  s.quadraticCurveTo(hw * 1.15, hh * 0.94, hw * 0.94, hh * 0.15);
  s.lineTo(hw * 0.53, -hh * 0.8);
  s.quadraticCurveTo(hw * 0.45, -hh, 0, -hh);
  s.quadraticCurveTo(-hw * 0.45, -hh, -hw * 0.53, -hh * 0.8);
  s.lineTo(-hw * 0.94, hh * 0.15);
  s.quadraticCurveTo(-hw * 1.15, hh * 0.94, -hw * 0.73, hh);
  return s;
}

function rim(radius: number, classic: boolean, sport: boolean, race: boolean, compact = false) {
  const points: number[] = [],
    wrap: number[] = [],
    index: number[] = [],
    segments = compact ? 28 : 80,
    section = compact ? 6 : 12;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2,
      x = Math.cos(a),
      y = Math.sin(a);
    const rest = Math.exp(-((y - 0.27) ** 2) / 0.03) * Math.abs(x) ** 4;
    for (let j = 0; j <= section; j++) {
      const b = (j / section) * Math.PI * 2,
        outward = Math.cos(b),
        depth = Math.sin(b);
      const grip = classic ? 0.013 : 0.0165;
      const radial = radius + outward * (grip + (outward < 0 ? rest * 0.008 : rest * 0.001));
      wrap.push(i / segments, j / section);
      const bottom = race ? 0.018 : sport ? 0.0045 : 0;
      points.push(
        radial * x,
        radial * y + bottom * Math.max(0, (-y - 0.7) / 0.3) ** 2,
        depth * (grip * 1.13 + rest * 0.002),
      );
    }
  }
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < section; j++) {
      const a = i * (section + 1) + j,
        b = a + section + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('wrap', new T.Float32BufferAttribute(wrap, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Weld lighting across both duplicated parameter seams.
  const n = g.getAttribute('normal'),
    v = new T.Vector3(),
    w = new T.Vector3();
  const weld = (a: number, b: number) => {
    v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  };
  for (let i = 0; i <= segments; i++) weld(i * (section + 1), i * (section + 1) + section);
  for (let j = 0; j <= section; j++) weld(j, segments * (section + 1) + j);
  return g;
}

export function roadSteeringWheel(layout: CabinLayout) {
  const r = layout.wheel.radius;
  const classic = layout.id === 'rg63' || layout.id === 'rd2',
    race = layout.wheel.style === 'gt',
    sport = race || layout.style === 'supercar' || layout.style === 'prototype';
  const pieces: T.BufferGeometry[] = [];
  const add = (geometry: T.BufferGeometry, finish: Finish, stitched = false) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const wrap = g.getAttribute('wrap');
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const count = g.getAttribute('position').count,
      colors = new Float32Array(count * 3),
      surface = new Float32Array(count * 4);
    const c = new T.Color(finish.color);
    for (let i = 0; i < count; i++) {
      c.toArray(colors, i * 3);
      surface[i * 4] = finish.roughness;
      surface[i * 4 + 1] = finish.metalness;
      // Use continuous parameters at each end, even where normals are welded.
      surface[i * 4 + 2] = stitched ? wrap.getX(i) : -1;
      surface[i * 4 + 3] = stitched ? wrap.getY(i) : -1;
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.setAttribute('wheelFinish', new T.BufferAttribute(surface, 4));
    pieces.push(g);
  };
  const cover = classic && layout.id === 'rg63' ? wood : race ? rubber : leather;
  add(rim(r, classic, sport, race), cover, cover !== wood);
  for (const angle of [0.06, Math.PI - 0.06, -Math.PI / 2]) {
    add(
      spoke(r, classic, angle < 0)
        .rotateZ(angle)
        .translate(0, 0, classic ? 0.004 : 0.006),
      classic ? metal : satin,
    );
  }
  if (race) {
    // Gloved control layout: shallow dished hub, six retained bolts,
    // opposing thumb switches, encoder and shift paddles behind the spokes.
    const warning = { color: 0xf0ac21, roughness: 0.55, metalness: 0 };
    add(new T.CylinderGeometry(0.054, 0.047, 0.026, 30).rotateX(Math.PI / 2), satin);
    add(
      new T.CylinderGeometry(0.043, 0.04, 0.008, 30).rotateX(Math.PI / 2).translate(0, 0, -0.016),
      rubber,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      add(
        new T.CylinderGeometry(0.0032, 0.0037, 0.004, 6)
          .rotateX(Math.PI / 2)
          .translate(0.034 * Math.cos(a), 0.034 * Math.sin(a), -0.021),
        metal,
      );
    }
    add(
      new T.CylinderGeometry(0.015, 0.017, 0.014, 16).rotateX(Math.PI / 2).translate(0, 0, -0.026),
      satin,
    );
    add(new T.BoxGeometry(0.003, 0.016, 0.0015).translate(0, 0.007, -0.033), marking);
    // Engraved balance encoder. The index sits above the rolled grip and
    // the scale stays legible with hands high on the steering rim.
    for(let i=0;i<=10;i++) {
      const a=2.42*(i/5-1);
      const r=i===5?0.023:0.021;
      add(new T.BoxGeometry(0.0009,i%5?0.002:0.004,0.0005)
        .translate(0,r,-0.0202).rotateZ(a),marking);
    }
    add(cabinLegend('BIAS',0.0045).translate(0,-0.024,-0.0203),marking);
    const functions=[['RAD','PIT','FLS'],['ACK','WIP','LIM']];
    for (const side of [-1, 1]) {
      add(
        roundedBox(0.057, 0.072, 0.016, 0.009, 2).translate(side * r * 0.58, 0.005, -0.006),
        rubber,
      );
      for (const row of [-1, 0, 1]) {
        const x = side * (0.081 + 0.016 * (1 - row * row)),
          y = 0.005 + row * 0.022;
        add(cabinLegend(functions[side>0?0:1][row+1],0.0042)
          .translate(x+side*(row===0?-0.019:0.018),y,-0.0143),marking);
        add(
          new T.CylinderGeometry(0.009, 0.01, 0.005, 14)
            .rotateX(Math.PI / 2)
            .translate(x, y, -0.016),
          satin,
        );
        add(
          new T.CylinderGeometry(0.006, 0.007, 0.005, 14)
            .rotateX(Math.PI / 2)
            .translate(x, y, -0.02),
          row < 0 ? warning : { color: row ? 0xab2916 : 0x3077a1, roughness: 0.5, metalness: 0 },
        );
      }
      add(
        roundedBox(0.037, 0.096, 0.006, 0.004, 1)
          .rotateZ(-side * 0.19)
          .translate(side * r * 0.73, 0.034, 0.03),
        satin,
      );
    }
    add(
      new T.CylinderGeometry(0.017, 0.017, 0.016, 16, 1, true)
        .scale(1, 1, 1.13)
        .rotateZ(Math.PI / 2)
        .translate(0, r, 0),
      warning,
    );
  } else if (classic) {
    add(new T.CylinderGeometry(0.04, 0.037, 0.025, 32).rotateX(Math.PI / 2), satin);
    add(
      new T.CylinderGeometry(0.027, 0.029, 0.012, 32).rotateX(Math.PI / 2).translate(0, 0, -0.014),
      rubber,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      add(
        new T.CylinderGeometry(0.0025, 0.0025, 0.002, 6)
          .rotateX(Math.PI / 2)
          .translate(0.033 * Math.cos(a), 0.033 * Math.sin(a), -0.013),
        metal,
      );
    }
  } else {
    const shape = airbag(r, layout.style === 'truck' || layout.style === 'saloon');
    add(plate(shape, 0.025, 0.006).translate(0, 0, -0.024), rubber);
    add(plate(shape, 0.006, 0.003).scale(0.95, 0.93, 1).translate(0, 0, -0.032), leather);
    for (const side of [-1, 1]) {
      add(
        roundedBox(0.044, 0.031, 0.014, 0.006, 2)
          .rotateZ(side * 0.09)
          .translate(side * r * 0.65, 0.005, -0.001),
        rubber,
      );
      for (let i = 0; i < 3; i++) {
        const x = side * (r * 0.65 + (i - 1) * 0.011);
        add(roundedBox(0.009, 0.016, 0.006, 0.002, 1).translate(x, 0.005, -0.01), key);
        add(new T.BoxGeometry(0.004, 0.0013, 0.0008).translate(x, 0.008, -0.0131), marking);
      }
      if (sport)
        add(
          roundedBox(0.026, 0.064, 0.006, 0.006, 2)
            .rotateZ(-side * 0.2)
            .translate(side * r * 0.73, 0.035, 0.032),
          satin,
        );
    }
  }
  if (!race) {
    const face = classic ? -0.0205 : -0.0355;
    add(cabinLegend(layout.id, classic ? 0.008 : 0.012).translate(0, 0.002, face), marking);
    if (!classic) add(new T.BoxGeometry(0.047, 0.0014, 0.001).translate(0, -0.011, face), satin);
  }
  const closeCount = pieces.reduce((sum, piece) => sum + piece.getAttribute('position').count, 0);
  // Below 42 pixels the switch legends and spoke drillings are subpixel.
  // Keep the same rim profile, spoke directions and centre-pad outline.
  add(rim(r, classic, sport, race, true), cover);
  for (const angle of [0.06, Math.PI - 0.06, -Math.PI / 2])
    add(
      spoke(r, classic, angle < 0, true)
        .rotateZ(angle)
        .translate(0, 0, classic ? 0.004 : 0.006),
      classic ? metal : satin,
    );
  if (classic || race)
    add(new T.CylinderGeometry(0.04, 0.037, 0.027, 10).rotateX(Math.PI / 2), satin);
  else
    add(
      plate(
        airbag(r, layout.style === 'truck' || layout.style === 'saloon'),
        0.031,
        0,
        true,
      ).translate(0, 0, -0.027),
      leather,
    );
  const merged = mergeGeometries(pieces)!;
  // Weld precisely coincident position, normal AND finish. Both index ranges
  // share the buffer and are selected inside the actual camera pass.
  const geometry = mergeVertices(merged, 1e-6);
  merged.dispose();
  const smallCount = geometry.index!.count - closeCount;
  geometry.setDrawRange(0, closeCount);
  for (const piece of pieces) piece.dispose();
  const mesh = new T.Mesh(geometry, wheelMaterial);
  mesh.name = race
    ? 'Flat-bottom race wheel'
    : classic
      ? 'Drilled three-spoke road wheel'
      : 'Padded multifunction road wheel';
  mesh.castShadow = mesh.receiveShadow = true;
  const viewport = new T.Vector4(),
    centre = new T.Vector3();
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getCurrentViewport(viewport);
    centre.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = camera.projectionMatrix.elements[15] === 0 ? Math.max(0.02, -centre.z) : 1;
    const diameter = (r * viewport.w * camera.projectionMatrix.elements[5]) / depth;
    if (diameter < 42) geometry.setDrawRange(closeCount, smallCount);
    else geometry.setDrawRange(0, closeCount);
  };
  return mesh;
}
