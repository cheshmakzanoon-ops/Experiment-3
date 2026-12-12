import * as T from 'three';
import type { ClosedBodyModel } from './closed-body.ts';
import type { CarMaterials } from './common.ts';
import type { Detail } from './wheel.ts';
import { sharedMaterials } from './materials.ts';
import { placed, type Parts } from './parts.ts';
import { pressing, rodGeometry, roundedBox } from './loft.ts';
import { cabinLegend } from './cabin-fittings.ts';
import type { FestivalLampPocket } from './festival-nose.ts';

/** Number film sits on the pressed door. UVs read in the same direction on
 * both flanks, independent of whether the door leans in or out. */
export function racingNumberFilm(
  model: ClosedBodyModel, side: number, y: number, z: number, detail: Detail,
) {
  const width=model.s.gtModel?0.361:0.3, height=model.s.gtModel?0.295:0.26;
  const n=detail===0?12:6;
  const film=new T.PlaneGeometry(width,height,n,n).rotateY(side*Math.PI/2);
  const p=film.getAttribute('position');
  for (let k=0;k<p.count;k++) {
    const yy=y+p.getY(k),zz=z+p.getZ(k);
    p.setXYZ(k,side*(model.sideX(zz,yy,detail)+(detail===0?0.0032:0.005)),yy,zz);
  }
  film.computeVertexNormals();
  return film;
}

export function gtOutlet(model:ClosedBodyModel) {
  if (!model.s.gtModel || !model.s.extras.includes('exhaust-rear')) return;
  return {
    x:model.s.gtModel==='GT-6R'?0.093:0.137,
    y:model.f.y(model.s.tail-0.37),
    radius:0.059,
  };
}

/** Oval side-exit openings are cut into the front of the rocker. Local Y
 * points out of the door, X runs along the pipe mouth, Z points upward. */
export function sideOutlets(model:ClosedBodyModel):FestivalLampPocket[] {
  if(!model.s.extras.includes('exhaust-side')) return [];
  const {f,s}=model,y=f.y(s.floor+.091),z=f.frontAxle-f.radius-.241;
  const width=.142,depth=.076;
  return [-1,1].map(side=>{
    const base=new T.Matrix4().makeBasis(
      new T.Vector3(0,0,side),new T.Vector3(side,0,0),new T.Vector3(0,1,0),
    ).setPosition(side*model.sideX(z,y),y,z);
    const outline=Array.from({length:16},(_,j):[number,number]=>{
      const a=2*Math.PI*j/16;
      return [width*.5*Math.cos(a),depth*.5*Math.sin(a)];
    });
    return {width,depth,base,side,outline,inverse:base.clone().invert()};
  });
}

export function addSideOutlets(parts:Parts,model:ClosedBodyModel,detail:Detail) {
  for(const pocket of sideOutlets(model)){
    const {width,depth,base,side}=pocket;
    // Seat the shield and the rolled titanium rim on the sill tangent.
    // A shallow recess leaves the stepped bore visible at oblique angles.
    const lathe=(profile:number[][],mat:T.Material)=>{
      const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),detail===0?24:16)
        .scale(width*.5,1,depth*.5).applyMatrix4(base);
      const p=g.getAttribute('position');
      const offset=base.elements[12];
      for(let i=0;i<p.count;i++) {
        const z=p.getZ(i),y=p.getY(i);
        p.setX(i,p.getX(i)-offset+side*model.sideX(z,y,detail));
      }
      g.computeVertexNormals();
      parts.add(g,mat);
    };
    lathe([[1.28,-.003],[1.21,.005],[1.05,.005],[.965,.002],[.938,-.018],[.64,-.04],[0,-.067]],sharedMaterials.trim());
    lathe([[1.214,.0053],[1.181,.006],[1.067,.006],[1.035,.004]],sharedMaterials.steel());
    lathe([[.757,-.039],[.792,.006],[.847,.012],[.847,.016],[.737,.016],[.704,.009],[.68,-.04]],sharedMaterials.exhaust());
  }
}

