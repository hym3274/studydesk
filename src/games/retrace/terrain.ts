import * as T from 'three';
import { gallery, refinery } from './infrastructure';
import { waterfalls } from './waterfalls';
import { Batch, randomSequence } from './geometry';
import { relief, surface, type Peak } from './geology';
import { excavator, miningRig, spillway } from './industry';

const sides=[-1,1];
const orange=0xf45c27, charcoal=0x1d3050, blue=0x236194, paint=0xd5e7ec;
function merge(body:Batch,lights:Batch|undefined,finish:'steel'|'salvage'|undefined,retro=false) {
  const material=retro ? new T.MeshBasicMaterial({vertexColors:true})
    : finish?surface(finish)
      :new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const tile=new T.Group();
  const mesh=body.mesh(material);
  mesh.castShadow=mesh.receiveShadow=!!finish;
  tile.add(mesh);
  if(lights) tile.add(lights.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.9,1.8,1.9)})));
  return {tile,animate:()=>{}};
}

function pylon(body:Batch,light:Batch,x:number,h:number,z:number) {
  body.box(charcoal,x,h-1,z,5,2.9,5);
  for(let i=0;i<6;i++){
    const base=h+4*i;
    const stripe=i>3?orange:charcoal;
    for(const s of sides){
      body.box(stripe,x+1.38*s,base+2,z,.31,4.46,.48);
      body.add(new T.BoxGeometry(.2,4.86,.24).rotateZ(s*.59),stripe,x,base+2,z);
    }
    body.box(stripe,x,base,z,3.15,.35,.55);
  }
  for(const j of [0,1]){
    body.box(orange,x,h+19+4*j,z,12-j*3,.53,.9);
    for(const s of sides){
      const dx=(5-j*1.5)*s;
      for(let k=0;k<5;k++) body.box(k%2?blue:paint,x+dx,h+18.67+4*j-k*.19,z,.48,.18,.48);
      light.box(0x55ecff,x+dx,h+17.78+j*4,z,.42,.37,.42);
    }
  }
  light.add(new T.SphereGeometry(.38,7,5),0xff2339,x,h+24,z);
}

function facility(body:Batch,lights:Batch,x:number,y:number,z:number,s:number) {
  body.box(charcoal,x,y+3.5,z,9,7,14);
  body.box(paint,x,y+7,z,10,.48,15);
  body.box(orange,x,y+4,z,10,.78,15);
  for(let j=0;j<5;j++){
    lights.box(0x65faff,x-4.52*s,y+5.4,z-5+j*2.5,.11,1.23,2.11);
    body.box(blue,x-4.53*s,y+1.8,z-5+j*2.5,.12,2.4,1.83);
  }
  for(let i=0;i<3;i++){
    body.add(new T.CylinderGeometry(1.89,2.3,8,10),paint,x+6*s,y+3,z-5+i*5);
    body.add(new T.CylinderGeometry(2.21,2.21,.8,10),orange,x+6*s,y+3,z-5+i*5);
  }
  body.box(charcoal,x,y+9.1,z,4.5,4,4);
  body.box(paint,x,y+11.3,z,6,.59,5.5);
  lights.box(0xff6227,x,y+13.8,z,.36,.38,.36);
  body.box(blue,x,y+12.4,z,.17,3,.16);
}

// The orange stripe, window spacing and three tanks identify the same substation
// after its supporting ice has gone. Rotate the whole shell around the waterline.
function floodedStation(body:Batch,x:number,z:number,s:number) {
  const tilt=.46*s;
  const shell=(color:number,dx:number,y:number,dz:number,w:number,h:number,d:number)=>{
    body.add(new T.BoxGeometry(w,h,d).rotateZ(tilt),color,
      x+dx*Math.cos(tilt)-y*Math.sin(tilt),y*Math.cos(tilt)+dx*Math.sin(tilt),z+dz);
  };
  shell(0x283c47,0,.6,0,9,8,14);
  shell(0xafada1,0,4.7,0,10,.48,15);
  shell(0xd95722,0,1.9,0,10,.8,15);
  for(let j=0;j<5;j++) shell(0x0c2029,-4.53*s,3.25,-5+j*2.5,.11,1.22,2.1);
  for(let j=0;j<3;j++){
    body.add(new T.CylinderGeometry(1.8,2.2,9,10).rotateZ(-s*(.26+j*.35)),0x928b78,x-s*5,0,z-5+j*5);
  }
  shell(0x4d575e,0,5.74,0,4.5,2.2,4);
  shell(0xd26030,0,6.9,0,5,.25,4.5);
}

