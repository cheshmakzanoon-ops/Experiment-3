/** Elbows and wrists in the posed shoulder frame. Input matches the seated
 * sculpt, in metres, exported facing -X. Apply the same upper-body transform
 * as spectatorBones("arm") before shaping either wrist or its target.
 *
 * The vignettes use the existing two wrapped clocks. Integer harmonics keep
 * the solver continuous at both wraps and independent of render cadence.
 * No CPU joint palettes, per-seat writes or extra accessory draws. */
export const SPECTATOR_GESTURES_GLSL = /* glsl */ `
#ifdef CIRCUIT_AUDIENCE
vec3 fanArmPoint(vec3 p) {
  vec2 d = p.xy - vec2(.09,.5);
  vec2 standing = vec2(-.35,1.) + mat2(.997630,.068802,-.068802,.997630)*d;
  return crowdShape(vec3(mix(p.xy,standing,spectatorStyle.z),p.z));
}
mat3 fanHinge(float angle) {
  float c=cos(angle),s=sin(angle);
  return mat3(c,s,0.,-s,c,0.,0.,0.,1.);
}
// Shortest rotation between two segment directions. Reachable targets stay
// far from the antipode, including while moving between seated and standing.
mat3 fanAlign(vec3 a, vec3 b) {
  a=normalize(a); b=normalize(b);
  vec3 v=cross(a,b);
  mat3 m=mat3(0.,v.z,-v.y, -v.z,0.,v.x, v.y,-v.x,0.);
  return mat3(1.)+m+m*m/max(.001,1.+dot(a,b));
}
mat3 fanPalm(vec3 forward,vec3 normal) {
  forward=normalize(forward);
  vec3 lateral=normalize(cross(forward,normal));
  return mat3(forward,cross(lateral,forward),lateral);
}
void fanGesture(vec3 shoulder,float phone,float cup,float folded,inout mat3 turn,out vec3 offset) {
  float side=crowdJoint<1.5 ? -1. : 1.;
  float phase = spectatorPhase;
  float t=crowdAccessory==3. ? crowdSurface.y : 1.;
  vec3 elbow0=fanArmPoint(vec3(.036,.247,side*(.191-.016*crowdSurface.z)));
  vec3 wrist0=fanArmPoint(vec3(-.158,.206,side*.137));
  vec3 upper0=elbow0-shoulder, lower0=wrist0-elbow0;
  float choice=fract(phase*4.13);
  float interest=smoothstep(.016,.31+.16*fract(phase*2.17),crowdReaction.x);
  float flinch=clamp(crowdReaction.y,0.,1.)*crowdMotion;
  float activeFan=interest*(1.-flinch)*crowdMotion;
  float swing=sin(3.*crowdClock.x+5.*phase);
  bool recording=phone>.5 && side>0.;
  bool drink=cup>.5 && side>0.;
  bool applause=phone+cup<.5 && (choice<.19 || (choice>.51 && choice<.71)) && activeFan>.001;
  mat3 upper=turn;
  mat3 forearm;
  mat3 hand;
  vec3 elbow;
  vec3 wrist;
  if(folded>.5 || applause || recording || drink) {
    float amount;
    vec3 goal;
    mat3 orient;
    if (folded>.5) {
      // Lower forearm against the ribs, opposite forearm crossing over.
      // Both retain their articulated hand geometry, so the exposed
      // fingers can rest across the fabric instead of a closed mitten.
      float lift=.332+.027*side+.005*swing;
      goal=fanArmPoint(vec3(-.090-.022*side,lift,-side*.012));
      mat3 from=fanPalm(vec3(-1.,-.054,-.136*side),vec3(0.,-1.,0.));
      mat3 to=fanPalm(vec3(.12,-.079,-side),vec3(1.,0.,0.));
      orient=to*transpose(from);
      amount=1.;
    } else if (applause) {
      // Two opposing palm planes. Both wrists share the exact beat and
      // arrive at contact together, then separate with a relaxed rebound.
      float tempo=17.+floor(5.*fract(phase*2.63));
      float beat=.5+.5*sin(tempo*crowdClock.x+phase*8.73);
      float open=smoothstep(.026,.87,beat);
      float lift=.411+.036*sin(4.*crowdClock.y+phase);
      goal=fanArmPoint(vec3(-.220-.014*open,lift,side*(.024+.111*open)));
      mat3 from=fanPalm(vec3(-1.,-.054,-.136*side),vec3(0.,-1.,0.));
      mat3 to=fanPalm(vec3(-.67,.747,.226*open*side),vec3(0.,0.,-side));
      orient=to*transpose(from);
      amount=activeFan;
    } else if(recording) {
      // Camera up, glass towards the operator. Leave room above the phone
      // for the eyes and keep the lens free of the index finger.
      amount=.80+.2*activeFan;
      goal=fanArmPoint(vec3(-.227,.502+.014*swing,.093));
      orient=fanHinge(-1.29-.08*activeFan-.032*swing);
    } else {
      // The drink follows a low, unhurried path. Counter-rotate both the
      // standing pose's pitch and the torso shear at the wrist.
      amount=.49+.19*sin(2.*crowdClock.y+phase)*crowdMotion+.15*activeFan;
      goal=fanArmPoint(vec3(-.191,.353,.128));
      orient=fanHinge((crowdRestLean()-.06886*spectatorStyle.z)/amount);
    }
    wrist=mix(wrist0,goal,amount);
    vec3 ray=wrist-shoulder;
    float d=length(ray);
    vec3 axis=ray/d;
    float a2=dot(upper0,upper0);
    float along=(d*d+a2-dot(lower0,lower0))/(2.*d);
    vec3 restPole=upper0-axis*dot(axis,upper0);
    vec3 pole=mix(normalize(restPole),vec3(.18,-.90,side*.54),amount);
    vec3 radial=normalize(pole-axis*dot(axis,pole));
    elbow=shoulder+axis*along+radial*sqrt(max(0.,a2-along*along));
    upper=fanAlign(upper0,elbow-shoulder);
    forearm=fanAlign(lower0,wrist-elbow);
    // Orthonormalise the intermediate frame: a 90 degree palm roll must
    // preserve knuckle spacing while an arm rises from the lap.
    mat3 blend=mat3(1.)+amount*(orient-mat3(1.));
    hand=fanPalm(blend[0],blend[1]);
  } else {
    // Layer a delayed elbow hinge and wrist flourish onto either an
    // authored shoulder pose or the procedural far-stand pose.
    float arm=choice<.50 ? step(0.,side) : choice<.84 ? step(side,0.) : 1.;
    float effort=arm*activeFan*(.67+.33*smoothstep(.18,.5,fract(phase*2.17)));
    float wave=sin(6.*crowdClock.x+phase*5.1+side);
    float rhythm=sin(5.*crowdClock.x+phase*2.7);
    // Keep the raised hands beside the head, clear of the sightline.
    // Quieter spectators rest one arm or give a short nod with the hand.
    mat3 reach=fanHinge(-1.43-.18*rhythm)*crowdYaw(side*.18);
    float rise=effort*(.58+.23*fract(phase*7.7));
    float relax=(1.-arm)*activeFan*.72;
    mat3 lift=upper*(1.-rise-relax)+rise*reach+relax*fanHinge(-.068);
    upper=fanPalm(lift[0],lift[1]);
    float bend=effort*(.57+.116*swing)+.29*flinch;
    forearm=upper*fanHinge(-bend);
    hand=forearm*fanHinge(effort*(.13+.29*wave))*crowdYaw(effort*.38*swing);
    elbow=shoulder+upper*upper0;
    wrist=elbow+forearm*lower0;
  }
  // Linear blend skinning across the extra loops. Encode each translation
  // about the existing common shoulder pivot so it also rotates with the
  // chest. Normals consume the very same blended basis as positions.
  float e=smoothstep(.415,.594,t);
  float w=smoothstep(.808,.925,t);
  vec3 elbowShift=elbow-shoulder-forearm*upper0;
  vec3 wristShift=wrist-shoulder-hand*(wrist0-shoulder);
  offset=(e-w)*elbowShift+w*wristShift;
  turn=(1.-e)*upper+(e-w)*forearm+w*hand;
  // The folded pose pronates almost a quarter-turn between the elbow and
  // the hand. Preserve the radius of the wrist while blending the twist.
  if (w>0. && w<1.) {
    turn=fanPalm(turn[0],turn[1]);
    offset=wrist-shoulder-turn*(wrist0-shoulder);
  }
}

// Roll the knuckles around a cylindrical handle. The first few millimetres
// stay tangent to the palm. The opposing thumb takes the near side. Each
// vertex has a local tangent for its normal as well as a curved position.
void fanGrip(vec3 shoulder,float phone,float cup,inout mat3 turn,inout vec3 offset) {
  bool pole=crowdBearer()>.5;
  if (!pole && phone+cup<.5) return;
  if (crowdAccessory==6.) {
    // Cup centre on the grip axis, a little above the supporting fingers.
    offset+=turn*(fanArmPoint(position+vec3(.025,-.021,-.009))-fanArmPoint(position));
    return;
  }
  if (crowdAccessory!=3. || crowdSurface.y<.76) return;
  bool thumb=abs(crowdSurface.y-241./255.)<.001;
  float t=smoothstep(.77,.925,crowdSurface.y);
  vec3 p=position;
  vec3 at=fanArmPoint(p);
  if (phone>.5 && !pole) {
    // A phone rests on the pads and is braced at the left bezel with
    // the thumb. Lift the distal knuckles to follow the flat back.
    float reach=smoothstep(.225,.303,-p.x);
    float tip=thumb?smoothstep(.19,.242,-p.x):reach;
    vec3 d=vec3(.004*tip,.002+.031*tip,0.);
    if (thumb) d+=vec3(-.006,.008*tip,-.009*tip);
    offset+=t*turn*(fanArmPoint(p+d)-at);
    return;
  }
  float centre=pole ? .219 : .226;
  float radius=pole ? .0202 : .041;
  float depth=p.y-.202;
  float reach=max(0.,-p.x-centre);
  float arc=reach/radius;
  // Preserve the knuckle cross section as the fingers close on the pole.
  // Their natural curl supplies part of the bend on the smaller grip.
  float straighten=smoothstep(.226,.304,-p.x);
  depth+=.020*straighten;
  vec3 bent=vec3(max(0.,p.x+centre),.12-p.z,radius+depth);
  if (reach>0.) {
    if (pole) arc=min(3.87,arc*.96);
    bent.xz=(radius+depth)*vec2(-sin(arc),cos(arc));
  }
  if (thumb) {
    float u=smoothstep(.178,.243,-p.x);
    float a=1.35+1.45*u;
    float r=radius+p.y-.193;
    bent=vec3(sin(a)*r, .12-p.z,cos(a)*r);
    arc=-a;
  }
  mat3 roll=crowdYaw(-arc)*mat3(1.,0.,0., 0.,0.,1., 0.,-1.,0.);
  vec3 basis=at-shoulder;
  vec3 original=turn*basis;
  vec3 wanted;
  mat3 rotated;
  if (pole) {
    // The separately instanced pole pivots here even as the shoulder
    // swings. Keep the palm upright and blend back into the tilted wrist.
    vec3 anchor=fanArmPoint(vec3(-.251,.193,.116));
    wanted=turn*(anchor-shoulder)+bent;
    rotated=roll;
  } else {
    vec3 anchor=vec3(-.226,.215,.096);
    wanted=turn*(fanArmPoint(anchor+bent)-shoulder);
    rotated=turn*roll;
  }
  turn+=t*(rotated-turn);
  offset+=mix(original,wanted,t)-turn*basis;
}
#endif
`;
