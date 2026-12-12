import * as T from 'three';
import type { BikePoseValues } from '../bike.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import type { MotocrossAxles } from './motocross-axles.ts';
import type { MxDabSurface } from './motocross-dab.ts';
import { gateMxDetail, mxHighDetail } from './mx-quality.ts';

/** The suspension model already locates each hub one rolling radius above
 * its contact. Flatten the arc around that tangent, keeping the centre of
 * the footprint pinned. Moving the entire tyre upwards here would leave
 * daylight under the blocks. The bead and every metal part remain rigid. */
const CONTACT = /* glsl */ `
#ifdef MX_HIGH_DETAIL
  float mxAxle = step(.5, mxTyreBind.w);
  vec4 mxPatch = mix(mxContactFront, mxContactRear, mxAxle);
  float mxFlat = 0.;
  vec3 mxPatchNormal = vec3(0.,1.,0.), mxPatchOffset = vec3(0.);
  if (mxPatch.w > .0001) {
    vec3 p = mxTyreBind.xyz;
    // Transform the triangle normal into this wheel's spinning frame.
    mxPatchNormal = normalize((vec4(mxPatch.xyz, 0.) * modelMatrix).xyz);
    vec2 ring = mix(mxBeads.xy, mxBeads.zw, mxAxle);
    float r = length(p.yz);
    float belt = smoothstep(ring.x + .013, ring.x + .048, r);
    // Sagitta of this particular ring. Equal displacement on the block
    // and its root retains the moulded step across the footprint.
    float radial = length(mxPatchNormal.yz);
    float arc = max(0., radial * r + dot(mxPatchNormal.yz, p.yz));
    float width = ring.y;
    float side = p.x / width;
    float centre = clamp(-1.15 * mxPatchNormal.x, -1., 1.);
    float across = 1. - smoothstep(.34, 1.18, abs(side - centre));
    mxFlat = belt * across * (1. - smoothstep(.65, 2.35, arc / mxPatch.w));
    mxPatchOffset = -mxPatchNormal * (arc * mxFlat);
    // The flank bows outward just above the printed bead. Constrain
    // both lateral movement and lug shear to the supporting triangle.
    vec3 lateral = vec3(1.,0.,0.) - mxPatchNormal * mxPatchNormal.x;
    float bulge = smoothstep(.50, .97, abs(side)) * belt *
      (1. - smoothstep(.005, .047, arc)) * (.42 + .58 * across);
    float scrub = mix(mxTreadShear.z, mxTreadShear.w, mxAxle);
    mxPatchOffset += lateral * (sign(side) * .40 * mxPatch.w * bulge + scrub * mxFlat);
    vec3 along = vec3(0., -mxPatchNormal.z, mxPatchNormal.y) / max(radial, .01);
    mxPatchOffset += along * (mix(mxTreadShear.x, mxTreadShear.y, mxAxle) * mxFlat);
  }
#endif
`;

/** Per-machine colour and shadow draws share these exact uniforms. A replay
 * cut or an unloaded axle has no residual squash from the preceding sample.
 * No tyre vertices are rewritten, even on full-speed opposite-lock landings. */
export class MxTyreContact {
  readonly depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  readonly distance = new T.MeshDistanceMaterial();
  private readonly front = { value: new T.Vector4(0, 1, 0, 0) };
  private readonly rear = { value: new T.Vector4(0, 1, 0, 0) };
  private readonly shear = { value: new T.Vector4(0, 0, 0, 0) };
  private readonly normal = new T.Plane();
  private readonly hub = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly patch = new T.Vector3();
  private readonly forward = new T.Vector3();

