import * as T from 'three';
import { buildEnemy } from './actors';
import { Batch, place } from './geometry';
import { smooth } from './transit';

// Reuse the machines from the coast. This camera is inside an uncrewed
// launch bay, not a wave: no lock, firing logic or collision models.
export function lunarDepot(glow:T.Texture){
  const root=new T.Group(),metal=new Batch(),lit=new Batch();
  root.position.set(0,73,0);
  const deep=0x101924,blue=0x344559,panel=0x61758b,paint=0xb9cccf;
  const ice=0x77defb,warm=0xffc05b;
  const foreground=buildEnemy('vee',glow,'crossing').group;
  const chief=buildEnemy('boss',glow,'crossing').group;
  chief.position.set(0,4.13,-7);
  root.add(chief);
  // Deck level, recessed launch tracks and a heavy segmented service hatch.
  metal.box(deep,0,-.55,0,54,1,62);
  metal.box(deep,0,8,-18,54,26,.7);
  metal.box(deep,0,15,0,54,1,62);
  for(let i=0;i<13;i++){
    metal.box(i%2?blue:panel,0,i*.91+.46,-17.15,24,.82,.5);
    for(const side of [-1,1]){
      metal.box(deep,side*11.54,.44+i*.91,-16.61,1,.78,.7);
      lit.box(i%4?warm:ice,side*10.65,.45+i*.91,-16.61,.46,.69,.15);
    }
  }
  for(let j=0;j<15;j++){
    const z=-15+j*2.6;
    for(const s of [-1,1]){
      metal.box(blue,5.1*s,-.081,z,9.61,.18,2.52);
      metal.box(panel,13*s,-.083,z,4.7,.18,2.52);
      metal.box(paint,10*s,.13,z,.2,.13,2.42);
      lit.box(j%4?ice:warm,10.44*s,.11,z,.19,.1,1.51);
      if(j>4)lit.add(new T.BoxGeometry(.17,.05,1.35).rotateY(.43*s),warm,.32*s,.06,z);
    }
  }
  for(const side of [-1,1]){
    const x=side*16.85;
    metal.box(blue,x+side*2,6,.1,2,18,52);
    metal.box(panel,x*.77,10.65,1,5.72,.7,40);
    metal.box(blue,x*.76,11.45,1,6,.74,40);
    lit.box(ice,x*.64,11.43,1,.21,.37,40);
    for(let j=0;j<8;j++){
      const z=-14.5+5*j;
      metal.box(panel,x,5.6,z,2.36,12,2.22);
      metal.add(new T.BoxGeometry(1.55,7.6,1.7).rotateZ(.77*side),blue,x*.86,10.1,z);
      lit.box(ice,x-side*1.24,5.88,z,.3,6.34,.66);
      lit.box(paint,x*.71,10.1,z,.77,.14,3.9);
      for(let k=0;k<3;k++)lit.box(warm,x-side*1.29,1.06+.54*k,z,.2,.18,1.53);
      if(side===1){
        metal.box(panel,0,13.18,z,35,1.48,.64);
        lit.box(ice,0,12.29,z,9.46,.14,.38);
      }
    }
    // Braces meet the two engine housings. The empty aisle stays in view.
    for(const x of [4.61,8.23]){
      metal.box(blue,x*side,1.32,-7,1.29,2.5,4.7);
      lit.box(warm,x*side,.81,-4.6,.56,.25,.09);
    }
    for(let i=0;i<3;i++){
      const z=1+5.2*i,x=side*6.78;
      const unit=foreground.clone();
      unit.position.set(x,2.29,z);
      unit.rotation.y=-side*.26;
      root.add(unit);
      metal.box(deep,x,.54,z,6.16,1.1,3.27);
      metal.box(panel,x,1.16,z,4.91,.16,3.21);
      metal.box(blue,x,1.65,z,.69,.93,1.45);
      lit.box(ice,x,.65,z+1.71,4.74,.11,.11);
      for(let j=0;j<=i;j++)lit.box(warm,x-side*3.12,.61,z+.38*j,.13,.45,.22);
    }
  }
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.34});
  const lights=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.84,1.84,1.9)});
  root.add(metal.mesh(skin),lit.mesh(lights));
  // A traversing diagnostic rail illuminates the inactive centre unit.
  const rail=new T.Group();
  place(rail,new T.BoxGeometry(22.5,.8,1.45),new T.MeshLambertMaterial({color:panel}),0,10.68,0);
  place(rail,new T.BoxGeometry(17.9,.18,.67),new T.MeshBasicMaterial({color:0xbef9ff}),0,10.18,0);
  const wash=new T.PointLight(0xb0deff,126,22,2);
  wash.position.y=9.3;rail.add(wash);root.add(rail);
  return {root,pose(camera:T.PerspectiveCamera,v:number){
    const move=smooth(0,.57,v),close=smooth(.64,1,v);
    const narrow=camera.aspect<1.15;
    rail.position.z=-11+13*smooth(.05,.87,v);
    camera.position.set(6.3-7.6*move-1.72*close,root.position.y+10.6-4.85*move+1.34*close,
      21.8-9.3*move+3.25*close+(narrow?8:0));
    camera.lookAt(-.3,root.position.y+3.05+.85*move,-5);
    // Preserve the two outer engines in portrait and square windows.
    const minimum=T.MathUtils.radToDeg(2*Math.atan(.55/camera.aspect));
    camera.fov=Math.max(narrow?61:43.5,minimum);
  }};
}