function snappedTower(body:Batch,x:number,z:number,s:number){
  // The footing has survived. The top half of the truss lies along the bank.
  for(const sign of sides){
    body.box(0x643a32,x+sign*1.38,3,z,.38,7+sign,1);
    body.add(new T.BoxGeometry(.4,.48,21).rotateX(.31),0x994734,x+sign*1.38,3.1,z-9.5);
  }
  for(let j=0;j<6;j++){
    body.add(new T.BoxGeometry(4.8,.27,.36).rotateY(j%2?.84:-.84).rotateX(.31),
      0xc15f32,x,5.8-j,z-1.5-j*3.2);
  }
  body.add(new T.BoxGeometry(11,.7,.96).rotateZ(s*.21),orange,x,1.1,z-17);
}

// All eras consume the same random samples for the valley walls and ridgeline.
export function glacier(era:number) {
  const random=randomSequence(6711), ice=new Batch(), lamps=new Batch();
  const dusk=era===2;
  const peaks:Peak[]=[];
  for(const side of sides) {
    for(let i=0;i<12;i++){
      const z=-20*i;
      const h=31+random()*49;
      const x=side*(62+random()*53);
      const rot=random()*3;
      if(dusk){peaks.push({x,z,height:h});continue;}
      ice.add(new T.ConeGeometry(44,h,8).rotateY(rot),0x488cad,x,h*.5,z);
      ice.add(new T.ConeGeometry(20,h*.452,8).rotateY(rot),0xdaefff,x,h*.775,z);
    }
    for(let i=0;i<16;i++){
      const x=side*(25+random()*6),z=-i*15;
      const h=6+random()*13;
      const angle=side*(random()*.38-.23);
      const rot=random()*1.1;
      const r=8.5+random()*2;
      function rock(ro:number,ri:number,height:number,color:number,top:number) {
        const g=new T.CylinderGeometry(ro,ri,height,6)
          .rotateY(rot).scale(1,1,1.55).rotateZ(angle);
        ice.add(g,color,x-Math.sin(angle)*top,Math.cos(angle)*top,z);
      }
      if(dusk){
        rock(r*.74,r,h*.51,0x344453,h*.19-1);
        rock(r*.72,r*.77,1.48,0x665e58,h*.44-1);
        rock(r*.96,r,.83,0x547577,.32);
      } else {
        rock(r*.86,r,h,side===1?0x4fc2de:0x3295b6,h*.5-1);
        rock(r*.87,r*.915,h*.31,i%2?0xacf3fd:0x8cdbe6,h*.77-1);
        rock(r*.71,r*.88,1.29,0xf5fffb,h-1.4);
        rock(r*.96,r*.81,1.3,0xbbedff,.4);
      }
      for(let j=0;j<3;j++){
        const depth=z+j*3.45, ht=3+random()*h*.72;
        const near=side*(14+random()*4.4);
        if(dusk){
          ice.add(new T.DodecahedronGeometry(1.75,0).scale(1.5,.5,1.1).rotateY(rot),
            j===0?0x779794:0x4b4a44,near,.12,depth);
          continue;
        }
        ice.add(new T.CylinderGeometry(.54,2.7,ht,5).rotateZ(-side*.16),j===1?0x8fe8ed:0x4cbaca,near,ht*.42,depth);
        ice.add(new T.ConeGeometry(1.02,ht*.28,5).rotateZ(-side*.16),0xf5fffd,near+side*ht*.081,ht*.95,depth);
      }
      if(i%4===0 && era===1) facility(ice,lamps,x-side*3.15,h-.62,z,side);
      if(i%4===0 && dusk) floodedStation(ice,x-side*3.15,z,side);
    }
    if(era===0) continue;
    if(dusk) spillway(ice,lamps,side,side===1?-123:-197);
    // Power lines are short spans so the same deformation as the terrain applies.
    for(let i=0;i<5;i++){
      const z=-48*i, x=side*22, base=8;
      if(dusk){ snappedTower(ice,x,z,side); continue; }
      pylon(ice,lamps,x,base,z);
      for(let j=0;j<8;j++){
        const sag=(k:number)=>base+17.76-4.4*Math.sin(Math.PI*k/8);
        const a=sag(j), b=sag(j+1);
        for(const s of sides){
          const cable=new T.BoxGeometry(.13,.13,Math.hypot(6,b-a)+.18).rotateX(Math.atan2(b-a,6));
          ice.add(cable,charcoal,x+s*5,(a+b)/2,z-3-j*6);
        }
      }
    }
  }
  const result=merge(ice,era===0?undefined:lamps,dusk?'salvage':undefined);
  if(!dusk) return result;
  const falls=waterfalls();
  result.tile.add(relief(false,peaks),falls.root);
  return {tile:result.tile,animate(_group:T.Group,time:number){falls.time.value=time;}};
}