function lowerBridge(parts: Parts, model: ClosedBodyModel, detail: Detail) {
  const {zRear:z,s,f}=model;
  const mid=s.windowForm==='canopy';
  const y=f.y(s.tail-(mid?0.534:0.495));
  const span=model.sideX(z,y)*0.962;
  const stations=detail===0?24:14;
  const channel=Array.from({length:stations+1},(_,i)=>{
    const u=2*i/stations-1;
    const side=u**4;
    const x=span*u;
    // The carbon beam closes under the cooler aperture and sweeps back
    // toward each shoulder. It returns into the skin above the diffuser.
    const high=y+0.034*side;
    const low=model.control(z)[0][1]+0.023+0.037*side;
    const tuck=T.MathUtils.smoothstep(Math.abs(u),.86,1)*.051;
    return [
      new T.Vector3(x,high-0.003,z+0.004),
      new T.Vector3(x,high,z-0.006),
      new T.Vector3(x,high-0.006,z-0.016),
      new T.Vector3(x,high-0.021,z-0.022),
      new T.Vector3(x,low+0.026,z-0.009),
      new T.Vector3(x,low+0.009,z-0.035),
      new T.Vector3(x,low,z-0.029),
      new T.Vector3(x,low-0.005,z+0.019),
    ].map(p=>p.setZ(p.z+tuck));
  });
  parts.add(pressing(channel,[1,2,3,5,6]),sharedMaterials.carbonSatin());
  // Upright vanes align the underfloor outlet with the two body exits.
  for (const u of [-0.81,-0.62,-0.39,0.39,0.62,0.81]) {
    const x=span*u, y0=model.control(z)[0][1]+0.043;
    const y1=y-0.026+0.031*u**4;
    const fin=(offset:number)=>[
      new T.Vector3(x+offset,y0,z-0.007),
      new T.Vector3(x+offset,y1,z-0.006),
      new T.Vector3(x+offset,y1,z-0.029),
      new T.Vector3(x+offset,y0+0.016,z-0.079),
      new T.Vector3(x+offset,y0,z-0.063),
    ];
    parts.add(pressing([fin(-0.004),fin(0.004)]),sharedMaterials.carbon());
  }
  // A protected central rain/stop lamp. It shares the same driven colour
  // as the main lights, including replay brightness changes under braking.
  const stop=placed(0,y-0.084,z-0.023);
  const at=(dx:number,dy:number,dz:number)=>stop.clone().multiply(placed(dx,dy,dz));
  parts.add(roundedBox(0.126,0.075,0.039,0.009,2),sharedMaterials.trim(),stop);
  parts.add(roundedBox(0.11,0.059,0.009,0.004,1), sharedMaterials.steel(),at(0,0,-0.02));
  parts.add(roundedBox(0.106,0.053,0.008,0.003,1), sharedMaterials.trim(),at(0,0,-0.023));
  return {at,y,span};
}

/** Race body has no registration plate. Its central hardpoints carry a
 * protected stop lamp, a machined name, recovery loop and two panel pins. */
export function addGTRearHardware(parts:Parts, model:ClosedBodyModel, mats:CarMaterials, detail:Detail) {
  const badge=model.s.gtModel;
  if(!badge) return;
  const {zRear:z,s,f}=model;
  const metal=sharedMaterials.steel(), trim=sharedMaterials.trim();
  const {at,y,span}=lowerBridge(parts,model,detail);
  for (const k of [-1,0,1]) {
    parts.add(roundedBox(0.091,0.01,0.004,0.0015,1),mats.tail,at(0,k*0.014,-0.028));
  }
  const letterY=f.y(s.tail-0.15);
  const scale=badge==='GT-10M'?0.036:0.039;
  const lettering=(height:number)=>cabinLegend(badge,height,detail===0?0.0055:0)
    .applyMatrix4(new T.Matrix4().makeShear(0,0,-0.16,0,0,0)).scale(1.21,1,1);
  parts.add(lettering(scale+0.004),trim,placed(0,letterY-0.001,z-0.002));
  parts.add(lettering(scale),metal,placed(0,letterY,z-0.004));
  if(detail!==0)return;
  const x=span*0.475, pinY=y-0.073;
  for(const side of [-1,1]){
    const px=side*span*0.934;
    parts.add(new T.CylinderGeometry(0.019,0.018,0.01,16).rotateX(Math.PI/2),trim,placed(px,y+0.044,z-0.003));
    parts.add(new T.CylinderGeometry(0.008,0.01,0.008,8).rotateX(Math.PI/2),metal,placed(px,y+0.044,z-0.009));
  }
  // Loop and ferrule intersect at the bearing. The parent body warp is
  // applied after assembly, preserving the fitted recovery socket.
  parts.add(new T.CylinderGeometry(0.025,0.026,0.018,18).rotateX(Math.PI/2),trim,placed(x,pinY,z-0.019));
  parts.add(rodGeometry(new T.Vector3(x,pinY,z-0.021),new T.Vector3(x,pinY,z-0.086),0.009,10),metal);
  parts.add(new T.TorusGeometry(0.028,0.006,8,22).rotateX(0.268),mats.accent,placed(x,pinY-0.025,z-0.09));
  parts.add(cabinLegend('TOW',0.013),sharedMaterials.chrome(),placed(x+0.07,pinY,z-0.023));
}
