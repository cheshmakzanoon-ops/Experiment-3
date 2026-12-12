import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../../core/math.ts';
import { F,H,carBase } from '../../simulation/protocol.ts';
import type { BodyFrame } from './frame.ts';
import type { ClosedSheet } from './body-sheet.ts';
import { rodGeometry } from './loft.ts';

/** Rear-deck stations in metres. Both the painted aperture and the two
 * telescoping posts are measured from the same aft datum. */
export function activeTailSeat(f: BodyFrame,s: ClosedSheet) {
  return {y:f.y(s.tail+.0015),z:f.rearAxle-s.overhang[1]+.228,x:.466};
}

const hingeOffset=.158,hingeHeight=.011;

/** Join two short hinge brackets to the stationary plane's local mesh.
 * The source remains immutable and the close assembly still uses three
 * draws. Geometry is in the unscaled, aft-positive GLB coordinate system. */
function fitHinges(main:T.Object3D,half:number) {
  const mesh=main.getObjectByName('aero_main__carbon');
  if(!(mesh instanceof T.Mesh)) return;
  const sy=main.scale.y,sz=main.scale.z;
  const pieces:T.BufferGeometry[]=[];
  for(const side of [-1,1]){
    const x=side*half;
    const hinge = new T.Vector3(x,hingeHeight,hingeOffset);
    pieces.push(
      rodGeometry(new T.Vector3(x,.003,.093),hinge,.005,8),
      new T.CylinderGeometry(.008,.008,.027,10).rotateZ(Math.PI/2).translate(...hinge.toArray()),
    );
  }
  for(const piece of pieces) piece.scale(1/main.scale.x,1/sy,1/sz);
  // Authored template, hinge shafts and journals all carry position/normal/uv.
  const result=mergeGeometries([mesh.geometry,...pieces]);
  for(const piece of pieces)piece.dispose();
  mesh.geometry=result;
  result.computeBoundingSphere();
  return result;
}

/** EH-3 road air brake. The main plane rests against the boot lid at urban
 * speeds. Dynamic pressure lifts the assembly, braking rotates the smaller
 * trailing element on its own transverse bearings. No forces are fed back
 * into the simulation. The kit owns only the modified bracket geometry. */
export class ActiveTail {
  private readonly main:T.Object3D;
  private readonly support:T.Object3D;
  private readonly flap:T.Object3D;
  private readonly distant:T.Object3D;
  private readonly hinged?:T.BufferGeometry;
  private lastTime = NaN;
  private lift = 0;
  private angle = 0;
  constructor(root:T.Group,private readonly seat: ReturnType<typeof activeTailSeat>,clone:(name:string)=>T.Object3D){
    this.main=clone('aero_main');
    this.support=clone('aero_support');
    this.flap=clone('aero_flap');
    this.distant=clone('aero_flap_far');
    this.main.scale.set(.79,.42,.67);
    this.support.scale.set(seat.x/.6,1,.74);
    this.flap.scale.set(.785,.5,.682);
    this.distant.scale.set(.79,.49,.80);
    this.main.rotation.y=this.distant.rotation.y=Math.PI;
    this.hinged=fitHinges(this.main,seat.x);
    root.add(this.main,this.support,this.flap,this.distant);
    this.pose(true);
  }
  reset(){
    this.lastTime=NaN;
    this.lift=this.angle=0;
  }
  update(frame:Float32Array,dt:number,close:boolean){
    const o=carBase(0),time=frame[H.TIME],speed=Math.abs(frame[o+F.SPEED]);
    const braking=clamp(frame[o+F.BRAKE],0,1);
    const pressure=speed*speed;
    const cruise=T.MathUtils.smoothstep(pressure,16**2,42**2);
    const stop=T.MathUtils.smoothstep(pressure,11**2,26**2)*braking;
    const lift=.147*(cruise+(1-cruise)*stop);
    const angle=.019+.081*cruise+.454*stop;
    const elapsed=time-this.lastTime;
    // A held replay never creeps. Catch a cut, time skip or rewind at its
    // new pressure instead of bringing the previous shot's pose across.
    const step=Number.isFinite(elapsed)?elapsed:dt;
    const snap=step<0 || step>.25 || (!Number.isFinite(elapsed) && !dt);
    if(snap || step>0){
      this.lift+=(lift-this.lift)*(snap?1:1-Math.exp(-step*6.5));
      this.angle+=(angle-this.angle)*(snap?1:1-Math.exp(-step*9.5));
      this.lastTime=time;
    }
    this.pose(close);
  }
  private pose(close:boolean){
    const z=this.seat.z,y=this.seat.y+this.lift;
    this.main.visible=this.flap.visible=this.support.visible=close;
    this.distant.visible=!close;
    this.main.position.set(0,y,z);
    // Hold the lower pivot below the channel floor. The asset extends
    // 156 mm below and 21 mm above its local origin. Scaling around that
    // origin alone would expose the tops through the wing at full lift.
    const postHeight=(this.lift+.093)/.177;
    this.support.position.set(0,y+.002-.021*postHeight,z);
    this.support.scale.y=postHeight;
    this.flap.position.set(0,y+hingeHeight,z-hingeOffset);
    // Pitch about the local hinge BEFORE yawing the imported asset, so
    // the trailing edge lifts into the air stream under braking.
    this.flap.rotation.set(-this.angle,Math.PI,0,'YXZ');
    this.distant.position.set(0,y+.004,z-.022);
    this.distant.rotation.set(-this.angle*.27,Math.PI,0,'YXZ');
  }
  dispose(){this.hinged?.dispose();}
}
