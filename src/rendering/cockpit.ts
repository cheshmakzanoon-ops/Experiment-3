import { rotaryMaterial } from './formula-instruments.ts';
import { sculptedLoft } from './bodywork.ts';
import { wheelGripGeometry } from './wheel-grip.ts';
import { installManufacturingFinish } from './manufacturing.ts';
import * as T from 'three';
import { clamp } from '../core/math.ts';
import { F } from '../simulation/protocol.ts';
import { box, canvasTexture, mesh, mergeStatic } from './geometry.ts';

/** Rounded planar apertures use normalized UVs, not ShapeGeometry's metre UVs.
 * A render-target image must fill the aperture exactly once at every quality. */
export function roundedAperture(width: number, height: number, radius: number) {
  if (
    ![width, height, radius].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    radius < 0 ||
    radius > Math.min(width, height) / 2
  )
    throw new Error('Invalid cockpit aperture');
  const x = width / 2,
    y = height / 2,
    r = radius;
  const shape = new T.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  shape.closePath();
  return shape;
}
export function apertureGeometry(width: number, height: number, radius: number) {
  const geometry = new T.ShapeGeometry(roundedAperture(width, height, radius), 10);
  const p = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv');
  for (let i = 0; i < p.count; i++)
    uv.setXY(i, clamp(p.getX(i) / width + 0.5, 0, 1), clamp(p.getY(i) / height + 0.5, 0, 1));
  geometry.computeBoundingBox();
  return geometry;
}
function plate(shape: T.Shape, depth: number, bevel: number) {
  const g = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 10,
    steps: 1,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function mirrorShellGeometry() {
  return sculptedLoft(
    [
      [-0.033, 0, 0.1195, 0.05],
      [-0.019, 0, 0.1195, 0.05],
      [0.016, 0, 0.11, 0.046],
      [0.053, 0, 0.077, 0.032],
      [0.077, 0, 0.031, 0.015],
      [0.084, 0, 0.008, 0.004],
    ],
    0,
    0.88,
  );
}

/** A flat rear aperture with its own raised bezel; unlike an ellipsoid housing,
 * every corner of the glass is supported rather than floating outside the shell. */
export function addMirrorHousing(
  parent: T.Group,
  paint: T.Material,
  carbon: T.Material,
  side: number,
  ownedHousing?: T.BufferGeometry,
) {
  if (side !== -1 && side !== 1) throw new Error('Invalid mirror side');
  const root = new T.Group();
  root.name = side < 0 ? 'Right mirror housing' : 'Left mirror housing';
  root.position.set(side * 0.64, 0.3, 0.43);
  parent.add(root);
  mesh(root, ownedHousing ?? mirrorShellGeometry(), paint);
  mesh(root, plate(roundedAperture(0.219, 0.08, 0.023), 0.006, 0.002), carbon, 0, 0, -0.036);
  const surface = mesh(
    root,
    apertureGeometry(0.192, 0.072, 0.018),
    // D18: real mirror glass that reflects the environment.
    new T.MeshStandardMaterial({ color: 0xd8dfe2, metalness: 1, roughness: 0.06 }),
    0,
    0,
    -0.042,
  );
  surface.rotation.y = Math.PI;
  surface.name = side < 0 ? 'Right rear-view mirror' : 'Left rear-view mirror';
  surface.castShadow = false;
  surface.receiveShadow = false;
  return surface;
}

/** Original butterfly wheel outline, authored in metres. It stays inside the
 * established grip envelope, so the existing hand/wrist IK needs no fake offsets. */
export function steeringFaceGeometry() {
  const s = new T.Shape();
  s.moveTo(-0.154, 0.063);
  s.quadraticCurveTo(-0.148, 0.083, -0.117, 0.083);
  s.lineTo(0.117, 0.083);
  s.quadraticCurveTo(0.148, 0.083, 0.154, 0.063);
  s.lineTo(0.157, 0.001);
  s.quadraticCurveTo(0.137, -0.01, 0.135, -0.039);
  s.lineTo(0.15, -0.073);
  s.quadraticCurveTo(0.146, -0.105, 0.113, -0.112);
  s.lineTo(0.062, -0.112);
  s.quadraticCurveTo(0.033, -0.12, 0, -0.125);
  s.quadraticCurveTo(-0.033, -0.12, -0.062, -0.112);
  s.lineTo(-0.113, -0.112);
  s.quadraticCurveTo(-0.146, -0.105, -0.15, -0.073);
  s.lineTo(-0.135, -0.039);
  s.quadraticCurveTo(-0.137, -0.01, -0.157, 0.001);
  s.closePath();
  return plate(s, 0.026, 0.003);
}

/** Opaque labels are part of an original machined faceplate, not a cloned game
 * UI. A single atlas is shared by the static legends and the knob tick scales. */
export const COCKPIT_LEGEND_FONT_PX = 30;
export const SELECTOR_Y = -0.061;
/** The calibrated scales use the same angle endpoints as controlAngles.
 * Metre-to-atlas conversion avoids elliptical numbers and misplaced ticks on
 * the wide, short physical label panel. Only the three existing controls exist. */
export function drawControlLegends(c: CanvasRenderingContext2D) {
  c.fillStyle = '#111c20';
  c.fillRect(0, 0, 1024, 384);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const sx = 1024 / 0.272,
    sy = 384 / 0.086;
  const cy = (0.5 - (SELECTOR_Y + 0.072) / 0.086) * 384;
  for (const [i, label] of ['BIAS', 'ENERGY', 'DIFF'].entries()) {
    const x = 512 + (i - 1) * 0.073 * sx;
    const limit = i === 1 ? Math.PI * 0.6 : Math.PI * 0.75;
    const ticks = i === 1 ? 2 : 10;
    const ink = ['#f0c56f', '#6ae0b0', '#c3d4e9'][i];
    c.strokeStyle = ink;
    c.lineWidth = 3.2;
    for (let tick = 0; tick <= ticks; tick++) {
      const angle = -limit + (tick / ticks) * limit * 2 - Math.PI / 2;
      const r0 = tick % 5 === 0 || i === 1 ? 0.0205 : 0.022;
      c.beginPath();
      c.moveTo(x + Math.cos(angle) * r0 * sx, cy + Math.sin(angle) * r0 * sy);
      c.lineTo(x + Math.cos(angle) * 0.0243 * sx, cy + Math.sin(angle) * 0.0243 * sy);
      c.stroke();
    }
    // The outer corners taper at atlas y=339. Keep the whole printed
    // range above that edge and below the true bezel ending at y=264.
    c.fillStyle = ink;
    c.fillRect(x - 79, 271, 158, 34);
    c.fillStyle = '#101619';
    c.font = `700 ${COCKPIT_LEGEND_FONT_PX}px Arial`;
    c.fillText(label, x, 289);
    c.font = '600 21px monospace';
    c.fillStyle = '#d5dfd8';
    c.fillText(['48–68', '0 / 1 / 2', '0–100'][i], x, 322);
  }
}
function controlLegends() {
  const texture = canvasTexture(1024, 384, drawControlLegends);
  texture.name = 'Original readable selector legends';
  return texture;
}
/** The printed panel follows the lower wheel silhouette. A rectangular decal
 * would extend beyond its curved corners and turn the outline into a slab. */
export function controlPanelGeometry() {
  const shape = new T.Shape();
  shape.moveTo(-0.131, 0.039);
  shape.lineTo(0.131, 0.039);
  shape.lineTo(0.119, 0.011);
  shape.quadraticCurveTo(0.121, 0, 0.132, -0.004);
  shape.quadraticCurveTo(0.124, -0.029, 0.099, -0.033);
  shape.lineTo(0.056, -0.033);
  shape.lineTo(0, -0.042);
  shape.lineTo(-0.056, -0.033);
  shape.lineTo(-0.099, -0.033);
  shape.quadraticCurveTo(-0.124, -0.029, -0.132, -0.004);
  shape.quadraticCurveTo(-0.121, 0, -0.119, 0.011);
  shape.closePath();
  const geometry = new T.ShapeGeometry(shape, 10);
  const p = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.272 + 0.5, p.getY(i) / 0.086 + 0.5);
  return geometry;
}
export function controlAngles(
  bias: number,
  differential: number,
  ers: number,
  out = new T.Vector3(),
) {
  if (!Number.isFinite(bias) || !Number.isFinite(differential) || !Number.isFinite(ers))
    throw new Error('Invalid cockpit controls');
  // Viewed from behind (-Z), a positive local Z rotation is clockwise.
  return out.set(
    (clamp((bias - 0.48) / 0.2, 0, 1) - 0.5) * Math.PI * 1.5,
    (clamp(ers, 0, 2) - 1) * Math.PI * 0.6,
    (clamp(differential, 0, 1) - 0.5) * Math.PI * 1.5,
  );
}
/** Closed machined ring with an actual bore; the scale is visible between
 * the small dial and this bezel, not painted over a solid disc. */
