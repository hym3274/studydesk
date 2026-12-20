import * as T from 'three';
import { brokenReceiver, fleetCraft } from './fleet';
import { halo } from './geometry';
import { smooth } from './transit';
import type { Cut } from './dialogue';

// The camera uses the actual western control building in crater(). The dish
// and the wreck stay fixed across the silent interval and the initial answer.
export function transmission(glow:T.Texture){
  const root=new T.Group(),wreck=brokenReceiver(),light=new T.Group();
  wreck.position.set(-7,-15.97,-35);
  wreck.rotation.y=.39;
  root.add(wreck,light);
  light.position.set(-26+Math.sin(.73)*.81*9,22+Math.cos(.73)*.81*9,-79);
  halo(light,glow,0x73eaff,9,9,0,0,0);
  halo(light,glow,0xbdefff,3,3,0,0,0);
  return {root,light,pose(camera:T.PerspectiveCamera,cut:Cut,p:number,time:number,narrow:boolean){
    const wait=cut==='silence';
    light.visible=!wait;
    light.scale.setScalar(1+.21*Math.cos(time*5.7));
    const size=camera.fov;
    if(wait){
      const pan=smooth(.12,.92,p);
      camera.position.set(-2.4+3.2*pan,-10.6+23*pan,-13-21*pan);
      camera.lookAt(-8-16*pan,-15+34*pan,-36-40*pan);
      camera.fov=narrow?size:48;
    }else if(cut==='reply'){
      camera.position.set(1-6*p,32+5*p,-59+4*p);
      camera.lookAt(-25.2,21.6,-79);
      camera.fov=narrow?size:39;
    }else{
      // Framed further out when Yui gives the date. The far side has no view of Earth.
      camera.position.set(5-9*p,29+5*p,-26);
      camera.lookAt(-23,13.6,-74);
      camera.fov=narrow?size:43;
    }
  }};
}

// The transport is still on the pad during the attack. Only the return
// sequence uses its take-off clock. No stolen gate is attached to these units.
export function incursion(glow:T.Texture){
  const root=new T.Group(),lead=fleetCraft(10,'sentry',glow).group;
  root.add(lead,lead.clone(),lead.clone());
  return {root,pose(camera:T.PerspectiveCamera,p:number,narrow:boolean){
    const fly=smooth(0,1,p);
    for(let i=0;i<3;i++){
      const ship=root.children[i]!,sign=i===0?0:i===1?-1:1;
      ship.position.set(-4+sign*9+13*fly,48+Math.abs(sign)*3-16*fly,-82+75*fly-10*Math.abs(sign));
      ship.rotation.set(.19,.19,-.33+fly*.52+sign*.08);
    }
    camera.position.set(2+12*fly,30+6*fly,9);
    camera.lookAt(-7+14*fly,41-11*fly,-77+64*fly);
    if(!narrow)camera.fov=32+18*fly;
  }};
}
