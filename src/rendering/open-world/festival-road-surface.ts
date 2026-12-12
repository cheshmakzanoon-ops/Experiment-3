import { RUNWAY_RUBBER as R } from '../../simulation/open-world/airfield-layout.ts';
import { ROAD_CLASSES } from '../../simulation/open-world/region-data.ts';
import * as T from 'three';
import type { TrackPoint } from '../../simulation/track.ts';
import { trackPoint } from '../../simulation/track.ts';
import type { RoadEdge, RoadNetwork } from '../../simulation/open-world/road-network.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { OW_NOISE_GLSL } from './terrain-material.ts';

/** Metres throughout. These are original maintenance/wear cues, not a
 * generated racing line, tyre marks from an unobserved run, or collision
 * defects. Road repairs do not alter the simulation's running surface. */
export const FESTIVAL_ROAD_SURFACE = Object.freeze({
  repairCell: 58,
  repairChance: 0.34,
  repairLength: Object.freeze([2.2, 7.6] as const),
  repairHalfWidth: Object.freeze([0.62, 1.55] as const),
  sealHalfWidth: 0.025,
  wheelOffset: 0.79,
  wheelHalfWidth: 0.24,
  normalSample: 0.5,
  /** Pavement cracking (High and ULTRA): thermal cracks across the road per
   * cell (metres) with the chance of one, the share carrying a hot-poured
   * bitumen seal and that seal's half-width range; longitudinal lane-joint
   * cracks per cell and their chance. */
  crackCell: 14,
  crackChance: 0.8,
  crackSealed: 0.68,
  crackSealHalfWidth: Object.freeze([0.03, 0.065] as const),
  /** Half-width of an unsealed (open) crack. */
  crackHalfWidth: 0.004,
  jointCrackCell: 41,
  jointCrackChance: 0.5,
});
/** Shared by every festival road material; FestivalRenderer.setQuality sets
 * it (1 on High and ULTRA). */
export const festivalRoadDetail = { value: 0 };

/** A differential frame over the same crowned, banked road that physics
 * samples. The two along-road samples stay on this edge, including at its
 * endpoints. Both crossfall and the change of bank along a bend contribute
 * to the normal; normalising just (-gradient, 1, -bank) would miss the latter.
 * One pair of samples is reused across a complete vertex row. */
export class FestivalRoadFrame {
  private station = Number.NaN;
  private readonly before = trackPoint();
  private readonly after = trackPoint();
  private readonly along = new T.Vector3();
  private readonly across = new T.Vector3();
  private readonly result = new T.Vector3();
  constructor(
    private readonly network: RoadNetwork,
    private readonly edge: RoadEdge,
  ) {}

  private at(station: number, out: TrackPoint) {
    if (station <= this.edge.offset) this.network.pointOnSegment(this.edge.first, 0, out);
    else if (station >= this.edge.offset + this.edge.length)
      this.network.pointOnSegment(this.edge.last - 1, 1, out);
    else this.network.at(station, out);
  }

  private height(point: TrackPoint, lateral: number, shoulder: boolean) {
    const { halfWidth, crown, shoulder: width } = this.edge.spec;
    const y = this.network.surfaceHeight(point, lateral, halfWidth, crown);
    // This is the existing rendered shoulder cross-section in roads.ts:
    // inner edge -5 mm, outer edge -60 mm minus 3% of the shoulder width.
    if (!shoulder || width <= 0) return y;
    return y - 0.005 - ((Math.abs(lateral) - halfWidth) / width) * (0.055 + width * 0.03);
  }

