import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { StartFinishVenue, seatDetail } from '../src/rendering/start-finish-venue.ts';
import { CrowdCluster } from '../src/rendering/crowd.ts';
import { ShadowProxies } from '../src/rendering/shadow-proxies.ts';
import { AUREL } from '../src/simulation/circuits.ts';
import { Track } from '../src/simulation/track.ts';

describe('Seating in race cameras and secondary passes', () => {
  it('measures the closest shell of a rotated stand and loans detail to the mirrors', () => {
    const venue = new StartFinishVenue(new Track('clear', false, undefined, AUREL));
    const root = new T.Group();
    root.position.set(-300, 8, 217);
    root.rotation.y = 0.85;
    const offsets = [8, 46].map((z) => new T.Matrix4().makeTranslation(3, 1, z));
    venue.seats(
      root,
      { s: 55, side: 1, length: 96 },
      offsets,
      [new T.Color(), new T.Color()],
      new T.MeshStandardMaterial(),
    );
    const levels = venue.roots[0].children;
    const active = () => levels.filter((x) => x.visible).map((x) => x.children[0].name);
    const frame = new Float32Array();
    const camera = new T.PerspectiveCamera(58, 16 / 9);
    const eye = (x: number) => camera.position.copy(root.localToWorld(new T.Vector3(3 - x, 1, 46)));
    eye(14);
    venue.update(frame, camera);
    expect(active()).toEqual(['seat_near']);
    venue.showFeedDetail(camera, 128);
    expect(active()).toEqual(['seat_far']);
    venue.restoreFeedDetail();
    expect(active()).toEqual(['seat_near']);
    eye(26);
    venue.update(frame, camera);
    expect(active()).toEqual(['seat_mid']);
    const shadows = new ShadowProxies();
    shadows.shadowSubstitutes = () => venue.shadowSubstitutes();
    // A GPU error during a shadow pass must restore the borrowed detail.
    expect(() =>
      shadows.withCasters(() => {
        expect(levels[1].children[0].castShadow).toBe(false);
        expect(levels[2].visible).toBe(true);
        throw new Error('test pass interrupted');
      }),
    ).toThrow('test pass interrupted');
    expect(active()).toEqual(['seat_mid']);
    expect(levels[1].children[0].castShadow).toBe(true);
    eye(23);
    venue.update(frame, camera);
    expect(active()).toEqual(['seat_mid']);
    venue.update(frame, camera, false, 2160);
    expect(active()).toEqual(['seat_near']);
    eye(95);
    venue.update(frame, camera);
    expect(active()).toEqual(['seat_far']);
    camera.fov = 18;
    venue.update(frame, camera);
    expect(active()).toEqual(['seat_mid']);
    expect(() => seatDetail(5, 0)).toThrow();
  });

  it.each(['formula', 'gp'])(
    'keeps each %s fan in exactly one colour and shadow draw across blends',
    (kind) => {
      const seats = Array.from({ length: 120 }, (_, i) =>
        new T.Matrix4().makeTranslation(0, 0, (i - 59.5) / 2),
      );
      const cluster = new CrowdCluster(
        seats,
        seats.map((_, i) => new T.Color(i / 120, 0, 0)),
        361,
        new T.MeshStandardMaterial(),
        undefined,
        kind === 'gp' ? 1 : 0,
        false,
        kind === 'formula' ? 1 : 0,
      );
      const scene = new T.Scene();
      scene.add(cluster.root);
      const proxy = new ShadowProxies();
      proxy.shadowSubstitutes = () => cluster.shadowSubstitutes();
      const snapshot = () =>
        cluster.levels.map((m, i) => [
          m.count,
          m.visible,
          m.castShadow,
          ...cluster.lodRanges[i].toArray(),
        ]);
      const drawn = (shadows = false) => {
        const ids: number[] = [];
        cluster.levels.forEach((mesh, i) => {
          if (!mesh.visible || (shadows && !mesh.castShadow)) return;
          const phase = mesh.geometry.getAttribute('spectatorPhase');
          const range = cluster.lodRanges[i];
          for (let j = 0; j < mesh.count; j++) {
            const rank = phase.getX(j) / (Math.PI * 2);
            if (rank >= range.x && rank < range.y) {
              const id = Math.round(mesh.instanceColor!.getX(j) * 120);
              expect(mesh.instanceMatrix.array[j * 16 + 14]).toBe((id - 59.5) / 2);
              ids.push(id);
            }
          }
        });
        return ids.sort((a, b) => a - b);
      };
      const all = seats.map((_, i) => i);
      for (const x of [12, 42, 52, 57.5, 100, 230, 251, 50]) {
        cluster.update(
          1,
          new T.Vector3(x, 0, 0),
          0,
          undefined,
          58,
          16 / 9,
          kind === 'gp',
          1080,
          kind === 'formula',
        );
        expect(drawn()).toEqual(all);
        const before = snapshot();
        proxy.withCasters(() => {
          expect(cluster.levels.filter((m) => m.visible && m.castShadow)).toHaveLength(1);
          expect(drawn(true)).toEqual(all);
        });
        expect(snapshot()).toEqual(before);
      }
    },
  );
});
