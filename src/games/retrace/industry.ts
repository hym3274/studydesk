import * as T from 'three';
import { Batch } from './geometry';

const iron=0x374351, trim=0x85929b, bone=0xc9c6bc, rust=0x97432a;
const amber=0xff921f,blue=0x57deff;
const tau=Math.PI*2;

function pipe(batch:Batch,points:number[][],r:number,color:number){
  const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
  batch.add(new T.TubeGeometry(path,points.length*3,r,6,false),color,0,0,0);
}

// A fractured penstock embedded in the bank, with the runner still in its housing.
export function spillway(batch:Batch,lamps:Batch,side:number,z:number){
  const x=side*22;
  const tilt=-side*.65;
  function part(g:T.BufferGeometry,color:number,depth:number){
    batch.add(g.rotateY(tilt),color,x+Math.sin(tilt)*depth,6.7,z+Math.cos(tilt)*depth);
  }
  part(new T.CylinderGeometry(9.7,10.7,13,28).rotateX(Math.PI/2),iron,-4);
  part(new T.CircleGeometry(9.66,32),0x121c22,2.58);
  for(let i=0;i<4;i++){
    const r=7.2+i*.82;
    part(new T.TorusGeometry(r,i%2?.26:.6,6,32,i===3?5.4:tau),[trim,iron,rust,bone][i]!,3+i*.29);
  }
  for(let i=0;i<24;i++){
    const a=tau*i/24;
    part(new T.BoxGeometry(.46,.71,.42).translate(0,8.44,0).rotateZ(a),trim,4.08);
    if(i%2===1 || i===4 || i===6) continue;
    const blade=new T.BoxGeometry(1.81,6.3,.37).rotateY(.52).rotateZ(.29).translate(0,3.5,0).rotateZ(a);
    part(blade,i%3===1?0x6a5549:0x51616b,3.26);
  }
  part(new T.CylinderGeometry(1.3,2.1,2.7,14).rotateX(Math.PI/2),rust,4.2);
  part(new T.TorusGeometry(1.34,.2,6,18),trim,5.55);
  // Orange safety rails, the inner stationary vanes and the remains
  // of a service stair make the diameter of the broken runner readable.
  for(let j=0;j<36;j++){
    const a=j*tau/36;
    part(new T.BoxGeometry(.26,2.32,.45).rotateY(.52).translate(0,5.97,0).rotateZ(a),0x354856,2.93);
    if(j%6===2) continue;
    part(new T.BoxGeometry(.19,.66,.31).translate(0,9.79,0).rotateZ(a),0xab7543,4.05);
    if(j%3===1 && Math.cos(a)>.15){
      lamps.add(new T.BoxGeometry(.33,.12,.21).translate(0,9.8,0).rotateZ(a).rotateY(tilt),amber,
        x+Math.sin(tilt)*4.24,6.7,z+Math.cos(tilt)*4.24);
    }
  }
  for(let j=0;j<3;j++){
    const r=2.45+j*2.11;
    part(new T.TorusGeometry(r,.08,4,28),0x403835,2.91);
  }
  const lip=z+(side<0?69:-40);
  for(const offset of [-1,1]){
    const dz=lip+offset*5;
    batch.box(iron,side*21.5,6.19,dz,4,15,1.2);
    batch.box(rust,side*21.5,13.8,dz,4.2,.7,1.3);
    batch.box(bone,side*21.5,12.8,dz,4.2,.82,1.3);
    lamps.box(amber,side*19.29,13.84,dz,.3,.19,.62);
  }
  batch.box(iron,side*22,7,lip,2.2,12,11);
  batch.box(trim,side*22,13.41,lip,3.57,.56,11.5);
  for(let k=0;k<13;k++) batch.box(0xcb752a,side*20.38,14.1,lip+k*.88-5.25,.074,1.23,.073);
  batch.box(0xc36a22,side*20.38,14.65,lip,.116,.116,10.8);
  for(let i=0;i<3;i++){
    const offset=i*1.25;
    pipe(batch,[[side*(29+offset),0,z-16],[side*(27+offset),13,z-10],
      [side*(23+offset),16,z],[side*(16+offset),12,z+6],[side*(14+offset),-1,z+12]],.44,i===1?rust:trim);
  }
  batch.add(new T.BoxGeometry(5,28,7).rotateZ(-side*.13),0x565e60,side*29,12,z-2);
  for(const y of [15,21,24]) batch.box(rust,side*29,y,z-2,6.4,1.24,8);
  for(const offset of [-1,1]){
    pipe(batch,[[side*30,25,z-2+offset],[side*24,15,z+9],[side*21,9,z+20],[side*18,10,z+29]],.09,iron);
    lamps.box(amber,side*29+offset*1.4,26,z+1,.38,.41,.38);
  }
  batch.add(new T.BoxGeometry(.8,14,1.2).rotateZ(side*.33),iron,side*19,5,z+29);
}

