import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carBase, F, H } from '../src/simulation/protocol.ts';
import { VEHICLES } from '../src/simulation/vehicles.ts';
import { parseSolvaneKit } from '../src/rendering/open-world/solvane-details.ts';
import { ActiveTail, activeTailSeat } from '../src/rendering/vehicle-bodies/active-tail.ts';
import { bodySheetFor, type ClosedSheet } from '../src/rendering/vehicle-bodies/body-sheet.ts';
import { ClosedBodyModel } from '../src/rendering/vehicle-bodies/closed-body.ts';
import { bodyFrame } from '../src/rendering/vehicle-bodies/frame.ts';
import { loftRings, roundedBox } from '../src/rendering/vehicle-bodies/loft.ts';
import { festivalFasciaOpenings, festivalMouthContour } from '../src/rendering/vehicle-bodies/festival-detail.ts';
import { cutFestivalBodyPockets, festivalDeckPockets } from '../src/rendering/vehicle-bodies/festival-nose.ts';
import { festivalRegistrationPocket } from '../src/rendering/vehicle-bodies/festival-rear.ts';
import { cutFestivalDoorJoints, festivalHatch, FESTIVAL_DOOR_JOINT } from '../src/rendering/vehicle-bodies/festival-side.ts';

function closed(id:'eh3'|'sc7') {
  const def = VEHICLES[id];
  const s=bodySheetFor(def) as ClosedSheet;
  return new ClosedBodyModel(bodyFrame(def),s,[s.wheels.width[0]/2,s.wheels.width[1]/2]);
}

describe('Festival mid-engine body construction',()=>{
  it('keeps both cooling ducts clear of the registration stamping at both close distances',()=>{
    for(const model of [closed('eh3'),closed('sc7')]) {
      const registration=festivalRegistrationPocket(model)!;
      const mouths=festivalFasciaOpenings(model,true);
      expect(mouths).toHaveLength(2);
      for(const detail of [0,1] as const) for(const mouth of mouths) {
        for(const [dx,dy] of festivalMouthContour(mouth,detail)){
          const x=Math.abs(mouth.x+dx);
          expect(x).toBeGreaterThan(registration.width/2+0.011);
          expect(x).toBeLessThan(model.sideX(model.zRear,mouth.y+dy)-0.018);
        }
      }
    }
  });

  it('cuts louvres, sealed actuator wells and a 3 mm recessed service hatch into the skin',()=>{
    const material = new T.MeshBasicMaterial();
    const dark = new T.MeshBasicMaterial();
    for(const model of [closed('eh3'),closed('sc7')]) for(const detail of [0,1] as const) {
      const skin = loftRings(model.bodyRings(detail),{material:()=>0});
      cutFestivalBodyPockets(skin,model);
      const original = skin.clone();
      cutFestivalDoorJoints(skin,model,detail);
      const mesh = new T.Mesh(skin,[material,dark]);
      const intact=new T.Mesh(original,[material]);
      const cast = (x:number,z:number) => new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0),0,2-model.f.y(0.71));
      const pockets=festivalDeckPockets(model);
      expect(pockets.filter(p=>p.role==='deck')).toHaveLength(2);
      expect(pockets.filter(p=>p.role==='actuator')).toHaveLength(model.s.signature?2:0);
      for(const {base} of pockets) expect(cast(base.elements[12],base.elements[14]).intersectObject(mesh)).toHaveLength(0);
      const path=festivalHatch(model,detail);
      for(const index of [0,1,path.length-2]) {
        const [z0,x0]=path[index],[z1,x1]=path[index+1];
        const ray=cast((x0+x1)*0.5,(z0+z1)*0.5);
        const floor=ray.intersectObject(mesh)[0],paint=ray.intersectObject(intact)[0];
        expect(floor.face?.materialIndex).toBe(1);
        expect(floor.distance-paint.distance).toBeCloseTo(FESTIVAL_DOOR_JOINT.depth,4);
      }
      original.dispose();
      skin.dispose();
    }
    material.dispose();
    dark.dispose();
  });

  it('keeps the air brake on a fixed lower pivot, freezes held replay frames and disposes only its bracket mesh',async()=>{
    const bytes=new Uint8Array(await readFile('public/models/solvane/detail-kit.glb'));
    const source=await parseSolvaneKit(bytes);
    const model=closed('eh3'),seat=activeTailSeat(model.f,model.s);
    const root=new T.Group();
    const tail=new ActiveTail(root,seat,name=>source.getObjectByName(name)!.clone());
    const main=root.getObjectByName('aero_main')!,flap=root.getObjectByName('aero_flap')!;
    const support=root.getObjectByName('aero_support')!;
    const original=(source.getObjectByName('aero_main__carbon') as T.Mesh).geometry;
    const hinged=(main.getObjectByName('aero_main__carbon') as T.Mesh).geometry;
    expect(hinged).not.toBe(original);
    const release=vi.spyOn(hinged,'dispose'),keep=vi.spyOn(original,'dispose');
    const frame=new Float32Array(carBase(1));
    const foot=()=>new T.Box3().setFromObject(support).min.y;
    const base=foot();
    expect(base).toBeLessThan(model.surfaceY(seat.z,seat.x)-0.036);
    frame[carBase(0)+F.BRAKE]=0.9;
    frame[carBase(0)+F.SPEED]=47;
    frame[H.TIME]=5;
    tail.update(frame,0,true);
    expect(main.position.y-seat.y).toBeCloseTo(0.147,5);
    expect(foot()).toBeCloseTo(base,5);
    const hinge=flap.position.clone();
    const trailing=flap.localToWorld(new T.Vector3(0,0,0.09));
    expect(trailing.y).toBeGreaterThan(hinge.y+0.022);
    frame[carBase(0)+F.SPEED]=0;
    tail.update(frame,1/30,true);
    expect(flap.position.equals(hinge)).toBe(true);
    frame[H.TIME]=1;
    tail.update(frame,1/30,false);
    expect(main.position.y).toBeCloseTo(seat.y,5);
    expect(foot()).toBeCloseTo(base,5);
    expect(root.children.filter(o=>o.visible).map(o=>o.name)).toEqual(['aero_flap_far']);
    tail.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(keep).not.toHaveBeenCalled();
  });

  it('preserves the exterior dimensions and outward analytic normals of compact fillets',()=>{
    const box=roundedBox(0.22,0.035,0.08,0.01,3);
    box.computeBoundingBox();
    const size=box.boundingBox!.getSize(new T.Vector3());
    expect(size.distanceTo(new T.Vector3(0.22,0.035,0.08))).toBeLessThan(1e-6);
    const normal=box.getAttribute('normal'),position=box.getAttribute('position');
    const n=new T.Vector3(),p=new T.Vector3();
    for(let i=0;i<normal.count;i++){
      n.fromBufferAttribute(normal,i);
      p.fromBufferAttribute(position,i);
      expect(n.length()).toBeCloseTo(1,5);
      expect(n.dot(p)).toBeGreaterThan(0);
    }
    box.dispose();
  });
});
