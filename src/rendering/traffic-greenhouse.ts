import * as T from 'three';
import { add,box,patch,type Parts,type Point } from './traffic-mesh.ts';
import type { TrafficVisualProfile } from './traffic-car-geometry.ts';

type Surface=(u:number,v:number)=>Point;
const paintWhite=0xffffff,rubber=0x15181b;
const mix=T.MathUtils.lerp;
const arch=(t:number)=>4*t*(1-t);

function grid(parts:Parts,skin:Surface,cols:number,rows:number,tint:number,flip:boolean,role?:number) {
  const points:Point[]=[],index:number[]=[],uv:Point[]=[];
  for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
    const u=c/cols,v=r/rows;
    points.push(skin(u,v));
    if(role!==undefined) uv.push([u,v,role]);
    if(r===rows||c===cols)continue;
    const a=r*(cols+1)+c,b=a+cols+1;
    index.push(...(flip?[a,b,a+1,a+1,b,b+1]:[a,a+1,b,a+1,b+1,b]));
  }
  patch(parts,points,index,tint,role!==undefined?uv:undefined);
}

/** Every pane, seal and metal return samples the very same curved reveal.
 * The trim joins the glass at all twelve perimeter points, including the
 * quarter-light crown. The open car collapses its unused surfaces in place. */
