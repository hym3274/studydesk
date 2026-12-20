import * as T from 'three';
import { Batch } from './geometry';
import { carrier } from './orbiter';
import { relief } from './geology';
import { distanceAt } from './course';
import type { District, Visit } from './sceneryTiles';
import type { Track } from './track';

const steel=0x697891,ice=0x71cfff,silver=0xcbd6e2,carbon=0x202938,amber=0xffa339;
const tau=2*Math.PI;

// Place the same crater in each era, independent of the equipment built later.
// Keep outlying ridges high while the inner floor descends to y=-16.
export function crater(d:District){
  const evacuation=d.id===10;
  const peaks=[];
  for(const s of [-1,1])for(let i=0;i<8;i++){
    peaks.push({x:s*(49+d.rng()*73),height:(evacuation?25:38)+d.rng()*39,z:-i*30});
  }
  const cliffs=relief(true,peaks);
  // Widen local geometry before the track shader adds world-space turns.
  // Scaling the mesh itself would also multiply its lateral route offset.
  cliffs.geometry.scale(evacuation?1.84:2.35,1,1);
  d.root.add(cliffs);
  for(const s of [-1,1]){
    for(let i=0;i<23;i++){
      const x=s*(24+d.rng()*39),z=-i*10.42,h=d.rng()*15;
      const rock=new T.IcosahedronGeometry(1,i%2?0:1).scale(3.7,h+8,6.1).rotateZ(s*.17);
      d.solids.add(i%2?rock:rock.rotateY(.32),i%2?0x4e4557:0x77717f,x,-14,z);
    }
  }
  if(!d.era)return;
  for(const s of [-1,1]){
    const x=s*26,z=s<0?-77:-196;
    // A few instruments at the unmanned 2047 survey post.
    if(d.era===1){
      d.box(carbon,x,-9,z,8,16,9);
      d.box(silver,x,1.7,z,7,6,8);
      d.box(steel,x,4.8,z,8,1,8.4);
      d.strip(ice,x,2,z+4.1,5,.38,.15);
      dish(d,x,10,z,s,.45);
      continue;
    }
    if(evacuation){
      launchBay(d,s,z);
      dish(d,x+5*s,15,z+39,s,.61);
    }else{
      // The wall shelters the lab. Only recessed doors and receivers show.
      d.box(0x343946,x,-4.6,z,23,25,28);
      d.box(carbon,x,-13.6,z+3,25,6,37);
      for(let j=0;j<7;j++){
        d.box(steel,x-s*11.5,-3.9,z-12+j*4,1.2,22,1.8);
        d.strip(j%2?ice:amber,x-s*12.16,5.8,z-12+j*4,.17,.53,.79);
      }
      for(const sign of [-1,1]){
        d.box(steel,x+5.3*sign,-4.3,z+22,2.25,24,4.6);
        d.box(carbon,x+5.3*sign,7.54,z+22,2.54,1.4,4.68);
        d.strip(ice,x+5.3*sign,4,z+24.4,.51,4.8,.13);
      }
      d.box(0x625f6c,x,7.7,z,24,2.2,28);
      d.box(carbon,x,1,z+14,13,9,.5);
      d.strip(ice,x,5.65,z+14.2,14,.44,.6);
      for(const k of [-1,1])d.strip(ice,x+k*6.9,1,z+14.2,.25,9.4,.51);
      dish(d,x,22,z-2,s,.81);
      for(let k=0;k<3;k++){
        const r=7-k*.65;
        d.solids.add(new T.TorusGeometry(r,.57,6,36).rotateX(-.14*k),steel,x,16,z+22+k);
        d.ring(k%2?0x897df6:ice,x,16,z+22.48+k,r,.19,true);
      }
    }
  }
}

function dish(d:District,x:number,y:number,z:number,side:number,size:number){
  // Both faces of the reflector are visible during a fly-by.
  const shell=new T.LatheGeometry([[0,0],[3,.33],[7,1.61],[10,3.4],[10,3.95],
    [7,2.1],[3,.77],[0,.5]].map(([r,v])=>new T.Vector2(r,v)),24);
  const tilt=side*.73;
  d.column(steel,x,(y-16)*.5,z,size*1.4,y+18);
  d.column(carbon,x,y-1,z,size*2.05,3);
  d.solids.add(shell.scale(size,size,size).rotateZ(tilt),silver,x,y,z);
  for(let j=0;j<3;j++){
    const a=tau*j/3;
    const arm=new T.CylinderGeometry(.095,.095,11,5).rotateZ(1.05).translate(4.68,6.24,0)
      .rotateY(a).scale(size,size,size).rotateZ(tilt);
    d.solids.add(arm,steel,x,y,z);
  }
  d.strip(amber,x-Math.sin(tilt)*size*9,y+Math.cos(tilt)*size*9,z,.79,.71,.79);
}

