import { expect, it } from 'vitest';
import { MxFieldCover } from '../src/rendering/offroad/mx-field-cover.ts';
import { mxRidgeGroves } from '../src/rendering/offroad/mx-ridge-groves.ts';
import { valleyRidgeBackdrop } from '../src/rendering/venue-kit/terrain.ts';
import { rigTrack } from '../src/simulation/offroad/jump-rig.ts';

it('frames the low saddle behind the gate and places the canopy shade under the submitted groves', () => {
  const track = rigTrack('valley-ridge-mx'), cover = new MxFieldCover(track);
  const cx = track.points.reduce((s, p) => s + p.x, 0) / track.points.length;
  const cz = track.points.reduce((s, p) => s + p.z, 0) / track.points.length;
  const image = cover.texture.image;
  const bounds = cover.groveBounds;
  try {
    let weakest = 255, count = 0;
    mxRidgeGroves(false, (x, z) => {
      const u = Math.floor((cx + x - bounds.x) * bounds.z * image.width);
      const v = Math.floor((cz + z - bounds.y) * bounds.w * image.height);
      weakest = Math.min(weakest, image.data[(u + v * image.width) * 4 + 3]);
      count++;
    });
    expect(count).toBeGreaterThan(100);
    expect(weakest).toBeGreaterThan(152);
    const saddle = valleyRidgeBackdrop(900, 0);
    expect(valleyRidgeBackdrop(509, 0) - saddle).toBeGreaterThan(19);
    expect(valleyRidgeBackdrop(1580, 0) - saddle).toBeGreaterThan(180);
    expect(valleyRidgeBackdrop(0, -1320) - saddle).toBeGreaterThan(180);
  } finally {
    cover.texture.dispose();
  }
});