// Large industrial bucket wheel, built once. The two sides share geometry.
export function excavator(){
  const group=new T.Group(), frame=new Batch(),lights=new Batch();
  for(const side of [-1,1]){
    frame.add(new T.TorusGeometry(8.5,.46,6,32),trim,0,0,side*.94);
    frame.add(new T.TorusGeometry(7,.47,6,32),iron,0,0,side*.94);
    lights.add(new T.TorusGeometry(7.49,.088,4,36),amber,0,0,side*.94);
  }
  frame.add(new T.CylinderGeometry(2.6,2.6,3.1,18).rotateX(Math.PI/2),iron,0,0,0);
  // Recessed bearing and a bolted inspection cover on the service side.
  const hub=(r:number,d:number,z:number,color:number)=>
    frame.add(new T.CylinderGeometry(r,r,d,24).rotateX(Math.PI/2),color,0,0,z);
  hub(2.27,.33,1.61,trim);
  hub(1.84,.4,1.76,0x182131);
  hub(1.43,.39,1.93,0xc0782c);
  hub(1.08,.26,2.08,iron);
  hub(.69,.19,2.25,0x202630);
  frame.add(new T.TorusGeometry(.87,.052,5,24),bone,0,0,2.23);
  for(const r of [3.53,5.94])
    frame.add(new T.TorusGeometry(r,.12,5,32),iron,0,0,.69);
  for(let i=0;i<16;i++){
    const a=tau*i/16;
    const spoke=(w:number,h:number,d:number,r:number,color:number,slope=0)=>
      frame.add(new T.BoxGeometry(w,h,d).rotateZ(slope).translate(0,r,0).rotateZ(a),color,0,0,0);
    const detail=(color:number,w:number,h:number,d:number,r:number,z:number,slope=0)=>
      frame.add(new T.BoxGeometry(w,h,d).rotateZ(slope).translate(0,r,z).rotateZ(a),color,0,0,0);
    frame.add(new T.CylinderGeometry(.127,.127,.15,6).rotateX(Math.PI/2),bone,-2.05*Math.sin(a),2.05*Math.cos(a),1.81);
    if(i%2===0){
      spoke(.9,5.35,1.5,4.44,trim,.18);
      detail(iron,.56,4.93,.1,4.44,.78,.18);
      detail(0x172436,.29,4.6,.12,4.44,.82,.18);
      detail(0xcf8d38,.76,.45,.16,5.72,.89,.18);
    }else spoke(.18,5.27,.35,4.46,iron,-.47);
    detail(iron,.44,1.63,.29,7.79,1.18,.66);
    spoke(.5,1.93,2,7.79,0x915628);
    spoke(2.32,1.58,2.7,9.4,0xca7620,.38);
    spoke(2.47,.33,2.8,10.17,0xe6d2a7,.38);
    detail(iron,1.82,.89,.15,9.43,1.36,.38);
    detail(0x161d27,1.44,.63,.15,9.47,1.46,.38);
    detail(0xe8bb75,.38,.82,.21,10.28,.86,.38);
    lights.add(new T.BoxGeometry(.47,.12,.11).rotateZ(.38).translate(0,9.4,0).rotateZ(a),amber,0,0,1.56);
  }
  const mesh=frame.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.49}));
  mesh.receiveShadow=true;
  group.add(mesh,lights.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2.7,2.1,1.4)})));
  group.name='bucket-wheel';
  return group;
}

export function miningRig(batch:Batch,lamps:Batch,side:number,z:number,rotor:T.Group) {
  const x=side*25;
  rotor.position.set(x,10,z);
  rotor.rotation.order='YXZ';
  rotor.rotation.y=-side*.72;
  batch.add(new T.BoxGeometry(26,3,5).rotateZ(side*.53),iron,side*36,16,z-3);
  for(let i=0;i<9;i++){
    const height=11.6+i*1.47;
    batch.add(new T.BoxGeometry(.49,4,3.5).rotateZ(side*(i%2?1.29:-.31)),trim,side*(25+i*2.5),height,z-3);
    lamps.box(amber,side*(25+i*2.5),height-1,z-.43,.6,.26,.11);
  }
  batch.box(0x292d3d,side*44,11,z-3,7,26,10);
  batch.box(0xf5a642,side*44,24,z-3,9,1.2,11);
  batch.box(bone,side*44,26,z-3,8,3,10);
  lamps.box(blue,side*44,26,z-3,8.1,1,10.1);
  // A pressurised dome behind each mine and lit access galleries.
  const cx=side*55,cz=z+28;
  batch.add(new T.CylinderGeometry(18,21,19,24),iron,cx,8,cz);
  for(let i=0;i<3;i++){
    lamps.add(new T.CylinderGeometry(18.86-i*.34,18.91-i*.34,.31,24),i===1?blue:amber,cx,13+i*1.9,cz);
  }
  batch.add(new T.SphereGeometry(16,24,10,0,tau,0,Math.PI/2),0x426485,cx,17,cz);
  for(let j=0;j<10;j++){
    const arch=new T.TorusGeometry(16.1,.21,5,24,Math.PI).rotateY(Math.PI*j/10);
    batch.add(arch,bone,cx,17,cz);
  }
  for(let j=0;j<4;j++){
    const h=3+j*3;
    batch.add(new T.TorusGeometry(Math.sqrt(256-h*h),.16,5,30).rotateX(Math.PI/2),trim,cx,17+h,cz);
  }
}
