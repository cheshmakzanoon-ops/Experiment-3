import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from './studio/shader-hooks.ts';

/**
 * Knee-slider sparks of a GP prototype at full lean (vehicle art 3, hero frame GP-R1).
 *
 * The rider solver already folds a knee back until its slider just skims the road
 * (`gpClearJoint`, `Rider.kneeDown`): the slider is on the asphalt exactly when that
 * clamp engages. This turns that contact into a burst of sparks, drawn the way the
 * disc glow is: a pure function of the presented snapshot, no particle pool and no
 * clock of its own. Spark `i` of burst cycle `n` leaves the slider at `time`-phase
 * `fract(time * rate + h(i))` with a velocity hashed from `(i, n)`, drifts back along
 * the machine, up and out from the road plane, falls back and fades, so a held frame or a
 * replay seek shows the same sparks and nothing is emitted by wall-clock time.
 *
 * Gated twice: the clamp must be engaged (the knee is on the road) AND the lean must be
 * past `leanFrom` (a brushed kerb at 20 degrees is not a scrape). The burst ramps in over
 * `leanFrom..leanTo` so it never pops. Drawn as additive points in the rider's own frame
 * (the sprung frame, bike-aligned): one draw for both knees.
 */
export const SLIDER_SPARKS = Object.freeze({
  /** Sparks per slider. */
  count: 36,
  /** |lean| (rad) below which a clamped knee throws nothing, and where the burst is full. */
  leanFrom: 0.72,
  leanTo: 1.0,
  /** Burst cycles per second (a cycle is 1 / rate s), and the share of a cycle a spark is alive. */
  rate: 9,
  alive: 0.8,
  /** Launch velocity in the machine's frame (m/s): back, up, outward spread. */
  back: 13,
  up: 1.4,
  spread: 1.6,
  /** World gravity (m/s^2) and the point size (m). */
  gravity: 9.81,
  size: 0.07,
});

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};
/** Cheap deterministic hash in [0, 1). */
function hash(i: number, salt = 0) {
  const s = Math.sin(i * 12.9898 + salt * 78.233 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
}
/** Clamp travel is a proxy for load. A skimming puck at walking pace
 * produces no visible swarf and rain cools the glowing particles. */
export function sliderSparkLevel(load: number, lean: number, speed = 42, rain = 0) {
  if (!Number.isFinite(load + lean + speed + rain)) return 0;
  return (
    T.MathUtils.clamp(load, 0, 1) *
    smooth(SLIDER_SPARKS.leanFrom, SLIDER_SPARKS.leanTo, Math.abs(lean)) *
    smooth(4, 32, speed) *
    (1 - 0.92 * smooth(0, 8, rain))
  );
}
export interface SparkSample {
  /** Offset from the slider in the machine's frame (x left, y up, z forward), metres. */
  x: number;
  y: number;
  z: number;
  /** Brightness 0..1 (0 = not alive). */
  alpha: number;
}
/** Spark `i` at presentation `time` (s) for a machine leaned `lean` rad (+ left, toward +x):
 * `normal` is the sampled road normal in the same frame. `side` (-1/+1) is the
 * slider's side, so the outward spread follows the slider. Pure. */
export function sparkAt(
  i: number,
  time: number,
  lean: number,
  side: number,
  out: SparkSample = { x: 0, y: 0, z: 0, alpha: 0 },
  speed = 42,
  normal?: T.Vector3,
  velocity?: T.Vector3,
): SparkSample {
  const S = SLIDER_SPARKS;
  const phase = time * S.rate + hash(i, 1);
  const cycle = Math.floor(phase);
  const t = phase - cycle;
  // Flight is the first `alive` share of the cycle; the rest of it the spark is out.
  const flight = t / S.alive;
  if (!Number.isFinite(flight) || flight >= 1) {
    out.x = out.y = out.z = out.alpha = 0;
    velocity?.set(0, 0, 0);
    return out;
  }
  const age = (flight * S.alive) / S.rate;
  const k = i + cycle * 31;
  const back = S.back * (0.55 + 0.9 * hash(k, 2)) * T.MathUtils.clamp(speed / 42, 0, 1.45);
  const up = S.up * (0.4 + 1.2 * hash(k, 3));
  const lateral = (hash(k, 4) - 0.35) * S.spread * side;
  // Project bike forward onto the asphalt and build the perpendicular
  // across it. The brief flight is ballistic along the local normal.
  const nx = normal?.x ?? -Math.sin(lean);
  const ny = normal?.y ?? Math.cos(lean);
  const nz = normal?.z ?? 0;
  const h = Math.max(0.0001, Math.hypot(nx, ny));
  const vx = (ny * lateral + nx * nz * back) / h + nx * up;
  const vy = (-nx * lateral + ny * nz * back) / h + ny * up;
  const vz = -h * back + nz * up;
  const fall = S.gravity * age;
  out.x = (vx - 0.5 * nx * fall) * age;
  out.y = (vy - 0.5 * ny * fall) * age;
  out.z = (vz - 0.5 * nz * fall) * age;
  velocity?.set(vx - nx * fall, vy - ny * fall, vz - nz * fall);
  out.alpha = (1 - flight) ** 1.6 * (0.6 + 0.4 * hash(k, 5));
  return out;
}

/** A short camera exposure in screen pixels. Project the velocity with
 * perspective so a particle travelling straight at the lens stays a dot.
 * The soft line and its hot leading edge fit inside one point primitive. */
function installStreaks(material: T.PointsMaterial) {
  chainShaderHook(material, 'gp-slider-streaks-v1', (shader) => {
    injectDeclarations(
      shader,
      'common',
      'attribute vec3 gpVelocity; varying vec4 vGpTrail;',
      'vertex',
    );
    injectDeclarations(shader, 'common', 'varying vec4 vGpTrail;', 'fragment');
    injectAfter(
      shader,
      'logdepthbuf_vertex',
      `
      vec3 gpVel = mat3(modelViewMatrix) * gpVelocity;
      float gpInvZ = 1. / max(.1, -mvPosition.z);
      vec2 gpFlow = (gpVel.xy + mvPosition.xy * (gpInvZ * gpVel.z))
        * (projectionMatrix[1][1] * scale * gpInvZ * .0035);
      float gpLength = length(gpFlow);
      vec2 gpAxis = gpLength > .0001 ? gpFlow / gpLength : vec2(1.,0.);
      float gpRadius = clamp(gl_PointSize * .19, .85, 4.);
      float gpHalf = min(12., .5 * gpLength);
      gl_PointSize = 2. * (gpHalf + 1.4 * gpRadius);
      vGpTrail = vec4(gpAxis, gpHalf / gl_PointSize, gpRadius / gl_PointSize);
    `,
      'vertex',
    );
    injectAfter(
      shader,
      'color_fragment',
      `
      vec2 gpDelta = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y);
      float gpAlong = dot(gpDelta, vGpTrail.xy);
      vec2 gpOffset = gpDelta - vGpTrail.xy * clamp(gpAlong, -vGpTrail.z, vGpTrail.z);
      float gpDist2 = dot(gpOffset, gpOffset) / (vGpTrail.w * vGpTrail.w);
      diffuseColor.a *= exp(-2.7 * gpDist2) * (.7 + .3 * smoothstep(-.45, .45, gpAlong));
    `,
      'fragment',
    );
  });
}

/** The two sliders' sparks as one additive point cloud in the rider's frame. */
export class GpSliderSparks {
  readonly points: T.Points;
  private readonly positions: T.BufferAttribute;
  private readonly colours: T.BufferAttribute;
  private readonly sample: SparkSample = { x: 0, y: 0, z: 0, alpha: 0 };
  /** Strength of the last update, per slider (0 = nothing drawn). */
  readonly level = [0, 0];
  private readonly material: T.PointsMaterial;
  private readonly velocities: T.BufferAttribute;
  private readonly velocity = new T.Vector3();
  constructor() {
    const n = SLIDER_SPARKS.count * 2;
    const geometry = new T.BufferGeometry();
    this.positions = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
    this.colours = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('color', this.colours);
    // The sparks travel a metre or two behind the machine; never cull them by their rest bounds.
    geometry.boundingSphere = new T.Sphere(new T.Vector3(), 4);
    this.velocities = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    geometry.setAttribute('gpVelocity', this.velocities);
    this.material = new T.PointsMaterial({
      size: SLIDER_SPARKS.size,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    installStreaks(this.material);
    this.points = new T.Points(geometry, this.material);
    this.points.name = 'Knee-slider sparks (additive points)';
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.castShadow = false;
    this.points.receiveShadow = false;
  }
  /** Pose the burst. `origins` are the slider centres in the rider's frame, `down` the
   * road-clamp state of each knee. Hides the object when neither slider scrapes. */
  update(
    time: number,
    lean: number,
    origins: readonly [T.Vector3, T.Vector3],
    down: readonly [number, number],
    speed = 42,
    normal?: T.Vector3,
    rain = 0,
  ) {
    const count = SLIDER_SPARKS.count;
    let any = false;
    for (let s = 0; s < 2; s++) {
      const level = sliderSparkLevel(down[s], lean, speed, rain);
      this.level[s] = level;
      const side = s === 0 ? 1 : -1;
      for (let i = 0; i < count; i++) {
        const v = s * count + i;
        const p = sparkAt(i + s * 101, time, lean, side, this.sample, speed, normal, this.velocity);
        this.velocities.setXYZ(v, this.velocity.x, this.velocity.y, this.velocity.z);
        const alpha = level > 0 ? p.alpha * level : 0;
        any ||= alpha > 0;
        this.positions.setXYZ(v, origins[s].x + p.x, origins[s].y + p.y, origins[s].z + p.z);
        // Hot white-orange core fading to red-orange; additive, so black is invisible.
        this.colours.setXYZ(v, alpha * 1.6, alpha * (0.7 + 0.6 * alpha), alpha * alpha * 0.55);
      }
    }
    this.positions.needsUpdate = this.colours.needsUpdate = this.velocities.needsUpdate = true;
    this.points.visible = any;
    return any;
  }
  dispose() {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
