import * as T from 'three';
import { clamp, Random } from '../../core/math.ts';
import { trackPoint, type Track } from '../../simulation/track.ts';
import { offroadCourse } from '../../simulation/offroad/venues.ts';
import { chainShaderHook, injectAfter, injectDeclarations } from '../studio/shader-hooks.ts';
import { mxRidgeGroves } from './mx-ridge-groves.ts';

const SIZE = 256;

/** One shared, mipmapped plan of the outdoor event grounds. The public side
 * of a spectator berm gets a walked verge, the service side keeps two wheel
 * tracks with grass between. Both stop short of adjacent racing lanes. */
export class MxFieldCover {
  readonly texture: T.DataTexture;
  readonly bounds: T.Vector4;
  readonly groveBounds: T.Vector4;
  private users = 0;

  constructor(track: Track) {
    let minX = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxZ = -Infinity;
    for (const p of track.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const border = 40,
      spanX = maxX - minX + 2 * border,
      spanZ = maxZ - minZ + 2 * border;
    minX -= border;
    minZ -= border;
    this.bounds = new T.Vector4(minX, minZ, 1 / spanX, 1 / spanZ);
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i + 2] = 108;
    }
    const scaleX = SIZE / spanX,
      scaleZ = SIZE / spanZ;
    // Pack the eastern spur's canopy shade into the spare alpha plane.
    // Its larger footprint has a separate metre scale from the venue plan.
    const centreX = track.points.reduce((s, p) => s + p.x, 0) / track.points.length;
    const centreZ = track.points.reduce((s, p) => s + p.z, 0) / track.points.length;
    this.groveBounds = new T.Vector4(centreX + 204, centreZ - 500, 1 / 532, 1 / 1000);
    const stamp = (
      x: number,
      z: number,
      rx: number,
      rz: number,
      channel: number,
      value: number,
    ) => {
      const grove = channel === 3;
      const sx = grove ? this.groveBounds.z * SIZE : scaleX;
      const sz = grove ? this.groveBounds.w * SIZE : scaleZ;
      const u = (x - (grove ? this.groveBounds.x : minX)) * sx - 0.5,
        v = (z - (grove ? this.groveBounds.y : minZ)) * sz - 0.5;
      const du = rx * sx, dv = rz * sz;
      for (let j = Math.max(0, Math.floor(v - dv)); j <= Math.min(SIZE - 1, v + dv); j++)
        for (let i = Math.max(0, Math.floor(u - du)); i <= Math.min(SIZE - 1, u + du); i++) {
          const r2 = ((i - u) / du) ** 2 + ((j - v) / dv) ** 2;
          if (r2 >= 1) continue;
          const k = (j * SIZE + i) * 4 + channel;
          if (channel === 2) data[k] = clamp(data[k] + value * (1 - r2) ** 2, 0, 255);
          else data[k] = Math.max(data[k], Math.round(value * (1 - r2) ** 0.65));
        }
    };
    mxRidgeGroves(false, (x, z, pine, height) => {
      const crown = height * (pine ? 0.45 : 0.62);
      const gx = x + centreX, gz = z + centreZ;
      stamp(gx, gz, crown, crown, 3, 248);
      stamp(gx - crown, gz, 2.6 * crown, 3.5 * crown, 3, 166);
      stamp(gx - 1.8 * crown, gz + crown, 3.4 * crown, 2.6 * crown, 3, 132);
    });
    // Broad patches of cut and uncut pasture survive at spectator distance.
    // Each patch has soft boundaries and a deterministic, irregular neighbour.
    const rng = new Random(56279);
    for (let n = 0; n < 420; n++) {
      const x = minX + rng.next() * spanX,
        z = minZ + rng.next() * spanZ;
      const width = 2 + rng.next() * 13,
        length = 3 + rng.next() * 18;
      const value = (rng.next() - 0.46) * 185;
      stamp(x, z, width, length, 2, value);
      stamp(x + width * 0.6, z - length * 0.34, width * 0.8, length * 0.72, 2, value * 0.64);
    }
    const course = offroadCourse(track.circuit),
      p = trackPoint(),
      nearest = trackPoint();
    if (course)
      for (const [n, berm] of course.spec.berms.entries()) {
        if (berm.side === undefined) continue;
        const publicSide = n === 0 || n === 3;
        const side = berm.side,
          start = berm.from - (publicSide ? 34 : 12),
          end = berm.to + (publicSide ? 18 : 10);
        for (let s = start; s <= end; s += 0.55) {
          track.at(s, p);
          const along = s - start;
          const strength = Math.min(1, along / 4, (end - s) / 4);
          const setback =
            (publicSide ? 7.8 : 5.5) +
            1.1 * Math.sin(along * 0.075 + n) +
            0.7 * Math.sin(along * 0.21);
          const offset = track.boundaryAt(p, side) + setback;
          const x = p.x + side * p.nx * offset,
            z = p.z + side * p.nz * offset;
          const closest = track.nearest(x, z, nearest);
          if (Math.abs(closest) < track.boundaryAt(nearest, Math.sign(closest)) + 2.4) continue;
          if (publicSide) stamp(x, z, 2.45, 2.45, 0, 182 * strength);
          else {
            stamp(x, z, 1.9, 1.9, 0, 47 * strength);
            for (const tread of [-0.84, 0.84])
              stamp(x + p.nx * tread, z + p.nz * tread, 0.67, 0.67, 1, 208 * strength);
          }
        }
      }
    this.texture = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat);
    this.texture.name = 'Valley Ridge pasture and access trails';
    this.texture.minFilter = T.LinearMipmapLinearFilter;
    this.texture.magFilter = T.LinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.needsUpdate = true;
  }

  install(material: T.MeshStandardMaterial) {
    const installed = chainShaderHook(material, 'mx-valley-field-cover-v1', (shader) => {
      shader.uniforms.mxFieldCover = { value: this.texture };
      shader.uniforms.mxFieldBounds = { value: this.bounds };
      shader.uniforms.mxGroveBounds = { value: this.groveBounds };
      injectDeclarations(
        shader,
        'common',
        'uniform sampler2D mxFieldCover; uniform vec4 mxFieldBounds, mxGroveBounds;',
        'fragment',
      );
      injectAfter(
        shader,
        'map_fragment',
        `
        vec2 mxFieldUv = (vFinishWorld.xz - mxFieldBounds.xy) * mxFieldBounds.zw;
        vec2 mxEdge = min(mxFieldUv, 1.0 - mxFieldUv);
        float mxInside = smoothstep(0.0, 0.025, min(mxEdge.x, mxEdge.y));
        vec3 mxField = texture2D(mxFieldCover, mxFieldUv).rgb;
        float mxGrowth = mix(0.45, mxField.b, mxInside);
        diffuseColor.rgb *= mix(vec3(0.68,0.83,0.68), vec3(1.22,1.10,0.85), mxGrowth);
        float mxWear = max(mxField.r, mxField.g) * mxInside;
        float mxEarth = 0.82 + 0.38 * finishFilteredNoise(vFinishWorld.xz * 1.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.205,0.136,0.077)*mxEarth, mxWear*0.82);
        vec2 mxGroves = (vFinishWorld.xz - mxGroveBounds.xy) * mxGroveBounds.zw;
        vec2 mxGroveEdge = min(mxGroves, 1.0 - mxGroves);
        float mxShade = texture2D(mxFieldCover, mxGroves).a *
          smoothstep(0.0, 0.04, min(mxGroveEdge.x, mxGroveEdge.y));
        float mxLeaves = finishFilteredNoise(vFinishWorld.xz * 0.29);
        float mxThicket = smoothstep(0.02, 0.87, mxShade * (0.65 + 0.98 * mxLeaves));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.031, 0.048, 0.025) *
          (0.58 + 0.78 * mxLeaves), mxThicket);
        diffuseColor.rgb *= 1.0 - 0.56 * smoothstep(0.57, 0.96, mxShade);
      `,
        'fragment',
      );
    });
    if (!installed) return;
    this.users++;
    const release = () => {
      material.removeEventListener('dispose', release);
      if (--this.users === 0) this.texture.dispose();
    };
    material.addEventListener('dispose', release);
  }
}