  constructor(
    rubber: T.MeshStandardMaterial,
    frontRim: number,
    rearRim: number,
    private readonly frontRadius: number,
    private readonly rearRadius: number,
    private readonly axles: MotocrossAxles,
  ) {
    const beads = {
      value: new T.Vector4(frontRim, axles.frontWidth, rearRim, axles.rearWidth),
    };
    for (const material of [rubber, this.depth, this.distance]) {
      gateMxDetail(material);
      chainShaderHook(material, 'mx-loaded-knobby-v1', (shader) => {
        Object.assign(shader.uniforms, {
          mxContactFront: this.front,
          mxContactRear: this.rear,
          mxTreadShear: this.shear,
          mxBeads: beads,
        });
        if (material !== rubber)
          injectDeclarations(shader, 'common', 'attribute vec4 mxTyreBind;', 'vertex');
        injectDeclarations(
          shader,
          'common',
          'uniform vec4 mxContactFront, mxContactRear, mxBeads, mxTreadShear;',
          'vertex',
        );
        injectAfter(shader, 'batching_vertex', CONTACT, 'vertex');
        if (material === rubber)
          injectAfter(
            shader,
            'beginnormal_vertex',
            `
#ifdef MX_HIGH_DETAIL
  // Only the driving faces flatten. Do not turn the vertical lug sides
  // or the moulded lettering into an extension of the contact plane.
  float mxCrown = smoothstep(.65, .95, dot(-mxPatchNormal, objectNormal));
  objectNormal = normalize(mix(objectNormal, -mxPatchNormal, mxFlat * mxCrown));
#endif`,
            'vertex',
          );
        injectAfter(
          shader,
          'begin_vertex',
          `
#ifdef MX_HIGH_DETAIL
  transformed += mxPatchOffset;
#endif`,
          'vertex',
        );
      });
    }
  }

  update(v: BikePoseValues, root: T.Object3D, ground?: MxDabSurface) {
    this.setAxle(true, v.mxFrontLoad ?? 0, v, root, ground);
    this.setAxle(false, v.mxRearLoad ?? 0, v, root, ground);
  }

  private setAxle(
    front: boolean,
    load: number,
    v: BikePoseValues,
    root: T.Object3D,
    ground?: MxDabSurface,
  ) {
    const result = (front ? this.front : this.rear).value;
    const index = front ? 0 : 1;
    result.set(0, 1, 0, 0);
    this.shear.value.setComponent(index, 0);
    this.shear.value.setComponent(index + 2, 0);
    if (
      !mxHighDetail() ||
      !Number.isFinite(load) ||
      load <= 0 ||
      !v.riding ||
      (front ? v.frontWheelDrop : v.rearWheelOut)
    )
      return;
    const n = this.normal.normal;
    if (ground) {
      this.axles.hub(front, front ? v.fork : v.shock, v.steer, this.hub, this.axis);
      this.hub.applyQuaternion(root.quaternion).add(root.position);
      this.axis.applyQuaternion(root.quaternion);
      if (!ground.planeAtWorld(this.hub, this.normal)) return;
      this.axles.groundPoint(front, this.hub, this.axis, n, this.patch, this.forward);
      if (!ground.planeAtWorld(this.patch, this.normal)) return;
    } else n.set(0, 1, 0);
    // Equivalent belt compliance in m/N for the original narrow front
    // and wider rear. Limit the response to sidewall travel at bottom-out.
    const depth = front ? Math.min(0.013, load / 105000) : Math.min(0.016, load / 119000);
    result.set(n.x, n.y, n.z, depth);
    // The ground pulls the belt sideways as the bike corners. Resolve
    // each measured force independently, including opposite axle forces
    // during a yaw impulse. The shoulder cannot move beyond the bead.
    const lateral = (front ? v.mxFrontLateral : v.mxRearLateral) ?? 0;
    if (Number.isFinite(lateral)) {
      const scrub = Math.tanh(lateral / Math.max(load, 1)) * depth * 0.48;
      this.shear.value.setComponent(index + 2, scrub);
    }
    const tread = front
      ? (v.frontOmega ?? NaN) * this.frontRadius
      : (v.rearOmega ?? NaN) * this.rearRadius;
    const slip = tread - (v.speed ?? NaN);
    if (Number.isFinite(slip)) {
      // Rubber in compression lags the spinning belt under drive and
      // bends the other way against a locked brake.
      this.shear.value.setComponent(index, Math.tanh(slip / 3) * depth * 0.36);
    }
  }

  dispose() {
    this.depth.dispose();
    this.distance.dispose();
  }
}