function crane(body:Batch,lights:Batch,x:number,y:number,z:number,s:number) {
  body.add(new T.CylinderGeometry(2.1,3.9,13,8),0x383852,x,y+5,z);
  body.box(orange,x,y+11.8,z,6,2.4,6);
  body.box(0xc8c8cd,x,y+14.1,z,4.2,2.1,4);
  lights.box(0x7eeaff,x,y+14.7,z,4.3,1,4.1);
  body.box(0x403047,x,y+16.6,z,2,4.2,2);
  const boom=new T.BoxGeometry(20,.86,1.8).rotateZ(-s*.33);
  body.add(boom,0xe99529,x-s*4,y+19,z);
  body.box(0xb13225,x+s*4,y+16,z,4.3,3,3.4);
  for(let i=0;i<10;i++){
    const xx=x-s*(i*2-5);
    body.add(new T.BoxGeometry(.27,2.8,.37).rotateZ(s*(i%2?.53:-.68)),0x905031,xx,y+20.1+(i*2-9)*.341,z);
    lights.box(0xffbb3c,xx,y+19+(i*2-9)*.341,z+.95,.39,.26,.39);
  }
  for(const sign of sides) body.box(0x524359,x-s*13,y+16,z+sign*.91,.12,11.7,.12);
  body.box(0xf6ba37,x-s*13,y+10.1,z,1.8,1.1,3.2);
  lights.box(0xff451d,x-s*13,y+9.53,z,1.74,.13,3.26);
}

function outpost(body:Batch,lights:Batch,x:number,z:number,s:number){
  // One habitat, airlock, solar arrays and a small six-wheel exploration rover.
  const ivory=0xede0c8;
  body.add(new T.CylinderGeometry(7.5,10,17,9),0x49485d,x,-8,z);
  body.add(new T.SphereGeometry(6,14,8,0,2*Math.PI,0,Math.PI/2),ivory,x,0,z);
  body.add(new T.CylinderGeometry(5.65,6,1.12,16),orange,x,2,z);
  body.box(0xcac9d3,x-s*5,1.2,z,5,4.3,4.3);
  body.box(charcoal,x-s*7.58,1.28,z,.22,3.4,3);
  lights.box(0x74faff,x-s*7.75,2.68,z,.17,.36,2.5);
  body.box(paint,x,8,z,.23,7,.23);
  lights.box(0xff533f,x,11.6,z,.58,.54,.54);
  for(const sign of sides){
    body.box(0x505476,x,2,z+sign*10,.32,7,.32);
    for(let j=0;j<4;j++) body.add(new T.BoxGeometry(2.55,.23,5).rotateX(.58),0x30459b,x-4+j*2.7,5.5,z+sign*10);
  }
  const lane=x-7*s;
  body.add(new T.CylinderGeometry(6,7,15,8),0x635d70,lane,-8,z+9);
  body.box(0xf0cf7c,lane,.91,z+9,2.2,1.47,3.3);
  for(const side of sides) for(let j=-1;j<2;j++)
    body.add(new T.CylinderGeometry(.58,.58,.45,8).rotateZ(Math.PI/2),0x1b1928,lane+side*1.25,.35,z+9+j*1.55);
  body.box(paint,lane,2.5,z+8,.16,2,.16);
  body.box(0xc0d3dc,lane,3.54,z+8,1,.59,.66);
}

