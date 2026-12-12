import * as T from 'three';
import { installCrowdShader, spectatorGeometry, spectatorVariation } from './crowd.ts';
import { pitBuildingLayout } from './pit-building-layout.ts';
import { gpPaddockPlan } from './venue-kit/gp-paddock-architecture.ts';
import { studioUniforms, useStudioUniforms } from './studio/studio-frame.ts';
import { chainShaderHook, injectAfter } from './studio/shader-hooks.ts';
import { tagWeatherSurface } from './weather-presentation.ts';
import type { Track } from '../simulation/track.ts';

// Metres along the gallery rail. Leave doorways, the section identities
// and individual bracket stations clear. Guests arrive in small parties.
const positions: readonly number[][] = [
  [-2.88, -2.09],
  [0.83, 1.66, 2.42],
  [],
  [1.31, 2.02],
  [-3.11, -2.4, 0.98],
  [2.08, 2.78],
  [-2.51, -1.59, 0.86],
  [-3.18, -2.46, 0.92, 1.81, 2.54],
  [-1.31, -0.57, 2.78],
  [],
  [-2.54, -1.61, 1.34],
  [1.62, 2.48],
];
const palette = [0x94382e, 0x1c3850, 0x265546, 0x48352c, 0xe8e3d8, 0x526375, 0x163047, 0x85462d];
const complexion = [0xdeae88, 0x714737, 0xc4906e, 0xac7656, 0x482a21, 0xe3bfa0];

type Frame = { x: number; y: number; z: number; yaw: number };
function matrix(f: Frame) {
  return new T.Matrix4().makeRotationY(f.yaw).setPosition(f.x, f.y, f.z);
}

export function galleryPlan(track: Track) {
  const gp = gpPaddockPlan(track);
  const race = gp.length !== 0;
  const bays = race
    ? gp.map(matrix)
    : pitBuildingLayout(track).flatMap((chunk) =>
        chunk.bays.map((bay) => matrix(chunk).multiply(matrix(bay))),
      );
  // Both buildings have a dedicated walkway outside the recessed gallery.
  // The authored sill is at 7.72 + .17 + .06, the GP slab at 6.7 + .11.
  const floor = race ? 6.81 : 7.95;
  const rail = race ? -8.05 : -7.88;
  const cap = race ? 7.84 : 8.93;
  const anchor = bays[6].clone();
  const inverse = anchor.clone().invert();
  const local = bays.map((b) => inverse.clone().multiply(b));
  const guests: T.Matrix4[] = [];
  for (const [i, bay] of local.entries()) {
    for (const [j, z] of positions[i].entries()) {
      const seed = i * 37 + j * 11;
      const look = 0.35 * Math.sin(seed * 1.63);
      const scale = 1.081 + 0.042 * Math.cos(seed * 1.36);
      // Feet in the standing sculpt lie 30 cm below its seat datum.
      // Rotate around them, so pairs can converse beside the guard rail.
      const guest = new T.Matrix4()
        .makeTranslation(rail + 0.51 + 0.092 * Math.sin(seed), floor, z)
        .multiply(new T.Matrix4().makeRotationY(look))
        .scale(new T.Vector3(scale, scale, scale))
        .multiply(new T.Matrix4().makeTranslation(0.36, 0.3, 0));
      guests.push(bay.clone().multiply(guest));
    }
  }
  return { race, local, anchor, guests, floor, rail, cap };
}

/** Flags draped over the outside of a rail. The top fold rests against
 * the tube. The stitched lower edge catches wind on the studio clock. */
