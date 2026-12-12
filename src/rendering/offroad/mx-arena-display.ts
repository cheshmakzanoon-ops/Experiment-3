import * as T from 'three';
import { chainShaderHook, injectAfter } from '../studio/shader-hooks.ts';
import { MX_LAMP_OPTICS } from './mx-floodlight.ts';
import { MX_GALLERY_HEIGHT } from './mx-arena-lighting.ts';
import { STADIUM } from './stadium-dimensions.ts';

interface DisplayParts {
  rigging: T.BufferGeometry[];
  cases: T.BufferGeometry[];
  lights: T.BufferGeometry[];
}

/**
 * Four timing faces hang below the centre roof chord. The housing and
 * tension members go into the existing arena batches. Each returned
 * matrix maps the same twenty-metre timing screen into its local bezel.
 */
export function mxArenaDisplay(
  floor: T.Box3,
  parts: DisplayParts,
  member: (a: T.Vector3, b: T.Vector3, radius: number) => T.BufferGeometry,
) {
  const { rigging, cases, lights } = parts;
  const box = floor.getSize(new T.Vector3());
  const centre = floor.getCenter(new T.Vector3());
  const y = floor.min.y + 22.7;
  const top = floor.min.y + STADIUM.roof - 2.8;
  const width = Math.min(15.6, box.x / 8 - 2.1);
  const depth = Math.min(12.7, box.z / 5 - 2.1);
  const height = 4.04, angle = 0.162;
  const frames: T.Matrix4[] = [];
  const tint = (geometry: T.BufferGeometry, colour: number, level: number) => {
    const value = new T.Color(colour).multiplyScalar(level / MX_LAMP_OPTICS.radiance);
    const attr = new T.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, value.r, value.g, value.b);
    geometry.setAttribute('color', attr);
    lights.push(geometry);
  };
  const strip = (length: number, thickness: number, at: T.Matrix4) =>
    new T.BoxGeometry(length, thickness, 0.092).applyMatrix4(at);
  const base = new T.Matrix4().makeTranslation(centre.x, y, centre.z);
  // A closed lower service tray and two accessible top rails sit behind
  // the canted screens. Trunk cables and four hoists meet the centre truss.
  cases.push(new T.BoxGeometry(width - 0.8, 4.33, depth - 0.8)
    .translate(centre.x, y, centre.z));
  const joists = 8;
  const tray = y - 2.195;
  for (let i = 0; i < joists; i++) {
    const x = centre.x + ((i + 0.5) / joists - 0.5) * (width - 1.02);
    rigging.push(new T.BoxGeometry(0.12, 0.16, depth - 0.93).translate(x, tray, centre.z));
  }
  for (const sign of [-1, 1]) {
    const z = centre.z + sign * (depth / 2 - 0.62);
    rigging.push(new T.BoxGeometry(width - 0.85, 0.21, 0.29).translate(centre.x, tray, z));
    tint(new T.BoxGeometry(width - 1.37, 0.036, 0.068).translate(centre.x, tray - 0.106, z),
      0x71b8df, 1.35);
  }
  for (const sx of [-1, 1]) {
    const x = centre.x + sx * width * 0.36;
    const hoist = new T.Vector3(x, top - 0.18, centre.z);
    cases.push(new T.CylinderGeometry(0.21, 0.21, 0.8, 10)
      .rotateZ(Math.PI / 2).translate(x, top - 0.1, centre.z));
    for (const sz of [-1, 1]) {
      const lift = new T.Vector3(x, y + 2.08, centre.z + sz * 0.34 * depth);
      rigging.push(member(lift, hoist, 0.063));
      rigging.push(member(lift, new T.Vector3(x - sx * 2.9, top, centre.z), 0.025));
      cases.push(new T.BoxGeometry(0.58, 0.57, 0.71).translate(lift.x, lift.y, lift.z));
    }
    rigging.push(new T.BoxGeometry(0.22, 0.16, depth - 0.15)
      .translate(x, y + 2.24, centre.z));
  }
  for (let i = 0; i < 4; i++) {
    const lateral = i % 2 === 1;
    const half = (lateral ? width : depth) / 2;
    const span = (lateral ? depth : width) - 0.72;
    const side = base.clone().multiply(new T.Matrix4().makeRotationY(i * Math.PI / 2));
    const face = side.clone().multiply(new T.Matrix4().makeTranslation(0, 0, half))
      .multiply(new T.Matrix4().makeRotationX(angle));
    const onFace = (x: number, y: number, z: number) =>
      face.clone().multiply(new T.Matrix4().makeTranslation(x, y, z));
    frames.push(face.clone().scale(new T.Vector3((span - 0.45) / 20, height / 4.8, 1)));
    cases.push(new T.BoxGeometry(span, height + 0.55, 0.57)
      .applyMatrix4(onFace(0, 0, -0.306)));
    for (const sign of [-1, 1]) {
      rigging.push(new T.BoxGeometry(0.086, height + 0.5, 0.14)
        .applyMatrix4(onFace(sign * (span / 2 - 0.09), 0, 0.01)));
      tint(strip(span - 0.36, 0.082, onFace(0, sign * (height / 2 + 0.13), 0.01)),
        sign > 0 ? 0xff712a : 0x72cded, 3.9);
    }
    // Roof-edge light boxes above the upper concourse. Leave gaps at each
    // service joint so the four runs read as individual mounted fixtures.
    const outer = STADIUM.tiers * STADIUM.depth + STADIUM.concourse;
    const length = (lateral ? box.z : box.x) + 2 * outer - 3;
    const n = Math.ceil(length / 9.8);
    const wall = (lateral ? box.x : box.z) / 2 + outer + 0.42;
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * length;
      const atWall = (localX: number, localY: number, offset: number) => side.clone()
        .multiply(new T.Matrix4().makeTranslation(x + localX, localY - 22.7, wall + offset));
      const mount = atWall(0, MX_GALLERY_HEIGHT, 0);
      cases.push(new T.BoxGeometry(length / n - 0.23, 0.41, 0.34).applyMatrix4(mount));
      const glass = mount.clone().multiply(new T.Matrix4().makeTranslation(0, -0.045, -0.19));
      tint(strip(length / n - 0.37, 0.145, glass), 0x9dc6e9, 2.65);
      // The casings land on the wall girts. Break the otherwise uninterrupted
      // curve of the upper bowl with upright steel and inset acoustic bays.
      const joint = length / n / 2;
      rigging.push(new T.BoxGeometry(0.19, 11.89, 0.38).applyMatrix4(atWall(joint, 27.54, 0)));
      for (const dy of [-1, 1]) {
        const rail = atWall(0, MX_GALLERY_HEIGHT + dy * 2.97, 0.074);
        rigging.push(new T.BoxGeometry(2 * joint - 0.19, 0.09, 0.19).applyMatrix4(rail));
      }
    }
  }
  return frames;
}

/** Mix architectural strips and the brighter overhead lamps into a single
 * emissive draw. Unfiltered fixture lenses keep their calibrated radiance. */
export function mxArenaDiffusers(lights: T.BufferGeometry[], lamp: T.MeshStandardMaterial) {
  for (const g of lights) {
    if (g.hasAttribute('color')) continue;
    const values = new Float32Array(g.getAttribute('position').count * 3).fill(1);
    g.setAttribute('color', new T.BufferAttribute(values, 3));
  }
  lamp.vertexColors = true;
  chainShaderHook(lamp, 'mx-architectural-leds-v1', shader => {
    injectAfter(shader, 'emissivemap_fragment', 'totalEmissiveRadiance *= vColor.rgb;', 'fragment');
  });
}
