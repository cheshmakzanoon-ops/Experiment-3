import * as T from 'three';
import type { BikeMaterials } from './bike.ts';
import type { RiderDetail } from './rider.ts';
import { sampleProfile } from './profile-sampling.ts';
import { liveryScheme } from './car-livery.ts';
import { drawWordmark, fitHeight } from './studio/brand-atlas.ts';

/** Sections in the sprung chassis, metres. The last column is a signed
 * lateral relief for the tucked knee or the shoulder of the moulding. */
type Row = readonly [z: number, y: number, width: number, top: number, bottom: number, scallop: number];
export type RoadPanel = 'tank' | 'nose' | 'tail';

const CLASSIC_TANK: Row[] = [
  [-.159,.226,.074,.045,.039,0], [-.137,.228,.109,.06,.047,-.006],
  [-.048,.247,.139,.085,.073,-.021], [.046,.252,.164,.098,.089,-.022],
  [.147,.253,.174,.106,.098,-.012], [.247,.251,.179,.101,.097,-.004],
  [.316,.242,.166,.089,.086,0], [.369,.228,.14,.077,.067,0],
  [.409,.218,.071,.043,.041,0], [.417,.219,.04,.022,.021,0],
];
const STREET_TANK: Row[] = [
  [-.153,.219,.067,.039,.043,0], [-.124,.226,.103,.054,.044,-.003],
  [-.068,.238,.129,.071,.065,-.009], [.02,.248,.155,.092,.076,-.029],
  [.113,.258,.18,.103,.096,-.028], [.188,.257,.19,.098,.104,-.019],
  [.254,.254,.195,.088,.107,.003], [.348,.242,.179,.08,.089,.002],
  [.408,.235,.141,.076,.083,0], [.457,.233,.078,.058,.044,0],
];
const BULLET: Row[] = [
  [.535,.225,.045,.029,.037,0], [.578,.222,.108,.074,.092,0],
  [.626,.203,.154,.101,.117,0], [.693,.193,.174,.117,.125,.003],
  [.766,.179,.164,.111,.117,.004], [.832,.162,.145,.094,.098,.004],
  [.893,.148,.101,.077,.078,.001], [.923,.142,.076,.07,.068,0],
  [.931,.142,.069,.065,.065,0],
];
const CLASSIC_TAIL: Row[] = [
  [-.72,.358,.047,.046,.048,0], [-.694,.357,.084,.069,.067,0],
  [-.622,.349,.113,.082,.093,0], [-.558,.294,.121,.066,.075,0],
  [-.505,.246,.136,.036,.068,0], [-.376,.21,.134,.035,.076,0],
  [-.222,.19,.119,.033,.071,0], [-.105,.197,.096,.032,.064,0],
];
const STREET_TAIL: Row[] = [
  [-.664,.298,.047,.021,.02,0], [-.625,.279,.086,.031,.027,0],
  [-.558,.255,.112,.045,.052,.007], [-.467,.219,.129,.046,.071,.004],
  [-.376,.194,.138,.041,.078,.001], [-.222,.185,.115,.042,.071,0],
  [-.117,.187,.084,.044,.061,0],
];

const rows: Record<RoadPanel,number> = { tank: 0, nose: 170, tail: 340 };
const chart = (panel: RoadPanel, side:number, t:number, v:number) => [
  ((side > 0 ? 0 : 256)+5+246*(side > 0 ? 1-t : t))/512,
  1-(rows[panel]+5+160*v)/512,
];

/** Mirrored charts leave every race numeral and tank badge legible
 * from its own side. Reuse the entrant's 512 px number plate canvas at
 * every level, with opaque pigmented clear coat on the actual shells. */
