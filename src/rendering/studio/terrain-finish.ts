import * as T from 'three';
import type { VenueThemeStyle } from '../venue-kit/theme.ts';
import type { Track } from '../../simulation/track.ts';
import { TrackDistanceField } from '../track-field.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './shader-hooks.ts';

/**
 * Far landscape finish (D17 terrain-landform), chained after the circuit's
 * 'terrain' finish (which provides vFinishWorld, vFinishNormal and the
 * filtered noise).
 *
 *  - Canopy carpet: beyond `FAR.forestFrom` m from the circuit and on slopes
 *    under 0.6, the hills read as forest: albedo between #2f3d2c and #3f4b3e,
 *    crowns 6-14 m across from two noise octaves, dark crevices between them,
 *    and a crown-bump normal; broad glades break it up.
 *  - Strata rock (#8a8378) on slopes over 0.55 with horizontal banding.
 *  - Drier meadows on the south-facing open land.
 *
 * `trackDistance` (metres, per terrain vertex, capped at `FAR.cap`) comes
 * from the TrackDistanceField. No draw calls; deterministic world-space.
 */
export const FAR = Object.freeze({
  forestFrom: 350,
  forestFull: 470,
  cap: 1000,
  canopy: Object.freeze([0x2f3d2c, 0x3f4b3e] as const),
  rock: 0x8a8378,
  maxForestSlope: 0.6,
  rockSlope: 0.55,
  crownMetres: Object.freeze([6, 14] as const),
});

/** Per-vertex distance to the circuit (metres, capped) for a terrain geometry. */
export function terrainTrackDistance(track: Track, geometry: T.BufferGeometry) {
  const field = new TrackDistanceField(track, 2750, 20, FAR.forestFull + 60);
  const position = geometry.getAttribute('position');
  const values = new Float32Array(position.count);
  const sample = { distance: 0, height: 0 };
  for (let i = 0; i < position.count; i++) {
    field.sample(position.getX(i), position.getZ(i), sample);
    values[i] = Number.isFinite(sample.distance) ? Math.min(FAR.cap, sample.distance) : FAR.cap;
  }
  geometry.setAttribute('trackDistance', new T.BufferAttribute(values, 1));
  return values;
}

