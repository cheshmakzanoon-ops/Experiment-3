import * as T from 'three';
import { aeroPlate } from './bodywork.ts';
import { FRONT_SURFACES, REAR_SURFACES, wingSurfacePoint } from './car-architecture.ts';
import type { CarDetail } from './car-floor.ts';
import { box, mesh, rod } from './geometry.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

const blade = REAR_SURFACES[1];
const sine = Math.sin(blade.incidence);
const cosine = Math.cos(blade.incidence);

/** A re-camber of the original swept blade, shared by its top, bottom and
 * rolled lip. Follow the section from leading to trailing edge, including
 * its taper. Raise the aft surface and unload the tips, leaving room for
 * the pressure slot at the overlapping edge of the fixed mainplane.
 * Coordinates in metres, before travel about the original journals. */
export function rearFlapRise(x: number, z: number) {
  const span2 = (x / (0.5 * blade.span)) ** 2;
  const centre = blade.z - (blade.gull * sine + blade.sweep * cosine) * span2;
  const chord = blade.chord * (1 - 0.16 * span2 * span2) * cosine;
  const u = 0.5 + (centre - z) / chord;
  return -0.05 + 0.018 * span2 + (0.123 - 0.062 * span2) * u - 0.086 * u * (1 - u);
}

/** Recess the leading edge below the hydraulic barrel. The flap pivots
 * forwards here as the slot opens. Preserve full chord outside the centre
 * section, as well as the full span of the Gurney and title. */
export function rearFlapSetback(x: number, z: number) {
  const center = 1 - T.MathUtils.smoothstep(Math.abs(x), 0.04, 0.11);
  return 0.045 * center * T.MathUtils.clamp((z + 2.157) / 0.125, 0, 1);
}

/** Bake once on owned copies, never on an asset prototype. Transform the normals
 * by the inverse transpose of the local deformation. Carry the original edge
 * splits through the bend, including the knife-edge trailing seam. */
