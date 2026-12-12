import * as T from 'three';
import { catchFenceMaterial } from '../circuit-finish.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from './shader-hooks.ts';

/** Both fence builders sweep three profile points per post, in order from
 * sill to elbow to return. Keep physical wire length up the inclined return
 * and preserve panel spacing on shortened rows through a corner. */
export function registerWirePanels(geometry: T.BufferGeometry, span: number) {
  const position = geometry.getAttribute('position');
  const panels = position.count / 3 - 1;
  if (panels < 1 || !Number.isInteger(panels) || !(span > 0))
    throw Error('Invalid fence panel grid');
  const local = new T.BufferAttribute(new Float32Array(3 * position.count), 3);
  const elbow = new T.Vector3(),
    point = new T.Vector3();
  const pitch = span / panels;
  for (let i = 0; i <= panels; i++) {
    const row = i * 3;
    elbow.fromBufferAttribute(position, row + 1);
    const below = point.fromBufferAttribute(position, row).distanceTo(elbow);
    const above = point.fromBufferAttribute(position, row + 2).distanceTo(elbow);
    local.setXYZ(row, i, -below, pitch);
    local.setXYZ(row + 1, i, 0, pitch);
    local.setXYZ(row + 2, i, above, pitch);
  }
  geometry.setAttribute('fencePanel', local);
}

/** The existing analytic diamond coverage controls every distant pixel.
 * Near the rail, add slack that vanishes at the posts, interwoven strands
 * and short lacing bands at regular intervals along the stanchion. All
 * three use the same transparent draw as the original roll of mesh. */
export function wovenFence(tensionRopes = false) {
  const material = catchFenceMaterial(tensionRopes);
  chainShaderHook(material, 'wire-fabric-v1', (shader) => {
    const vary = 'varying vec3 vWirePanel;';
    injectDeclarations(shader, 'common', vary + ' attribute vec3 fencePanel;', 'vertex');
    injectDeclarations(shader, 'common', vary, 'fragment');
    injectAfter(shader, 'begin_vertex', 'vWirePanel=fencePanel;', 'vertex');
    const diamond =
      'vec2 diamond=vec2(vFenceMetres.x+vFenceMetres.y,vFenceMetres.x-vFenceMetres.y)/.09;';
    if (!shader.fragmentShader.includes(diamond)) throw Error('Fence coverage hook missing');
    shader.fragmentShader = shader.fragmentShader.replace(
      diamond,
      /* glsl */ `
      float bayFraction=fract(vWirePanel.x);
      float slack=4.*bayFraction*(1.-bayFraction);
      float weaveHeight=vWirePanel.y+.0095*slack*(1.-smoothstep(-.34,0.,vWirePanel.y));
      vec2 diamond=vec2(vFenceMetres.x+weaveHeight,vFenceMetres.x-weaveHeight)/.09;
    `,
    );
    injectAfter(
      shader,
      'color_fragment',
      /* glsl */ `
      vec2 across=vWirePanel.xy*vec2(vWirePanel.z,1.);
      vec2 wirePixel=max(fwidth(across),vec2(.0001));
      float atPost=min(bayFraction,1.-bayFraction)*vWirePanel.z;
      float atBind=abs(fract((vWirePanel.y+.041)/.428+.5)-.5)*.428;
      float diameter=1.-smoothstep(.011-wirePixel.y,.013+wirePixel.y,atBind);
      float lug=1.-smoothstep(.067-wirePixel.x,.071+wirePixel.x,atPost);
      float nearby=1.-smoothstep(15.,30.,length(vViewPosition));
      float tie=diameter*lug*(1.-smoothstep(.036,.128,max(wirePixel.x,wirePixel.y)));
      float shade=(1.-smoothstep(.024,.196,atPost))*nearby;
      // Wire nearer the base takes spray. Galvanised lacing and the
      // rolled edges are slightly brighter where the metal turns over.
      diffuseColor.rgb*=.79+.25*smoothstep(-2.76,-1.04,vWirePanel.y);
      diffuseColor.rgb*=1.-.24*shade+.41*tie;
      diffuseColor.a=mix(diffuseColor.a,min(.55,diffuseColor.a+tie*.51),nearby);
      vec2 yarnPhase=fract(diamond+.5)-.5;
      vec2 yarnFoot=max(fwidth(diamond),vec2(.001));
      vec2 yarnSides=clamp(yarnPhase/(.016+.5*yarnFoot),-1.,1.);
      vec2 yarnWeight=wire/max(.001,wire.x+wire.y);
      float curve=1.-smoothstep(.045,.24,max(yarnFoot.x,yarnFoot.y));
      vec2 gx=vec2(dFdx(diamond.x),dFdy(diamond.x));
      vec2 gy=vec2(dFdx(diamond.y),dFdy(diamond.y));
      vec2 acrossWire=yarnSides.x*yarnWeight.x*gx/max(.0001,length(gx))
                     +yarnSides.y*yarnWeight.y*gy/max(.0001,length(gy));
      float rolled=clamp(tie${tensionRopes ? '+cable' : ''},0.,1.);
    `,
      'fragment',
    );
    injectAfter(
      shader,
      'normal_fragment_maps',
      /* glsl */ `{
      // Near the camera the cylindrical wires present a different
      // highlight on each strand. Suppress the bend before subpixel size.
      vec3 barrel=normalize(vec3(acrossWire*.89,.66));
      float turn=mix(.94,.19,rolled)*curve;
      float oblique=1.-abs(dot(normal,normalize(vViewPosition)));
      diffuseColor.a=min(.55,diffuseColor.a*(1.+.62*nearby*oblique*oblique));
      normal=normalize(mix(normal,barrel,turn));
    }`,
      'fragment',
    );
  });
  return material;
}
