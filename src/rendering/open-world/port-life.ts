import * as T from 'three';
import { hash01 } from '../../simulation/open-world/noise.ts';
import { installCrewSkin } from '../crew-pose.ts';
import { CREW_BONES } from '../people-asset.ts';
import type { QualityPreset } from '../options.ts';
import type { PortPerson } from './port-life-plan.ts';
import { portMotion, PortStride, sampleWalk } from './port-stride.ts';
import { bindPortrait, dressPortResidents, portOutfit } from './port-tailor.ts';
import type { TerrainStreamer } from './terrain.ts';

const cloth = [
  0xedb25b, 0x366882, 0xab4531, 0x355047, 0xd8d3c5, 0x256a6e, 0x943647, 0x5e6985, 0x333945,
  0xf0e6d8, 0xce6438, 0x80998b, 0x405969, 0xe1ad9c, 0x4c303a, 0xb5c6d6,
];
const limits = {
  low: { total: 0, close: 0, range: 0, detail: 0 },
  medium: { total: 8, close: 2, range: 65, detail: 16 },
  high: { total: 14, close: 5, range: 96, detail: 25 },
  ultra: { total: 20, close: 6, range: 125, detail: 33 },
};
const capacity = limits.ultra.total;
const buffer = (size = 1) =>
  new T.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(
    T.DynamicDrawUsage,
  );

function pavementContact() {
  const width = 32;
  const rgba = new Uint8Array(width * width * 4);
  for (let i = 0; i < width * width; i++) {
    const x = (((i % width) + 0.5) * 2) / width - 1;
    const y = ((Math.floor(i / width) + 0.5) * 2) / width - 1;
    rgba[i * 4 + 1] = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 2);
  }
  const texture = new T.DataTexture(rgba, width, width);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x261c13,
      transparent: true,
      alphaMap: texture,
      opacity: 0.69,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      depthWrite: false,
    }),
    capacity * 2,
  );
  mesh.name = 'Port Ilse • shoe contact';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  return mesh;
}

function resident(person: PortPerson) {
  const identity = 1 + Math.floor(person.seed * 997);
  return {
    motion: portMotion(person),
    identity,
    female: identity % 2,
    dye: new T.Color(
      cloth[
        Math.floor(hash01(identity, person.kind === 'guest' ? person.side : 0, 307) * cloth.length)
      ],
    ),
    distance: 0,
  };
}
type Resident = ReturnType<typeof resident>;
const nearest = (a: Resident, b: Resident) => a.distance - b.distance;

/** The city population is pure animation data. Only the nearest visible
 * residents have a pose written to the 60×20 palette. The camera does
 * no skinning work outside Port Ilse or during a held photo. */
export class PortLife {
  readonly root = new T.Group();
  private readonly residents: Resident[];
  private readonly visible: Resident[] = [];
  private readonly bounds = new T.Box3();
  private readonly stride = new PortStride();
  private readonly matrices = new Float32Array(capacity * CREW_BONES * 16);
  private readonly bones = new T.DataTexture(
    this.matrices,
    CREW_BONES * 4,
    capacity,
    T.RGBAFormat,
    T.FloatType,
  );
  private readonly body = new T.MeshStandardMaterial({ roughness: 0.8 });
  private readonly depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  private readonly distance = new T.MeshDistanceMaterial();
  private readonly groups: T.InstancedMesh[] = [];
  private readonly contact = pavementContact();
  private readonly frustum = new T.Frustum();
  private readonly sphere = new T.Sphere(new T.Vector3(), 1.22);
  private readonly eye = new T.Vector3();
  private readonly view = new T.Matrix4();
  private readonly lastView = new T.Matrix4();
  private readonly lastCar = new T.Vector3();
  private readonly transform = new T.Matrix4();
  private readonly footprint = new T.Matrix4();
  private readonly scale = new T.Vector3();
  private lastTime = NaN;
  private lastPreset?: QualityPreset;

  constructor(
    plan: readonly PortPerson[],
    private readonly terrain?: Pick<TerrainStreamer, 'exactHeight'>,
  ) {
    this.residents = plan.map(resident);
    this.root.name = 'Port Ilse • terraces and promenade';
    this.root.visible = false;
    if (!plan.length) return;
    for (const p of plan) this.bounds.expandByPoint(this.eye.set(p.x, p.y, p.z));
    this.bounds.expandByScalar(20);
    for (const material of [this.body, this.depth, this.distance]) {
      installCrewSkin(material, this.bones, capacity, false);
      bindPortrait(material);
    }
    dressPortResidents(this.body);
    for (const lod of [1, 2] as const)
      for (const female of [false, true]) {
        const geometry = portOutfit(female, lod);
        geometry.setAttribute('crewSlot', buffer());
        geometry.setAttribute('portIdentity', buffer(4));
        const mesh = new T.InstancedMesh(geometry, this.body, capacity);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.name = geometry.name + ' ' + lod;
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.castShadow = lod === 1;
        mesh.customDepthMaterial = this.depth;
        mesh.customDistanceMaterial = this.distance;
        this.groups.push(mesh);
        this.root.add(mesh);
      }
    this.root.add(this.contact);
  }

