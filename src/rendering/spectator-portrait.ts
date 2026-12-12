import { HEAD_MIDFACE_LIFT, HUMAN_BUMP_GLSL, HUMAN_FACE_PARS_GLSL } from './human-kit.ts';

/** A signed height above the hairline in the neutral head frame. The same
 * contours govern both the vertex volume and the fine hair at the roots. */
const hairContour = /* glsl */ `
float fanHairHeight(vec3 p, float phase, float build) {
  float temple = smoothstep(.044,.071,abs(p.x));
  float part = fract(phase*9.3)-.5;
  float recession = smoothstep(.42,.93,fract(phase*7.41)) * (1.-build);
  float front = .057 + .009*part + .013*recession;
  front += (.006+.009*recession)*sin(abs(p.x)*45.) - .013*temple;
  front += .010*sin(p.x*49.+phase)*build;
  float side = mix(.024-.043*build, .065, smoothstep(.02,.063,p.z));
  float edge = mix(side,front,smoothstep(.033,.061,p.z));
  // Taper around the ear, then dip at the nape. The second cut gathers
  // into the longer hair mass and the tie behind the head.
  edge = mix(-.047-.056*build,edge,smoothstep(-.076,-.009,p.z));
  edge += (.024-.012*build)*temple*(1.-smoothstep(.011,.040,abs(p.z+.011)));
  edge -= .031*temple*(1.-smoothstep(.002,.014,abs(p.z-.021)));
  float h=p.y-edge;
  if(build>.5) h=max(h,min(-p.z-.086,.161+p.y));
  return h;
}
`;

/** Each eye leads the turn briefly. The two lids meet at a common margin.
 * Two or three blinks per wrapped clock are offset per spectator. The pose
 * is evaluated for the head only, once per vertex, in all three passes. */
export const SPECTATOR_EXPRESSION_GLSL =
  hairContour +
  /* glsl */ `
vec4 fanExpression(float phase, vec2 clock, float attention, vec2 response) {
  float cycle = fract(clock.x * .15915494 * (2.+step(.51,fract(phase*3.))) + phase*1.537);
  float blink = smoothstep(.0,.016,cycle) * (1.-smoothstep(.023,.064,cycle));
  float interest = smoothstep(.05,.58,fract(phase*2.17));
  float excitement = interest * response.x;
  float gaze = attention*.22 + .047*sin(clock.y*5.+phase*6.);
  float surprise = clamp(response.y,0.,1.);
  float smile = (.08+.28*fract(phase*5.6)+excitement*(.48+.21*sin(clock.x*7.+phase)));
  return vec4(gaze, surprise, blink, clamp(smile*(1.-surprise),0.,1.));
}
vec3 fanPortraitOffset(vec3 hp, float phase, float build, float cap, vec4 emotion) {
  float h=fanHairHeight(hp,phase,build);
  float hair=smoothstep(.0,.027,h)*(1.-cap);
  float shape=fract(phase*4.731);
  float lift=.001+.029*shape;
  float lengthVariation=fract(phase*7.581)-.5;
  float wave=.74+.16*sin(hp.x*190.+hp.z*45.+phase)+.1*sin(hp.y*170.+hp.x*124.);
  vec3 contour = vec3(hp.x*.76,max(0.,hp.y)*1.21,hp.z*.65);
  vec3 offset = hair * lift * wave * (contour / max(.114,length(contour)));
  offset.x += hair*lift*(fract(phase*9.3)-.5)*smoothstep(.04,.099,hp.y);
  // Short crops, side parts and tied-back hair. Keep the temples under
  // the peak of a cap while allowing some length behind its rear strap.
  float back=(1.-smoothstep(-.092,-.045,hp.z))*build;
  offset.y-=back*smoothstep(.023,.092,-hp.y)*(.035+.13*shape);
  offset.z-=back*smoothstep(.045,.128,-hp.y)*(.028+.05*shape);
  float jaw=(1.-smoothstep(-.078,-.025,hp.y))*smoothstep(.002,.048,hp.z);
  float cheekWidth=(1.-smoothstep(.023,.081,abs(hp.y+.016)))*smoothstep(-.02,.03,hp.z);
  offset.x+=hp.x*((-.14+.205*(fract(phase*6.57)-.5))*jaw + .124*lengthVariation*cheekWidth);
  offset.y+=jaw*(.0077+.010*lengthVariation+.006*smoothstep(.014,.049,abs(hp.x)));
  offset.z+=jaw*(.004*(fract(phase*1.63)-.5));
  // Brow and cheek movement follow the expression, separate from the
  // angular neck pose. Draw the jaw down when calling out to the track.
  float front = smoothstep(.016,.068,hp.z);
  float brow = 1.-smoothstep(.002,.023,abs(hp.y-.029));
  float cheek = 1.-smoothstep(.0,.037,abs(hp.y+.03));
  offset.y += front * (.004*brow*emotion.y+.003*cheek*emotion.w);
  offset.y -= front * (.009*smoothstep(.43,.98,emotion.w)+.004*emotion.y)
    * (1.-smoothstep(-.075,-.04,hp.y));
  return offset;
}
`;

