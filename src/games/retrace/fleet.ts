import * as T from 'three';
import { Batch, halo, plate } from './geometry';
import type { StageId } from './levels';
import type { Hostile, Mission } from './mission';

const steel=0x394259,carbon=0x101725,shell=0xe2e3d9,edge=0x98a9bf,red=0xff3419;
const gold=0xffbf51,plum=0x523457,pink=0xff416d;

function panels(b:Batch,light:Batch,length:number,tilt:number){
  const skin=new T.BoxGeometry(length,1.72,.42).rotateZ(tilt);
  b.add(skin,carbon,length*.47+1.6,.56,-.8);
  for(let i=0;i<8;i++){
    const x=(i-3.5)*length/8;
    const y=.56+x*Math.sin(tilt);
    b.add(new T.BoxGeometry(length/8-.075,1.58,.1).rotateZ(tilt),0x405677,1.6+length*.47+x*Math.cos(tilt),y,-.51);
    light.add(new T.BoxGeometry(.06,1.53,.11).rotateZ(tilt),gold,1.6+length*.47+x*Math.cos(tilt),y,-.44);
  }
}

function engine(b:Batch,lamps:Batch,x:number,y:number,r:number,paint:number){
  b.add(new T.CylinderGeometry(r,r*.83,3.7,8).rotateX(Math.PI/2),paint,x,y,0);
  b.add(new T.CylinderGeometry(r*.79,r*.68,.44,8).rotateX(Math.PI/2),carbon,x,y,1.8);
  lamps.add(new T.TorusGeometry(.53*r,.084,4,15),red,x,y,2.03);
  for(let k=0;k<3;k++)lamps.box(gold,x,y+.21*(k-1)*r,2.05,r*.63,.083,.04);
}