export function selectorBezelGeometry() {
  const shape = new T.Shape();
  shape.absarc(0, 0, 0.027, 0, Math.PI * 2, false);
  const hole = new T.Path();
  hole.absarc(0, 0, 0.0254, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.002,
    bevelEnabled: true,
    bevelSize: 0.00025,
    bevelThickness: 0.00025,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 24,
  });
  g.translate(0, 0, -0.001);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.name = 'Bored selector scale bezel';
  return g;
}
/** Radiused selector cap, closed at both ends; the 16 retained grip ribs and
 * existing instanced transform bank articulate with this single shared blank. */
export function selectorCapGeometry() {
  return new T.LatheGeometry(
    [
      [0, -0.007],
      [0.0155, -0.007],
      [0.0173, -0.0063],
      [0.018, -0.0047],
      [0.018, 0.0035],
      [0.0174, 0.0055],
      [0.015, 0.007],
      [0, 0.007],
    ].map(([r, y]) => new T.Vector2(r, y)),
    32,
  );
}
export function displaySurroundGeometry() {
  const shape = roundedAperture(0.199, 0.107, 0.009);
  const hole = new T.Path(roundedAperture(0.185, 0.093, 0.005).getPoints(12).reverse());
  shape.holes.push(hole);
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelSize: 0.0007,
    bevelThickness: 0.0007,
    bevelSegments: 3,
    steps: 1,
    curveSegments: 12,
  });
  g.translate(0, 0, -0.003);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
