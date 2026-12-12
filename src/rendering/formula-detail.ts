import * as T from 'three';
import { floorPoint } from './car-floor.ts';
import { EXHAUST_TINT } from './exhaust-heat-tint.ts';
import { box, mesh, rod } from './geometry.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/** Form a shallow pair of gulls around the exhaust. Apply the same offset
 * to both faces of a section so its camber and thickness survive. Carry the
 * existing split normals through the bend using the inverse-transpose shear. */
export function beamOutletClearance(g: T.BufferGeometry, upperLift = 0.059) {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  const out = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    const t = T.MathUtils.clamp((Math.abs(x) - 0.069) / 0.21, 0, 1);
    const lift = y > -0.081 ? upperLift : -0.064;
    p.setY(i, y + lift * (1 - t * t * (3 - 2 * t)));
    const slope = (-Math.sign(x) * lift * (6 * t * (1 - t))) / 0.21;
    out.fromBufferAttribute(n, i);
    out.x -= out.y * slope;
    out.normalize();
    n.setXYZ(i, out.x, out.y, out.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** The radiance seen *inside* the outlet scales with delivered engine power.
 * Sample each pose directly so a seek, pause or LOD switch cannot leave a
 * hot exhaust on an idle engine. This is an appearance cue, not a gas model. */
export class ExhaustRadiance {
  readonly power = { value: 0 };
  sample(rpm: number, torque: number) {
    const watts = rpm * torque * (Math.PI / 30);
    this.power.value =
      Number.isFinite(watts) && rpm > 0 ? T.MathUtils.smoothstep(watts, 115000, 570000) : 0;
  }
  install(mat: T.MeshStandardMaterial) {
    chainShaderHook(mat, 'exhaust-throat-v1', (shader) => {
      shader.uniforms.exhaustPower = this.power;
      injectDeclarations(shader, 'common', 'varying vec3 vOutlet;', 'vertex');
      injectAfter(shader, 'begin_vertex', 'vOutlet = position;', 'vertex');
      injectDeclarations(
        shader,
        'common',
        'varying vec3 vOutlet; uniform float exhaustPower;',
        'fragment',
      );
      injectAfter(
        shader,
        'emissivemap_fragment',
        `{
        float r = length(vOutlet.xy - vec2(0., ${EXHAUST_TINT.axisY}));
        float throat = step(vOutlet.z,-2.135) * (1.-smoothstep(.034,.039,r));
        float hotWall = smoothstep(.018,.036,r);
        totalEmissiveRadiance += throat * exhaustPower * (.012+.285*hotWall*hotWall) * vec3(1.,.046,.011);
      }`,
        'fragment',
      );
    });
  }
}

export function mountRearHardware(
  root: T.Group,
  alloy: T.Material,
  dark: T.Material,
  accent: T.Material,
) {
  const y = EXHAUST_TINT.axisY;
  // Rolled outlet, relieved heat shield and a recessed, soot-black throat.
  const throat = mesh(root, new T.CircleGeometry(0.038, 40), dark, 0, y, -2.154);
  throat.rotation.y = Math.PI;
  mesh(root, new T.TorusGeometry(0.041, 0.003, 6, 40), alloy, 0, y, -2.165);
  mesh(root, new T.TorusGeometry(0.05, 0.005, 6, 32), alloy, 0, y, -2.107);
  for (const side of [-1, 1]) {
    // Straps tie the shield to the gearbox and pick up the lower beam.
    const clamp = new T.Vector3(side * 0.049, y - 0.01, -2.107);
    rod(root, alloy, clamp, new T.Vector3(side * 0.103, -0.178, -2.101), 0.005);
    const nut = mesh(
      root,
      new T.CylinderGeometry(0.008, 0.008, 0.013, 6),
      alloy,
      side * 0.05,
      y - 0.01,
      -2.111,
    );
    nut.rotation.x = Math.PI / 2;
    box(root, dark, side * 0.24, -0.103, -2.105, 0.014, 0.112, 0.061).rotation.x = -0.28;
    // A painted wear edge follows the actual outlet of each diffuser
    // mouth. Use the floor's own stations at every vertex along the lip.
    const points = [];
    for (let i = 0; i <= 16; i++) {
      const point = floorPoint(0, (side * i) / 16, true);
      point.y -= 0.006;
      points.push(point);
    }
    mesh(root, new T.TubeGeometry(new T.CatmullRomCurve3(points), 32, 0.0048, 6, false), accent);
  }
}

/** Machined seat and retaining bolts at the centre halo post, paired rear
 * sockets and the tapered strain relief at the base of the radio aerial. */
export function mountHaloFlanges(
  root: T.Group,
  carbon: T.Material,
  dark: T.Material,
  alloy: T.Material,
) {
  const shoe = mesh(root, new T.CylinderGeometry(0.045, 0.061, 0.022, 24), carbon, 0, 0.189, 0.634);
  shoe.scale.z = 1.32;
  const gland = mesh(root, new T.CylinderGeometry(0.029, 0.034, 0.019, 24), dark, 0, 0.206, 0.634);
  gland.rotation.x = 0.075;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      mesh(
        root,
        new T.CylinderGeometry(0.004, 0.004, 0.005, 6),
        alloy,
        side * 0.033,
        0.201,
        0.634 + end * 0.024,
      );
    }
    const collar = mesh(
      root,
      new T.CylinderGeometry(0.035, 0.045, 0.049, 16),
      carbon,
      side * 0.31,
      0.256,
      -0.535,
    );
    collar.rotation.x = 0.75;
  }
  mesh(root, new T.CylinderGeometry(0.006, 0.014, 0.049, 12), dark, 0.055, 0.18, 0.93);
  mesh(root, new T.CylinderGeometry(0.014, 0.015, 0.009, 8), alloy, 0.055, 0.165, 0.93);
}
