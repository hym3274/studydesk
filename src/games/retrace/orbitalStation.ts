import * as T from 'three';
import { Batch } from './geometry';
import { carrier } from './orbiter';
import { smooth } from './transit';
import type { District, Visit } from './sceneryTiles';

const tau=2*Math.PI;
const dark=0x141f33,rib=0x475976,hull=0xbac8d2,foil=0xd59038,white=0xeee8de;
const blue=0x3286c9,ice=0x79dcff,amber=0xffaa38;

// Only the small satellites belong to repeating terrain. Their bus, receivers
// and photovoltaic panels share a transform, with the lit side facing the sun.
export function relays(d:District){
  const historic=d.era===0;
  const count=historic?1:d.era===1?2:3;
  for(let i=0;i<count;i++){
    const sign=(i+d.id)%2?-1:1;
    const x=sign*(34+d.rng()*24),z=-35-(i+.24*d.rng())*210/count;
    const y=(d.id===7?56:1)+Math.sin(i*2.4+d.id)*29;
    const scale=(historic?.87:d.era===1?1.1:1.41)*(.75+d.rng()*.44);
    const turn=new T.Quaternion().setFromEuler(new T.Euler(-.5+d.rng(),.52-d.rng(),(i-1)*.32+sign*.22));
    function part(shape:T.BufferGeometry,color:number,dx=0,dy=0,dz=0,batch=d.solids){
      batch.add(shape.translate(dx,dy,dz).scale(scale,scale,scale).applyQuaternion(turn),color,x,y,z);
    }
    part(new T.BoxGeometry(2.54,2.39,3.24),dark);
    part(new T.CylinderGeometry(1.28,1.45,2.41,8),foil,0,1.39);
    part(new T.CylinderGeometry(.9,1.18,.53,8).rotateX(Math.PI/2),white,0,0,1.79);
    part(new T.CylinderGeometry(.65,.65,.13,8).rotateX(Math.PI/2),blue,0,0,2.1,d.lamps);
    part(new T.BoxGeometry(16,.24,.38),hull,0,0,-.1);
    for(const s of [-1,1]){
      part(new T.BoxGeometry(5.95,4.23,.13),rib,s*5.83,0,-.19);
      for(let j=0;j<4;j++){
        const dx=s*(3.69+j*1.43);
        part(new T.BoxGeometry(1.34,3.97,.21),j%2?0x275483:0x213368,dx);
        part(new T.BoxGeometry(1.34,.07,.06),0x7190a3,dx,0,.109);
      }
    }
  }
}

function structure(future:boolean){
  const panel=new Batch(),light=new Batch();
  function build(){
    const group=new T.Group();
    const metal=future?new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.51})
      :new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
    group.add(panel.mesh(metal));
    if(!light.empty)group.add(light.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.86,1.58,1.37)})));
    return group;
  }
  function beam(a:T.Vector3,b:T.Vector3,r:number,color:number){
    const axis=b.clone().sub(a);
    const rod=new T.CylinderGeometry(r,r,axis.length(),5);
    rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    const mid=a.clone().lerp(b,.5);
    panel.add(rod,color,mid.x,mid.y,mid.z);
  }
  return {panel,light,beam,build};
}