function drapes(plan: ReturnType<typeof galleryPlan>) {
  const pos: number[] = [],
    uv: number[] = [],
    color: number[] = [],
    idx: number[] = [];
  const point = new T.Vector3();
  for (const [i, z, width, tint] of [
    [1, 1.46, 2.61, 0x9d3025],
    [4, -2.56, 2.18, 0x1b405e],
    [7, 1.67, 2.57, 0x1a695b],
    [8, -0.95, 1.86, 0xb88934],
    [10, -2.01, 2.96, 0x8b2528],
  ]) {
    const dye = new T.Color(tint);
    // The end chunks of A21 use a solid parapet, 11 cm lower than
    // the two metal balustrades under the club and operations levels.
    const solid = !plan.race && (i < 3 || i > 8);
    const top = solid ? 8.82 : plan.cap;
    const guard = solid ? -7.9 : plan.rail;
    // Two extra rows turn the fabric over the tube and back into the
    // gallery. Only the outside hem hangs free in the wind.
    const layers = [-0.135, -0.037, 0, 0.25, 0.5, 0.75, 1];
    for (let j = 0; j <= 9; j++) {
      const u = j / 9;
      for (const [k, v] of layers.entries()) {
        const crease = 0.034 * Math.sin(17 * u + 0.65 * k + i) + 0.015 * Math.cos(31 * u + v);
        const out = v < 0 ? (k === 0 ? 0.079 : 0.003) : (solid ? -0.076 : -0.053) - 0.118 * v;
        const drop = v < 0 ? (k === 0 ? -0.105 : 0.054) : 0.011 - 0.822 * v;
        const tension = Math.max(0.04, v);
        point.set(
          guard + out + tension * crease,
          top + drop - 0.047 * Math.sin(u * Math.PI) * tension,
          z + width * (u - 0.5),
        );
        point.applyMatrix4(plan.local[i]);
        pos.push(point.x, point.y, point.z);
        color.push(dye.r, dye.g, dye.b);
        uv.push(u, v);
        const n = pos.length / 3 - 1;
        if (k && j)
          idx.push(n - layers.length - 1, n - 1, n - layers.length, n - layers.length, n - 1, n);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.19;
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.89, side: T.DoubleSide });
  tagWeatherSurface(m, 'fabric', 0.37);
  chainShaderHook(m, 'club-rail-drapes-v1', (shader) => {
    useStudioUniforms(shader, ['studioWind'], 'vertex');
    const vary = 'varying vec2 vClubUv;';
    injectAfter(shader, 'common', vary, 'vertex');
    injectAfter(shader, 'common', vary, 'fragment');
    injectAfter(
      shader,
      'begin_vertex',
      /* glsl */ `
      vClubUv=uv;
      float freedom=max(uv.y,0.)*max(uv.y,0.);
      float wind=min(length(studioWind.xy)*.08,1.)*(.65+.35*studioWind.w);
      float phase=studioWind.z*2.17+position.z*3.43-uv.y*4.;
      float wave=sin(phase)+.29*sin(phase*2.57);
      transformed.x-=freedom*(.028+wind*(.077+.05*wave));
      transformed.y+=freedom*(.009+.026*wind)*wave;
    `,
      'vertex',
    );
    injectAfter(
      shader,
      'color_fragment',
      /* glsl */ `{
      vec2 p=vClubUv;
      float aa=max(.003,length(fwidth(p)));
      float stripe=.5-abs(p.y-.5);
      float band=1.-smoothstep(.031-aa,.031+aa,abs(stripe-.107));
      vec2 icon=p-.5;
      float emblem;
      if(vColor.b>vColor.g) emblem=abs(length(icon*vec2(2.55,1.))-.205)*.55;
      else if(vColor.r>vColor.g*1.7) emblem=abs(abs(icon.y+.5*icon.x)-.094)*.6;
      else emblem=abs(abs(icon.x)-.119+.17*icon.y);
      float ink=(1.-smoothstep(.031-aa,.031+aa,emblem))*smoothstep(.188-aa,.188+aa,stripe);
      float seam=1.-smoothstep(.004-aa,.004+aa,abs(stripe-.034));
      float thread=sin(258.*p.y+2.8*sin(p.x*43.))*sin(640.*p.x);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.778,.744,.679),max(band,ink));
      diffuseColor.rgb*=(.77+.23*smoothstep(0.,.28,p.y))*(1.-.29*seam+.116*thread*(1.-smoothstep(.003,.014,aa)));
    }`,
      'fragment',
    );
  });
  const flags = new T.Mesh(g, m);
  flags.name = 'Club balcony · supporter drapes';
  flags.receiveShadow = true;
  return flags;
}

/** An upper-storey audience. Close to the gallery and directly opposite
 * the pits, keep a mid-detail sculpt. Reuse its actual skin, eye, accessory
 * and weather shader. The group lives under the main crowd visibility switch
 * and adds no depth cast, palette, skinning pass, or CPU pose per person. */
export function buildGalleryObservers(track: Track) {
  const plan = galleryPlan(track);
  const root = new T.Group();
  root.name = 'Hospitality gallery · trackside observers';
  root.position.setFromMatrixPosition(plan.anchor);
  root.quaternion.setFromRotationMatrix(plan.anchor);
  const lod = new T.LOD();
  lod.name = 'Club balcony · audience detail';
  const n = plan.guests.length;
  const phase = new Float32Array(n),
    style = new Float32Array(n * 4),
    skin = new Float32Array(n * 3);
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  tagWeatherSurface(m, 'fabric', 0.25, 'spectator');
  const uniforms = {
    crowdClock: { value: new T.Vector2() },
    crowdMotion: { value: 1 },
    crowdReaction: { value: new T.Vector2() },
    crowdGpYaw: { value: 0 },
    crowdGpSeats: { value: new T.Vector3() },
  };
  installCrowdShader(m, uniforms, true);
  const colour = new T.Color();
  for (let i = 0; i < n; i++) {
    const variation = spectatorVariation(i, 58313, true);
    style.set([variation[0], 0.4 + 0.6 * variation[1], 1, variation[3]], i * 4);
    // A second independent hash avoids aligning the shoulder-action
    // frequencies of adjacent guests, especially in a group of five.
    phase[i] = spectatorVariation(i, 7031, false)[3] * Math.PI * 2;
    colour
      .setHex(complexion[(i * 17 + Math.floor(i / 7)) % complexion.length])
      .toArray(skin, i * 3);
  }
  const anchor = plan.anchor.elements;
  // One shared response, from presented poses in the same camera-independent
  // frame as the wind. Weight the whole pack, avoiding a head snap when a
  // second competitor replaces the closest one. No retained clock history.
  const pose = () => {
    const time = studioUniforms.studioTime.value;
    uniforms.crowdClock.value.set((time * 0.71) % (2 * Math.PI), (time * 0.43) % (2 * Math.PI));
    let interest = 0,
      yaw = 0,
      slope = 0;
    for (let i = 0; i < studioUniforms.studioCarCount.value; i++) {
      const car = studioUniforms.studioCarPose.value[i];
      const x = car.x - anchor[12],
        z = car.y - anchor[14];
      const beyond = -(anchor[0] * x + anchor[2] * z) - 7;
      if (beyond < 2) continue;
      const along = anchor[8] * x + anchor[10] * z;
      const distance = beyond * beyond + along * along;
      const w = 1 - T.MathUtils.smoothstep(distance, 600, 13800);
      interest += w;
      yaw += w * T.MathUtils.clamp(Math.atan2(along, beyond), -0.86, 0.86);
      slope -= w * Math.min(0.013, beyond / distance);
    }
    const weight = 1 / Math.max(1, interest);
    uniforms.crowdGpYaw.value = yaw * weight;
    uniforms.crowdGpSeats.value.set(0, slope * weight, slope * weight);
    uniforms.crowdReaction.value.set(Math.min(0.71, interest * 0.44), 0);
  };
  // One active draw in every view. The pivot is the middle bay, 35 m
  // from the pit straight. Keep gestures during the fly-by, preserve
  // identical identities across changes and cull the distant audience.
  for (const detail of [1, 2] as const) {
    const geometry = spectatorGeometry(detail);
    geometry.setAttribute('spectatorPhase', new T.InstancedBufferAttribute(phase, 1));
    geometry.setAttribute('spectatorSkin', new T.InstancedBufferAttribute(skin, 3));
    geometry.setAttribute('spectatorStyle', new T.InstancedBufferAttribute(style, 4));
    const people = new T.InstancedMesh(geometry, m, n);
    people.name = 'Club balcony · guests ' + detail;
    for (let i = 0; i < n; i++) {
      people.setMatrixAt(i, plan.guests[i]);
      people.setColorAt(i, colour.setHex(palette[(i * 5 + Math.floor(i / 3)) % palette.length]));
    }
    people.computeBoundingSphere();
    people.boundingSphere!.radius += 0.57;
    people.receiveShadow = true;
    people.onBeforeRender = pose;
    lod.addLevel(people, detail === 1 ? 0 : 40, 0.06);
  }
  lod.addLevel(new T.Group(), 226, 0.07);
  root.add(lod, drapes(plan));
  return root;
}