  /** Reused result: copy its components before asking for the next normal. */
  normal(point: TrackPoint, lateral: number, shoulder = false): T.Vector3 {
    if (this.station !== point.s) {
      this.station = point.s;
      this.at(point.s - FESTIVAL_ROAD_SURFACE.normalSample, this.before);
      this.at(point.s + FESTIVAL_ROAD_SURFACE.normalSample, this.after);
    }
    const a = this.before,
      b = this.after,
      { halfWidth, crown, shoulder: width } = this.edge.spec;
    this.along.set(
      b.x + b.nx * lateral - a.x - a.nx * lateral,
      this.height(b, lateral, shoulder) - this.height(a, lateral, shoulder),
      b.z + b.nz * lateral - a.z - a.nz * lateral,
    );
    const low = Math.max(-halfWidth, lateral - 0.04),
      high = Math.min(halfWidth, lateral + 0.04);
    const crossfall =
      shoulder && width > 0
        ? -Math.sign(lateral) * (0.055 / width + 0.03)
        : (this.network.surfaceHeight(point, high, halfWidth, crown) -
            this.network.surfaceHeight(point, low, halfWidth, crown)) /
          Math.max(1e-8, high - low);
    this.across.set(point.nx, crossfall, point.nz);
    this.result.crossVectors(this.along, this.across);
    // At a few existing tight junctions the offset ribbon parameterisation
    // turns back. It is still the top running surface, not an underside.
    if (this.result.y < 0) this.result.negate();
    return this.result.lengthSq() > 1e-16 ? this.result.normalize() : this.result.set(0, 1, 0);
  }
}

/** Geometry metadata: road half-width, actual lane pitch (0 on closed
 * circuits and the runway),
 * deterministic edge identity and wear admission around junction mouths.
 * Stored per vertex so differently sized roads retain the same material and
 * existing spatial batches. */
export function festivalRoadProfile(
  network: RoadNetwork,
  edge: RoadEdge,
  station: number,
): readonly [number, number, number, number] {
  const half = edge.spec.halfWidth;
  const lane =
    edge.roadClass === 'runway' || edge.roadClass === 'circuit'
      ? 0
      : half / (edge.roadClass === 'highway' ? 2 : 1);
  const mouth = half + 9;
  let admission = 1;
  for (const [node, distance] of [
    [edge.from, station],
    [edge.to, edge.length - station],
  ] as const) {
    if (network.nodes[node].edges.length < 3) continue;
    const t = T.MathUtils.clamp((distance - mouth) / 6, 0, 1);
    admission = Math.min(admission, t * t * (3 - 2 * t));
  }
  return [half, lane, edge.index + 17, admission];
}

/** Closed courses have no public-road lane pitch. Give their material a
 * separate admission and the signed curvature sampled by the road frame.
 * Public roads and runways retain their existing lane-specific treatment. */
export function festivalSurfaceContext(
  edge: RoadEdge,
  curvature: number,
  thresholdDistance?: number,
): readonly [number, number] {
  if (edge.roadClass === 'runway' && thresholdDistance !== undefined) return [-1, thresholdDistance];
  return edge.roadClass === 'circuit' ? [1, curvature] : [0, 0];
}

/** Preserve the rendering API while contact and drawing share one width. */
export { festivalCircuitApronWidth } from '../../simulation/open-world/festival-markings.ts';

const f = (value: number) => value.toFixed(5);
const S = FESTIVAL_ROAD_SURFACE;

/** Runs after the existing material-library colour/weather hook. The
 * photographic aggregate remains intact underneath metre-scale features;
 * neither reference photographs nor extra textures are needed. */