// A fixed payload on a slowly scanning gimbal. The 36 mirror segments follow
// a paraboloid. A three-legged strut holds its secondary above the aperture.
function primaryMirror(){
  const {panel,light,beam,build}=structure(true);
  const barrel=(r:number,r2:number,h:number,z:number,color:number)=>
    panel.add(new T.CylinderGeometry(r,r2,h,36).rotateX(Math.PI/2),color,0,0,z);
  barrel(17.85,8,7.8,-1.15,rib);
  barrel(18.26,18.26,1.45,2.96,white);
  barrel(17.74,17.74,.54,3.76,dark);
  barrel(4.35,4.35,4.8,6.4,rib);
  barrel(3.28,4.21,1.04,9,hull);
  for(let i=0;i<36;i++){
    const a=i*tau/36;
    panel.add(new T.BoxGeometry(.73,1.49,1.99).rotateZ(a),i%3===0?foil:rib,
      17.95*Math.cos(a),17.95*Math.sin(a),3.25);
    if(i%3===0)light.box(ice,17.67*Math.cos(a),17.67*Math.sin(a),4.37,1,.57,.44);
  }
  const palette=[0xaf681d,0xe6a447,0xd08028,0xffcc78,0xe09c3f];
  for(let q=-3;q<=3;q++)for(let r=-3;r<=3;r++){
    if(!q&&!r || Math.abs(q+r)>3)continue;
    const x=(q+r*.5)*4.96,y=r*4.96*Math.sqrt(.75),z=4.4+(x*x+y*y)/77;
    const facet=new T.CylinderGeometry(2.77,2.77,.62,6).rotateX(Math.PI/2);
    facet.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-x/38.5,-y/38.5,1).normalize()));
    panel.add(facet,palette[(q+13+r*3)%palette.length]!,x,y,z);
  }
  for(let i=0;i<3;i++){
    const a=tau*i/3+Math.PI/2;
    const foot=new T.Vector3(17.8*Math.cos(a),17.8*Math.sin(a),3.55);
    for(const sign of [-1,1])beam(foot,new T.Vector3(2.28*Math.cos(a+sign*.6),2.28*Math.sin(a+sign*.6),17.2),.22,dark);
  }
  barrel(2.74,3.17,2.1,17.25,dark);
  barrel(2.63,2.71,.46,18.45,hull);
  barrel(1.93,2,.31,18.84,0x2a465c);
  return build();
}

function observatory(){
  const {panel,light,beam,build}=structure(true);
  panel.box(dark,0,0,-9,13,18,12);
  // A service truss, waveguides, thermal radiators and offset solar wings.
  for(const s of [-1,1]){
    panel.box(hull,s*6.2,0,-9,1.37,17,9);
    panel.box(rib,0,s*27,-9,3.4,38,3.4);
    for(const k of [-1,1]){
      panel.box(hull,k*3,s*27,-6.83,.47,38,.47);
      panel.box(foil,k*2,s*22,-6.28,.32,30,.32);
    }
    for(let j=0;j<9;j++){
      const y=s*(9+4*j);
      beam(new T.Vector3(3,y,-6.83),new T.Vector3(-3,y+s*4,-6.83),.31,rib);
      panel.box(white,0,y,-6.83,6.66,.38,.53);
      if(j%3===1)light.box(ice,0,y,-6.27,5,.45,.27);
    }
    const y=s*34;
    panel.box(dark,0,y,-8,42,1.73,1.79);
    for(const sign of [-1,1]){
      panel.box(rib,sign*15.7,y,-8,19,17.6,1.24);
      for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        const x=sign*(8.8+i*4.6),row=y+j*5.59-5.59;
        panel.box(i%2?0x183350:0x214469,x,row,-7.29,4.32,5.32,.44);
        panel.box(0x7192ad,x,row,-7.01,.12,5.26,.11);
      }
      light.box(amber,sign*24.89,y+8.38,-7,1,.68,.64);
    }
    panel.add(new T.CylinderGeometry(2.7,3.9,6,10),white,0,s*45,-8);
    light.box(ice,0,s*48,-8,1.75,1.75,1.75);
  }
  const group=build(),mirror=primaryMirror();
  group.add(mirror);
  return {group,mirror};
}

