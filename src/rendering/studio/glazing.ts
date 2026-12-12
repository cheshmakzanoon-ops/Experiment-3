import * as T from 'three';
import { chainShaderHook, injectAfter, injectDeclarations } from './shader-hooks.ts';

/** Opaque architectural glass. The physical material supplies reflections
 * and Fresnel, with one analytic ray into a room behind the pane. */
export const GLAZING = Object.freeze({
  color: 0x0f1a1f,
  roughness: 0.04,
  metalness: 0,
  envMapIntensity: 1.4,
  /** Gallery width, height and depth, in metres. */
  room: Object.freeze([4.0, 3.5, 5.0] as const),
});

const f = (v: number) => v.toFixed(3);
const INTERIOR = /* glsl */ `{
  // D26 parallax interior. Use the facade's own horizontal axis: the depth
  // to the rear wall must not change when a building rotates or is batched.
  vec3 viewDir = normalize(vGlassWorld - cameraPosition);
  vec3 n = normalize(vGlassNormal);
  vec3 tangent = vec3(n.z, 0., -n.x);
  tangent *= inversesqrt(max(dot(tangent,tangent), .00001));
  float facing = max(-dot(viewDir,n), 0.);
  float wall = 1. - smoothstep(.38,.78,abs(n.y));
  vec3 size = vec3(${GLAZING.room.map(f).join(', ')});
  float along = dot(vGlassWorld, tangent);
  // Measure metres per V on this pane. Assign the entire pane to its
  // centre floor even on inclined or tall windows and on banked buildings.
  vec2 footprint = max(fwidth(vec2(along/size.x,vGlassPane.x)),vec2(.0001));
  float metresPerV = min(24., fwidth(vGlassWorld.y)/footprint.y);
  float row = floor((vGlassWorld.y - (vGlassPane.x-.5)*metresPerV) / size.y);
  vec2 cell = vec2(floor(along/size.x),row);
  float roomHash = fract(sin(dot(cell,vec2(17.57,91.31)))*15341.26);
  vec3 ray = vec3(dot(viewDir,tangent), viewDir.y, facing) / size;
  vec3 entry = vec3(fract(along/size.x),clamp(vGlassPane.x,.03,.97),0.);
  vec3 wallT = mix(entry,1.-entry,step(vec3(0.),ray)) / max(abs(ray),vec3(.00001));
  float t = min(wallT.z,min(wallT.x,wallT.y));
  vec3 hit = entry + t*ray;
  float horizontal = step(wallT.y,min(wallT.x,wallT.z));
  float ceiling = horizontal*step(0.,ray.y);
  float floorHit = horizontal-ceiling;
  // Rows of recessed lights high overhead, and a darker service band at
  // desk height. Filter at the projected footprint before room boundaries.
  float aa = max(footprint.x,footprint.y);
  float resolved = 1.-smoothstep(.06,.33,aa);
  float lightRow = abs(fract(2.*hit.z) - .5);
  float strip = clamp((.072-lightRow)/max(.012,aa*3.)+.5,0.,1.);
  strip *= smoothstep(.0,.12,min(hit.x,1.-hit.x));
  float lit = smoothstep(.28,.42,roomHash);
  vec3 light = mix(vec3(.86,.92,1.),vec3(1.,.82,.61),fract(roomHash*7.));
  vec3 wallLight = mix(vec3(.019,.023,.025),light*.105,lit);
  float desk = 1.-smoothstep(.22-aa,.32+aa,hit.y);
  vec3 interior = wallLight*(1.-.68*desk);
  interior = mix(interior,vec3(.012,.015,.016),floorHit);
  interior = mix(interior,wallLight*.72+light*lit*strip*1.36,ceiling);
  interior *= .53+.47*smoothstep(0.,.9,t);
  // Fixed drops of a roller blind just behind selected windows.
  float blind = smoothstep(.73,.84,roomHash) *
    smoothstep(.5-aa,.5+aa,vGlassPane.x-.23*fract(roomHash*13.19));
  interior = mix(interior,vec3(.085,.09,.084),blind);
  float aperture = wall*vGlassPane.y;
  glassInterior = mix(vec3(.052,.053,.052),interior,resolved) * aperture * facing * facing;
  // Silicone joints and slight tempering bow. Shift the reflection, not
  // the room. These are metre-space effects on the pane, stable at speed.
  float panel = along/(size.x*.5);
  float edge = abs(fract(panel+.5)-.5);
  float joint = clamp((.006-edge)/max(.0001,2.*footprint.x)+.5,0.,1.)*resolved*wall;
  vec2 bow = vec2(sin(panel*6.2831853),sin(vGlassPane.x*6.2831853));
  glassTilt = (mat3(viewMatrix)*(tangent*bow.x + vec3(0.,bow.y,0.))) * (.008*resolved*wall);
  glassSeal = joint;
  glassInterior *= 1.-joint;
  diffuseColor.rgb *= mix(1.,.38,joint);
}`;

export const GLAZING_HOOK = 'venue-glazing-v2';
export function installGlazing(material: T.MeshStandardMaterial, gallery = false) {
  material.color.setHex(GLAZING.color);
  material.roughness = GLAZING.roughness;
  material.metalness = GLAZING.metalness;
  material.envMapIntensity = GLAZING.envMapIntensity;
  if (material instanceof T.MeshPhysicalMaterial) {
    material.clearcoat = 0;
    material.ior = 1.5;
  }
  // The imported gallery has metre UVs on an atlas. Its raised gallery
  // starts at y=7.72 m in each chunk, the separate balustrade at x=-7.865.
  // Procedural panes use their authored vertical UV; negative V tags rails.
  const pane = gallery
    ? 'vec2(mix(.5,(position.y-7.72)/2.85,step(7.72,position.y)),step(-7.,position.x))'
    : 'vec2(.15+.7*uv.y, step(-.5,uv.y))';
  const declarations =
    'varying vec3 vGlassWorld; varying vec3 vGlassNormal; varying vec2 vGlassPane;';
  return chainShaderHook(material, gallery ? 'gallery-glazing-v2' : GLAZING_HOOK, (shader) => {
    injectDeclarations(shader, 'common', declarations, 'vertex');
    injectAfter(
      shader,
      'project_vertex',
      `{
  vec4 glassWorld = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
  glassWorld = instanceMatrix * glassWorld;
  #endif
  vGlassWorld = ( modelMatrix * glassWorld ).xyz;
  vGlassNormal = inverseTransformDirection(transformedNormal,viewMatrix);
  vGlassPane = ${pane};
}`,
      'vertex',
    );
    injectDeclarations(
      shader,
      'common',
      declarations + '\nvec3 glassInterior = vec3(0.), glassTilt = vec3(0.); float glassSeal = 0.;',
      'fragment',
    );
    injectAfter(shader, 'color_fragment', INTERIOR, 'fragment');
    injectAfter(
      shader,
      'normal_fragment_maps',
      'normal = normalize(normal + glassTilt);',
      'fragment',
    );
    injectAfter(
      shader,
      'roughnessmap_fragment',
      'roughnessFactor = mix(roughnessFactor,.77,glassSeal);',
      'fragment',
    );
    injectAfter(
      shader,
      'emissivemap_fragment',
      'totalEmissiveRadiance += glassInterior;',
      'fragment',
    );
  });
}