const SURFACE_COLOR = /* glsl */ `
float festivalPolish = 0.0;
float festivalRepair = 0.0;
float festivalSeal = 0.0;
float festivalRelief = 0.0;
float festivalGrain = 0.0;
{
  vec2 q = vFestivalRoadMetres;
  vec2 footprint = max(fwidth(q), vec2(0.0005));
  float pixel = max(footprint.x, footprint.y);
  float fine = 1.0 - smoothstep(0.035, 0.20, pixel);
  float halfRoad = vFestivalRoadData.x;
  float lanePitch = vFestivalRoadData.y;
  float seed = vFestivalRoadData.z;
  float admission = clamp(vFestivalRoadData.w, 0.0, 1.0);
  float roadUse = lanePitch > 0.01 ? 1.0 : 0.0;
  float circuitUse = clamp(vFestivalSurfaceData.x, 0.0, 1.0);
  float wet = clamp(apexSurfaceWetness * apexWetAmount, 0.0, 1.0);
  float age = clamp(festivalSurfaceAge, 0.0, 1.0);
  float wearNoise = owNoise(vec2(q.x * 0.42 + seed, q.y * 0.095));

  // Traffic wanders about a lane centre. A shallow compacted trough is
  // wider than the two polished contact bands and collects water first.
  float laneX = mod(q.x + halfRoad, max(lanePitch, 1.0)) - lanePitch * 0.5;
  float laneIndex = floor((q.x + halfRoad) / max(lanePitch, 1.0));
  float laneSeed = seed + laneIndex * 7.1;
  if (roadUse > 0.5) laneX += (owNoise(vec2(q.y * 0.035, laneSeed)) - 0.5) * 0.25;
  float wheelDistance = abs(abs(laneX) - ${f(S.wheelOffset)});
  float rut = (1.0 - smoothstep(0.02, 0.64, wheelDistance)) * roadUse * admission;
  float laneFade = (1.0 - smoothstep(0.16, 0.54, footprint.x))
                 * (1.0 - smoothstep(halfRoad - 0.3, halfRoad, abs(q.x)));
  float contact = 1.0 - smoothstep(0.02, ${f(S.wheelHalfWidth * 1.3)} + footprint.x, wheelDistance);
  festivalPolish = mix(rut, contact * roadUse * admission, 0.45) * (0.64 + 0.36 * wearNoise) * laneFade;
  diffuseColor.rgb *= 1.0 - festivalPolish * mix(0.076, 0.173, age);

  if (festivalRoadDetail > 0.5) {
    // Filter small chips by their projected footprint. Their slope is
    // added to the scanned normal, never to the physical running surface.
    float aggregate = owNoise(q * 25.7 + seed) - 0.5;
    if (pixel < 0.055) {
      festivalGrain = aggregate * (1.0 - smoothstep(0.012, 0.055, pixel));
      festivalGrain += (owNoise(q * 65.1) - 0.5) * (1.0 - smoothstep(0.003, 0.019, pixel));
      diffuseColor.rgb *= 1.0 + festivalGrain * mix(0.205, 0.085, festivalPolish);
    }
    if (roadUse > 0.5) {
      float sweep = owNoise(vec2(q.x * 4.5 + laneSeed, q.y * 0.12)) - 0.5;
      float traffic = admission * laneFade;
      float verge = smoothstep(0.27, 0.50, abs(laneX) / lanePitch);
      float fines = (0.38 + 0.62 * wearNoise) * verge * traffic;
      diffuseColor.rgb *= 1.0 + (sweep * 0.125 + (owHash(vec2(laneSeed,5.2)) - 0.5) * 0.065) * traffic
                        + vec3(0.16,0.116,0.081) * fines;
    }
    festivalRelief = aggregate * 0.00075 - rut * mix(0.002, 0.008, age);
  }

  if (vFestivalSurfaceData.x < -0.5 && vFestivalSurfaceData.y > 0.0) {
    float threshold = vFestivalSurfaceData.y;
    float envelope = smoothstep(${f(R.start)}, ${f(R.full)}, threshold) *
                     (1.0 - smoothstep(${f(R.fade)}, ${f(R.end)}, threshold));
    float x = abs(q.x);
    float wheel = min(abs(x - ${f(R.inner)}), abs(x - ${f(R.outer)}));
    float deposit = envelope * (1.0 - smoothstep(${f(R.core)}, ${f(R.edge)}, wheel));
    float trace = owNoise(vec2(q.x * 4.9 + seed, q.y * 0.032));
    float rubber = deposit * mix(0.47, 1.0, trace);
    diffuseColor.rgb *= 1.0 - rubber * (0.26 + 0.12 * wet);
    festivalPolish = max(festivalPolish, rubber);
  }

  // Circuit wear is a broad, broken history of use, with stronger polish
  // through bends. It is independent of the public-road wheel-path mask.
  if (circuitUse > 0.001) {
    float curvature = vFestivalSurfaceData.y;
    float bend = smoothstep(0.0007, 0.006, abs(curvature));
    float inside = clamp(curvature * 110.0, -0.8, 0.8) * halfRoad * 0.45;
    float useBand = 1.0 - smoothstep(halfRoad * 0.18, halfRoad * 0.48 + footprint.x, abs(q.x - inside));
    float brokenUse = smoothstep(0.22, 0.76, owNoise(vec2(q.y * 0.024 + seed, q.x * 0.19)));
    float circuitWear = useBand * brokenUse * mix(0.2, 1.0, bend) * admission * circuitUse;
    circuitWear *= 0.62 + 0.38 * wearNoise;
    diffuseColor.rgb *= 1.0 - circuitWear * mix(0.075, 0.12, age);
    festivalPolish = max(festivalPolish, circuitWear * 0.85);

    // Broad paving passes and a narrow cold joint follow the road frame.
    // Derivative filtering lets the joint fade naturally with distance.
    float pavingPass = floor((q.x + halfRoad) / 3.8);
    float passTone = owHash(vec2(pavingPass, seed + 7.0));
    diffuseColor.rgb *= 1.0 + (passTone - 0.5) * 0.034 * admission;
    float jointX = (owNoise(vec2(q.y * 0.045, seed)) - 0.5) * 0.06;
    float coldJoint = 1.0 - smoothstep(0.007, 0.014 + footprint.x, abs(q.x - jointX));
    coldJoint *= admission * (1.0 - smoothstep(0.09, 0.30, footprint.x));
    diffuseColor.rgb *= 1.0 - coldJoint * 0.32;
  }

  // Settled fines at the edge stay narrow, irregular and subordinate to
  // the road paint. The junction admission prevents a dark border across
  // a joining road. No geometric kerb is introduced here.
  float edgeWidth = 0.16 + wearNoise * 0.30;
  float edgeDust = smoothstep(halfRoad - edgeWidth - footprint.x, halfRoad - 0.025 + footprint.x, abs(q.x));
  edgeDust *= admission * max(roadUse, circuitUse) * (0.55 + 0.45 * age);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.17, 1.105, 0.99), edgeDust * 0.6);

  // The divided-width carriageway has a separately rolled hard shoulder.
  // A narrow longitudinal joint, milled warning slots and a broken gravel
  // margin continue along it. Integrate each slot across the pixel width
  // before reducing it to the area average on a distant bend.
  float shoulder=abs(q.x)-halfRoad;
  if (roadUse>.5 && halfRoad>lanePitch*1.65 && shoulder>.0) {
    float width=${f(ROAD_CLASSES.highway.shoulder)};
    float phase=fract(q.y/.317)-.5;
    float px=max(.001,footprint.y/.317);
    float reach=clamp((min(.19,phase+.5*px)-max(-.19,phase-.5*px))/px,0.,1.);
    float slots=mix(reach,.38,smoothstep(.29,1.,px));
    float strip=1.-smoothstep(.105,.153+footprint.x,abs(shoulder-.27));
    float chatter=strip*slots*admission*(1.-smoothstep(.16,.66,footprint.x));
    float joint=1.-smoothstep(.006,.02+footprint.x,abs(shoulder-.047));
    float salt=owNoise(vec2(q.y*1.73,seed+q.x*3.83));
    float grain=festivalGrain*.41 + .135*(salt-.5);
    float fringe=smoothstep(width-.38,width+.074,shoulder+grain+.29*(wearNoise-.5));
    diffuseColor.rgb*=1.16-.46*chatter-.36*joint+.13*(wearNoise-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.138,.125,.094)*(1.+grain)*(1.-.26*wet),fringe*.81);
    festivalRelief-=.007*chatter+.003*joint;
  }

  // Sparse independently sized utility/resurfacing patches. A bounded
  // rectangle has a fine chipped edge and a separate darker bitumen seal.
  float cell = floor(q.y / ${f(S.repairCell)});
  float id = owHash(vec2(cell, seed));
  float repairEnabled = step(id, ${f(S.repairChance)} * age) * admission * roadUse;
  // The choice is coherent over a 58 m cell, so most road pixels skip the
  // expensive boundary detail altogether. Derivatives were evaluated above.
  if (repairEnabled > 0.001) {
  float halfLength = mix(${f(S.repairLength[0] / 2)}, ${f(S.repairLength[1] / 2)}, owHash(vec2(cell + 5.1, seed + 8.7)));
  float halfWidth = mix(${f(S.repairHalfWidth[0])}, ${f(S.repairHalfWidth[1])}, owHash(vec2(cell + 19.3, seed + 2.6)));
  float centreX = (owHash(vec2(cell + 3.7, seed + 29.1)) * 2.0 - 1.0) * max(0.0, halfRoad - halfWidth - 0.38);
  float centreY = ${f(S.repairCell / 2)} + (owHash(vec2(cell + 7.9, seed + 37.3)) - 0.5) * 26.0;
  vec2 repairP = vec2(q.x - centreX, mod(q.y, ${f(S.repairCell)}) - centreY);
  vec2 repairD = abs(repairP) - vec2(halfWidth, halfLength);
  float boundary = max(repairD.x, repairD.y);
  festivalRelief += (1.0 - smoothstep(0.0, 0.035, abs(boundary))) * 0.0025 * repairEnabled;
  // Chipping fades by pixel footprint; it cannot shimmer as the road recedes.
  boundary += (owNoise(q * 13.0 + vec2(seed, 0.0)) - 0.5) * 0.038 * fine;
  festivalRepair = (1.0 - smoothstep(-pixel, pixel, boundary)) * repairEnabled;
  festivalSeal = (1.0 - smoothstep(${f(S.sealHalfWidth * 0.65)}, ${f(S.sealHalfWidth)} + pixel, abs(boundary))) * fine * repairEnabled;
  float repairTone = mix(0.73, 1.12, step(0.64, owHash(vec2(cell + 31.1, seed + 13.4))));
  diffuseColor.rgb *= mix(1.0, repairTone, festivalRepair);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015, 0.017, 0.018) * (1.0 - wet * 0.25), festivalSeal * 0.82);
  }

  // Pavement cracking. Thermal cracks run across the carriageway at
  // irregular spacing from one edge, longitudinal cracks follow the lane
  // joints in broken runs, and most carry a hot-poured bitumen seal wider
  // than the crack: dark, glossy, feathered and wavy. Every band is box
  // filtered by the pixel footprint along its own width, so coverage is
  // conserved: a seal thins and fades with distance instead of vanishing
  // at a fixed range or shimmering, and transverse cracks (whose width runs
  // along the road) fade sooner than longitudinal ones, as on a real road.
  if (festivalRoadDetail > 0.5 && admission > 0.001) {
    float ckAge = (0.5 + 0.5 * age) * admission * max(roadUse, circuitUse * 0.5);
    float ckSeal = 0.0, ckOpen = 0.0;
    float ckCell = floor(q.y / ${f(S.crackCell)});
    float ckId = owHash(vec2(ckCell + 41.3, seed + 3.1));
    if (ckId < ${f(S.crackChance)} * ckAge) {
      float ckY = (ckCell + 0.5 + (owHash(vec2(ckCell + 12.9, seed)) - 0.5) * 0.6) * ${f(S.crackCell)};
      float ckWob = (owNoise(vec2(q.x * 0.85 + ckCell * 7.1, seed)) - 0.5) * 0.55
        + (owNoise(vec2(q.x * 3.7, ckCell + seed)) - 0.5) * 0.09;
      float ckSide = owHash(vec2(ckCell + 6.6, seed + 1.7)) < 0.5 ? -1.0 : 1.0;
      float ckReach = mix(0.35, 1.05, owHash(vec2(ckCell + 2.3, seed + 9.9)));
      float ckU = (ckSide * q.x + halfRoad) / max(2.0 * halfRoad, 0.5);
      float ckRun = 1.0 - smoothstep(ckReach - 0.06, ckReach, ckU);
      float ckS = q.y - ckY - ckWob;
      float ckAa = max(footprint.y, 0.002);
      bool ckSealed = owHash(vec2(ckCell + 23.7, seed + 4.4)) < ${f(S.crackSealed)};
      float ckW = mix(${f(S.crackSealHalfWidth[0])}, ${f(S.crackSealHalfWidth[1])}, owNoise(vec2(q.x * 1.3, ckCell + 0.5)));
      float ckHalf = ckSealed ? ckW : ${f(S.crackHalfWidth)};
      festivalRelief += (1.0 - smoothstep(0.0, ckHalf, abs(ckS))) * ckRun * (ckSealed ? 0.002 : -0.001);
      float ckCover = clamp((min(ckHalf, ckS + ckAa * 0.5) - max(-ckHalf, ckS - ckAa * 0.5)) / ckAa, 0.0, 1.0) * ckRun;
      if (ckSealed) ckSeal = ckCover; else ckOpen = ckCover;
    }
    if (roadUse > 0.5) {
      // Nearest interior lane joint (the centre line on a two-lane road).
      float jcLane = floor((q.x + halfRoad) / lanePitch + 0.5);
      float jcJoint = jcLane * lanePitch - halfRoad;
      float jcCell = floor(q.y / ${f(S.jointCrackCell)});
      if (abs(jcJoint) < halfRoad - 0.5
        && owHash(vec2(jcCell + 71.9 + jcLane * 13.1, seed + 6.2)) < ${f(S.jointCrackChance)} * ckAge) {
        float jcLocal = fract(q.y / ${f(S.jointCrackCell)});
        float jcA = owHash(vec2(jcCell + 3.3, seed + 8.1 + jcLane)) * 0.4;
        float jcB = jcA + mix(0.25, 0.6, owHash(vec2(jcCell + 9.4, seed + 2.2 + jcLane)));
        float jcRun = smoothstep(jcA, jcA + 0.04, jcLocal) * (1.0 - smoothstep(jcB - 0.04, jcB, jcLocal));
        // Paving joints rarely sit exactly under the lane paint.
        float jcSide = owHash(vec2(jcCell + 1.9, seed + jcLane)) < 0.5 ? -1.0 : 1.0;
        float jcX = jcJoint + jcSide * (0.2 + 0.3 * owHash(vec2(jcCell + 7.7, seed + jcLane)))
          + (owNoise(vec2(q.y * 0.05, seed + 5.0 + jcLane)) - 0.5) * 0.14
          + (owNoise(vec2(q.y * 0.9, seed + 11.0)) - 0.5) * 0.07;
        float jcS = q.x - jcX;
        float jcAa = max(footprint.x, 0.002);
        float jcW = mix(${f(S.crackSealHalfWidth[0])}, ${f(S.crackSealHalfWidth[1])}, owNoise(vec2(q.y * 0.7, seed + 1.0)));
        ckSeal = max(ckSeal, clamp((min(jcW, jcS + jcAa * 0.5) - max(-jcW, jcS - jcAa * 0.5)) / jcAa, 0.0, 1.0) * jcRun);
      }
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.021, 0.022, 0.023) * (1.0 - wet * 0.3), ckSeal * 0.8);
    diffuseColor.rgb *= 1.0 - ckOpen * 0.6;
    festivalSeal = max(festivalSeal, ckSeal * 0.85);
    festivalRepair = max(festivalRepair, ckOpen * 0.6);
  }

  // Standing-water sheen drains off steep/banked surfaces. This only
  // adjusts the existing weather film's appearance; it is not hydrology.
  if (wet > 0.25) {
    vec3 roadWorldNormal = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
    float incline = length(roadWorldNormal.xz) / max(0.1, abs(roadWorldNormal.y));
    float troughWater = rut * laneFade * smoothstep(0.29, 0.82, wet) * (0.4 + 0.6 * wearNoise);
    apexPuddle = max(apexPuddle, troughWater * apexPuddleAmount);
    apexPuddle *= 1.0 - smoothstep(0.035, 0.12, incline) * 0.88;
  }
}
`;

