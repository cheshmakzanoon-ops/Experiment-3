/** Tailoring in the same seated frame as the portrait and cloth textures.
 * Per-kit fit and construction stay fixed over every gesture and LOD. */
const style = /* glsl */ `
float fanStyle(float phase) { return fract(phase*5.27); }
float fanSleeve(float phase) {
  float kit=fanStyle(phase);
  return kit<.22 ? 0. : kit<.53 ? 1. : step(fract(phase*2.19),.69);
}
`;

export const SPECTATOR_APPAREL_VERTEX =
  style +
  /* glsl */ `
vec3 fanTailor(vec3 p, vec3 n, float phase, float shell, float armT) {
  float kit=fanStyle(phase);
  float fit=fract(phase*4.93);
  vec3 d=vec3(0.);
  if(shell<.5) {
    float hem=smoothstep(.171,.228,p.y);
    float neck=1.-smoothstep(.507,.561,p.y);
    float jacket=1.-step(.22,kit);
    float seam=sin(p.y*94.+p.z*24.+phase);
    float fold=sin(p.y*53.-p.z*15.+phase*.7);
    d=n*hem*neck*(.004*fit+.009*jacket+.00176*seam+.0024*fold);
    float shoulder=smoothstep(.409,.505,p.y)*(1.-smoothstep(.513,.544,p.y))
      *smoothstep(.078,.143,abs(p.z));
    d+=shoulder*vec3(n.x*.005,.001+.004*n.y,.007*sign(p.z));
    // Gather the back of the hood above the shoulder blades. The front
    // edges fall away on both sides of the neck, clear of the jaw.
    float hood=jacket*smoothstep(.09,.171,p.x)*smoothstep(.401,.516,p.y);
    hood*=1.-smoothstep(.53,.556,p.y);
    d+=hood*vec3(.032,.037,.21*p.z);
    // Wool and heavy cotton bunch gently just above the trouser line.
    d+=n*(.012+.008*jacket)*smoothstep(.144,.181,p.y)
      *(1.-smoothstep(.183,.224,p.y))*smoothstep(-.084,.01,p.x);
  } else if(shell<1.5) {
    // Lower, curved peaks and high flat peaks share the continuous hat.
    float peak=smoothstep(.083,.171,.06-p.x);
    float crown=1.-peak;
    d=(p-vec3(.06,.665,0.))*vec3(.061,.026,.061);
    d.y+=.002+.005*fit+crown*.006*smoothstep(.73,.789,p.y);
    d.y+=peak*((.018*fit-.008)-.025*abs(p.z)/.08*(1.-fit));
    d.x+=peak*(.018*fit-.012);
  } else if(shell>2.5 && shell<4.5) {
    float sleeve=mix(.862,.296,fanSleeve(phase));
    float fabric=1.-smoothstep(sleeve-.022,sleeve+.005,armT);
    float seam=1.-smoothstep(.0,.043,abs(armT-sleeve+.029));
    d=n*fabric*(.0029+.005*fit+.002*seam);
    float joint=(1.-smoothstep(.02,.166,armT))*smoothstep(.096,.138,abs(p.z));
    d-=joint*vec3(0.,.004,.010*sign(p.z));
  }
  return d;
}
`;

/** The narrowest garment marks (button holes, zipper teeth and ticket
 * perforations) fade into the surrounding dye before becoming sub-pixel.
 * No lettering, billboard, or opaque overlay is attached to a moving body. */
