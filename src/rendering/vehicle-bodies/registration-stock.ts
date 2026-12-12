import * as T from 'three';
import { wordmarkGlyph } from '../studio/brand-atlas.ts';
export const IDS = ['eh3', 'sc7', 'rh3', 'rs5', 'rm8', 'rg63', 'rp6', 'rr4', 'lx12', 'rd2'];
export const W = 128,
  H = 32,
  SIZE = 256;
// Original Solvane fleet registrations. Two locality letters and four
// digits distinguish a plate from the adjacent model or series badge.
const NUMBERS = ['SY 3821','BV 7916','PM 2653','GL 4952','DM 8254','TC 6079','AR 6178','BA 4239','KL 1247','NP 2096'];
let printed: T.MeshStandardMaterial | undefined;

/** A single mipmapped stock sheet for the whole road grid. Each registration
 * is drawn once at startup, including in a renderer without a DOM canvas. */
export function registrationStock() {
  if (printed) return printed;
  const data = new Uint8Array(SIZE * SIZE * 4);
  IDS.forEach((_, i) => {
    const ox = (i % 2) * W,
      oy = Math.floor(i / 2) * H;
    const dot = (x: number, y: number, rgb: number) => {
      const off = ((oy + H - 1 - y) * SIZE + ox + x) * 4;
      data[off] = rgb >>> 16;
      data[off + 1] = rgb >>> 8;
      data[off + 2] = rgb;
      data[off + 3] = 255;
    };
    const dark = 0x263533,
      band = 0x245d61,
      paper = 0xeee9d9;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const border = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
        dot(x, y, border ? 0xb7b8a9 : x < 18 ? band : paper);
      }
    // Rasterise the continuous strokes in the existing atlas. Distance
    // coverage rounds corners and keeps the diagonal edges subpixel clean.
    const letter = (c:string, x:number,y:number,w:number,h:number,r:number, color:number)=>{
      const glyph=wordmarkGlyph(c);
      const x0=Math.floor(x-r), y0=Math.floor(y-r);
      for(let j=y0;j<=Math.ceil(y+h+r);j++) for(let k=x0;k<=Math.ceil(x+w+r);k++){
        let distance=Infinity;
        for(const stroke of glyph.s) for(let i=1;i<stroke.length;i++){
          const [u,v]=stroke[i-1],[a,b]=stroke[i];
          const dx=(a-u)*w,dy=(v-b)*h;
          const px=k+0.5-x-u*w,py=j+0.5-y-(1-v)*h;
          const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
          distance=Math.min(distance,Math.hypot(px-t*dx,py-t*dy));
        }
        const alpha=Math.min(1,r+0.5-distance);
        if(alpha<=0) continue;
        const off=((oy+H-1-j)*SIZE+ox+k)*4;
        for(let c=0;c<3;c++){
          const base=data[off+c];
          data[off+c]=Math.round(base+alpha*(((color>>>(16-8*c))&255)-base));
        }
      }
    };
    // Solvane Coast monogram above a two-tone coastal horizon.
    letter('S', 4, 7, 4, 6, 0.65, paper);
    letter('C', 10, 7, 4, 6, 0.65, paper);
    for (let x = 3; x < 16; x++) {
      dot(x, 21 - Math.round(3 * Math.sin((Math.PI * (x - 3)) / 12)), 0xd7b46d);
      dot(x, 23, 0xb5d4c5);
    }
    let x=26;
    for(const c of NUMBERS[i]){
      if(c===' '){
        x+=4;
        continue;
      }
      letter(c,x,6.6,10,18.8,1.67,dark);
      x+=15.5;
    }
    // Enamel swage and the two recessed retaining screws.
    for(let x=19;x<126;x++){
      dot(x,2,0xd7d7c9);
      dot(x,29,0xc9c8b5);
    }
    for(const x of [20,123]) for(let y=14;y<18;y++)
      for(let j=-1;j<=1;j++) dot(x+j,y,y===14?0xbbb7a9:y===17?0x726e66:j===0?0x726e66:0xdbd8c8);
  });
  const texture = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat);
  texture.name = 'Solvane Coast registration stock';
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  printed = new T.MeshStandardMaterial({ map: texture, roughness: 0.42, metalness: 0.12 });
  printed.name = 'Solvane registration enamel';
  return printed;
}
