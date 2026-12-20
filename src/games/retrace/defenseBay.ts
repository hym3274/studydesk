import * as T from 'three';
import { Batch } from './geometry';
import type { District } from './sceneryTiles';

// Every section is located by its physical start, including the two tiles
// ahead of the camera. Crossing a checkpoint must not swap the entire view.
export function sectionAt(index:number){
  return index<3||index>=13?'duct':index<10?'dock':'relay';
}

export const deckSection=(index:number)=>index===4||index===5;

const steel=0x354967,ink=0x101e30,shadow=0x071427,shell=0xa8bdc9;
const ice=0x4bdaf8,amber=0xff9637,red=0xe64923,indigo=0x725cfb;
const tau=Math.PI*2;

// A stationary carrier, 127 m long, built into a service bay. Its silhouette
// has a stepped bridge, a forked bow and a double bank of exhaust nozzles.
function dreadnought(d:District,side:number,y:number,z:number){
  const x=side*38;
  d.box(ink,x,y,z,24,13,102);
  d.box(steel,x,y+.9,z,27,6,104);
  d.box(shadow,x,y+6.4,z+.5,19,3.4,92);
  d.box(shell,x,y+8,z+4,2.9,.34,78);
  for(const sign of [-1,1]){
    const u=x+sign*8.8;
    d.box(steel,u,y,z-51,7,9.5,28);
    d.strip(amber,u,y+4.86,z-48,1,.21,30);
    for(let i=0;i<3;i++){
      const a=x+sign*(11.1-4.45*i),b=y-.82;
      d.solids.add(new T.CylinderGeometry(1.69,1.96,7,10).rotateX(Math.PI/2),ink,a,b,z+54);
      d.solids.add(new T.TorusGeometry(1.82,.25,4,12),steel,a,b,z+57.53);
      d.lamps.add(new T.CircleGeometry(1.53,12),i%2?red:amber,a,b,z+57.6);
    }
    d.box(steel,u,y+6,z+26,4,7,11);
    d.strip(ice,u,y+7,z+31.59,2.9,.64,.29);
    d.box(shell,u,y+15,z+28,.63,14,.46);
    d.strip(red,u,y+22,z+28,.71,.87,.68);
  }
  for(let i=0;i<14;i++){
    const w=z+44-i*7;
    const a=x-side*12.54;
    d.box(i%4?steel:shell,a,y+.2,w,3.16,9.2,5.8);
    d.box(shadow,a-side*1.63,y+.66,w,.43,4.53,5);
    d.strip(i%4?amber:red,a-side*1.86,y+2,w,.23,.54,4.56);
    d.strip(ice,a-side*1.86,y-.54,w,.23,.17,3.03);
  }
  for(let i=0;i<3;i++){
    const b=y+8+i*2.6;
    d.box(steel,x,b,z+26+i,14-i*2.2,2.4,20-i*4);
    d.strip(ice,x,b+.4,z+36.24-i,13-i*2.2,.41,.51);
  }
}

// An open void above and below the flight lane. Small craft follow broad
// stacked formations in the outer bays. No muzzle marks or targeting glow.
export function arsenal(d:District){
  for(const s of [-1,1]){
    d.box(shadow,116*s,38,-120,11,315,241);
    d.box(steel,78*s,-67,-120,78,5,241);
    for(let j=0;j<12;j++){
      const z=-10-j*20;
      d.box(ink,s*97,36,z,12,266,7);
      for(let k=0;k<7;k++){
        const y=-48+k*32;
        d.box(steel,93*s,y,z,30,19,17);
        d.strip(k%3?indigo:amber,77.7*s,y+5.7,z,1.5,.91,14);
        d.strip(ice,77.7*s,y-4,z,1,.47,9);
      }
      if(j%3===0){
        d.column(steel,60*s,64,z,5.38,253);
        for(let n=0;n<8;n++)d.ring(n%3?ice:amber,60*s,n*30-47,z,6,.68);
      }
    }
    for(const h of [-20,24,74,123]){
      dreadnought(d,s,h,-120+s*((h%3===0)?48:-48));
    }
    const bank=new T.Group(),hulls=new Batch(),engines=new Batch();
    for(let j=0;j<9;j++){
      const high=15*j-11;
      for(let i=0;i<14;i++){
        const x=s*(17+(i%3)*3+d.rng()*5),z=-i*15.7-8;
        const y=high+1.7*Math.sin(i*.97)+j%3;
        hulls.add(new T.OctahedronGeometry(.95).scale(1.44,.46,1.27),shell,x,y,z);
        engines.box(j%3?amber:ice,x,y,z+.97,.61,.18,.29);
      }
    }
    bank.add(hulls.mesh(d.metal),engines.mesh(d.light));
    d.move(bank,(o,v)=>{
      o.position.y=2.8*Math.cos(v.time*.59+s);
      o.position.z=7.5*Math.sin(v.time*1.7+s);
    });
  }
  d.box(ink,0,-94,-120,228,5,241);
  d.box(ink,0,196,-120,228,5,241);
  for(let j=0;j<8;j++){
    const z=-12-30*j;
    d.box(steel,0,-64,z,189,5,5);
    d.strip(amber,0,-61,z,175,.44,.83);
    d.strip(ice,0,193,z,204,.44,.97);
  }
}

// During the route split only: the two flights pass the same hangar deck
// on opposite sides. The playable envelope never touches its underside.
export function launchDeck(d:District){
  d.box(ink,0,42,-120,54,4,240);
  for(let j=0;j<10;j++){
    const z=-12-j*24;
    d.box(steel,0,38,z,61,4,3.9);
    for(const s of [-1,1]){
      d.box(steel,16*s,11,z,2.8,50,3.9);
      d.box(shadow,15*s,23,z,3.2,26,5.9);
      d.strip(red,13.3*s,24,z,.38,20,.93);
      d.strip(amber,s*9.3,35.93,z,6,.3,1);
      d.strip(ice,s*9,44.13,z,.75,.34,20);
    }
  }
}

// Communication stacks and data links follow the bends before the inner lock.
export function relayHall(d:District){
  d.box(shadow,0,-18,-120,133,4,242);
  for(const s of [-1,1]){
    d.box(ink,61*s,53,-120,16,157,242);
    for(let i=0;i<5;i++){
      const x=s*27,z=-24-i*48;
      d.column(shadow,x,45,z,10.6,134,12);
      d.column(steel,x,109,z,7.2,35,12);
      for(let j=0;j<11;j++){
        const y=j*11-11;
        d.column(steel,x,y,z,11.24,3,12);
        d.ring(j%3?indigo:ice,x,y+.92,z,11.5,.34);
      }
      for(let j=0;j<8;j++){
        const a=j*tau/8;
        d.strip(j%4?0x297a9c:ice,x+10.4*Math.sin(a),48,z+10.4*Math.cos(a),.43,110,.43);
      }
      d.box(steel,s*39,42,z,23,4,11);
      d.strip(amber,s*39,41,z+5.6,19,.6,.2);
    }
  }
}