/** Three independently rotating dials share three material draw calls. Logical
 * frames are retained for articulation; the GPU instances consume those same
 * matrices. Bounds include every permitted Z rotation, not just the rest pose. */
export class RotarySelectors {
  readonly selectors: T.Group[] = [];
  readonly meshes: T.InstancedMesh[] = [];
  constructor(parent: T.Group, knurl: T.Material, rubber: T.Material, marker: T.Material) {
    const template = new T.Group();
    const cap = mesh(template, selectorCapGeometry(), knurl);
    cap.rotation.x = Math.PI / 2;
    for (let tooth = 0; tooth < 16; tooth++) {
      const a = (tooth / 16) * Math.PI * 2;
      const ridge = box(
        template,
        rubber,
        Math.sin(a) * 0.017,
        Math.cos(a) * 0.017,
        0,
        0.003,
        0.004,
        0.012,
      );
      ridge.rotation.z = -a;
    }
    box(template, knurl, 0, 0.001, -0.008, 0.006, 0.022, 0.002);
    box(template, marker, 0, 0.008, -0.0095, 0.0025, 0.01, 0.001);
    mergeStatic(template);
    for (let i = 0; i < 3; i++) {
      const knob = new T.Group();
      knob.name = ['Brake bias selector', 'ERS selector', 'Differential selector'][i];
      knob.position.set((i - 1) * -0.073, SELECTOR_Y, -0.025);
      parent.add(knob);
      this.selectors.push(knob);
    }
    for (const child of template.children) {
      const source = child as T.Mesh<T.BufferGeometry, T.Material>;
      const instanced = new T.InstancedMesh(source.geometry, source.material, 3);
      instanced.name = 'Instanced rotary-selector detail';
      instanced.castShadow = instanced.receiveShadow = true;
      instanced.instanceMatrix.setUsage(T.DynamicDrawUsage);
      source.geometry.computeBoundingSphere();
      const local = source.geometry.boundingSphere!;
      // The geometry's off-centre indicator also orbits. Enclose the full orbit
      // plus the outer dial spacing to keep both view and shadow culling valid.
      instanced.boundingSphere = new T.Sphere(
        new T.Vector3(0, SELECTOR_Y, -0.025),
        0.073 + local.center.length() + local.radius,
      );
      instanced.boundingBox = instanced.boundingSphere.getBoundingBox(new T.Box3());
      parent.add(instanced);
      this.meshes.push(instanced);
    }
    template.clear(); // Geometry ownership moved to the instances; do not dispose it here.
    this.setAngles(new T.Vector3());
  }
  setAngles(angles: T.Vector3) {
    if (!Number.isFinite(angles.x) || !Number.isFinite(angles.y) || !Number.isFinite(angles.z))
      throw new Error('Invalid rotary-selector angles');
    for (let i = 0; i < this.selectors.length; i++) {
      const selector = this.selectors[i];
      selector.rotation.z = angles.getComponent(i);
      selector.updateMatrix();
      for (const instance of this.meshes) instance.setMatrixAt(i, selector.matrix);
    }
    for (const instance of this.meshes) instance.instanceMatrix.needsUpdate = true;
  }
}
export class CockpitControls {
  readonly selectors: T.Group[];
  readonly selectorBank: RotarySelectors;
  /** Batched, rigid steering-wheel body. */
  readonly staticParts = new T.Group();
  private angles = new T.Vector3();
  constructor(steering: T.Group, carbon: T.Material) {
    const staticParts = this.staticParts;
    steering.add(staticParts);
    const face = mesh(staticParts, steeringFaceGeometry(), carbon);
    face.name = 'Bevelled butterfly steering body';
    const alloy = installManufacturingFinish(
      new T.MeshStandardMaterial({ color: 0x909a9e, metalness: 0.86, roughness: 0.34 }),
      'turned-alloy',
    );
    const rubber = installManufacturingFinish(
      new T.MeshStandardMaterial({ color: 0x131a1d, roughness: 0.91 }),
      'suede',
    );
    const knurl = rotaryMaterial();
    const marker = new T.MeshStandardMaterial({ color: 0xe2ddc6, roughness: 0.58 });
    const label = mesh(
      staticParts,
      controlPanelGeometry(),
      new T.MeshStandardMaterial({ map: controlLegends(), roughness: 0.68 }),
      0,
      -0.072,
      -0.017,
    );
    label.rotation.y = Math.PI;
    // Black mask and raised aluminium lip around the ten shift lenses.
    box(staticParts, rubber, 0, 0.074, -0.016, 0.167, 0.012, 0.0025);
    for (let j = 0; j < 10; j++) {
      const rim = mesh(
        staticParts,
        new T.TorusGeometry(0.0043, 0.00052, 4, 16),
        alloy,
        -0.071 + j * 0.016,
        0.074,
        -0.0177,
      );
      rim.scale.set(1.28, 0.842, 1);
    }
    // Display surround has a three-dimensional rubber seal, recessed screen and screws.
    mesh(staticParts, displaySurroundGeometry(), rubber, 0, 0.014, -0.02);
    for (const x of [-0.089, 0.089])
      for (const y of [-0.035, 0.063]) {
        const bolt = mesh(
          staticParts,
          new T.CylinderGeometry(0.0023, 0.0023, 0.0018, 8),
          alloy,
          x,
          y,
          -0.027,
        );
        bolt.rotation.x = Math.PI / 2;
      }
    for (let i = 0; i < 3; i++)
      mesh(staticParts, selectorBezelGeometry(), alloy, (i - 1) * -0.073, SELECTOR_Y, -0.02);
    this.selectorBank = new RotarySelectors(steering, knurl, rubber, marker);
    this.selectors = this.selectorBank.selectors;
    for (const side of [-1, 1]) {
      const grip = mesh(staticParts, wheelGripGeometry(side), rubber);
      grip.name = 'Ergonomic suede wheel grip';
      // TubeGeometry has open ends. Close the grip with rounded suede caps,
      // rather than exposing a sliced pipe in the driver's close-up view.
      for (const [x, y] of [
        [side * 0.17, 0.05],
        [side * 0.154, -0.081],
      ])
        mesh(staticParts, new T.SphereGeometry(0.023, 16, 10), rubber, x, y, 0);
      for (let j = 0; j < 3; j++) {
        const bezel = mesh(
          staticParts,
          new T.TorusGeometry(0.0105, 0.0016, 6, 24),
          alloy,
          side * (0.117 + (j % 2) * 0.026),
          0.037 - j * 0.028,
          -0.027,
        );
        bezel.rotation.y = Math.PI;
      }
    }
    mergeStatic(staticParts);
  }
  update(frame: Float32Array, base: number) {
    const a = controlAngles(
      frame[base + F.BRAKE_BIAS],
      frame[base + F.DIFF_POWER],
      frame[base + F.ERS_MODE],
      this.angles,
    );
    this.selectorBank.setAngles(a);
  }
}