/** Face landmarks in metres on the sculpt, painted on the continuous
 * envelope rather than clipped against a perfect eyeball or separate lip
 * surfaces. Distances remain valid on decimated faces. All masks are
 * filtered by a projected footprint from the same undeformed coordinates. */
export const SPECTATOR_PORTRAIT_GLSL =
  HUMAN_FACE_PARS_GLSL +
  HUMAN_BUMP_GLSL +
  hairContour +
  /* glsl */ `
float fanLine(float d,float halfWidth,float aa) {
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));
}
float fanSoftSpot(vec2 p, vec2 center, vec2 axes){
  vec2 v=(p-center)/axes;
  return 1.-smoothstep(.0,1.,dot(v,v));
}
HumanFace humanFace(vec3 hp, vec3 skin, vec3 hair, float phase, float fem, float px,
                    vec4 mood, float capped) {
  HumanFace f;
  hp.y -= ${HEAD_MIDFACE_LIFT} * (1. - smoothstep(-.03, .012, hp.y)) * smoothstep(-.16, -.12, hp.y);
  vec3 q=vec3(abs(hp.x),hp.yz);
  vec2 p=q.xy;
  float aa = clamp(.61*px,.00031,.0054);
  float resolved = 1.-smoothstep(.0025,.009,px);
  float fine = 1.-smoothstep(.0005,.0024,px);
  float frontal = smoothstep(.042,.072,q.z);
  float age = fract(phase*6.127);
  float shade = capped*smoothstep(-.012,.047,q.y)*frontal;
  vec3 colour=skin;
  float relief=0.;
  float shine=0.;
  float roughness=.62;
  // Variation in blood flow and the soft shadows around the orbits,
  // cheeks, nose and lips survive at portrait distances.
  float cheek=fanSoftSpot(p,vec2(.044,-.026),vec2(.030,.023));
  float socket=fanSoftSpot(p,vec2(.032,.012),vec2(.028,.022));
  float eyeBag=fanSoftSpot(p,vec2(.033,-.001),vec2(.021,.008));
  float nose=fanSoftSpot(p,vec2(.003,-.026),vec2(.022,.018));
  float ear=smoothstep(.066,.077,q.x)*fanSoftSpot(q.yz,vec2(-.003,-.009),vec2(.032,.018));
  colour*=1.+vec3(.076,-.065,-.044)*((cheek+nose)*frontal+ear);
  colour*=1.-vec3(.13,.20,.19)*(socket+.39*eyeBag)*frontal;
  colour*=1.-.27*ear*fanSoftSpot(q.yz,vec2(.002,-.006),vec2(.017,.010));
  colour*=1.-.31*shade;
  roughness-=.10*frontal*max(nose,fanSoftSpot(p,vec2(.002,.047),vec2(.052,.026)));

  float hairHeight=fanHairHeight(hp,phase,fem);
  float breakup=humanNoise(hp*vec3(179.,142.,93.)+phase)-.5;
  hairHeight += breakup*.009*resolved;
  float hairMask=smoothstep(-.002-aa,.004+aa,hairHeight);
  float stubbleArea=0.;
  float eyeMask=0.;
  if (q.z>-.012 && q.y<.068 && q.y>-.136) {
    // Socket and brow. The inner brow is thicker and the outer brow
    // tapers into a shallow arch. Do not key it to an exact mesh depth.
    float archU=clamp((q.x-.012)/.044,0.,1.);
    float browY=.025+.0044*sin(archU*3.31)+.002*fract(phase*6.247)+.00156*breakup;
    float archEnds=smoothstep(.009-aa,.015+aa,q.x)*(1.-smoothstep(.049-aa,.056+aa,q.x));
    float browBase=fanLine(q.y-browY,.0037-.0011*archU-.0007*fem,aa+.0006)*archEnds*frontal;
    vec3 brow=mix(hair*.46,vec3(.025,.015,.009),.32);
    float browHair=humanNoise(hp*vec3(1960.,637.,741.)+phase)-.5;
    float browStroke=.84+.42*browHair*fine+.29*breakup;
    browStroke*=1.-.38*smoothstep(.55,1.,archU);
    colour=mix(colour,brow,browBase*browStroke);
    relief+=.00036*browBase;
    // Upper and lower eyelids share both canthi and one moving shut line.
    float eyeU=(q.x-.031)/.0151;
    float arc=max(0.,1.-eyeU*eyeU);
    float corner=.0099+.00104*eyeU;
    float squint=clamp(1.-mood.w*.22+mood.y*.17,.74,1.18);
    float openLid=(1.-mood.z)*squint;
    float upper=corner+mix(-.0014,.0046,openLid)*arc;
    float lower=corner+mix(-.0014,-.0031,openLid)*arc;
    float visible=frontal*(1.-smoothstep(.93,1.04+aa*32.,abs(eyeU)));
    float nearEye=visible*(1.-smoothstep(.005,.014,px));
    eyeMask=nearEye*smoothstep(0.,.2,openLid)*smoothstep(lower-aa,lower+aa,q.y)*
      (1.-smoothstep(upper-aa,upper+aa,q.y));
    // Shaded sclera with a warm medial corner. Iris includes a soft limbal
    // ring, dark pupil and one small catchlight that fades before subpixel.
    vec2 eye=vec2((q.x-.031)*sign(hp.x)-.012*mood.x,q.y-.0105+.00032);
    float r=length(eye);
    float iris=1.-smoothstep(.0058-aa,.0058+aa,r);
    float pupil=1.-smoothstep(.00255-aa,.00255+aa,r);
    vec3 irisColour=mix(vec3(.105,.052,.018), vec3(.072,.139,.143),step(.68,fract(phase*3.57)));
    irisColour*=1.-.66*smoothstep(.0036,.0056,r);
    vec3 white=mix(skin*vec3(1.,.56,.55),vec3(.422,.395,.379),smoothstep(.014,.023,q.x));
    vec3 globe=mix(mix(white,irisColour,iris),vec3(.005,.004,.003),pupil);
    globe*=.5+.5*smoothstep(.0,.0049,upper-q.y);
    colour=mix(colour,globe,eyeMask);
    shine=fanLine(length(eye-vec2(-.00164,.00174)),.00072,aa)*eyeMask*fine;
    roughness=mix(roughness,.18,eyeMask);
    // Upper lashes, palpebral fold and lower margin.
    float lash=fanLine(q.y-upper-.00055,.00073+.00019*fem,aa)*nearEye;
    float crease=fanLine(q.y-upper-.0041*arc,.00054,.001+aa)*visible*arc;
    float rim=fanLine(q.y-lower+.0006,.00056,aa)*nearEye;
    colour=mix(colour,brow*.48,min(.94,lash*.82));
    float ageLine=fanLine(q.y-lower+.004,.00048,aa)*nearEye*age*arc;
    float laugh=fanLine(q.x-.018+.47*(q.y+.034),.00079,aa+.0011)*frontal
      *fanSoftSpot(p,vec2(.024,-.044),vec2(.014,.026));
    colour*=1.-.24*crease-.15*rim-.12*ageLine-(.08+.12*age)*laugh;
    relief-=.00026*laugh+.00013*ageLine;
    relief+=.0002*rim-.00033*crease;
    // Alae, nostrils and philtrum cast short local shadows.
    float ala=fanSoftSpot(p,vec2(.012,-.032),vec2(.010,.007));
    float hole=fanSoftSpot(vec2(q.x,q.y-.21*(q.x-.009)),vec2(.009,-.033),vec2(.0054,.0028));
    float bridge=fanSoftSpot(p,vec2(.001,-.040),vec2(.004,.008));
    colour*=1.-frontal*(.16*ala+.66*hole+.12*bridge);
    relief-=.00056*hole+.00021*bridge;
    // Lip corners move with the cheek. The deformed jaw supplies volume,
    // the bind-space paint supplies the upper lip, teeth and lower lip.
    float lipU=q.x/(.024+.0043*mood.w);
    float lipArc=max(0.,1.-lipU*lipU);
    float cornerLift=(.001+.0064*mood.w)*lipU*lipU;
    float cupid=.0011*fanSoftSpot(vec2(q.x,0.),vec2(.006,0.),vec2(.005,.01));
    float seam=-.0558+cornerLift-.53*cupid+.0003*sin(hp.x*245.+phase);
    float voice=.0056*smoothstep(.41,.98,mood.w)+.002*mood.y;
    float aperture=(.00057+voice)*lipArc;
    float mouth=fanLine(q.y-seam,aperture,aa)*frontal;
    float width=(1.-smoothstep(.86,1.07,lipU))*frontal;
    float lipTop=seam+aperture+(.004+cupid+.001*fem)*lipArc;
    float lipBottom=seam-aperture-(.0053+.001*fem)*lipArc;
    float lips=smoothstep(lipBottom-aa,lipBottom+aa,q.y)*
      (1.-smoothstep(lipTop-aa,lipTop+aa,q.y))*width;
    vec3 lip=skin*mix(vec3(.77,.44,.42),vec3(.95,.56,.56),step(q.y,seam));
    lip*=mix(vec3(1.),vec3(.99,.76,.79),fem*fract(phase*2.85));
    colour=mix(colour,lip,lips);
    float teeth=smoothstep(.0026,.0047,aperture)*smoothstep(seam-aa,seam+aa,q.y);
    colour=mix(colour,mix(vec3(.026,.006,.005),vec3(.52,.464,.411),teeth),mouth*width);
    roughness=mix(roughness,.44,lips);
    relief+=.00024*lips-.00067*mouth*width;
    float beardHeight=-.061+.012*age+.019*smoothstep(.027,.057,q.x)+.009*breakup;
    float jaw=smoothstep(-.134,-.108,q.y)*(1.-smoothstep(beardHeight-.011,beardHeight+.011,q.y))
      *smoothstep(-.021,.063,q.z);
    float sideBeard=smoothstep(.046,.069,q.x)*(1.-smoothstep(-.038+.009*breakup,.024,q.y));
    sideBeard*=smoothstep(-.130,-.094,q.y)*smoothstep(-.012,.022,q.z);
    float moustache=fanSoftSpot(p,vec2(.011,-.045),vec2(.022,.009));
    stubbleArea=max(jaw,max(sideBeard,moustache))*(1.-lips)*(1.-fem);
  }
  // Vary growth from bare skin through stubble to a close beard. Noise
  // affects hair density and pores separately, filtered in metre space.
  float pores=humanNoise(hp*935.+phase)-.5;
  float hairiness=smoothstep(.29,.97,fract(phase*4.94));
  float beard=stubbleArea*hairiness*clamp(.58+breakup*.43+pores*.91*fine,0.,1.);
  colour=mix(colour,hair*.46,beard);
  float skinMask=(1.-hairMask)*(1.-eyeMask);
  float mottling=humanNoise(hp*vec3(116.,87.,70.)+phase*3.)-.5;
  colour*=1.+skinMask*resolved*(.086*mottling+.043*pores*fine);
  // Combed locks sweep back from an offset part. Coarse locks stay readable
  // after individual strands and fine skin relief drop below a pixel.
  float sweep=hp.x+.52*hp.z+.31*hp.y+.007*sin(hp.x*67.+hp.y*52.+phase);
  float locks=sin(356.*sweep+breakup*4.5)*.5+.5;
  float strands=sin(2450.*sweep+breakup*5.7);
  float depth=smoothstep(-.003,.027,hairHeight);
  vec3 hairColour=hair*(.55+.41*depth+.18*locks*resolved+.123*strands*fine);
  colour=mix(colour,hairColour,hairMask);
  roughness=mix(roughness+.07*pores*fine,.57+.12*breakup,hairMask);
  f.col=colour;
  f.rough=clamp(roughness,.17,.91);
  f.hair=hairMask;
  f.eye=eyeMask;
  f.glint=shine;
  f.skin=skinMask;
  f.bump=resolved*(relief+hairMask*.00048*locks+skinMask*.00013*mottling)
      +fine*(hairMask*.000043*strands+.00005*pores*skinMask);
  return f;
}
`;
