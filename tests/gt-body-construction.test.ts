import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { VEHICLES } from '../src/simulation/vehicles.ts';
import { bodySheetFor, type ClosedSheet } from '../src/rendering/vehicle-bodies/body-sheet.ts';
import { ClosedBodyModel } from '../src/rendering/vehicle-bodies/closed-body.ts';
import { bodyFrame } from '../src/rendering/vehicle-bodies/frame.ts';
import { festivalFasciaCap, festivalFasciaOpenings } from '../src/rendering/vehicle-bodies/festival-detail.ts';
import { festivalRegistrationPocket, festivalTailPockets } from '../src/rendering/vehicle-bodies/festival-rear.ts';
import { gtOutlet, racingNumberFilm } from '../src/rendering/vehicle-bodies/gt-trim.ts';

describe('GT race bodywork',()=>{
  it.each(['gt10m','gt8f','gt6r','gt6s','gs4','gs6m'])('%s separates its light, heat and exhaust openings and follows both door skins',id=>{
    const def=VEHICLES[id], sheet=bodySheetFor(def) as ClosedSheet;
    const model=new ClosedBodyModel(bodyFrame(def),sheet,[sheet.wheels.width[0]/2,sheet.wheels.width[1]/2]);
    expect(sheet.gtModel).toBe(def.name.split(' ')[0]);
    expect(festivalRegistrationPocket(model)).toBeNull();
    const exhaust=gtOutlet(model), lights=festivalTailPockets(model), vents=festivalFasciaOpenings(model,true);
    expect(vents).toHaveLength(2);
    expect(lights.length).toBeGreaterThanOrEqual(2);
    expect(!!exhaust).toBe(sheet.extras.includes('exhaust-rear'));
    for (const detail of [0,1] as const) {
      const cap=festivalFasciaCap(model,detail,true);
      const rear=new T.Mesh(cap,new T.MeshBasicMaterial({side:T.DoubleSide}));
      const hit=(x:number,y:number)=>new T.Raycaster(new T.Vector3(x,y,model.zRear-1),new T.Vector3(0,0,1)).intersectObject(rear).length;
      for(const pocket of lights)expect(hit(pocket.x,pocket.y)).toBe(0);
      for(const vent of vents) {
        expect(hit(vent.x,vent.y)).toBe(0);
        expect(hit(vent.x,vent.y+0.67*vent.height)).toBeGreaterThan(0);
      }
      if(exhaust)for(const side of [-1,1]) {
        expect(hit(side*exhaust.x,exhaust.y)).toBe(0);
        for(const sign of [-1,1]) {
          expect(hit(side*exhaust.x+sign*exhaust.radius*1.16,exhaust.y)).toBeGreaterThan(0);
        }
      }
      rear.material.dispose();
      cap.dispose();
      const z=(model.f.z(sheet.cabin[1])+model.f.z(sheet.cabin[2]))/2+0.05;
      const y=model.f.y(sheet.belt)-0.16;
      for(const side of [-1,1]) {
        const film=racingNumberFilm(model,side,y,z,detail);
        const p=film.getAttribute('position'),n=film.getAttribute('normal');
        for(let i=0;i<p.count;i++){
          const gap=side*p.getX(i)-model.sideX(p.getZ(i),p.getY(i),detail);
          expect(gap).toBeGreaterThan(0.002);
          expect(gap).toBeLessThan(0.006);
          expect(side*n.getX(i)).toBeGreaterThan(0.54);
        }
        film.dispose();
      }
    }
  });
});
