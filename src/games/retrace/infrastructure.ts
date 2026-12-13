import * as T from 'three';
import { Batch, plate } from './geometry';
import { surface } from './geology';

const alloy=0x8998ac,slate=0x34455d,deep=0x111c30,pale=0xbfcfd8;
const cyan=0x56f3ff,amber=0xf69d45,signal=0xef3926;
const tau=Math.PI*2;

function addBeam(parts:Batch,color:number,w:number,a:T.Vector3,b:T.Vector3){
  const mid=a.clone().lerp(b,.5);
  const orientation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
  parts.add(new T.BoxGeometry(w,a.distanceTo(b),w).applyQuaternion(orientation),color,mid.x,mid.y,mid.z);
}

// Harbour line. Assemble a complete train once and reuse it on both spans.
export function maglev(){
  const root=new T.Group(),body=new Batch(),lights=new Batch();
  for(let j=-1;j<=1;j++){
    const x=j*7.2;
    const left=j===-1?.95:.06,right=j===1?.95:.06;
    const profile=[[x-3.52,.14],[x+3.52,.14],[x+3.52,.66],[x+3.52-right,1.82],
      [x-3.52+left,1.82],[x-3.52,.66]];
    body.add(plate(profile,.98,.054).rotateX(-Math.PI/2),pale,0,0,.49);
    body.box(deep,x,.18,0,6.99,.34,1.16);
    body.box(deep,x,1.12,0,5.77,.76,1.14);
    body.box(slate,x,1.87,0,4.9,.17,.82);
    body.box(signal,x,.53,0,6.81,.24,1.09);
    for(let i=-4;i<=4;i++){
      if(i===-2 || i===2) body.box(alloy,x+i*.606,1.02,0,.35,1.12,1.17);
      else lights.box(j?0xa1eaff:0xffbd6b,x+i*.606,1.16,0,.44,.37,1.155);
    }
    lights.box(cyan,x,.105,.62,6.55,.067,.11);
    if(j) lights.box(j===1?0xffffff:signal,x+j*3.535,.45,0,.12,.19,1.04);
  }
  const train=body.mesh(surface('steel'));
  train.receiveShadow=true;
  root.name='commuter';
  root.add(train,lights.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3.6,3.6,3.6)})));
  return root;
}

// An open observation crown supported by swept structural fins. Two glass
// cores are joined above the lower port buildings so daylight passes through.
export function crown(body:Batch,glass:Batch,lights:Batch,sign:number,z:number){
  const x=sign*32,base=sign>0?17:24;
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const r=3.34-i*.154;
      const px=x+s*(6.3-Math.cos(i*.56)*1.6);
      const pz=z+s*1.78;
      const y=base+i*4;
      const mast=(h:number,offset:number)=>new T.CylinderGeometry(r+offset,r+.17+offset,h,12).scale(1,1,2.31);
      glass.add(mast(4.26,0),0x385779,px,y,pz);
      body.add(mast(.37,.31),pale,px,y+1.96,pz);
      lights.add(mast(.092,.39),i%3?cyan:amber,px,y+1.81,pz);
      if(i===0) body.add(new T.CylinderGeometry(3.52,5,base,12).scale(1,1,2.4),slate,px,base*.5-1,pz);
    }
    for(const dir of [-1,1]){
      const foot=new T.Vector3(x+9.5*s,0,z+dir*8);
      const shoulder=new T.Vector3(x+6.9*s,base+31,z+dir*5.6);
      const top=new T.Vector3(x+1.9*s,base+46,z+dir*4);
      addBeam(body,alloy,.83,foot,shoulder);
      addBeam(body,pale,.81,shoulder,top);
      lights.box(signal,top.x,top.y,top.z,.26,.41,.28);
    }
  }
  const y=base+34.2;
  body.add(new T.CylinderGeometry(14,11.6,2.1,36),slate,x,y,z);
  glass.add(new T.CylinderGeometry(13.04,13.82,3.15,36),0x448398,x,y+2.64,z);
  for(const dy of [1.35,4.22]){
    body.add(new T.CylinderGeometry(14.47,14.47,.41,36),alloy,x,y+dy,z);
    lights.add(new T.CylinderGeometry(14.52,14.52,.125,36),dy<2?amber:cyan,x,y+dy,z);
  }
  const cap=new T.SphereGeometry(9.4,24,9,0,tau,0,Math.PI/2).scale(1,.45,1);
  glass.add(cap,0x6395b8,x,y+4,z);
  body.add(new T.CylinderGeometry(.12,1.2,19,12),pale,x,y+14,z);
  lights.box(signal,x,y+23.5,z,.36,.58,.36);
}