function launchBay(d:District,sign:number,z:number){
  const x=sign*31;
  d.box(carbon,x,-6.5,z,34,20,52);
  d.box(steel,x,3,z,33,1.5,54);
  for(let j=0;j<10;j++){
    d.strip(amber,x-sign*16,3.9,z-23+5*j,.86,.2,2.6);
    d.box(0x344652,x+sign*12.5,11,z-22+5*j,7,16,4.9);
    d.strip(ice,x+sign*8.8,15,z-22+5*j,.41,.67,3.3);
  }
  for(const k of [-1,1]){
    const hx=x+sign*5,hz=z+k*23;
    d.box(steel,hx,16,hz,4,30,4);
    for(let j=0;j<4;j++)d.box(j%2?amber:0xa23f31,hx,21+j*2.6,hz,4.31,2.4,4.31);
    d.box(0x91422e,x,32,hz,17,1.7,3.6);
    d.strip(amber,x-sign*7.1,33,hz,2,.43,3.9);
    d.box(silver,x-sign*7,28,hz,1,6,.76);
  }
  d.ring(amber,x-sign*2,3.94,z,9.7,.31);
  d.ring(ice,x-sign*2,3.93,z,8.5,.11);
}

// One trajectory for the transport and the camera following its ascent.
export function departure(t:number){
  const lift=T.MathUtils.smoothstep(t,.6,12);
  return {x:-29,y:7+lift*48+Math.max(0,t-12)*1.45,
    z:-41-Math.min(3,t)*.48-Math.max(0,t-8)**1.4,angle:lift*.43};
}

// Non-repeating landmarks. The arch is above the low route only. The high
// branch can pass on either side of a receiver without crossing its mast.
export function lunarPass(root:T.Group,track:Track,evacuation:boolean,era:number){
  const band=new T.Group(),ribs=new Batch();
  root.add(band);
  if(!evacuation){
    for(let i=0;i<17;i++){
      const a=i*Math.PI/16;
      const block=new T.IcosahedronGeometry(1,1).scale(6.6,5+i%4,8+i%3).rotateZ(a-.14);
      ribs.add(block,i%3?0x756e81:0x9892a3,24*Math.cos(a),-4+36*Math.sin(a),0);
    }
  }
  const gantry=new Batch(),beacon=new Batch(),metal=new T.MeshStandardMaterial({vertexColors:true});
  const bright=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.6,1.7,1.96)});
  const arch=ribs.empty?undefined:ribs.mesh(metal);
  if(arch)band.add(arch);
  const receivers=new T.Group();
  if(era!==0){
    for(let i=0;i<6;i++){
      const s=i%2?-1:1,z=131-i*55,x=s*(24+i%3*8),y=75+i%3*13;
      gantry.box(steel,x,y/2-4,z,2.4,y+15,3);
      for(const sign of [-1,1]){
        gantry.box(silver,x+sign*4,y-9,z,2,24,4);
        beacon.box(ice,x+sign*4,y-9,z+2.1,.47,20,.23);
      }
      for(let k=0;k<9;k++){
        gantry.box(k%2?carbon:steel,x,y-6-k*8,z,10,1,2.7);
      }
      gantry.add(new T.TorusGeometry(7,.6,6,22).rotateX(1.57),steel,x,y-2,z);
      beacon.box(0xff6247,x,y+4,z,.85,1.15,.86);
    }
    receivers.add(gantry.mesh(metal),beacon.mesh(bright));
    band.add(receivers);
  }
  track.follow(band);
  const ship=evacuation&&era===2?carrier():undefined;
  if(ship)root.add(ship);
  const middle=distanceAt(21.25);
  const takeoff=distanceAt(56);
  return (v:Visit)=>{
    const z=v.distance-middle;
    band.position.z=z;
    if(arch)arch.visible=!v.high && z>-280 && z<42;
    receivers.visible=v.high && z>-404 && z<186;
    if(!ship)return;
    const dz=v.distance-takeoff;
    if(v.film){
      const pos=departure(v.time);
      ship.visible=true;
      ship.position.set(pos.x,pos.y,pos.z);
      ship.rotation.x=pos.angle;
      return;
    }
    const rise=T.MathUtils.smoothstep(v.time,53,59);
    ship.visible=dz>-240&&dz<80;
    ship.position.set(v.x*.78-31,7+rise*17,dz);
    ship.rotation.x=.12+rise*.25;
  };
}
