import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { compactChainLoop } from '../src/rendering/gp-chain-drive.ts';
import { GpRiderPosture } from '../src/rendering/gp-rider-posture.ts';
import { roadRiderFit } from '../src/rendering/road-rider-fit.ts';
import { roadSaddle, sportStopLens } from '../src/rendering/road-saddle.ts';
import { roadSwingarm } from '../src/rendering/road-swingarm.ts';
import { ROAD_SWINGARM_PIVOT } from '../src/rendering/road-bike-pose.ts';
import { VEHICLES } from '../src/simulation/vehicles.ts';
import { measureChainEnvelope } from './gp-chain-envelope.ts';

const road = ['sbk1000', 'ss600', 'nr900', 'cr750'];

describe('Road motorcycle rear structure', () => {
  it.each(road)('%s leaves both loaded chain runs clear of the rear fork and guard', id => {
    const bike = VEHICLES[id];
    const b = bike.bike!;
    const frame = roadRiderFit(bike.classId)!.shell;
    const [,y,z] = ROAD_SWINGARM_PIVOT;
    const arm = Math.hypot(b.rearWheelRadius - b.cgHeight - y,b.cgToRear + z);
    const physical = new T.MeshPhysicalMaterial(), standard = new T.MeshStandardMaterial();
    const structure = roadSwingarm(arm,frame,'high',{
      aluminium: physical, carbon: physical, wheel: physical, steel: standard, dark: standard,
    });
    try {
      for (const load of [-1,0,1]) {
        const test = measureChainEnvelope(structure,arm,load);
        expect(test.intersections).toBe(0);
        expect(test.insideSamples).toBe(0);
      }
    } finally {
      structure.traverse(object => { if (object instanceof T.Mesh) object.geometry.dispose(); });
      physical.dispose();
      standard.dispose();
    }
  });
  it('closes the medium chain around both axles without open or duplicated edges', () => {
    const arm = .555, chain = compactChainLoop(arm);
    const idx = chain.getIndex()!, edges = new Set<number>();
    const p = chain.getAttribute('position');
    try {
      for (let i = 0; i < idx.count; i++) {
        const a = idx.getX(i), b = idx.getX(i%3 === 2 ? i - 2 : i + 1);
        expect(a).not.toBe(b);
        edges.add(a * p.count + b);
      }
      expect(edges.size).toBe(idx.count);
      for (const key of edges) expect(edges.has(key % p.count * p.count + Math.floor(key / p.count))).toBe(true);
      chain.computeBoundingBox();
      expect(chain.boundingBox!.min.z).toBeLessThan(-arm - .106);
      expect(chain.boundingBox!.max.z).toBeGreaterThan(.045);
      expect(idx.count/3).toBeLessThan(300);
    } finally {
      chain.dispose();
    }
  });
  it.each([false,true])('places the hips over a closed cushion (classic %s)', classic => {
    const fit = roadRiderFit(classic ? 'classic-bike' : 'road-bike')!;
    const material = new T.MeshBasicMaterial();
    for (const detail of ['high','mid','far'] as const) {
      const saddle = new T.Mesh(roadSaddle(classic,detail),material);
      try {
        for (const z of [fit.hipZ - .055,fit.hipZ,fit.hipZ + .045]) {
          const ray = new T.Raycaster(new T.Vector3(0,fit.hipHeight,z),new T.Vector3(0,-1,0));
          const cushion = ray.intersectObject(saddle)[0];
          expect(cushion).toBeDefined();
          expect(cushion.distance).toBeGreaterThan(.065);
          expect(cushion.distance).toBeLessThan(.116);
        }
      } finally {
        saddle.geometry.dispose();
      }
    }
    material.dispose();
  });
  it('aims both shaped stop optics backwards, preserving the central split', () => {
    const mat = new T.MeshBasicMaterial();
    for (const high of [true,false]) {
      const lamp = new T.Mesh(sportStopLens(high),mat);
      try {
        const ray = new T.Raycaster(new T.Vector3(0,0,-1),new T.Vector3(0,0,1));
        expect(ray.intersectObject(lamp)).toHaveLength(0);
        for (const x of [-.019,.019]) {
          ray.ray.origin.x = x;
          const hit = ray.intersectObject(lamp)[0];
          expect(hit).toBeDefined();
          expect(hit.face!.normal.z).toBeLessThan(-.8);
        }
      } finally {
        lamp.geometry.dispose();
      }
    }
    mat.dispose();
  });
});

describe('Paved-circuit rider fit', () => {
  it.each(road)('%s braces, tucks and steps across the saddle with both feet engaged', id => {
    const fit = roadRiderFit(VEHICLES[id].classId)!;
    const seat = new T.Vector3(0,fit.hipHeight,fit.hipZ);
    const pose = {steer:0,speed:39,lean:.1,offset:fit.hang*.8,braking:1,gLong:-1.06,tuck:0};
    const riding = new GpRiderPosture();
    riding.solve(pose,seat,fit);
    expect(riding.brakeLeg).toEqual([0,0]);
    expect(riding.chestAngles.x).toBeCloseTo(fit.brace);
    const brace = riding.chestAngles.x;
    riding.solve({...pose, lean:.75, offset:fit.hang, braking:0, gLong:0, tuck:1},seat,fit);
    expect(riding.chestAngles.x).toBeGreaterThan(brace+.28);
    expect(riding.pelvis.x).toBeGreaterThan(.09);
    expect(riding.inside[0]).toBeGreaterThan(.9);
    expect(riding.inside[1]).toBe(0);
    riding.solve({...pose, lean:-.75, offset:-fit.hang, braking:0, gLong:0, tuck:1},seat,fit);
    expect(riding.inside[1]).toBeGreaterThan(.9);
    expect(riding.pelvis.x).toBeLessThan(-.09);
  });
});
