import * as T from 'three';
import { clamp } from '../../core/math.ts';
import { W } from '../../simulation/protocol.ts';
import { BrakeReflections } from '../car-brake-glow.ts';
import { tireHeatAppearance, tireWetAppearance } from '../tire-finish.ts';
import { wheelValue } from '../wheel-pose.ts';

const coverage = (v: number) => (Number.isFinite(v) ? clamp(v, 0, 1) : 0);

/** One corner observed at the presentation instant. The near and mid wheels
 * share their own receiving metals. Their geometry may be shared across
 * axles but their heat, water and tyre service history remain independent. */
export class WheelFinish {
  readonly surface = { value: new T.Vector4() };
  readonly damage = { value: new T.Vector3() };
  readonly bounce = new BrakeReflections();
  private readonly receivers = new Map<'rim' | 'caliper', T.MeshStandardMaterial>();

  receiver(
    source: T.MeshStandardMaterial,
    target: 'rim' | 'caliper',
    radius: number,
    offsetX: number,
  ) {
    let material = this.receivers.get(target);
    if (!material) {
      material = this.bounce.install(source.clone(), target, { radius, offsetX });
      this.receivers.set(target, material);
    }
    return material;
  }

  ownedMetals() {
    return this.receivers.values();
  }

  sample(
    a: Float32Array,
    b: Float32Array,
    car: number,
    wheel: number,
    t: number,
    rain: number,
    speed: number,
  ) {
    const field = (key: number) => wheelValue(a, b, car, wheel, key, t);
    this.surface.value.set(
      tireWetAppearance(rain, field(W.WATER), field(W.LOAD), speed),
      tireHeatAppearance(field(W.SURFACE_TEMP)),
      coverage(field(W.DIRT)),
      coverage(field(W.WEAR)),
    );
    this.damage.value.set(
      coverage(field(W.GRAINING)),
      coverage(field(W.BLISTERING)),
      coverage(field(W.FLAT)),
    );
  }
}

/** Heat and scuff polish the loaded band. Deposits stay strongest at its
 * edges and in the grooves. The same polar coordinates as the mould put a
 * lockup scar at the bottom at zero phase, including through the atan seam.
 * Use angular footprint and shutter interval to average unresolved detail. */
export const tyreConditionGLSL = /* glsl */ `
  float shoulder=smoothstep(.42,.91,abs(across));
  float track=tyreCrown*(1.-.32*shoulder);
  float water=tyreSurface.x*(.38+.62*tyreCrown);
  float polish=track*(.13*tyreSurface.y+.07*tyreSurface.w);
  float pickup=tyreSurface.z*tyreCrown*(.19+.27*shoulder+.31*tyreGroove);
  float wearHeight=0.;
  if (dot(tyreDamage,vec3(1.))>.001) {
    float repeatAngle=around*6.2831853;
    float detail=1.-smoothstep(.002,.009,tyreSpan);
    float ribbing=sin(93.*repeatAngle+sin(across*17.)*2.);
    float marks=sin(57.*repeatAngle+across*9.)*sin(46.*across);
    float grain=tyreDamage.x*mix(.32,smoothstep(-.4,.7,ribbing),detail);
    float blister=tyreDamage.y*mix(.15,smoothstep(.52,.92,marks),detail);
    float scar=tyreDamage.z*roadSipe(around+.5,.038,tyreSpan);
    diffuseColor.rgb*=1.+track*(.26*grain-.43*blister+.48*scar);
    wearHeight=track*(grain*.00053+blister*.0011-scar*.0008);
  }
  diffuseColor.rgb*=1.-water*.26-polish*.65;
  diffuseColor.rgb=mix(diffuseColor.rgb, mix(vec3(.139,.111,.082),vec3(.046,.034,.024),water),pickup);
`;
