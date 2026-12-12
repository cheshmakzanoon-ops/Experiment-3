/** Pressed carrier, perimeter gasket, button-head fixings and reflected
 * creases shared by the printed walls. p is intrinsic panel distance in
 * metres. Compute derivatives from the unwrapped coordinate, so a 4.6 m
 * UV reset never turns a mounting joint into a broad discoloured stripe.
 *
 * The fasteners contribute to roughness and normal as well as albedo.
 * Both the washers and submillimetre vinyl wrinkles disappear gradually
 * under minification, leaving a legible high-speed silhouette. */
export const PANEL_PRINT_GLSL = /* glsl */ `
float panelHeight=0.;
float panelGloss=0.;
float panelFrame=0.;
float panelLine(float d,float width,float pixel) {
  return 1.-smoothstep(width-pixel,width+pixel,abs(d));
}
void apexPanelPrint(vec2 metres, vec2 size, float clean, inout vec3 colour) {
  vec2 pixel=max(fwidth(metres),vec2(.0001));
  float footprint=max(pixel.x,pixel.y);
  float narrow=1.-smoothstep(.003,.014,footprint);
  float seam=1.-smoothstep(.011,.067,footprint);
  float along=fract(metres.x/size.x)*size.x;
  float height=clamp(metres.y,0.,size.y);
  vec2 edge=min(vec2(along,height),size-vec2(along,height));
  float leading=panelLine(edge.x,.008,pixel.x)*seam;
  float lip=panelLine(edge.y,.018,pixel.y)*(1.-smoothstep(.022,.088,pixel.y));
  float groove=panelLine(edge.y-.021,.004,pixel.y)*seam;
  float press=max(leading,lip);
  float panel=floor(metres.x/size.x);
  float dye=fract(sin(dot(vec2(panel,2.),vec2(17.71,31.11)))*991.773);
  float weather=clean*(1.-smoothstep(.005,.153,height));
  colour*=1.+clean*.048*(dye-.5)-.30*weather;
  // A narrow turned edge and a shadow just under the top return.
  float top=smoothstep(.45,.79,height/size.y);
  vec3 edgeColour=mix(vec3(.038,.041,.045),vec3(.223,.217,.192),top);
  colour=mix(colour,edgeColour,.78*press);
  colour*=1.-.48*groove-.38*leading;
  // Recessed head and dark contact ring. A small pair of fasteners
  // either side of the panel joint secures each end of the carrier.
  vec2 bolt=vec2(edge.x-.059,edge.y-.063);
  float r=length(bolt);
  float washer=panelLine(r,.013,footprint)*seam;
  float head=panelLine(r,.0091,footprint)*seam;
  float slot=panelLine(bolt.x+.42*bolt.y,.0012,footprint)*head*narrow;
  vec3 steel=vec3(.31,.296,.271)*(.84+.15*clamp(bolt.y/.009,-1.,1.));
  colour=mix(colour,vec3(.021,.022,.025),washer*.93);
  colour=mix(colour,steel,head);
  colour*=1.-slot*.68;
  float ripple=sin(metres.x*7.63+height*8.04+1.2*sin(metres.x*3.47));
  float crimp=sin(metres.x*31.33-height*14.3+1.08*ripple);
  float tension=exp(-5.4*edge.x)+.38*exp(-12.*edge.y);
  float wrinkle=clean*(.31+tension)*(.63*ripple+.37*seam*crimp);
  panelHeight=clean*seam*(.0016*wrinkle+.0029*press-.0011*groove-.0018*washer+.0043*head);
  panelGloss=clean*(.047*wrinkle-.156*press-.189*head);
  panelFrame=clamp(press+washer,0.,1.);
}
vec3 apexPanelNormal(vec3 n,vec3 v,float h) {
  vec3 sx=dFdx(v),sy=dFdy(v);
  vec3 x=cross(sy,n),y=cross(n,sx);
  float det=dot(sx,x);
  vec3 gradient=sign(det)*(dFdx(h)*x+dFdy(h)*y);
  return normalize(max(abs(det),1e-9)*n-gradient);
}
`;
