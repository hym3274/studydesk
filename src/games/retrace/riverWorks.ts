import * as T from 'three';
import { distanceAt } from './course';
import { Batch } from './geometry';
import type { Visit } from './sceneryTiles';
import type { Track } from './track';

const rust=0x98442c,iron=0x344554,slate=0x6e8488;
const zinc=0xcdcdc2;

// Single, geographically fixed landmarks. Keep the low bridge away from
// high-route pilots, whose climb crosses its height before the first span.
export function riverWorks(root:T.Group,track:Track,restored:boolean,era:number){
  const bridge=new Batch(),tower=new Batch();
  const truss=era===0?0xad5432:era===1?rust:0x784937;
  if(!restored){
    bridge.box(iron,0,26,0,70,1.25,5.5);
    bridge.box(slate,0,26.71,0,69,.21,4.9);
    for(const s of [-1,1]){
      const z=s*2.52;
      bridge.box(truss,0,32,z,60,.61,.57);
      bridge.box(truss,0,26.2,z,68,.7,.67);
      bridge.box(0x857568,s*18,12,z,2.7,27,1.95);
      bridge.box(zinc,s*18,24.7,0,4,1.7,6.6);
      for(let i=-5;i<=5;i++){
        bridge.box(truss,i*6,29,z,.48,6.33,.49);
        if(i<5)bridge.add(new T.BoxGeometry(.43,8.2,.39).rotateZ(i>=0?-.76:.76),truss,i*6+3,29,z);
        if(i%2===0)bridge.box(0xe6bb74,i*6,26,z,.7,.47,.84);
      }
    }
    for(let i=-4;i<=4;i++)bridge.box(truss,i*6,32.13,0,.38,.36,5.4);
  }
  // Weather station and intake, or the head frame and ore conveyor.
  const weather=restored && era===2;
  const active=weather||era===1;
  for(const s of [-1,1]){
    const x=s*26,z=-s*38,top=weather?70:era===0?47:66;
    const paint=weather?0xbde1d6:era===0?slate:0xc86623;
    for(let floor=0;floor<top-2;floor+=9){
      for(const k of [-1,1]){
        tower.box(iron,x+k*3,floor+4.5,z,1.2,9,2.8);
        tower.add(new T.BoxGeometry(.76,10.3,.9).rotateZ(k*.61),paint,x,floor+4.5,z+k*.83);
      }
      tower.box(slate,x,floor+8.6,z,8.4,.91,4);
    }
    tower.box(paint,x,top,z,10,4,9);
    tower.box(iron,x,top+.3,z,10.2,1.45,9.2);
    if(weather){
      tower.add(new T.SphereGeometry(7,12,9,0,Math.PI*2,0,Math.PI*.65),zinc,x,top+5,z);
      tower.add(new T.TorusGeometry(10.3,.29,6,40).rotateX(Math.PI/2),0x64dde7,x,top+1,z);
      tower.add(new T.TorusGeometry(8.4,.63,5,36).rotateX(Math.PI/2),iron,x,top+2,z);
      tower.box(0x7aa9a7,x,top+13,z,.43,10,.45);
    }else if(era!==0){
      for(let k=0;k<8;k++){
        const y=top-2-k*4,z1=z-k*9;
        tower.add(new T.BoxGeometry(6,2.8,10).rotateX(-.418),iron,x,y,z1);
        tower.add(new T.BoxGeometry(4.3,.78,10).rotateX(-.418),paint,x,y+1.4,z1);
        if(k%2===1)tower.box(slate,x,y/2-1,z1,2,y,3.5);
      }
    }
    if(active)for(let i=-3;i<=3;i++)tower.box(0x9beaff,x+i*1.3,top+.3,z+4.7,.89,.71,.32);
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const arch=bridge.empty?undefined:bridge.mesh(mat),station=tower.mesh(mat);
  const group=new T.Group();
  if(arch)group.add(arch);
  group.add(station);root.add(group);
  track.follow(group);
  const crossing=distanceAt(21.2);
  return (v:Visit)=>{
    group.position.z=v.distance-crossing;
    group.visible=!v.film && group.position.z>-337 && group.position.z<143;
    station.visible=v.high;
    if(arch)arch.visible=!v.high;
  };
}
