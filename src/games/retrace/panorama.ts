import * as T from 'three';
import { buildEnemy } from './actors';
import { Batch, halo, randomSequence } from './geometry';
import { escort } from './cinematics';
import { crown } from './infrastructure';
import { glassFacade } from './landscape';
import { smooth } from './transit';

export function lookAround(seconds:number){
  return smooth(.53,1.91,seconds)-2*smooth(2.05,3.99,seconds)+smooth(4.15,5.56,seconds);
}

// The residential side of the estuary curves away from the old lighthouse.
// The height of the seawall and service lights give scale to the flight deck.
function breakwater(){
  const shore=new T.Group(),blocks=new Batch(),glass=new Batch();
  const beacons=new Batch(),windows=new Batch(),stones=new Batch();
  const random=randomSequence(137);
  crown(blocks,glass,beacons,1,-134);
  for(let i=0;i<28;i++){
    const x=21+i*4.65,z=-112-36*Math.sin(i*.118);
    const yaw=.69*Math.cos(i*.118);
    const part=(w:number,h:number,d:number)=>new T.BoxGeometry(w,h,d).rotateY(yaw);
    const raised=3.8+Math.sin(i*.48);
    blocks.add(part(7,raised,15),0x45576e,x,raised/2-.48,z);
    blocks.add(part(7,.3,15.6),0xbdc2c6,x,raised-.5,z);
    beacons.box(i%5?0x9ef1ff:0xff8341,x+7.5*Math.sin(yaw),raised-.15,z+7.5*Math.cos(yaw),.53,.28,.42);
    if(i>4){
      const y=5+random()*17+Math.sin(i*.31)*5;
      glass.box(0x556979,x,y/2,z-4,4.38,y,9.1);
      blocks.box(0x344657,x,y,z-4,4.68,.6,9.6);
      if(i<17){
        const h=25+random()*38;
        glass.box(0x384761,x,h/2,z-22,5.8,h,11);
        blocks.box(0xc3c0ad,x,h-.4,z-22,6.8,1,11.6);
        beacons.box(0xe2ae62,x,h-1.3,z-22,6.2,.18,11.3);
      }
      for(let j=0;j<5;j++){
        windows.box(j%3?0xffb656:0xffdf91,x+1.52*(random()-.5),y-1-j*.71,z+.65,1+random()*2,.36,.22);
      }
    }
    for(let j=0;j<3;j++){
      const r=2.1+random()*3;
      stones.add(new T.DodecahedronGeometry(r,0).rotateZ(random()).scale(1.2,.7,1.55),
        j===0?0x7e5041:0x5e463e,x+random()*4,0,z+8+random()*4);
    }
  }
  // A tapering spur of the red headland, with the wind farm offshore.
  const blades=new Batch(),fans=new T.Group();
  for(let j=0;j<3;j++){
    const a=j*2*Math.PI/3;
    blades.add(new T.CylinderGeometry(.05,.52,9.6,5).translate(0,5,0).rotateZ(a),0xe3edf6,0,0,0);
    blades.add(new T.BoxGeometry(.16,.84,.16).translate(0,9.42,0).rotateZ(a),0xe95937,0,0,0);
  }
  blades.add(new T.SphereGeometry(.8,8,5),0xedf1f4,0,0,0);
  const rotor=blades.mesh(new T.MeshStandardMaterial({vertexColors:true}));
  for(let i=0;i<6;i++){
    const x=74+i*14,z=-78+i*8.6;
    const y=20+2*(i%3);
    blocks.add(new T.CylinderGeometry(.43,1,y,10),0xd5d5c1,x,y/2,z);
    blocks.add(new T.CylinderGeometry(1.52,2.2,6,12),0x95624b,x,0,z);
    beacons.add(new T.CylinderGeometry(1.83,1.83,.21,12),0xffbf53,x,2.6,z);
    const fan=rotor.clone();
    fan.position.set(x-1,y,z+.61);fan.rotation.y=-1.06;
    fans.add(fan);
    if(i>2)continue;
    for(let j=0;j<9;j++){
      const r=2+random()*2.5;
      stones.add(new T.DodecahedronGeometry(r,0).rotateX(random()),0x6f483a,x+random()*9-6,0,z+random()*10-6);
    }
  }
  const lamp=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3,2.6,2.3)});
  const homes=windows.mesh(lamp);
  shore.add(fans,homes,blocks.mesh(new T.MeshStandardMaterial({vertexColors:true,metalness:.34})),
    glass.mesh(glassFacade()),beacons.mesh(lamp),stones.mesh(new T.MeshStandardMaterial({vertexColors:true,flatShading:true})));
  return {shore,update(time:number,home:boolean){
    shore.position.z=7.8*time;
    homes.visible=home;
    fans.children.forEach((blade,i)=>blade.rotation.z=i*13-time*.56);
  }};
}

// The same architecture, vantage point, aircraft speed and pan are used
// on both visits. Only the late light, inhabited windows and pursuit differ.
export function coastView(glow:T.Texture){
  const root=new T.Group(),bay=breakwater(),wing=escort(2,glow);
  const ships=new T.Group();
  const traffic=new T.Group();
  const distant=buildEnemy('vee',glow,'crossing').group;
  root.add(bay.shore,ships,distant,wing);
  const docks=new Batch();
  for(const sign of [-1,1]){
    docks.box(0xb7cddd,sign*2,0,0,3.9,.36,1);
    docks.box(0x56b8cd,sign*2.4,.25,1,.55,.42,2.3);
    halo(traffic,glow,0x62dcff,2.3,1,sign*2.4,.32,2.5);
  }
  docks.box(0xaebfd8,0,.18,0,1.84,1.02,5.57);
  docks.box(0x10385b,0,.63,-.65,1.6,.52,1.82);
  traffic.add(docks.mesh(new T.MeshStandardMaterial({vertexColors:true})));
  for(let j=0;j<8;j++)ships.add(traffic.clone());
  function pose(camera:T.PerspectiveCamera,ship:T.Group,t:number,home:boolean,reduce:boolean,fov:number){
    const time=reduce?1:t;
    const yaw=lookAround(t)*(reduce?.18:.84);
    ship.visible=true;
    ship.position.set(0,31.4+.15*Math.sin(time),0);
    ship.rotation.set(0,0,-.037*Math.cos(time*.81));
    camera.position.set(0,35.2,12);
    camera.fov=fov+2;
    camera.rotation.set(-.103,yaw,0,'YXZ');
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    root.visible=true;
    bay.update(time,home);
    wing.visible=home;
    wing.position.set(5.5,31.6+.3*Math.sin(time*.82),-7);
    wing.rotation.set(0,0,-.08*Math.cos(time));
    distant.visible=!home && t>=4;
    distant.position.set(15-7*(t-4),33+Math.sin(t*3),-16-12*(t-4));
    distant.rotation.set(0,Math.PI,-.24);
    ships.children.forEach((s,i)=>{
      const flip=i%3===0?-1:1;
      s.position.set(flip*((time*14+i*38)%160-80),38+Math.sin(i*3.71)*10,-26-i*8.7);
      s.rotation.set(0,-Math.PI/2*flip,-.04);
      s.scale.setScalar(i===0?.78:.49);
    });
  }
  return {root,pose};
}