export function mine(era:number) {
  const random=randomSequence(817);
  const rocks=new Batch(), lamps=new Batch();
  const peaks:Peak[]=[], rotors:T.Group[]=[];
  const wheel=era===2?excavator():undefined;
  const palette=[0x54516f,0x6c6885,0x494863,0x777598,0x3c354c];
  for(const s of sides) {
    for(let j=0;j<42;j++){
      const x=(22+random()*38)*s,y=-10+random()*5,z=-j*5.72;
      const r=3+random()*6.5;
      rocks.add(new T.CylinderGeometry(r*.85,r*1.4,12,7).rotateY(j),palette[j%5]!,x,y-6,z);
      rocks.add(new T.IcosahedronGeometry(r,1).scale(1,1+random(),1.4).rotateZ(random()),palette[j%5]!,x,y,z);
    }
    for(let i=0;i<12;i++){
      const x=s*(65+random()*24), z=-20*i, h=20+random()*17;
      const angle=random();
      if(era===2) peaks.push({x,z,height:h});
      else rocks.add(new T.DodecahedronGeometry(21,0).scale(1,h/21,1.26).rotateX(angle),palette[i%5]!,x,-9,z);
      // Exposed crater lips stay in place as the mine grows around them.
      if(i%3===1) {
        const rim=new T.TorusGeometry(10,1.75,5,20).rotateX(Math.PI/2).scale(1,1.6,1.18);
        rocks.add(new T.CylinderGeometry(10,14,9,16).scale(1,1,1.18),0x646079,s*22,-11.5,z);
        rocks.add(rim,0x92879e,s*22,-7,z);
      }
      if(era===0) continue;
      if(era===1){
        if(i%4===(s<0?2:0)) outpost(rocks,lamps,s*24,z,s);
        continue;
      }
      const edge=s*16;
      gallery(rocks,lamps,s,z);
      // Leave gaps between the retaining piers to expose the cuts below.
      rocks.box(0x303544,edge,-7,z,4.7,16,6);
      rocks.box(0x747789,edge,1.7,z,5.4,.64,19.9);
      lamps.box(i%3?0xffae32:0xf7423a,edge-s*2.7,1.7,z,.15,.19,18.8);
      for(const y of [-1,3]){
        rocks.add(new T.CylinderGeometry(.49,.49,20,10).rotateX(Math.PI/2),y<0?0x97412d:0x8e8f96,edge,y,z);
        for(const dz of [-7,0,7]) rocks.add(new T.CylinderGeometry(.61,.61,.44,10).rotateX(Math.PI/2),0x303848,edge,y,z+dz);
      }
      for(let j=0;j<5;j++){
        rocks.add(new T.BoxGeometry(.38,5.44,.56).rotateX(j%2?.8:-.8),0xcc842b,s*17,3.1,z-8+j*4);
      }
      rocks.box(0x22263c,s*17,5.1,z,1.1,.54,20);
      if(i===(s>0?6:9) && wheel){
        const rotor=wheel.clone();
        miningRig(rocks,lamps,s,z,rotor);
        rotors.push(rotor);
      } else if(i%4===1) crane(rocks,lamps,s*31,0,z,s);
      else if(i%3===1) refinery(rocks,lamps,s,z);
      else if(i%2===0) continue;
      else{
        rocks.add(new T.CylinderGeometry(4.5,2,15,8),0x817884,s*31,7,z);
        for(let k=0;k<4;k++) lamps.add(new T.CylinderGeometry(3.94+k*.21,3.86+k*.21,.33,8),0xfe7023,s*31,11+k*1.3,z);
        rocks.add(new T.CylinderGeometry(4.8,4.8,1.77,8),0x403c51,s*31,15.6,z);
      }
    }
  }
  const result=merge(rocks,era===0?undefined:lamps,era===2?'steel':undefined,era===0);
  if(!wheel) return result;
  result.tile.add(relief(true,peaks),...rotors);
  return {tile:result.tile,animate(root:T.Group,time:number){
    for(const tile of root.children) for(const child of tile.children){
      if(child.name==='bucket-wheel') child.rotation.z=.45*time*Math.sign(child.position.x);
    }
  }};
}