// The elevator's cargo terminal is a single landmark. Two parallel ribbons
// carry independent cars, and lead into different berths under the hub.
function terminal(future:boolean){
  const {panel,light,beam,build}=structure(future);
  const shell=(r:number,r2:number,h:number,y:number,color:number)=>
    panel.add(new T.CylinderGeometry(r,r2,h,24),color,0,y,0);
  shell(8,11,56,0,dark);
  shell(6,16,8,31,hull);
  shell(14,5,11,-28,rib);
  for(let i=0;i<6;i++){
    const y=-22+i*9.2;
    shell(12.5,12.5,7.9,y,i%3?rib:foil);
    shell(13.1,12.7,1.75,y+3,white);
    light.add(new T.CylinderGeometry(12.76,12.76,.46,24),i%3?ice:amber,0,y+.93,0);
    for(let j=0;j<12;j++){
      const a=j*tau/12;
      panel.add(new T.BoxGeometry(2.29,6.82,1.09).rotateY(a),i%2?white:hull,
        12.43*Math.sin(a),y,12.43*Math.cos(a));
    }
  }
  for(const s of [-1,1]){
    const x=4.13*s;
    panel.box(rib,x,-210,0,1.47,370,1.76);
    light.box(ice,x+.56,-210,.91,.19,370,.12);
    for(let j=0;j<6;j++){
      panel.box(hull,x,-51-j*34,0,2.14,.78,2.68);
    }
    const arm=22*s;
    for(const j of [-1,1]){
      panel.box(hull,arm,12+j*3,0,33,1.38,3.7);
      for(let k=0;k<4;k++){
        const p=(12+7*k)*s;
        beam(new T.Vector3(p,9,2*j),new T.Vector3(p+7*s,15,2*j),.46,rib);
      }
      panel.box(dark,arm+s*9,12,j*6,10,4.89,25);
      panel.box(hull,arm+s*9,12,j*7,8,5.68,18);
      light.box(amber,arm+s*9,12,j*16.47,5.41,.94,2.13);
    }
    panel.add(new T.CylinderGeometry(1.41,2.48,18,8),white,arm+s*12,22,0);
    light.box(amber,arm+s*12,31,0,1.03,1.04,1.03);
  }
  const group=build();
  const wheel=structure(future);
  for(const y of [-2.61,2.61]){
    wheel.panel.add(new T.TorusGeometry(28,.86,5,52).rotateX(Math.PI/2),rib,0,y,0);
    wheel.light.add(new T.TorusGeometry(28.82,.24,4,52).rotateX(Math.PI/2),ice,0,y,0);
  }
  for(let j=0;j<20;j++){
    const a=j*tau/20;
    wheel.panel.add(new T.BoxGeometry(7.49,4.1,4.91).rotateY(a),j%5?white:foil,28*Math.sin(a),0,28*Math.cos(a));
    wheel.light.add(new T.BoxGeometry(6.98,.79,.36).rotateY(a),j%5?ice:amber,30.41*Math.sin(a),0,30.41*Math.cos(a));
    if(j%4===0)wheel.panel.add(new T.BoxGeometry(2.02,2.21,19).rotateY(a),rib,19*Math.sin(a),0,19*Math.cos(a));
  }
  const ring=wheel.build();
  ring.position.y=-10;
  group.add(ring);
  const elevator=structure(future);
  elevator.panel.box(dark,0,0,0,4.31,15.8,5.77);
  elevator.panel.box(hull,0,0,0,5.2,11,5.38);
  elevator.light.box(amber,0,4.25,2.85,4.38,.78,.56);
  const up=elevator.build(),down=up.clone();
  group.add(up,down);
  return {group,ring,up,down};
}

export function orbitalStation(root:T.Group,ascent:boolean,era:number){
  if(era===0)return;
  const future=era===2;
  if(ascent){
    const {group,ring,up,down}=terminal(future);
    group.rotation.y=-.4;
    group.scale.setScalar(future?1:.78);
    root.add(group);
    return (v:Visit)=>{
      group.visible=v.film?v.sector===3:v.time>23;
      if(!group.visible)return;
      const rise=smooth(23,54,v.time);
      group.position.set(v.x*.87+96-36*rise,v.height+325*(1-rise)+20,-210+115*rise);
      ring.rotation.y=v.time*.082;
      // Enter the station housing before wrapping to the far end, below the shot.
      up.position.set(-4.13,-8-343*(1-(v.time/29)%1),0);
      down.position.set(4.13,-8-343*((v.time/29+.3)%1),0);
    };
  }
  if(!future){
    // In 2047 this is still a civilian freight route, not the surveillance grid.
    const ship=carrier(1);
    root.add(ship);
    ship.scale.setScalar(1.36);
    return (v:Visit)=>{
      ship.visible=!v.film;
      if(!ship.visible)return;
      const t=v.time*.14;
      ship.position.set(.84*v.x+55+14*Math.cos(t),v.height+23+8*Math.sin(.73*t),-117-48*Math.sin(t));
      ship.rotation.set(.09,.94+.19*Math.cos(t),-.22);
    };
  }
  const {group,mirror}=observatory();
  group.rotation.set(.09,.38,-.36);
  root.add(group);
  return (v:Visit)=>{
    const dive=v.dive??0;
    group.visible=!v.film && dive<4.2;
    if(!group.visible)return;
    const close=smooth(0,60,v.time),pass=smooth(0,4.2,dive);
    group.position.set(.86*v.x-93+33*close,v.height+28+13*(1-close)+164*pass,-224+119*close+78*pass);
    mirror.rotation.set(.25+.12*Math.sin(.31*v.time),.32*Math.cos(.19*v.time),0);
  };
}