export function camberRearFlap(skin: T.Group) {
  const derivative = 0.0001;
  const normal = new T.Vector3();
  for (const part of skin.children) {
    if (!(part instanceof T.Mesh)) continue;
    // Procedural airfoils arrive posed. Authored exports are already in
    // chassis coordinates. The rest of the hydraulic drive is added later.
    part.updateMatrix();
    const g = part.geometry.applyMatrix4(part.matrix) as T.BufferGeometry;
    part.position.set(0, 0, 0);
    part.quaternion.identity();
    part.scale.setScalar(1);
    part.updateMatrix();
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      const dx =
        (rearFlapRise(x + derivative, z) - rearFlapRise(x - derivative, z)) / (2 * derivative);
      const dz =
        (rearFlapRise(x, z + derivative) - rearFlapRise(x, z - derivative)) / (2 * derivative);
      const sx =
        (rearFlapSetback(x + derivative, z) - rearFlapSetback(x - derivative, z)) /
        (2 * derivative);
      const sz =
        (rearFlapSetback(x, z + derivative) - rearFlapSetback(x, z - derivative)) /
        (2 * derivative);
      p.setY(i, p.getY(i) + rearFlapRise(x, z));
      p.setZ(i, z - rearFlapSetback(x, z));
      normal.fromBufferAttribute(n, i);
      normal.z = (normal.z - normal.y * dz) / (1 - sz);
      normal.x += normal.z * sx - normal.y * dx;
      normal.normalize();
      n.setXYZ(i, normal.x, normal.y, normal.z);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
}

/** The journal and two safety strips sit on the endplates. Keep them with
 * the detachable rear assembly. All use the existing two wing batches. */
export function mountEndplateDetails(
  rear: T.Group,
  paint: T.Material,
  carbon: T.Material,
  detail: CarDetail,
) {
  for (const side of [-1, 1]) {
    const x = side * 0.839;
    box(rear, carbon, x, 0.417, -2.322, 0.026, 0.156, 0.011);
    for (let k = -1; k <= 1; k++)
      box(rear, paint, x, 0.417 + k * 0.047, -2.329, 0.018, 0.04, 0.005);
    if (detail === 'far') continue;
    const journal = mesh(
      rear,
      new T.CylinderGeometry(0.018, 0.018, 0.026, 12),
      carbon,
      side * 0.822,
      0.607,
      -2.255,
    );
    journal.rotation.z = Math.PI / 2;
    if (detail === 'mid') continue;
    // Forged outer adjuster and two small recessed fitment heads.
    const cap = mesh(
      rear,
      new T.CylinderGeometry(0.021, 0.017, 0.008, 8),
      carbon,
      side * 0.849,
      0.607,
      -2.255,
    );
    cap.rotation.z = (-side * Math.PI) / 2;
    for (const dz of [-0.009, 0.009]) {
      const fastener = mesh(
        rear,
        new T.CylinderGeometry(0.004, 0.004, 0.006, 6),
        paint,
        side * 0.853,
        0.607,
        -2.255 + dz,
      );
      fastener.rotation.z = Math.PI / 2;
    }
    // Short, canted slot dividers from the lower beam into the plate.
    for (const u of [0.42, 0.73]) {
      const [z, y] = wingSurfacePoint(REAR_SURFACES[0], 0.81, u, -1);
      rod(
        rear,
        carbon,
        new T.Vector3(side * 0.81, y + 0.002, z),
        new T.Vector3(side * 0.837, y - 0.024, z + 0.009),
        0.006,
      );
    }
  }
}

/** Red polycarbonate optics in the wing's existing paint draw. Their
 * emission uses the same measured brake/rear-signal sample and HDR gain
 * as the central lens. Only the small lenses extend this far aft. */
export function installEndplateSignals(paint: T.MeshPhysicalMaterial, signal: T.IUniform<number>) {
  chainShaderHook(paint, 'apx-endplate-signal-v1', (shader) => {
    shader.uniforms.apxRearSignal = signal;
    injectDeclarations(shader, 'common', 'uniform float apxRearSignal;', 'fragment');
    injectAfter(
      shader,
      'emissivemap_fragment',
      `{
      float endLens=step(.827,abs(vPaintPosition.x))*step(vPaintPosition.z,-2.326);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.145,.004,.002),endLens);
      totalEmissiveRadiance+=endLens*apxRearSignal*vec3(.72,.011,.002);
    }`,
      'fragment',
    );
  });
}

/** Match all four blades, pylons and slot settings to the same curved
 * span. Keep the nose pickup and endplate datums and leave the last third
 * clear of the swept tyre. The rise outboard carries a sky reflection. */
export function frontSpanShape(x: number) {
  const u = Math.abs(x);
  const root = T.MathUtils.smoothstep(u, 0.105, 0.335);
  const shoulder = T.MathUtils.smoothstep(u, 0.349, 0.713);
  const tip = T.MathUtils.smoothstep(u, 0.717, 0.948);
  return {
    y: -0.024 * root + 0.05 * shoulder - 0.026 * tip,
    z: -0.052 * root + 0.068 * shoulder - 0.016 * tip,
  };
}

/** Called on the two freshly merged wing batches in chassis coordinates.
 * No runtime deformation or change to the original UV/seam ownership. */
export function sweepFrontWing(group: T.Group) {
  const h = 0.0001;
  for (const part of group.children) {
    if (!(part instanceof T.Mesh)) continue;
    const g = part.geometry as T.BufferGeometry;
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      normal = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      if (Math.abs(x) <= 0.104 || Math.abs(x) > 0.949) continue;
      const offset = frontSpanShape(x);
      const right = frontSpanShape(x + h),
        left = frontSpanShape(x - h);
      p.setY(i, p.getY(i) + offset.y);
      p.setZ(i, p.getZ(i) + offset.z);
      normal.fromBufferAttribute(n, i);
      normal.x -= (normal.y * (right.y - left.y) + normal.z * (right.z - left.z)) / (2 * h);
      normal.normalize();
      n.setXYZ(i, normal.x, normal.y, normal.z);
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
}

/** Curved footplate return, twin front wing fences and the mainplane
 * anti-abrasion strips. All belong to the removable front assembly. */
export function mountFootplates(
  wing: T.Group,
  carbon: T.Material,
  paint: T.Material,
  detail: CarDetail,
) {
  for (const side of [-1, 1] as const) {
    mesh(
      wing,
      aeroPlate(
        [
          [2.235, -0.301],
          [2.551, -0.337],
          [2.673, -0.338],
          [2.731, -0.318],
          [2.713, -0.335],
          [2.6, -0.352],
          [2.24, -0.315],
        ],
        0.024,
      ),
      carbon,
      side * 0.983,
    );
    if (detail === 'far') continue;
    for (const x of [0.5, 0.78]) {
      // Lower guide vanes start at the forward element and tuck under
      // the next one. Both are pre-warped with their host on merge.
      const [z0, y0] = wingSurfacePoint(FRONT_SURFACES[0], x, 0.12, -1);
      const [z1, y1] = wingSurfacePoint(FRONT_SURFACES[0], x, 0.91, -1);
      const fence = mesh(
        wing,
        aeroPlate(
          [
            [z0, y0 + 0.002],
            [z1, y1 + 0.002],
            [z1 - 0.028, y1 - 0.027],
            [z1 + 0.096, y1 - 0.041],
            [z0 - 0.012, y0 - 0.012],
          ],
          0.004,
        ),
        carbon,
        side * x,
      );
      fence.geometry.translate(0, 0, -z0);
      fence.rotation.y = -side * 0.11;
      fence.position.z = z0;
    }
    if (detail === 'mid') continue;
    // Two painted inspection marks at the outboard slot-adjuster.
    for (const y of [-0.125, -0.146]) {
      const cap = mesh(
        wing,
        new T.CylinderGeometry(0.004, 0.006, 0.006, 8),
        paint,
        side * 0.992,
        y,
        2.285,
      );
      cap.rotation.z = (-side * Math.PI) / 2;
    }
    // Small bolt bosses tie the upper pressure face to the endplate.
    const [z, y] = wingSurfacePoint(FRONT_SURFACES[3], 0.945, 0.39, -1);
    rod(
      wing,
      carbon,
      new T.Vector3(side * 0.94, y + 0.002, z),
      new T.Vector3(side * 0.98, y - 0.025, z + 0.012),
      0.008,
    );
  }
}