// One articulated wing per side. The centre of the glowing aperture remains
// on the existing aim and collision point in all three phases.
function wing(id:StageId,b:Batch,lamps:Batch){
  const gaia=id>=10,paint=gaia?shell:plum,signal=gaia?red:pink;
  const spar=(span:number,dy:number,width:number)=>{
    const angle=Math.atan2(dy,span),r=Math.hypot(dy,span);
    b.add(new T.BoxGeometry(r,width,1.15).rotateZ(angle),paint,span*.5,dy*.5,0);
    lamps.add(new T.BoxGeometry(r*.85,.11,.13).rotateZ(angle),signal,span*.52,dy*.52,.61);
  };
  switch(id){
    case 2:
      spar(8.6,1.55,.66);
      engine(b,lamps,5.62,1,.66,steel);
      b.add(new T.BoxGeometry(.69,3.8,2).rotateZ(-.55),edge,7.6,1,-.52);
      break;
    case 3:case 10:case 16:
      spar(6.2,0,2.25);
      for(let j=0;j<3;j++){
        const x=2.98+1.61*j;
        b.box(j%2?steel:paint,x,.33,-1,1.43,id===3?3.2:2.4,5.67);
        for(let i=0;i<4;i++)lamps.box(signal,x,i*.41-.59,1.86,.95,.135,.13);
      }
      engine(b,lamps,6.7,.12,1.21,steel);
      if(id===10){
        b.add(new T.TorusGeometry(2.03,.23,6,16),edge,5.52,-.56,1.7);
        lamps.add(new T.TorusGeometry(1.86,.071,4,18),gold,5.52,-.56,1.7);
      }
      if(id===16){
        for(const s of [-1,1]){
          b.add(new T.BoxGeometry(.89,3.95,1.66).rotateZ(-.53*s),paint,6,s*2.21,-1);
          lamps.box(signal,7.12,s*3.78,-.11,1.11,.21,.41);
        }
      }
      break;
    case 4:case 11:
      spar(5.62,.54,.84);
      panels(b,lamps,id===4?7.3:5.6,id===4?.18:-.27);
      if(id===11)panels(b,lamps,4.73,.49);
      engine(b,lamps,3.12,.35,.56,steel);
      break;
    case 5:case 12:
      spar(6.92,-.16,1.25);
      b.add(plate([[1,-3],[7.66,-3.2],[6.51,2.37],[2,.52]],.43,.06),paint,0,.48,0);
      for(let j=0;j<3;j++){
        const x=3+j*1.5;
        b.box(steel,x,-.36,.18,1.42,1.68,2.29);
        b.box(carbon,x,-.36,1.36,1.21,1.34,.16);
        lamps.box(signal,x,.14,1.51,1.04,.11,.12);
      }
      if(id===12)for(let i=0;i<3;i++){
        b.box(edge,5+i,2.25,.42,.53,4.5-i,1.3);
        lamps.box(red,5+i,4.53-i*.5,.43,.56,.12,1.31);
      }
      break;
    case 6:case 13:
      for(const s of [-1,1]){
        spar(5.65,s*2.8,.53);
        b.add(new T.OctahedronGeometry(1).scale(1.46,.56,2.46),paint,5.32,s*2.72,.11);
        lamps.box(signal,5.48,s*2.72,1.69,.92,.18,.14);
      }
      if(id===13)engine(b,lamps,3.5,0,.72,carbon);
      break;
    case 7:case 9:case 14:
      spar(6.3,0,.76);
      for(let j=0;j<3;j++){
        const r=1.31+j*.32;
        lamps.add(new T.TorusGeometry(r,.071,5,24).rotateY(-.43),j===1?signal:gold,4.93,0,-.5+j*.27);
      }
      engine(b,lamps,4.91,0,.57,paint);
      if(id===7)panels(b,lamps,6.1,.37);
      if(id===9){
        b.add(new T.SphereGeometry(3,18,6,0,Math.PI*2,2,1.14).rotateX(-1.57),edge,4.93,0,-3.65);
        b.box(steel,4.96,0,-1,1.11,6.6,.74);
      }
      if(id===14)for(let k=0;k<4;k++){
        b.box(paint,2.6+.6*k,0,-1,.42,6.81-k,.63);
        lamps.box(red,2.6+.6*k,0,-.6,.11,6.66-k,.11);
      }
      break;
    case 15:
      for(let i=0;i<5;i++){
        const a=(i-2)*.46;
        b.add(new T.OctahedronGeometry(1).scale(3.6,.82,.62).rotateZ(a),i%2?edge:shell,1.2+3.8*Math.cos(a),4.29*Math.sin(a),-.61);
        lamps.add(new T.BoxGeometry(4.54,.093,.08).rotateZ(a),red,1.6+3.8*Math.cos(a),4.29*Math.sin(a),.04);
      }
      break;
    case 17:
      for(const s of [-1,1]){
        spar(7.76,3.7*s,1.28);
        engine(b,lamps,6.72,3.2*s,.91,carbon);
      }
      engine(b,lamps,4.71,0,1.21,steel);
      for(let i=0;i<9;i++){
        const a=(i-4)*.243;
        b.add(new T.BoxGeometry(1.84,1.65,2.55).rotateZ(a),i%3?shell:steel,8.15*Math.cos(a),7.82*Math.sin(a),-.55);
        lamps.add(new T.BoxGeometry(.2,1.52,.12).rotateZ(a),red,7.97*Math.cos(a),7.73*Math.sin(a),.79);
      }
  }
}

function drone(kind:Hostile['pattern'],b:Batch,lamps:Batch){
  const heavy=kind==='sentry';
  const sweep=kind==='sweep';
  const hook=kind==='ambush'||kind==='pursuit';
  const span=sweep?3.1:heavy?2.23:hook?2.04:2.61;
  const a=heavy?.82:hook?-.56:sweep?.042:.32;
  b.add(plate([[.1,-1.4],[span,-2.3],[span*.93,.58],[.15,.48]],.47).rotateZ(a),shell,0,-.22,0);
  b.add(new T.BoxGeometry(span*.76,.24,.52).rotateZ(a),carbon,span*.51*Math.cos(a),span*.51*Math.sin(a),.48);
  lamps.add(new T.BoxGeometry(span*.64,.083,.11).rotateZ(a),red,span*.53*Math.cos(a),span*.53*Math.sin(a),.79);
  if(heavy||hook){
    b.add(new T.BoxGeometry(.46,2.68,.96).rotateZ(.28),edge,span*.79,0,-.3);
    lamps.box(red,span*.76,.51,.38,.186,1.23,.25);
  }
}