export const SPECTATOR_APPAREL_FRAGMENT =
  style +
  /* glsl */ `
float fanRect(vec2 p,vec2 extent,float px) {
  vec2 d=abs(p)-extent;
  return 1.-smoothstep(-px,px,max(d.x,d.y));
}
// Original racing pennant stamped on jerseys, headwear and venue passes.
// The paired slashes and counter-coloured chevron read down to a few pixels.
float fanCrest(vec2 p,float px) {
  float body=fanRect(vec2(p.x-p.y*.38,p.y),vec2(.91,.62),px);
  float field=fanLine(abs(p.x-.38*p.y)-.43,.159,px);
  float arrow=fanLine(p.y-.66*abs(p.x+.198)+.36,.153,px);
  return body*max(field,arrow);
}
void fanJersey(vec3 p, float phase, vec3 dye, float aa,
               inout vec3 c, inout float rough, inout float bump) {
  float kit=fanStyle(phase);
  float resolved=1.-smoothstep(.003,.011,aa);
  float fine=1.-smoothstep(.0007,.0023,aa);
  float luma=dot(dye,vec3(.213,.715,.072));
  vec3 ink=luma>.27?vec3(.014,.019,.027):vec3(.73,.715,.663);
  vec3 contrast=dye*.38+vec3(.007,.009,.014);
  vec3 edge=mix(dye,ink,.47);
  float front=1.-smoothstep(.0,.069,p.x);
  float hem=fanLine(p.y-.184,.0038,aa);
  float lateral=abs(p.z);
  float shoulder=lateral-(.064+(.527-p.y)*.59);
  float yoke=smoothstep(-aa,aa,shoulder);
  float seam=fanLine(shoulder,.002,aa);
  float waist=smoothstep(.183,.251,p.y);
  float mark=0.;
  c*=1.-.11*hem;
  if(kit<.22) {
    // Track jacket, welt pockets, central zipper and webbing pull tab.
    float pocket=fanLine(lateral-.073-.27*(p.y-.271),.0048,aa)
      *fanLine(p.y-.267,.048,aa);
    float zip=fanLine(p.z,.0055,aa);
    float teeth=fanLine(p.z,.00186,aa)*(.68+.32*sin(p.y*1560.)*fine);
    float pull=fanRect(vec2(p.z-.003,p.y-.459),vec2(.0034,.012),aa);
    c=mix(c,contrast,max(.72*yoke,max(zip,pocket)*front));
    c=mix(c,edge,max(teeth,seam));
    c=mix(c,vec3(.53,.5,.413),pull*front);
    float line=fanLine(p.y-.433+.212*lateral,.009,aa);
    mark=max(line,fanLine(p.y-.408+.212*lateral,.0024,aa))*(1.-zip);
    bump+=resolved*(.00068*seam+.00089*zip+.00054*pocket+.00053*pull);
  } else if(kit<.53) {
    // Flat-knit polo collar and placket, three separate shell buttons.
    float fold=fanLine(p.y-.488-.88*lateral,.023,aa)*fanLine(lateral-.039,.026,aa);
    float strip=fanRect(vec2(p.z,p.y-.476),vec2(.013,.049),aa);
    float button=length(vec2(p.z,mod(p.y-.401,.025)-.0125));
    float pearl=strip*(1.-smoothstep(.0028-aa,.0038+aa,button));
    float token=fanCrest((p.zy-vec2(-.061,.409))/.021,aa/.021);
    c=mix(c,contrast,max(.54*yoke,max(strip*.42,fold)*front));
    c=mix(c,ink,pearl*front*resolved);
    mark=max(token*front,seam*.5);
    bump+=resolved*(.00078*strip+.00155*fold+.00071*pearl);
  } else if(kit<.82) {
    // Printed supporter top with a cut-and-sew yoke and two diagonal
    // side inserts, an asymmetric chest badge and paired racing stripes.
    float inset=smoothstep(-aa,aa,lateral-.085-.25*(p.y-.27))*waist;
    c=mix(c,contrast,max(yoke,inset));
    float stripe=p.y-.383-.24*p.z;
    float stripeA=fanLine(stripe,.032,aa);
    float stripeB=fanLine(stripe+.052,.0065,aa);
    c=mix(c,edge,stripeA*.71);
    mark=max(stripeB,fanCrest((p.zy-vec2(-.016,.38))/.071,aa/.071)*front);
    bump+=resolved*.0005*seam;
  } else if(fract(phase*2.56)>.31 && front>.01) {
    // A ribbon and a laminated paddock pass with photo, foil strip and
    // perforated tear-off stub. The card is printed in the chest frame.
    vec2 local=vec2(p.z+.014*sin(phase*3.)*(.53-p.y)/.16,p.y-.328);
    float strap=fanLine(abs(local.x)-.361*(p.y-.365),.0069,aa)*front;
    float card=fanRect(local,vec2(.029,.043),aa)*front;
    float top=fanLine(local.y-.03,.011,aa);
    float photo=fanRect(local-vec2(-.012,.001),vec2(.009,.012),aa);
    float serial=fanRect(local-vec2(.012,.002),vec2(.008,.009),aa);
    float perforation=fanLine(local.y+.023,.0016,aa);
    vec3 vinyl=mix(vec3(.74,.71,.635),vec3(.025,.057,.106),max(top,photo));
    vinyl*=1.-resolved*(.49*serial+.55*perforation);
    c=mix(c,vec3(.015,.024,.046),strap);
    c=mix(c,vinyl,card);
    rough=mix(rough,.38,card);
    bump+=resolved*(.00048*strap+.00064*card);
  }
  c=mix(c,ink,mark);
  rough=mix(rough,.57,mark);
}
void fanCap(vec3 p, float phase, vec3 dye, float aa,
            inout vec3 c, inout float rough, inout float bump) {
  float angle=atan(p.z,.06-p.x);
  float panel=abs(sin(angle*3.));
  float resolved=1.-smoothstep(.0012,.006,aa);
  float edge=fanLine(panel,.077,aa*25.);
  float peak=smoothstep(.086,.119,.06-p.x);
  float peakRadius=length(vec2(p.z,.933*(-p.x-.043)));
  float low=fanLine(p.y-.697,.003,aa);
  float piping=fanLine(peakRadius-.065,.0017,aa)*peak;
  float front=smoothstep(.026,.067,.06-p.x)*(1.-peak);
  float bill=step(.53,fract(phase*2.61));
  vec3 shade=vec3(.016,.023,.036);
  vec3 crown=fract(phase*1.83)>.68?shade:dye*.72;
  c=mix(crown,shade,peak*bill);
  vec3 ink=dot(crown,vec3(.3,.59,.11))>.24?shade:vec3(.74,.735,.679);
  float crest=fanCrest((p.zy-vec2(0.,.723))/.026,aa/.026)*front;
  c*=1.-.17*edge*(1.-peak)-.15*low;
  c=mix(c,ink,max(crest,piping*resolved));
  rough=.81-.17*crest;
  bump=resolved*(-.00037*edge-.00029*low+.00048*crest-.00028*piping);
}
`;