export function roadPanelFinish(plate:T.MeshPhysicalMaterial, entrant:number, classic:boolean) {
  const family = classic ? 'classic' : 'street';
  if (plate.userData.bodyPanel === family) return plate;
  const canvas = plate.map!.image as HTMLCanvasElement;
  const c = canvas.getContext('2d')!;
  const team = liveryScheme(entrant);
  const ivory = classic ? '#e6dabd' : '#dde2df', ink = '#1b1a19';
  const accent = classic ? '#bf8d50' : team.accent;
  const badge = String(2+entrant%98).padStart(2,'0');
  plate.name = classic ? 'Enamelled classic race panels' : 'Metallic roadster body panels';
  plate.transparent = false;
  plate.depthWrite = true;
  plate.polygonOffset = false;
  plate.metalness = classic ? .08 : .24;
  plate.clearcoatRoughness = classic ? .13 : .105;
  plate.userData.bodyPanel = family;
  c.fillStyle = team.primary;
  c.fillRect(0,0,512,512);
  for(const panel of ['tank','nose','tail'] as const)
    for(const side of [1,-1]) {
      c.save();
      c.translate(side>0?0:512,rows[panel]);
      c.scale(side,1);
      c.beginPath();
      c.rect(0,0,256,170);
      c.clip();
      const word=(text:string,x:number,y:number,w:number,h:number,tint:string)=>{
        const style={weight:.2,slant:classic ? 0 : .12,tracking:.11,width:classic ? .87:1};
        c.save();
        c.translate(x,y);
        c.scale(side,1);
        c.strokeStyle=tint;
        drawWordmark(c,text,0,0,fitHeight(text,w,h,style),style);
        c.restore();
      };
      if(classic) {
        const top = panel==='tail' ? 19:12;
        c.fillStyle=ivory;
        c.fillRect(0,0,256,top);
        c.fillStyle=accent;
        c.fillRect(0,top+3,256,2.5);
        c.beginPath();
        c.moveTo(0,117);
        c.bezierCurveTo(69,127,160,101,256,110);
        c.lineTo(256,170);
        c.lineTo(0,170);
        c.closePath();
        c.fillStyle=team.secondary;
        c.fill();
        c.strokeStyle=accent;
        c.lineWidth=2;
        c.stroke();
        if(panel!=='tank') {
          const x = panel==='nose' ? 135:209, y=panel==='nose' ? 80:83;
          const rx=panel==='nose' ? 45:27, ry=panel==='nose' ? 32:30;
          c.beginPath();
          c.ellipse(x,y,rx,ry,0,0,2*Math.PI);
          c.fillStyle=ivory;
          c.fill();
          c.strokeStyle=ink;
          c.lineWidth=2.5;
          c.stroke();
          word(badge,x,y,rx*1.36,ry*1.37,ink);
        } else {
          c.beginPath();
          c.moveTo(46,61);
          c.lineTo(166,61);
          c.lineTo(149,89);
          c.lineTo(57,89);
          c.closePath();
          c.fillStyle=ivory;
          c.fill();
          c.strokeStyle=ink;
          c.lineWidth=2;
          c.stroke();
          word(team.title,105,75,87,16,ink);
          word('CR 750',105,99,56,8,ivory);
        }
      } else {
        c.fillStyle=team.secondary;
        c.beginPath();
        c.moveTo(0,127);
        c.lineTo(118,92);
        c.lineTo(175,55);
        c.lineTo(256,44);
        c.lineTo(256,170);
        c.lineTo(0,170);
        c.fill();
        c.fillStyle=accent;
        c.beginPath();
        c.moveTo(12,114);
        c.lineTo(112,89);
        c.lineTo(174,48);
        c.lineTo(245,39);
        c.lineTo(174,55);
        c.lineTo(118,92);
        c.fill();
        c.fillStyle=ivory;
        c.fillRect(0,8,256,3);
        if(panel==='tank') word(team.title,99,64,102,21,ivory);
        else if(panel==='nose') word('NR 900',108,51,102,21,ivory);
        else word(badge,196,86,43,34,ivory);
      }
      c.restore();
    }
  plate.map!.needsUpdate=true;
  return plate;
}

/** Closed loft. The chart split follows the tank spine and belly seam,
 * where the two charts have identical paint and a common normal. */
