import * as T from 'three';
import { Batch, plate } from './geometry';

// 2047 keeps the simpler painted livery. In 2187 the same class of orbital
// freighter has external tanks, a reinforced cargo spine and engine vanes.
// The two batches are also used on the lunar pad and outside the perimeter.
export function carrier(era:1|2=2){
  const shell=new Batch(),lit=new Batch();
  const future=era===2;
  const foil=future?0xbdcbd3:0xf0f5f8,navy=0x23324a,rib=0x546883,carbon=0x0b182b,glass=0x14608a;
  const stripe=future?0xd8812d:0x216be5,ice=0x57d6ff,white=0xbffcff;
  function barrel(b:Batch,color:number,x:number,y:number,z:number,front:number,back:number,len:number){
    b.add(new T.CylinderGeometry(back,front,len,12).rotateX(Math.PI/2),color,x,y,z);
  }
  function rim(b:Batch,color:number,x:number,y:number,z:number,r:number,width:number){
    b.add(new T.TorusGeometry(r,width,4,24),color,x,y,z);
  }
  // Swept pressure cabin, service tunnel and cut-off tail for the cargo ramp.
  barrel(shell,foil,0,0,-7.1,1.02,2.92,6.4);
  barrel(shell,navy,0,0,-10.39,.61,1.08,.53);
  shell.add(new T.SphereGeometry(1,12,7).scale(1.69,1.04,2.48),glass,0,1.16,-7.14);
  barrel(shell,carbon,0,0,1.6,2.79,2.79,11.8);
  for(let i=0;i<5;i++){
    const z=-2.91+i*2.21;
    barrel(shell,i===0?stripe:foil,0,0,z,2.86,2.86,2.09);
    rim(shell,navy,0,0,z-1.07,2.79,.13);
    shell.box(navy,0,2.84,z,1.69,.56,2.19);
    shell.box(rib,0,-2.83,z,1.85,.43,2.12);
    for(let j=0;j<4;j++)shell.box(rib,0,3.13,z-.73+.47*j,1.44,.12,.21);
  }
  barrel(shell,navy,0,0,7.32,2.87,2.46,1.68);
  rim(shell,rib,0,0,8.11,2.45,.14);
  shell.box(carbon,0,-.16,8.18,3.35,2.97,.22);
  for(let j=0;j<7;j++)shell.box(j===5?stripe:rib,0,-1.36+j*.39,8.33,2.81,.33,.18);
  for(const s of [-1,1]){
    lit.box(white,1.54*s,-.19,8.4,.12,2.51,.13);
    lit.box(ice,.77*s,1.67,8.12,1.28,.24,.24);
    const wing=plate([[2,-4.27],[5.23,-1.49],[9.71,4.65],[10.3,6.34],[5.21,5.6],[2,4.54]],.91);
    if(s<0)wing.rotateZ(Math.PI);
    shell.add(wing,rib,0,-.31,0);
    const x=6.74*s,y=.47;
    // Faceted tank pods and their contrasting mounting collars.
    shell.box(navy,4.07*s,.25,.91,1.7,1.93,10.26);
    barrel(shell,foil,4.08*s,.41,.47,1.16,1.16,10.65);
    barrel(shell,navy,4.08*s,.41,-5.44,.31,1.15,1.22);
    for(const z of [-3.78,3.85])barrel(shell,stripe,4.08*s,.41,z,1.22,1.22,.72);
    for(let k=0;k<7;k++)lit.box(ice,2.62*s,1.23,-4.38+k*1.12,.25,.29,.66);
    barrel(shell,foil,x,y,1.62,1.47,1.74,9.76);
    barrel(shell,navy,x,y,-3.76,.72,1.45,1.08);
    barrel(shell,stripe,x,y,4.95,1.76,1.78,.93);
    shell.add(plate([[-2,0],[1.48,3.23],[2.18,3.23],[2.75,0]],.38).rotateX(-Math.PI/2).rotateY(-Math.PI/2).rotateZ(.21*s),
      navy,x,1.92,2.1);
    lit.box(s===1?0x5bf9ff:0xff4836,s*10.04,-.12,6.19,.36,.25,.49);
    barrel(shell,carbon,x,y,7.34,1.71,1.34,2.48);
    for(let k=0;k<4;k++)rim(shell,rib,x,y,6.62+k*.49,1.62-.08*k,.128);
    if(future){
      // Radiator vanes terminate at the cold side of the exhaust.
      for(let k=0;k<14;k++){
        const a=k*Math.PI/7;
        shell.add(new T.BoxGeometry(.28,.3,1.94).rotateZ(a),k%2?navy:rib,
          x+1.67*Math.cos(a),y+1.67*Math.sin(a),6.81);
      }
      barrel(shell,carbon,x,y,8.6,1.39,1.51,.54);
    }
    const end=future?8.91:8.61;
    barrel(lit,ice,x,y,end,1.14,1.14,.12);
    rim(lit,white,x,y,end+.06,.81,.14);
    barrel(lit,white,x,y,end+.1,.55,.55,.12);
  }
  const ship=new T.Group();
  ship.add(shell.mesh(future?new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.34}):
    new T.MeshLambertMaterial({vertexColors:true,flatShading:true})),
    lit.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.8,2.2,2.3)})));
  return ship;
}