export function trafficCabin(
  {vehicle:v,sheet:s}:Omit<TrafficVisualProfile,'index'>,
  paint:Parts,trim:Parts,glass:Parts,
  section:(z:number)=>{width:number;belt:number},
) {
  const front=v.wheelPositions[0][2];
  const [screen,first,last,back]=s.cabin.map(st=>front-st*v.spec.wheelbase);
  const saloon=s.style==='saloon',open=s.style==='roadster'||!!s.open;
  const cab=s.style==='truck',hatch=s.windowForm==='hatch';
  const sporty=s.windowForm==='canopy';
  const hw=s.width/2,origin=v.halfExtents[1];
  const roofY=s.roof-origin,roofWidth=hw*s.roofWidth;
  const frontBaseY=T.MathUtils.clamp(s.cowl-origin,section(screen).belt+.035,section(screen).belt+.086);
  const rearBaseY=Math.max((cab?s.belt:s.deck)-origin,section(back).belt+.04);
  const pillar=mix(back,screen,saloon?.53:.45);
  const midY=Math.max(s.belt-origin+.04,section(pillar).belt+.052);
  const foot=(z:number):Point=>{
    const t=(z-back)/(screen-back),mid=(pillar-back)/(screen-back);
    const h=t<mid?mix(rearBaseY,midY,t/mid):mix(midY,frontBaseY,(t-mid)/(1-mid));
    const ring=section(z);
    return [ring.width*((sporty?.825:.874)+.063*arch(t)),Math.max(h,ring.belt+.035),z];
  };
  const roof:Surface=(u,t)=>{
    const x=2*u-1;
    if(open)return [0,roofY-.024/9,first];
    const width=roofWidth*(.94+.06*arch(t));
    return [x*width,roofY-.024*(2*t-1)**2-.038*x*x-.021*x**8,
      mix(last,first,t)+(2*t-1)*.062*(1-x*x)];
  };
  grid(paint,roof,4,6,paintWhite,true);

  const pane=(skin:Surface,flip:boolean,role:number,border:number)=>{
    const rebate=(u:number,v:number,inset:number)=>skin(
      mix(u,1-u,inset*border),mix(v,1-v,inset*.052),
    );
    // Clockwise loop, retaining the exact tessellation of the glass.
    const outline=[[0,0],[.25,0],[.5,0],[.75,0],[1,0],[1,.5],[1,1],[.75,1],[.5,1],[.25,1],[0,1],[0,.5]];
    for(const [outer,inner] of [[0,.71],[.71,1]]) {
      const points:Point[]=[],index:number[]=[];
      for(const [u,v] of outline) {
        const a=points.length,b=(a+2)%(outline.length*2);
        points.push(rebate(u,v,outer),rebate(u,v,inner));
        index.push(...(flip?[a,a+1,b,b,a+1,b+1]:[a,b,a+1,b,b+1,a+1]));
      }
      patch(outer?trim:paint,points,index,outer?rubber:paintWhite);
    }
    grid(glass,(u,v)=>rebate(u,v,1),4,2,paintWhite,flip,role);
  };
  // A common cross-section is used on both sides of the A and C pillars.
  const bow=(lower:Point,upper:Point,t:number,side:number):Point=>[
    mix(lower[0],upper[0],t)+.027*arch(t)*side,mix(lower[1],upper[1],t),
    mix(lower[2],upper[2],t)+.024*arch(t)*T.MathUtils.clamp((lower[2]-pillar)/.33,-1,1),
  ];
  for(const dir of [-1,1]) {
    const z=dir>0?screen:back;
    const bottom=(u:number):Point=>{
      const x=(u*2-1)*dir,[w,h]=foot(z);
      return [x*w,h+.054*(1-x*x),z+dir*(cab?.05:.112)*(1-x*x)];
    };
    const windshield:Surface=(u,t)=>{
      const x=(u*2-1)*dir;
      if(open&&dir<0)return [0,midY-.18,pillar];
      const top:Point=open?[x*roofWidth,roofY-.017-.023*x*x,first+.056*(1-x*x)]:roof(.5+.5*x,dir>0?1:0);
      return bow(bottom(u),top,t,x);
    };
    pane(windshield,false,dir,dir>0?.037:hatch?.063:.046);
    grid(paint,(u,t)=>{
      const [x,h,d]=bottom(u);
      return [x*(1+.018*t),mix(h,section(z).belt-.022,t),d+.082*dir*t];
    },4,1,paintWhite,true);
  }
  for(const side of [-1,1]) {
    const flip=side>0;
    const panel=(u:number,t:number,part:number):Point=>{
      if(open)return [0,midY-.18,pillar];
      const end=part<0?back:screen;
      const z=part?mix(pillar+part*.028,end,u):pillar+.028*(2*u-1);
      const rail=part?mix(.5+part*.032,part<0?0:1,u):.5+.032*(2*u-1);
      const [x,h]=foot(z);
      return bow([side*x,h,z],roof(side<0?0:1,rail),t,side);
    };
    pane((u,t)=>panel(1-u,t,-1),flip,2,saloon?.061:.095);
    pane((u,t)=>panel(u,t,1),flip,2,.038);
    grid(trim,(u,t)=>panel(u,t,0),1,2,rubber,flip);
    for(const dir of [-1,1]){
      const waist=(u:number)=>{
        const z=dir<0?mix(back,pillar,u):mix(pillar,screen,u);
        return foot(z);
      };
      grid(paint,(u,t)=>{
        const [x,h,z]=waist(u);
        const ring=section(z);
        return [side*mix(x,ring.width*.972,t),mix(h,ring.belt-.009,t),z];
      },4,1,paintWhite,!flip);
      grid(trim,(u,t)=>{
        const [x,h,z]=waist(u);
        return [side*(x+.003),h-.006+.014*t,z];
      },4,1,0x859097,flip);
    }
    const seatZ=open?(screen+back)*.5:mix(first,last,.46);
    const seatY=Math.min(midY-.03,roofY-.345);
    box(trim,side*hw*.406,seatY,seatZ,hw*.53,.32,.139,0x202934);
    box(trim,side*hw*.406,seatY+.207,seatZ-.026,hw*.26,.159,.113,0x26303a);
    if(side>0) {
      const centre=Math.min(seatY+.193,roofY-.215);
      add(trim,new T.SphereGeometry(1,8,5).scale(.106,.135,.124).translate(hw*.406,centre,seatZ+.133),0x43474a);
      add(trim,new T.SphereGeometry(1,8,3).scale(.218,.16,.117).translate(hw*.406,centre-.238,seatZ+.137),0x38404a);
    }
  }
  // Dark package tray prevents the floor pressing from gleaming through
  // the clear cabin, with a lower edge well below the windscreen.
  box(trim,0,midY-.111,(back+screen)/2,hw*1.56,.091,(screen-back)*.89,0x171d23);
  return {frontBaseY,pillar};
}
