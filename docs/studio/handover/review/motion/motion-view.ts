import { VEHICLES } from '../../src/simulation/vehicles.ts';
import { bodySheetFor } from '../../src/rendering/vehicle-bodies/body-sheet.ts';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BikeShells } from '../../src/rendering/bike.ts';
import { FormulaCar } from '../../src/rendering/car.ts';
import { loadDriverAsset } from '../../src/rendering/driver-asset.ts';
import { loadRivalLevels } from '../../src/rendering/a61-rival.ts';
import { VehicleBodies } from '../../src/rendering/vehicle-bodies/index.ts';
import {
  F,
  H,
  HEADER,
  CAR_STRIDE,
  W,
  WHEEL_BASE,
  WHEEL_STRIDE,
  wheelContactBase,
  BC,
} from '../../src/simulation/protocol.ts';
import { studioUniforms } from '../../src/rendering/studio/studio-frame.ts';
import { loadLazyData } from '../../src/core/lazy-data.ts';
import { FestivalCarFinish } from '../../src/rendering/open-world/festival-car-finish.ts';
const titles = {
  formula: ['01', 'FORMULA', 'APX-01', 'Aurel'],
  gp: ['02', 'ROAD RACING', 'GP-R1', 'Poggio Alto'],
  mx: ['03', 'MOTOCROSS', 'MX 450', 'Valley Ridge'],
  festival: ['04', 'FESTIVAL', 'EH-3', 'Solvane'],
};
const colors = { formula: '#9e9bff', gp: '#6cd7ff', mx: '#ffb36a', festival: '#61ead1' };
export async function sceneFor(d, w = 768, h = 432) {
  const [meta, bytes] = await Promise.all([
    fetch('/' + d + '.json').then((r) => r.json()),
    fetch('/' + d + '.f32').then((r) => r.arrayBuffer()),
    loadLazyData(),
  ]);
  const canvas = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.93;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, w / h, 0.04, 55);
  const mx = d === 'mx',
    gp = d === 'gp',
    isBike = gp || mx;
  const env = new RoomEnvironment();
  scene.environment = new T.PMREMGenerator(renderer).fromScene(env, 0.05).texture;
  scene.environmentIntensity = 0.85;
  const ambient = new T.HemisphereLight(0x9ebeda, 0xa78161, 0.76);
  const key = new T.DirectionalLight(0xffecd5, 2.33);
  key.position.set(3.5, 5.8, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.006;
  key.shadow.bias = -0.00015;
  const extent = isBike ? 2.7 : 4.2;
  Object.assign(key.shadow.camera, {
    left: -extent,
    right: extent,
    top: extent,
    bottom: -extent,
    near: 0.1,
    far: 26,
  });
  key.shadow.camera.updateProjectionMatrix();
  const edge = new T.DirectionalLight(0xd5e7ff, 2.6);
  edge.position.set(-6, 2.8, -4);
  const halo = new T.DirectionalLight(0xeadfdc, 1.4);
  halo.position.set(5, 0.3, -3);
  scene.add(ambient, key, key.target, edge, halo);
  const actor = new T.Group();
  scene.add(actor);
  const bike = isBike ? new BikeShells() : null;
  if (bike) actor.add(bike.root);
  const hosts = [{ root: new T.Group(), lodLevel: 0 }];
  const hero =
    d === 'formula'
      ? new FormulaCar(0, undefined, await loadDriverAsset(), undefined, await loadRivalLevels())
      : null;
  if (hero) actor.add(hero.root);
  const car = d === 'festival' ? new VehicleBodies() : null;
  if (car) actor.add(car.root);
  const grade = d === 'festival' ? new FestivalCarFinish() : null;
  const domeTexture = document.createElement('canvas');
  domeTexture.width = 2;
  domeTexture.height = 512;
  const sky = domeTexture.getContext('2d'),
    wash = sky.createLinearGradient(0, 0, 0, 512);
  wash.addColorStop(0, '#0a111e');
  wash.addColorStop(0.6, '#263a4b');
  wash.addColorStop(1, '#0a1218');
  sky.fillStyle = wash;
  sky.fillRect(0, 0, 2, 512);
  scene.background = new T.CanvasTexture(domeTexture);
  scene.background.colorSpace = T.SRGBColorSpace;
  scene.fog = new T.FogExp2(0x233645, isBike ? 0.076 : 0.049);
  const road = new T.BufferGeometry(),
    xyz = new T.Float32BufferAttribute(new Float32Array(7 * 45 * 3), 3);
  const indices = [],
    uv = [];
  for (let ix = 0; ix < 7; ix++)
    for (let iz = 0; iz < 45; iz++) {
      const i = ix * 45 + iz;
      const over = ix === 0 ? -24 : ix === 6 ? 24 : (ix - 3) * 0.66,
        z = iz === 0 ? -27 : iz === 44 ? 27 : (iz - 22) * 0.2;
      xyz.setXYZ(i, over, 0, z);
      uv.push(over / 3, z / 3);
      if (ix < 6 && iz < 44) indices.push(i, i + 1, i + 45, i + 1, i + 46, i + 45);
    }
  road.setIndex(indices);
  road.setAttribute('position', xyz);
  road.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const surface = document.createElement('canvas');
  surface.width = surface.height = 256;
  const ctx = surface.getContext('2d');
  ctx.fillStyle = mx ? '#57463c' : '#404a55';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = i % 2 ? '#bfced50f' : '#10181e22';
    ctx.fillRect((i * 71832.322) % 256, (i * i * 292.241) % 256, 1.1 + Math.cos(i), 2.5 + (i % 12));
  }
  ctx.fillStyle = mx ? '#91765d' : '#68707c';
  ctx.fillRect(122, 0, 1.2, 256);
  ctx.fillStyle = mx ? '#ae8b66' : '#7c8ca0';
  ctx.fillRect(118, 14, 5, 21);
  const asphalt = new T.CanvasTexture(surface);
  asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping;
  asphalt.colorSpace = T.SRGBColorSpace;
  asphalt.anisotropy = 4;
  const belt = new T.Mesh(
    road,
    new T.MeshStandardMaterial({
      map: asphalt,
      roughness: 0.8,
      metalness: 0.03,
      side: T.DoubleSide,
    }),
  );
  const footprint = Array.from({ length: 4 }, () => new T.Vector3());
  const occlusion = new T.Vector3();
  belt.material.onBeforeCompile = (shader) => {
    shader.uniforms.patchList = { value: footprint };
    shader.uniforms.shadowSection = { value: occlusion };
    shader.vertexShader =
      'varying vec2 beltPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n beltPoint=position.xz;',
      );
    shader.fragmentShader =
      'varying vec2 beltPoint; uniform vec3 patchList[4]; uniform vec3 shadowSection;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 r=beltPoint/shadowSection.xy;
      float ao=shadowSection.z * exp(-dot(r,r)) * .66;
      for(int k=0;k<4;k++) {
        vec2 d=(beltPoint-patchList[k].xy)/vec2(.15,.24);
        ao=max(ao,patchList[k].z * exp(-dot(d,d))*.91);
      }
      outgoingLight*=1.-ao;
      #include <opaque_fragment>
    `,
      );
  };
  belt.receiveShadow = true;
  belt.frustumCulled = false;
  scene.add(belt);
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  const ink = image.getContext('2d');
  const face = titles[d],
    acc = colors[d];
  let i = -1;
  return (j) => {
    const info = meta[j];
    const f = new Float32Array(bytes, j * (HEADER + CAR_STRIDE) * 4, HEADER + CAR_STRIDE),
      o = HEADER;
    const q = new T.Quaternion().fromArray(f, o + F.QX);
    const position = new T.Vector3().fromArray(f, o + F.X);
    const host = hosts[0].root;
    host.position.copy(position);
    host.quaternion.copy(q);
    // Keep all authored poses in world space including the ground normals.
    const orbit = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), info.yaw);
    belt.position.copy(position);
    belt.quaternion.copy(orbit);
    scene.environmentRotation.y = info.yaw;
    key.position.set(3.5, 5.8, 4.2).applyQuaternion(orbit).add(position);
    key.target.position.copy(position);
    edge.position.set(-6, 2.8, -4).applyQuaternion(orbit);
    halo.position.set(5, 0.3, -3).applyQuaternion(orbit);
    const duration = 0.025;
    const u = j / 95;
    const yaw = gp
      ? -1.94 + 1.14 * u
      : mx
        ? 1.99 - 0.89 * u
        : d === 'festival'
          ? -2.12 + 1.42 * u
          : 0.72 + 1.24 * u;
    const distance = gp ? 4.34 : mx ? 5.86 : d === 'festival' ? 7.74 : 7.61;
    const rise = gp ? 0.6 : mx ? 0.35 : d === 'festival' ? 0.72 : 0.98;
    const eyeY = gp ? 0.09 : mx ? 0.023 : d === 'festival' ? 0.24 : 0.06;
    camera.position.set(Math.sin(yaw) * distance, eyeY + rise, Math.cos(yaw) * distance);
    camera.position.applyQuaternion(orbit).add(position);
    camera.lookAt(position.x, position.y + eyeY, position.z);
    camera.updateMatrixWorld(true);
    const t = f[H.TIME];
    if (hero) {
      hero.setLod(0, 'high', true);
      hero.update(f, f, o, 1, duration, t, false);
    }
    if (bike) bike.update(f, f, 1, hosts, camera, 'high', 0);
    if (car) {
      car.update(f, f, 1, hosts, false, { follow: 0, cockpit: false, camera: camera.position });
      if (i === -1) grade.bind(car.root, VEHICLES.eh3, bodySheetFor(VEHICLES.eh3));
      grade.update(f, true);
    }
    const chassis = VEHICLES[info.id];
    for (let k = 0; k < 4; k++) {
      const mark = footprint[k];
      const force = f[o + WHEEL_BASE + k * WHEEL_STRIDE + W.LOAD];
      if (isBike && k % 2) {
        mark.set(0, 0, 0);
        continue;
      }
      if (gp) {
        const point = new T.Vector3()
          .fromArray(f, wheelContactBase(o, k) + BC.X)
          .sub(position)
          .applyQuaternion(orbit.clone().invert());
        mark.set(point.x, point.z, Math.min(1, force / 420));
      } else {
        const station = chassis.wheelPositions[k];
        const hub = new T.Vector3(...station)
          .applyQuaternion(q)
          .applyQuaternion(orbit.clone().invert());
        mark.set(hub.x, hub.z, Math.min(1, force / (isBike ? 420 : 900)));
      }
    }
    occlusion.set(
      isBike ? 0.38 : 1.06,
      isBike ? 1.12 : 2.46,
      1 - T.MathUtils.smoothstep(info.y - info.track[157], 0.8, 1.65),
    );
    i = j;
    for (let k = 0; k < xyz.count; k++) xyz.setY(k, info.track[k] - info.y - 0.008);
    xyz.needsUpdate = true;
    road.computeVertexNormals();
    asphalt.offset.y = info.dist / 3;
    actor.traverseVisible((n) => {
      if (n.isMesh && !n.material.transparent) {
        n.castShadow = true;
        n.receiveShadow = true;
      }
    });
    renderer.render(scene, camera);
    ink.drawImage(canvas, 0, 0);
    ink.save();
    ink.scale(w / 960, h / 540);
    ink.fillStyle = acc;
    ink.fillRect(38, 34, 4, 34);
    const text = (s, x, y, size, color, weight = 600, align = 'left') => {
      ink.font = weight + ' ' + size + 'px "Liberation Sans",sans-serif';
      ink.fillStyle = color;
      ink.textAlign = align;
      ink.fillText(s, x, y);
    };
    text(face[0] + '  /  ' + face[1], 54, 45, 13, acc, 700);
    text(face[2] + '    ·    ' + face[3], 54, 68, 20, '#eef6ff', 600);
    text('MOTOBOUND', 920, 46, 17, '#edf4fa', 700, 'right');
    text('MOTION STUDY     /     0.6×', 920, 67, 11, '#b0c4d4', 600, 'right');
    let foot = ink.createLinearGradient(0, 426, 0, 540);
    foot.addColorStop(0, '#050c1500');
    foot.addColorStop(1, '#050c15df');
    ink.fillStyle = foot;
    ink.fillRect(0, 426, 960, 114);
    text(Math.round(info.speed * 3.6) + '  KM/H', 38, 503, 21, '#ffffff', 700);
    let sign = (n) => (n > 0 ? '+' : '');
    const telemetry = mx
      ? 'REAR LOAD    ' + (f[o + WHEEL_BASE + WHEEL_STRIDE * 2 + W.LOAD] / 1000).toFixed(2) + ' kN'
      : gp
        ? 'LEAN    ' + Math.abs((info.lean * 180) / Math.PI).toFixed(1) + '°'
        : 'LATERAL    ' + sign(info.g) + info.g.toFixed(2) + ' G';
    text(telemetry, 187, 503, 15, '#e1ecf3', 600);
    text('SIM TIME    ' + info.t.toFixed(3) + ' s', 920, 503, 15, '#e1ecf3', 600, 'right');
    ink.fillStyle = '#ffffff30';
    ink.fillRect(38, 519, 882, 2);
    ink.fillStyle = acc;
    ink.fillRect(38, 519, 882 * u, 2);
    ink.restore();
    return {
      url: image.toDataURL('image/png'),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      err: renderer.getContext().getError(),
    };
  };
}