const v3 = (hex: number) => {
  const c = new T.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const f = (v: number) => v.toFixed(4);

/** Landform micro-relief: four octaves of value noise with analytic
 * gradients (cell metres, relief metres), so 17 m terrain cells gain ridges,
 * gullies and spurs without screen-derivative blocks. Each octave fades out
 * before a pixel spans a third of its cell; steep ground is sculpted harder.
 * The same field darkens moist gullies and dries the spurs. */
export const LANDFORM = Object.freeze({
  octaves: Object.freeze([
    [95, 7.5],
    [41, 3.2],
    [17, 1.3],
    [7, 0.45],
  ] as const),
  steepGain: 1.8,
  tone: 0.2,
});
// Rotate every octave independently and bend it by the two longer
// watersheds. An axis-aligned lattice left checkerboard highlights in the
// hills at the end of the straight. Rotate the analytic derivative back
// into the world frame before applying it to the normal.
const LANDFORM_GLSL = LANDFORM.octaves
  .map(([cell, relief],i)=>{
    const angle=.411+i*1.347, c=f(Math.cos(angle)),s=f(Math.sin(angle));
    return `
  {
    float w=1.0-smoothstep(.12,.36,landFootprint/${f(cell)});
    mat2 frame=mat2(${c},${s},${f(-Math.sin(angle))},${c});
    vec3 n=apexLandNoised(frame*drainage/${f(cell)}+vec2(${f(i*17.31)},${f(i*7.77)}));
    float cut=2.*n.x-1.;
    float bevel=sqrt(cut*cut+.014);
    float shape=mix(1.,-1.53*cut/bevel,crag);
    apexLandGrad+=transpose(frame)*n.yz*shape*${f(relief/cell)}*w;
    landTone+=mix(n.x-.5,.51-bevel,crag)*w*${f(1/(i+1))};
  }`;
  })
  .join('');

/** Managed patches on the lower, irrigated slopes beyond Aurel and
 * Vellamar. Clipped by projected parcel width, local slope and headland.
 * This paint sits on existing terrain cells and follows the actual view,
 * so there is no camera-relative skyline or extra terrain submission. */
const VALLEY_FIELDS=/* glsl */ `
  vec2 fields=mat2(.826,.564,-.564,.826)*vFinishWorld.xz;
  fields.x+=16.*sin(fields.y*.0081)+7.*sin(fields.x*.015);
  fields.y+=27.*sin(fields.x*.0067)+6.5*sin(fields.x*.0153);
  vec2 parcels=fields/vec2(133.,68.);
  vec2 footprint=max(fwidth(parcels),vec2(.0001));
  float row=floor(parcels.y);
  parcels.x+=apexLandHash(vec2(row,8.17))*.83;
  vec2 id=floor(parcels);
  float crop=apexLandHash(id+vec2(17.,47.));
  float age=apexLandHash(id+vec2(7.,13.));
  float lowland=1.-smoothstep(77.,159.,vFinishWorld.y+landTone*28.);
  float resolved=1.-smoothstep(.24,.59,max(footprint.x,footprint.y));
  float farm=lowland*(1.-smoothstep(.035,.119,slope))
    *smoothstep(163.,313.,vTrackDistance)*resolved;
  float managed=farm*(1.-smoothstep(.47,.75,crop));
  vec2 local=fract(parcels);
  vec2 edge=min(local,1.-local)*vec2(133.,68.);
  float metres=max(.94,landFootprint*.49);
  float line=smoothstep(1.71-metres,2.9+metres,min(edge.x,edge.y));
  float rowDirection=mix(fields.y,fields.x,step(.53,age));
  float vineyard=rowDirection*1.37;
  float vines=cos(vineyard)*(1.-smoothstep(.72,2.7,fwidth(vineyard)));
  // Cereals alternate with darker rows of vines, pasture and tilled plots.
  vec3 harvest=mix(vec3(.125,.142,.046),vec3(.264,.212,.092),smoothstep(.19,.42,crop));
  harvest=mix(harvest,vec3(.125,.093,.058),smoothstep(.54,.72,crop));
  harvest*=.78+.32*age+.13*landTone+.107*vines;
  float trackRow=1.-step(.23,apexLandHash(vec2(row,15.41)));
  float lane=trackRow*(1.-smoothstep(1.-metres,2.15+metres,edge.y));
  vec3 verge=mix(vec3(.056,.078,.034),vec3(.183,.159,.108),lane);
  vec3 fieldTint=mix(verge,harvest,line);
  diffuseColor.rgb=mix(diffuseColor.rgb,fieldTint,managed*.73);
  forest=mix(forest,.65*(1.-line)*(1.-lane),managed);
`;

/** Motorcycle-GP venues (REF_003, 027, 044-046): their hills are wooded up
 * to the forest belts, so the canopy carpet starts much nearer and glades
 * are rarer. Other venues keep FAR's bands. */
export const GP_FAR = Object.freeze({
  forestFrom: 140,
  forestFull: 250,
  glade: Object.freeze([0.16, 0.3] as const),
});

/** Survey-scale parcels on the gentler land around each original GP circuit.
 * The dimensions are metres. The row pitch is broad enough to filter before
 * individual crop lines become sub-pixel at a trackside camera. */
const GP_FIELDS = {
  hills:   { bearing: 0.49, width: 108, length: 224, cover: 0.68, soil: 0x8b8750, crop: 0x727f45, pitch: 7.5 },
  rolling: { bearing: -0.62, width: 84, length: 183, cover: 0.83, soil: 0xa58d61, crop: 0x87824f, pitch: 9.0 },
  flat:    { bearing: 0.29, width: 95, length: 278, cover: 0.88, soil: 0x789056, crop: 0x607a42, pitch: 5.0 },
  coast:   { bearing: -0.35, width: 61, length: 127, cover: 0.46, soil: 0x888a66, crop: 0x718052, pitch: 5.5 },
} as const;

/** The far material meets the authored venue planting: taller woodland at
 * Poggio and Haarveld, lower shelter belts on the coast and open dry scrub
 * in the sierra. Values stay in linear light throughout. */
function gpLandColours(style?: VenueThemeStyle) {
  const dense = style?.forestBelts ?? true;
  const landform = style?.landform;
  const fields = landform && landform in GP_FIELDS
    ? GP_FIELDS[landform as keyof typeof GP_FIELDS] : GP_FIELDS.hills;
  const ground = new T.Color(style?.groundTint ?? 0x667a3a);
  const reference = new T.Color(0x667a3a);
  const ratio = (a: number, b: number) => T.MathUtils.clamp(a / b, 0.7, 1.44);
  return {
    gpFieldBearing: { value: new T.Vector2(Math.cos(fields.bearing), Math.sin(fields.bearing)) },
    gpParcel: { value: new T.Vector4(fields.length, fields.width, fields.cover, fields.pitch) },
    gpFieldSoil: { value: new T.Color(fields.soil) },
    gpFieldCrop: { value: new T.Color(fields.crop) },
    gpCanopyLow: {
      value: new T.Color(FAR.canopy[0]).lerp(ground.clone().multiplyScalar(0.36), 0.42),
    },
    gpCanopyHigh: {
      value: new T.Color(FAR.canopy[1]).lerp(ground.clone().multiplyScalar(0.64), 0.55),
    },
    gpMeadowTint: {
      value: new T.Vector3(
        ratio(ground.r, reference.r),
        ratio(ground.g, reference.g),
        ratio(ground.b, reference.b),
      ),
    },
    gpRockColour: { value: new T.Color(style?.rockTint ?? FAR.rock) },
    gpGlade: { value: new T.Vector2(...(dense ? GP_FAR.glade : ([0.36, 0.64] as const))) },
    gpCrownHeight: { value: dense ? 7 : style?.cliffs ? 3 : 4 },
  };
}

// World-anchored field boundaries. The analytic footprint is taken before
// fract/floor so distant crop rows and the narrow hedges fade without sparkling.
const FIELD_FINISH = /* glsl */ `
  vec2 farmWorld = vec2(dot(vFinishWorld.xz, gpFieldBearing),
    dot(vFinishWorld.xz, vec2(-gpFieldBearing.y, gpFieldBearing.x)));
  farmWorld.y += 19.0 * sin(farmWorld.x * 0.0035) + 7.0 * sin(farmWorld.x * 0.0089);
  vec2 parcel = farmWorld / gpParcel.xy;
  vec2 footprint = max(fwidth(parcel), vec2(0.0001));
  parcel.x += 0.81 * apexLandHash(vec2(floor(parcel.y), 47.1));
  float cropType = apexLandHash(floor(parcel) + vec2(12.0, 71.0));
  vec2 local = fract(parcel);
  vec2 edgeMetres = min(local, 1.0 - local) * gpParcel.xy;
  float border = min(edgeMetres.x, edgeMetres.y);
  float filterMetres = max(0.8, landFootprint * 0.7);
  float interior = smoothstep(1.3 - filterMetres, 2.2 + filterMetres, border);
  float resolved = 1.0 - smoothstep(0.23, 0.72, max(footprint.x, footprint.y));
  float farmland = far * (1.0 - smoothstep(0.025, 0.115, slope))
    * smoothstep(0.16, 0.43, landMoisture) * resolved;
  float managed = farmland * (1.0 - smoothstep(gpParcel.z - 0.07, gpParcel.z + 0.07, cropType));
  forest = mix(forest, (1.0 - interior) * 0.84, managed);
  float rowPhase = farmWorld.y * 6.2831853 / gpParcel.w;
  float rowContrast = 1.0 - smoothstep(0.7, 2.9, fwidth(rowPhase));
  vec3 crop = mix(gpFieldCrop, gpFieldSoil, smoothstep(0.04, 0.74, cropType));
  crop *= 0.96 + 0.10 * landTone + 0.065 * cos(rowPhase) * rowContrast;
  diffuseColor.rgb = mix(diffuseColor.rgb, crop, managed * interior * 0.82);
`;

const finishGlsl = (
  forestFrom: number,
  forestFull: number,
  glade: readonly [number, number],
  gp = false,
) => /* glsl */ `{
	// D17 far landscape: canopy carpet, strata rock, dry south meadows.
	float slope = 1.0 - clamp( normalize( vFinishNormal ).y, 0.0, 1.0 );
	// Landform relief and its moisture tone (see LANDFORM).
	float landFootprint = max( length( fwidth( vFinishWorld.xz ) ), 1e-3 );
	float landTone = 0.0;
	vec2 watershed=vFinishWorld.xz*.0037;
	vec2 warp=vec2(apexLandNoised(watershed).x,apexLandNoised(watershed+vec2(13.8,4.4)).x);
	vec2 drainage=vFinishWorld.xz+36.*(warp-.5);
	float crag=smoothstep(.061,.266,slope+.049*smoothstep(95.,243.,vFinishWorld.y));
	apexLandGrad = vec2( 0.0 );
	${LANDFORM_GLSL}
	apexLandGrad *= 1.0 + ${f(LANDFORM.steepGain)} * smoothstep( 0.15, 0.5, slope );
	diffuseColor.rgb *= 1.0 + ${f(LANDFORM.tone)} * landTone;
	float far = smoothstep( ${f(forestFrom)}, ${f(forestFull)}, vTrackDistance );
	float landMoisture = finishFilteredNoise( vFinishWorld.xz * 0.0021 + vec2( 7.3, 1.9 ) );
	float glade = smoothstep( ${gp ? 'gpGlade.x, gpGlade.y' : `${glade[0].toFixed(2)}, ${glade[1].toFixed(2)}`}, landMoisture );
	float flatEnough = 1.0 - smoothstep( ${f(FAR.maxForestSlope - 0.1)}, ${f(FAR.maxForestSlope)}, slope );
	float forest = far * glade * flatEnough;
  float altitude=smoothstep(116.,247.,vFinishWorld.y+landTone*27.);
  forest*=1.-.89*altitude;
	${gp ? FIELD_FINISH : VALLEY_FIELDS}
  // Value and two analytic world-space derivatives. The filtered height
  // gradients avoid derivative-block staircases across grazing slopes.
  vec3 broad = apexCrown(vFinishWorld.xz,${f(FAR.crownMetres[1])},vec2(.807,.591),landFootprint);
  vec3 fine = apexCrown(vFinishWorld.xz+vec2(3.7,9.1),${f(FAR.crownMetres[0])},vec2(.349,-.937),landFootprint);
  float crownB=fine.x;
  vec3 crownSurface = .6*broad+.4*fine;
  float crowns=crownSurface.x;
  float grove=apexLandNoised(drainage*.014).x;
  float ravine=apexLandNoised(drainage*.027+vec2(13.42,3.6)).x;
  forest*=.79+.21*smoothstep(.27,.56,grove);
  forest=max(forest,.73*far*flatEnough*(1.-altitude)*smoothstep(.62,.84,grove)*smoothstep(.07,.2,slope));
  crowns=clamp(crowns+.27*(grove-.5)+.16*(ravine-.5),0.,1.);
	vec3 canopy = mix( ${gp ? 'gpCanopyLow' : v3(FAR.canopy[0])}, ${gp ? 'gpCanopyHigh' : v3(FAR.canopy[1])}, smoothstep( 0.3, 0.75, crowns ) );
	canopy *= mix( 0.55, 1.08, smoothstep( 0.22, 0.62, crowns ) );
	apexCanopy = forest;
	// Differentiate a continuous crown profile. Applying the plot mask
  // here turned every field boundary into an abrupt 7 m normal step.
  apexCanopyHeight = ${gp ? 'gpCrownHeight' : '7.0'} * crownSurface;
	// South-facing open land dries out (warm, paler grass).
	float south = ${
    gp
      ? 'smoothstep( 0.02, 0.46, -normalize( vFinishNormal ).z )'
      : '( 1.0 - smoothstep( -900.0, 0.0, vFinishWorld.z ) )'
  } * far * ( 1.0 - forest );
  ${gp ? 'diffuseColor.rgb *= mix( vec3(1.0), gpMeadowTint, far * (1.0 - forest) * 0.82 );' : ''}
	diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.18, 1.06, 0.74 ), south * 0.7 );
	diffuseColor.rgb = mix( diffuseColor.rgb, canopy, forest );
	// Exposed strata on steep faces.
	float rock = smoothstep( ${f(FAR.rockSlope - 0.05)}, ${f(FAR.rockSlope + 0.08)}, slope );
	rock=max(rock,altitude*smoothstep(.061,.206,slope+landTone*.087));
	float strataPhase = vFinishWorld.y * 1.7 + finishFilteredNoise( drainage * 0.05 ) * 6.0;
  float strata = 0.82 + 0.18 * sin( strataPhase ) * (1.0 - smoothstep(0.9, 3.1, fwidth(strataPhase)));
	diffuseColor.rgb = mix( diffuseColor.rgb, ${gp ? 'gpRockColour' : v3(FAR.rock)} * strata * ( 0.85 + 0.3 * crownB ), rock );
  // Weathered ribs cross the contours. Warm exposed faces sit above
  // darker green gullies, even where the underlying mesh spans 17 metres.
  float fissure=smoothstep(.12,.55,abs(ravine-.5)*2.);
  vec3 mineral=mix(vec3(.745,.762,.79),vec3(1.106,1.071,.982),grove);
  // Broad seams of exposed stone remain readable once fine striation
  // has fallen under one pixel. Bend each shelf around the local gully.
  float bed=vFinishWorld.y*.433+grove*5.17+ravine*2.23;
  float ledge=(1.-smoothstep(.06,.37,abs(sin(bed))))*(1.-smoothstep(.57,1.62,fwidth(bed)));
  float relief=clamp(.87+.23*landTone+.157*fissure-.24*ledge*rock,.53,1.23);
  diffuseColor.rgb*=mix(vec3(1.),mineral*relief,far*max(altitude,.81*crag));
  // Building plots interrupt cultivated land. The same yaw and anchor
  // used by the village geometry place darker courtyard earth beneath
  // its roofs, without an overlapping ground plane on the slope.
  vec2 yard=mat2(hillSettlement.z,hillSettlement.w,-hillSettlement.w,hillSettlement.z)
    *(vFinishWorld.xz-hillSettlement.xy);
  float inside=1.-smoothstep(.73,1.14,length(yard/vec2(183.,59.))+.165*(ravine-.5));
  inside*=step(.5,dot(hillSettlement.zw,hillSettlement.zw));
  vec3 soil=mix(vec3(.08,.069,.048),vec3(.192,.163,.111),grove);
  diffuseColor.rgb=mix(diffuseColor.rgb,soil*(.83+.27*crownB),inside*.89);
  apexCanopy*=1.-inside;
}`;

export const TERRAIN_FINISH_HOOK = 'terrain-finish-v1';
/** Chain the far-landscape finish onto the terrain material (`gp`: the
 * motorcycle-GP venues' nearer, denser canopy, GP_FAR). */
export function installTerrainFinish(material: T.Material, gp = false, style?: VenueThemeStyle, settlement?: T.Object3D|null) {
  const FINISH = gp
    ? finishGlsl(GP_FAR.forestFrom, GP_FAR.forestFull, GP_FAR.glade, true)
    : finishGlsl(FAR.forestFrom, FAR.forestFull, [0.28, 0.42]);
  const colours = gp ? gpLandColours(style) : null;
  return chainShaderHook(material, gp ? 'terrain-finish-gp-v1' : TERRAIN_FINISH_HOOK, (shader) => {
    shader.uniforms.hillSettlement={value:settlement
      ?new T.Vector4(settlement.position.x,settlement.position.z,Math.cos(settlement.rotation.y),Math.sin(settlement.rotation.y))
      :new T.Vector4(0,0,0,0)};
    if (colours) {
      Object.assign(shader.uniforms, colours);
      injectDeclarations(
        shader,
        'common',
        `
uniform vec3 gpCanopyLow, gpCanopyHigh, gpMeadowTint, gpRockColour;
uniform vec2 gpGlade, gpFieldBearing;
uniform vec4 gpParcel;
uniform vec3 gpFieldSoil, gpFieldCrop;
uniform float gpCrownHeight;`,
        'fragment',
      );
    }
    injectDeclarations(
      shader,
      'common',
      'attribute float trackDistance;\nvarying float vTrackDistance;',
      'vertex',
    );
    injectAfter(shader, 'begin_vertex', 'vTrackDistance = trackDistance;', 'vertex');
    injectDeclarations(
      shader,
      'common',
      `uniform vec4 hillSettlement;\nvarying float vTrackDistance;\nfloat apexCanopy = 0.0;\nvec3 apexCanopyHeight = vec3(0.);\nvec2 apexLandGrad = vec2( 0.0 );
float apexLandHash( vec2 p ) {
	vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
	p3 += dot( p3, p3.yzx + 33.33 );
	return fract( ( p3.x + p3.y ) * p3.z );
}
// Value noise and its gradient (x: value, yz: d/dp).
vec3 apexLandNoised( vec2 p ) {
	vec2 i = floor( p ), q = fract( p );
	vec2 u = q * q * ( 3.0 - 2.0 * q ), du = 6.0 * q * ( 1.0 - q );
	float a = apexLandHash( i ), b = apexLandHash( i + vec2( 1.0, 0.0 ) );
	float c = apexLandHash( i + vec2( 0.0, 1.0 ) ), d = apexLandHash( i + vec2( 1.0, 1.0 ) );
	float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
	return vec3( a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2( k1 + k4 * u.y, k2 + k4 * u.x ) );
}
vec3 apexCrown(vec2 world,float cell,vec2 axis,float metres) {
  mat2 spin=mat2(axis.x,axis.y,-axis.y,axis.x);
  float w=1.-smoothstep(.19,.69,metres/cell);
  vec3 field=apexLandNoised(spin*world/cell);
  return vec3(mix(.5,field.x,w),transpose(spin)*field.yz*(w/cell));
}
vec3 apexTerrainRelief( vec3 n, vec3 h ) {
  vec3 gradient=mat3(viewMatrix)*vec3(h.y,0.,h.z);
  vec3 tangent=gradient-n*dot(n,gradient);
  return normalize(n-tangent);
}`,
      'fragment',
    );
    // After the circuit's terrain finish (which follows map_fragment).
    injectAfter(shader, 'color_fragment', FINISH, 'fragment');
    injectAfter(
      shader,
      'normal_fragment_maps',
      `vec3 plainNormal=normal;
normal = apexTerrainRelief( normal, apexCanopyHeight );
normal = normalize(mix(plainNormal,normal,.62*apexCanopy));
// Landform relief: tilt by the world-space height gradient (analytic, stable).
normal = normalize( normal - mat3( viewMatrix ) * vec3( apexLandGrad.x, 0.0, apexLandGrad.y ) );`,
      'fragment',
    );
  });
}