export function roadPanel(panel:RoadPanel,classic:boolean,detail:RiderDetail) {
  const profile = panel==='nose' ? BULLET : panel==='tank' ?
    classic ? CLASSIC_TANK:STREET_TANK : classic ? CLASSIC_TAIL:STREET_TAIL;
  const stations=profile.map(r=>r[0]);
  const coordinates=[1,2,3,4,5].map(k=>profile.map(r=>r[k]));
  const steps = detail==='high'? 28 : detail==='mid'? 16 : 8;
  const cols = detail==='high'? 18 : detail==='mid'? 10 : 6;
  const p:number[]=[],uv:number[]=[],index:number[]=[];
  const order = (steps+1)*(cols+1);
  for(const side of [1,-1]) {
    const offset = p.length/3;
    for(let i=0;i<=steps;i++) {
      const t=i/steps, z=T.MathUtils.lerp(stations[0],stations[stations.length-1],t);
      const [centre,width,top,bottom,relief]=coordinates.map(values=>sampleProfile(stations,values,z));
      const exponent=classic ? .94 : .70;
      for(let j=0;j<=cols;j++) {
        const v=j/cols, sine=Math.sin(Math.PI*v), c=Math.cos(Math.PI*v);
        const x=width*sine**exponent + relief*Math.exp(-(((v-.646)/.167)**2))*sine;
        const y=centre + Math.sign(c)*Math.abs(c)**exponent*(c>0?top:bottom);
        p.push(side*x,y,z);
        uv.push(...chart(panel,side,t,v));
        if(i===steps||j===cols)continue;
        const a=offset+i*(cols+1)+j,b=a+cols+1;
        if(side>0)index.push(a,b,a+1,b,b+1,a+1);
        else index.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  for(const end of [0,1]) {
    const station=profile[end*(profile.length-1)];
    for(const side of [1,-1]) {
      const centre=p.length/3;
      p.push(0,station[1],station[0]);
      uv.push(...chart(panel,side,end,.5));
      const start=(side===1?0:order)+end*steps*(cols+1);
      for(let j=0;j<cols;j++) {
        const a=start+j;
        if((side>0)===(end===0)) index.push(centre,a,a+1);
        else index.push(centre,a+1,a);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.name=(classic?'Classic ':'Street ')+panel;
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeVertexNormals();
  const n=g.getAttribute('normal');
  const a=new T.Vector3(), b=new T.Vector3();
  for(let i=0;i<=steps;i++)for(const j of [0,cols]){
    const k=i*(cols+1)+j;
    a.fromBufferAttribute(n,k).add(b.fromBufferAttribute(n,k+order)).normalize();
    n.setXYZ(k,a.x,a.y,a.z);n.setXYZ(k+order,a.x,a.y,a.z);
  }
  g.computeBoundingSphere();
  return g;
}

export function streetCheek(side:number,detail:RiderDetail) {
  const outline = [
    [.12,.179],[.189,.211],[.307,.182],[.356,.126],[.374,.027],
    [.353,-.076],[.329,-.102],[.283,-.016],[.261,.037],[.166,.079],
  ];
  const shape=new T.Shape(outline.map(([z,y])=>new T.Vector2(-z,y)));
  if(detail!=='far') for(const y of [.082,.046,.01]) {
    const slot = new T.Path();
    slot.moveTo(-.284,y+.012);
    slot.lineTo(-.347,y+.001);
    slot.lineTo(-.344,y-.013);
    slot.lineTo(-.307,y-.008);
    slot.closePath();
    shape.holes.push(slot);
  }
  const close=detail==='high';
  const g=new T.ExtrudeGeometry(shape,{
    depth:.005,bevelEnabled:close,bevelThickness:.001,bevelSize:.001,bevelSegments:1,
  }).rotateY(Math.PI*.5);
  const pos=g.getAttribute('position'),uv=g.getAttribute('uv');
  for(let i=0;i<pos.count;i++) {
    const z=pos.getZ(i),y=pos.getY(i);
    const x=.157+.028*T.MathUtils.smoothstep(y,-.01,.145)-.012*T.MathUtils.smoothstep(z,.311,.381);
    pos.setX(i,side*x+pos.getX(i)-.0025);
    const [u,v]=chart('nose',side,(z-.11)/.27,(.22-y)/.33);
    uv.setXY(i,u,v);
  }
  g.computeVertexNormals();
  return g;
}

export function roadPanels(sprung:T.Group, classic:boolean, detail:RiderDetail, m:BikeMaterials, id:number) {
  const enamel=roadPanelFinish(m.plate,id,classic);
  function attach(g:T.BufferGeometry, material:T.Material,name:string) {
    const part=new T.Mesh(g,material);
    part.name=name;
    part.castShadow=part.receiveShadow=true;
    sprung.add(part);
    return part;
  }
  const tank=roadPanel('tank',classic,detail);
  attach(tank,enamel, 'Pressed tank and knee recesses');
  attach(roadPanel('tail',classic,detail),enamel,'Shaped rear seat pan');
  if(classic) {
    attach(roadPanel('nose',true,detail),enamel,'Enamel bullet fairing');
    if(detail!=='far') for(const side of [1,-1]) {
      const path=new T.CatmullRomCurve3([
        new T.Vector3(side*.048,.193,.382),
        new T.Vector3(side*.068,.214,.483),
        new T.Vector3(side*.071,.224,.594),
      ]);
      attach(new T.TubeGeometry(path,5,.008,8),m.steel,'Fairing stay');
    }
  } else for(const side of [1,-1]) {
    attach(streetCheek(side,detail),enamel,'Radiator side duct');
    if(detail==='high')for(const [x,y,z] of [[.184,.151,.197],[.155,-.067,.334]]) {
      attach(new T.CylinderGeometry(.006,.006,.007,6).rotateZ(Math.PI/2),m.steel,'Shroud fastener')
        .position.set(side*x,y,z);
    }
  }
  return tank;
}