// The separated antenna and bent spar belong to the machine just fought.
// The unpowered optics use the same geometry without their additive glow.
export function brokenReceiver(){
  const root=new T.Group(),hull=new Batch(),lights=new Batch();
  wing(9,hull,lights);
  const skin=new T.MeshLambertMaterial({vertexColors:true});
  const glass=new T.MeshLambertMaterial({vertexColors:true,color:0x503646});
  const arm=new T.Group();
  arm.add(hull.mesh(skin),lights.mesh(glass));
  const port=arm.clone();
  arm.rotation.set(.24,-.26,.32);arm.position.set(.25,1.42,0);
  port.scale.x=-1;port.position.set(-4.7,.8,1.4);
  port.rotation.set(.21,.18,-.07);
  const core=new Batch();
  core.add(new T.IcosahedronGeometry(1,1).scale(2.38,2.24,3.07),carbon,0,1.6,-.6);
  core.add(new T.CylinderGeometry(1.94,2.4,1.36,12).rotateX(1.57),plum,0,1.35,.58);
  core.add(new T.SphereGeometry(1.3,14,9),0x362037,0,1.36,1.54);
  for(let i=0;i<24;i++){
    const a=i*2.4,r=4+i*.39;
    core.add(new T.BoxGeometry(.38+i%5*.33,.33,.38).rotateY(a).rotateZ(.24),
      i%3?steel:plum,r*Math.sin(a),.18,r*.44*Math.cos(a));
  }
  root.add(arm,port,core.mesh(skin));
  return root;
}

export function fleetCraft(stage:StageId,kind:Hostile['pattern'],glow:T.Texture){
  const group=new T.Group(),body=new Batch(),lamp=new Batch(),panel=new Batch(),slots=new Batch();
  const boss=kind==='boss',gaia=stage>=10;
  const radius=boss?1.72:kind==='sentry'?.94:.71;
  const paint=new T.MeshLambertMaterial({vertexColors:true,emissive:0x0f1018});
  const light=new T.MeshBasicMaterial({vertexColors:true,fog:false});
  const rotor=new T.Group();
  const sides:T.Group[]=[];
  body.add(new T.IcosahedronGeometry(radius,1).scale(1.39,1.29,1.78),carbon,0,0,-.6);
  body.add(new T.CylinderGeometry(radius*1.16,radius*1.39,1.36,gaia?6:12).rotateX(Math.PI/2),
    gaia?steel:plum,0,0,.55);
  const lit=boss?gold:0xff5b21;
  const hot=gaia?red:pink;
  if(gaia)lamp.add(new T.OctahedronGeometry(radius*.97).scale(1,.83,.81),lit,0,0,1.44);
  else lamp.add(new T.SphereGeometry(radius*.78,14,9),lit,0,0,1.45);
  const blades=new Batch();
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,dist=radius*1.18;
    blades.add(new T.BoxGeometry(radius*.92,radius*.26,.39).rotateZ(a),hot,-Math.sin(a)*dist,Math.cos(a)*dist,1.39);
  }
  rotor.add(blades.mesh(light));
  if(boss)wing(stage,panel,slots);
  else drone(kind,panel,slots);
  const module=new T.Group();
  module.add(panel.mesh(paint),slots.mesh(light));
  for(const sign of [-1,1]){
    const side=sign===1?module:module.clone();
    side.scale.x=sign;
    sides.push(side);group.add(side);
  }
  group.add(body.mesh(paint),lamp.mesh(light),rotor);
  halo(group,glow,hot,6.4*radius,4.76*radius,0,0,1.69+radius);
  return {group,update(e:Hostile,m:Mission){
    const t=m.pilot.elapsed;
    rotor.rotation.z=t*(boss?1.07+m.phase*.61:2.17);
    paint.emissive.setHex(e.flash>t?0x974321:0x0f1018);
    light.color.setScalar(1.77+e.charge*2.77);
    if(!boss)return;
    for(const side of sides){
      side.rotation.z=side.scale.x*(.11*Math.sin(t*1.8)+.1*m.phase);
      side.rotation.y=side.scale.x*(.11*Math.sin(t*1.31)-.24*e.charge);
    }
  }};
}
