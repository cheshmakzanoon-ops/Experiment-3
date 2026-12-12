import * as T from 'three';
import { expect, it } from 'vitest';
import { MotocrossAxles } from '../src/rendering/offroad/motocross-axles.ts';
import { motocrossFender } from '../src/rendering/offroad/motocross-detail.ts';
import { prepareMxFenderFlex } from '../src/rendering/offroad/mx-fender-flex.ts';
import { VEHICLES } from '../src/simulation/vehicles.ts';

for (const id of ['mx250', 'mx450', 'sm450']) {
  for (const detail of ['high', 'mid', 'far'] as const) {
    it(`${id} ${detail} keeps the front blade between both fork legs and clears the tyres at full stroke`, () => {
      const definition = VEHICLES[id], axles = MotocrossAxles.of(definition);
      const b = definition.bike!;
      const hub = new T.Vector3();
      for (const front of [true, false]) {
        const guard = motocrossFender(front, detail, id === 'mx250');
        if (detail !== 'far' && id !== 'sm450') prepareMxFenderFlex(guard, front);
        try {
          const p = guard.getAttribute('position');
          const bend = guard.morphAttributes.position?.[0];
          const halfWidth = front ? axles.frontWidth : axles.rearWidth;
          const radius = front ? b.frontWheelRadius : b.rearWheelRadius;
          let fork = Infinity, tyre = Infinity;
          for (const t of [0, 0.5, 1]) {
            if (front) hub.set(0, axles.lowerY(t * b.forkTravel), 0);
            else axles.rearHub(t * b.shockTravel, hub);
            for (let i = 0; i < p.count; i++) {
              const x = Math.abs(p.getX(i)), z = p.getZ(i);
              const y = p.getY(i) + (front ? -0.04 : 0) + (bend ? bend.getY(i) : 0);
              if (front) fork = Math.min(fork, Math.hypot(x - 0.095, z) - 0.03);
              if (x <= halfWidth) tyre = Math.min(tyre, Math.hypot(y - hub.y, z - hub.z) - radius);
            }
          }
          if (front) expect(fork).toBeGreaterThan(.001);
          expect(tyre, front ? 'front tread' : 'rear tread').toBeGreaterThan(.001);
        } finally {
          guard.dispose();
        }
      }
    });
  }
}