export function quay(body:Batch,lamps:Batch,s:number,x:number,z:number){
  // Scale cues close to the waterline: loading doors, fenders and handrails.
  const edge=x-s*2.81;
  body.box(slate,edge,3.42,z,.24,.14,13);
  for(let i=0;i<7;i++) body.box(alloy,edge,3.82,z-6+i*2,.056,.84,.072);
  for(const y of [3.74,4.23]) body.box(pale,edge,y,z,.062,.052,12.2);
  for(const a of [-1,1]){
    const lane=z+a*3;
    body.box(deep,edge,1.19,lane,.121,2.48,1.8);
    body.box(alloy,edge-s*.061,1.15,lane,.08,2.18,1.46);
    for(let j=0;j<4;j++) body.box(slate,edge-s*.13,.52+j*.4,lane,.03,.05,1.51);
    body.box(amber,edge,3.56,z+a*5.5,.5,.24,.51);
    lamps.box(amber,edge-s*.23,3.69,z+a*5.5,.13,.082,.21);
  }
  body.box(deep,x,4.27,z+5.56,3.8,1.24,.18);
  for(let j=0;j<5;j++) lamps.box(j%3?0xffd095:0x7fbed3,x-1.42+j*.71,4.41,z+5.68,.62,.57,.09);
}

// Cabling and service landings bridge the void between the rim and the gallery.
export function gallery(structure:Batch,lamps:Batch,side:number,z:number){
  const support=side*14.4;
  structure.box(deep,support,1.06,z,.53,.63,19.95);
  structure.box(slate,side*13.71,2.11,z,.48,.15,19.93);
  for(const y of [2.62,3.14]) structure.box(0xf9c272,side*13.48,y,z,.06,.065,19.8);
  for(let i=0;i<7;i++){
    const d=z-9+i*3;
    structure.box(alloy,side*13.48,2.65,d,.09,1.11,.09);
    if(i%3===0) lamps.box(amber,side*13.48,3.19,d,.1,.11,.16);
    structure.box(0x2a313f,support,-2.27,d,.64,5.96,.33);
    structure.add(new T.BoxGeometry(.29,6.51,.29).rotateX(i%2?.49:-.49),alloy,support,-2.27,d+1.51);
  }
  structure.box(slate,support,-5.23,z,.74,.36,20);
  for(const k of [0,1]){
    const y=-3.41+k*1.02;
    structure.add(new T.CylinderGeometry(.26,.26,20,8).rotateX(Math.PI/2),k?0xb47244:alloy,side*14.93,y,z);
    for(const dz of [-6,0,6]) structure.box(deep,side*14.93,y,z+dz,.69,.68,.23);
  }
}

export function refinery(body:Batch,lights:Batch,sign:number,z:number){
  const x=sign*24;
  body.box(slate,x,0,z,13,13,19);
  body.box(deep,x,6.4,z,14,1.4,20);
  for(let i=-1;i<=1;i++){
    const d=z+i*6.28;
    const h=11+(i===0?3:0);
    body.add(new T.CylinderGeometry(2.73,2.73,h,20),pale,x,7+h/2,d);
    body.add(new T.SphereGeometry(2.74,18,6,0,tau,0,Math.PI/2).scale(1,.59,1),alloy,x,7+h,d);
    for(const band of [8,10,7+h*.71,7+h]){
      body.add(new T.CylinderGeometry(2.86,2.86,.44,20),band===10?amber:slate,x,band,d);
    }
    for(let j=0;j<6;j++){
      const a=j*tau/6;
      body.box(slate,x+2.78*Math.cos(a),7+h*.5,d+2.78*Math.sin(a),.14,h,.13);
    }
    const rail=x-sign*3.31;
    body.box(0xc28738,rail,7+h*.5,d,.36,h,.43);
    lights.box(cyan,rail,6+h,d,.44,.23,.52);
    body.box(alloy,x,9+h,d,.24,2,.24);
    lights.box(signal,x,10.15+h,d,.26,.41,.26);
  }
  body.box(alloy,x-3.75*sign,15,z,1,.41,19);
  for(let j=-4;j<=4;j++) body.box(amber,x-sign*4.14,15.58,z+j*2,.1,1,.11);
  body.box(amber,x-sign*4.14,16.06,z,.11,.14,16.2);
}