  update(camera: T.Camera, preset: QualityPreset, time: number, car: T.Vector3 | null) {
    const { range, total, close, detail } = limits[preset];
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    if (!total || !this.residents.length || this.bounds.distanceToPoint(this.eye) > range) {
      this.root.visible = false;
      this.lastPreset = undefined;
      return;
    }
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (
      preset === this.lastPreset &&
      this.lastTime === time &&
      this.view.equals(this.lastView) &&
      (car ? this.lastCar.equals(car) : !Number.isFinite(this.lastCar.x))
    )
      return;
    this.lastView.copy(this.view);
    this.lastTime = time;
    this.lastPreset = preset;
    if (car) this.lastCar.copy(car);
    else this.lastCar.setScalar(NaN);
    this.frustum.setFromProjectionMatrix(this.view);
    this.visible.length = 0;
    for (const resident of this.residents) {
      const m = resident.motion,
        p = m.person;
      if ((p.x - this.eye.x) ** 2 + (p.z - this.eye.z) ** 2 > (range + 19) ** 2) continue;
      if (p.kind === 'walker') sampleWalk(m, time);
      this.sphere.center.set(m.x, m.y + 0.83, m.z);
      resident.distance = this.eye.distanceToSquared(this.sphere.center);
      if (resident.distance > range ** 2 || !this.frustum.intersectsSphere(this.sphere)) continue;
      // Keep a clear pavement if the driver has left the road.
      if (car && Math.abs(car.y - m.y) < 3 && (car.x - m.x) ** 2 + (car.z - m.z) ** 2 < 4.2 ** 2)
        continue;
      this.visible.push(resident);
    }
    this.visible.sort(nearest);
    for (const mesh of this.groups) mesh.count = 0;
    this.contact.count = 0;
    const count = Math.min(total, this.visible.length);
    this.root.visible = count > 0;
    if (!count) return;
    for (let slot = 0; slot < count; slot++) {
      const { motion: m, identity, female, dye, distance } = this.visible[slot];
      const near = slot < close && distance < detail ** 2;
      const mesh = this.groups[(near ? 0 : 2) + female],
        index = mesh.count++;
      this.stride.solve(m, time).write(this.matrices, slot);
      this.transform
        .makeRotationY(m.yaw)
        .scale(this.scale.setScalar(m.height))
        .setPosition(m.x, m.y, m.z);
      mesh.setMatrixAt(index, this.transform);
      mesh.setColorAt(index, dye);
      mesh.geometry.getAttribute('crewSlot').setX(index, slot);
      const expression = this.stride.expression;
      mesh.geometry
        .getAttribute('portIdentity')
        .setXYZW(index, identity, expression.x, expression.y, expression.z);
      if (distance > 53 ** 2) continue;
      for (const foot of this.stride.feet) {
        if (foot.y > 0.105) continue;
        this.footprint
          .makeScale(0.52, 1, 0.73)
          .setPosition(foot.x, foot.y - 0.044, foot.z + 0.077)
          .premultiply(this.transform);
        // Follow the transverse fall of the footway as well as the grade
        // along the route. Terrain samples are borrowed from resident tiles.
        if (this.terrain) {
          const e = this.footprint.elements;
          const x = e[12],
            z = e[14];
          const ground = this.terrain.exactHeight(x, z);
          if (ground !== null) {
            e[13] = ground + 0.007;
            e[1] =
              2 * ((this.terrain.exactHeight(x + e[0] * 0.5, z + e[2] * 0.5) ?? ground) - ground);
            e[9] =
              2 * ((this.terrain.exactHeight(x + e[8] * 0.5, z + e[10] * 0.5) ?? ground) - ground);
          }
        }
        this.contact.setMatrixAt(this.contact.count++, this.footprint);
      }
    }
    this.bones.needsUpdate = true;
    for (const mesh of this.groups) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.geometry.getAttribute('crewSlot').needsUpdate = true;
      mesh.geometry.getAttribute('portIdentity').needsUpdate = true;
    }
    this.contact.visible = this.contact.count > 0;
    if (this.contact.visible) this.contact.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const mesh of this.groups) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.body.dispose();
    this.depth.dispose();
    this.distance.dispose();
    this.bones.dispose();
    this.contact.geometry.dispose();
    this.contact.material.alphaMap!.dispose();
    this.contact.material.dispose();
    this.contact.dispose();
    this.root.clear();
  }
}