const SURFACE_ROUGHNESS = /* glsl */ `
{
  float festivalDry = 1.0 - smoothstep(0.05, 0.65, clamp(apexSurfaceWetness * apexWetAmount, 0.0, 1.0));
  roughnessFactor = clamp(roughnessFactor + (festivalGrain * 0.155 - festivalPolish * 0.096 + festivalRepair * 0.025) * festivalDry, 0.04, 1.0);
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.53), festivalSeal * festivalDry);
}
`;

// Surface gradient in view space. Differentiating the height before
// applying its distance filter avoids second derivatives of fwidth.
const SURFACE_NORMAL = /* glsl */ `
if (festivalRoadDetail > 0.5) {
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 x = cross(dy, normal), y = cross(normal, dx);
  float det = dot(dx, x);
  vec3 slope = dFdx(festivalRelief) * x + dFdy(festivalRelief) * y;
  float pixel = max(length(dx), length(dy));
  float weight = (1.0 - smoothstep(0.015, 0.055, pixel)) * (1.0 - apexPuddle * 0.85);
  normal = normalize(normal - slope * weight * sign(det) / max(1e-8, abs(det)));
}
`;

export function installFestivalRoadSurface(material: T.MeshPhysicalMaterial, age: number) {
  if (!Number.isFinite(age) || age < 0 || age > 1)
    throw new RangeError('Festival road age must be finite and between zero and one');
  if (!material.userData.wetSurface)
    throw new Error('Festival road surfacing needs the existing library wet-surface material');
  const ageUniform = { value: age };
  return chainShaderHook(material, 'festival-road-surface-v4', (shader) => {
    shader.uniforms.festivalSurfaceAge = ageUniform;
    shader.uniforms.festivalRoadDetail = festivalRoadDetail;
    injectDeclarations(
      shader,
      'common',
      `
attribute vec4 festivalRoadData;
attribute vec2 festivalSurfaceData;
varying vec4 vFestivalRoadData;
varying vec2 vFestivalSurfaceData;
varying vec2 vFestivalRoadMetres;`,
      'vertex',
    );
    injectAfter(
      shader,
      'begin_vertex',
      `
vFestivalRoadData = festivalRoadData;
vFestivalSurfaceData = festivalSurfaceData;
vFestivalRoadMetres = uv;`,
      'vertex',
    );
    injectDeclarations(
      shader,
      'common',
      `
uniform float festivalSurfaceAge;
uniform float festivalRoadDetail;
varying vec4 vFestivalRoadData;
varying vec2 vFestivalSurfaceData;
varying vec2 vFestivalRoadMetres;
${OW_NOISE_GLSL}`,
      'fragment',
    );
    injectAfter(shader, 'color_fragment', SURFACE_COLOR, 'fragment');
    injectAfter(shader, 'roughnessmap_fragment', SURFACE_ROUGHNESS, 'fragment');
    injectAfter(shader, 'normal_fragment_maps', SURFACE_NORMAL, 'fragment');
  });
}
