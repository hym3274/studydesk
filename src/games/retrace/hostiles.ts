import * as T from 'three';
import { Batch, halo, place, plate, randomSequence } from './geometry';
import type { Hostile, Mission } from './mission';

const sides=[-1,1];
const steel=0x383c58, edge=0x8997ad, carbon=0x191729;
const gold=0xffb12d, ice=0x6be7ff, red=0xff2458;

export function fragment(glow:T.Texture) {
  const group=new T.Group();
  const rng=randomSequence(247);
  const geometry=new T.IcosahedronGeometry(2.28,2);
  const v=geometry.getAttribute('position');
  const color=new T.BufferAttribute(new Float32Array(v.count*3),3);
  const stone=new T.Color();
  for(let i=0;i<v.count;i++) {
    const x=v.getX(i), y=v.getY(i), z=v.getZ(i);
    const scale=1+Math.cos(x*3.1+y-z*1.3)*.099+Math.sin(z*3.72-y*2.32)*.071;
    v.setXYZ(i,x*scale*1.04,y*scale*.96,z*scale);
    if(i%3===0) stone.setHex(rng()>.87?0x50374c:rng()>.73?0x806369:0x524959);
    color.setXYZ(i,stone.r,stone.g,stone.b);
  }
  geometry.setAttribute('color',color);
  geometry.computeVertexNormals();
  const material=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,emissive:0x1f0c1a});
  const rock=place(group,geometry,material);
  const seams=new Batch();
  for(let i=0;i<32;i++){
    const a=rng()*Math.PI*2, b=Math.acos(2*rng()-1);
    seams.add(new T.OctahedronGeometry(1).scale(.45+rng()*.35,.18,.39).rotateZ(a).rotateY(b),
      i%3?0xff6630:gold,Math.sin(a)*Math.sin(b)*2.15,Math.cos(a)*Math.sin(b)*2.1,Math.cos(b)*2.11);
  }
  const ore=new T.MeshBasicMaterial({vertexColors:true});
  rock.add(seams.mesh(ore));
  halo(group,glow,0xff7e22,7,6,0,0,-.4);
  return {group,update(e:Hostile,m:Mission){
    const age=m.pilot.elapsed-e.born;
    rock.rotation.set(age*.72+e.slot,age*(-.91+e.slot*.33),e.slot*2.3);
    material.emissive.setHex(e.flash>m.pilot.elapsed?0xff8032:e.hp===1?0x65190e:0x1f0c1a);
    ore.color.setScalar(e.hp===1?3:1.5);
  }};
}

function activeCore(root:T.Group,glow:T.Texture,lights:T.MeshBasicMaterial) {
  const spin=new T.Group(), bezel=new Batch();
  for(let i=0;i<8;i++){
    const angle=Math.PI*i/4;
    bezel.add(new T.BoxGeometry(.88,.24,.21).rotateZ(angle),i%2?gold:red,
      -1.86*Math.sin(angle),1.86*Math.cos(angle),1.36);
  }
  bezel.add(new T.TorusGeometry(1.24,.15,6,24),gold,0,0,1.28);
  bezel.add(new T.IcosahedronGeometry(1.14,1),0xff9065,0,0,1.11);
  spin.add(bezel.mesh(lights));
  root.add(spin);
  halo(root,glow,0xff174c,8.3,7.1,0,0,2.37);
  return spin;
}

// Twin rotors unfold from the fuselage. Only the side with a lit bearing can be hit.
export function guardian(glow:T.Texture) {
  const group=new T.Group(), body=new T.Group();
  const armor=new T.MeshLambertMaterial({vertexColors:true});
  const cold=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.4,1.6,1.9)});
  const lights=new T.MeshBasicMaterial({vertexColors:true,fog:false});
  const hull=new Batch(), trim=new Batch();
  const rotors:T.Group[]=[];
  group.add(body);
  hull.add(new T.DodecahedronGeometry(1.94).scale(1.36,1,1.48),0x424463,0,0,-.5);
  hull.add(new T.TorusGeometry(1.71,.35,8,16),0xd4e4ee,0,0,.7);
  hull.box(steel,0,0,-1.5,9,1.23,1.33);
  for(const side of sides){
    hull.add(new T.BoxGeometry(.62,4.7,1.4).rotateZ(side*-.43),edge,side*1.8,.53,-1.43);
    trim.box(ice,side*2.81,2.72,-1.43,.47,.4,.94);
    const pod=new T.Group(), casing=new Batch(), blade=new Batch(), beam=new Batch();
    casing.add(new T.TorusGeometry(2.54,.52,8,32),0xe1e4e1,0,0,-.1);
    casing.add(new T.TorusGeometry(2.29,.31,8,32),0x30578a,0,0,.23);
    casing.add(new T.CylinderGeometry(1.09,1.47,2.92,10).rotateX(Math.PI*.5),carbon,0,0,-1.3);
    for(let i=0;i<9;i++){
      const a=i*Math.PI*2/9;
      blade.add(new T.BoxGeometry(.42,1.7,.21).rotateY(.63).rotateZ(a),0xa8bdd5,
        -1.46*Math.sin(a),1.46*Math.cos(a),-.31);
    }
    for(const part of sides){
      casing.add(new T.BoxGeometry(1.29,4.8,1.37).rotateZ(side*part*.78),
        part>0?0x9aaec8:0x4474a1,side*3.26,part*2.73,-.81);
      beam.add(new T.BoxGeometry(.21,4.21,.22).rotateZ(side*part*.78),ice,side*3.3,part*2.69,.08);
      beam.box(ice,side*4.93,part*4.37,-.68,.6,.47,.56);
    }
    const fan=blade.mesh(armor);
    fan.name='fan';
    pod.add(casing.mesh(armor),beam.mesh(cold),fan);
    body.add(pod);
    rotors.push(pod);
  }
  body.add(hull.mesh(armor),trim.mesh(cold));
  const core=activeCore(group,glow,lights);
  return {group,update(e:Hostile,m:Mission){
    const t=m.pilot.elapsed;
    body.position.set(-e.coreX,-e.coreY,0);
    core.rotation.z=t*2.9;
    for(let i=0;i<2;i++){
      const pod=rotors[i]!, side=sides[i]!;
      pod.position.set(side*(3.58+.6*Math.sin((t-m.phaseAt)*1.5)),side*1.58*Math.sin((t-m.phaseAt)*1.3),0);
      pod.getObjectByName('fan')!.rotation.z=t*side*9;
      pod.scale.setScalar(m.phase===2?.7:m.phase===1 && side<0?.76:1);
    }
    lights.color.setScalar(1.41+e.charge*2.5);
    armor.emissive.setHex(e.flash>t?0x412938:0x120f21);
  }};
}

// Lunar ore carrier. The paired excavators counter-rotate around its front intake.
export function carrier(glow:T.Texture) {
  const group=new T.Group(), body=new Batch(), lamps=new Batch();
  const armor=new T.MeshLambertMaterial({vertexColors:true});
  const lights=new T.MeshBasicMaterial({vertexColors:true,fog:false});
  const spin=new T.Group();
  const core=activeCore(group,glow,lights);
  body.add(new T.CylinderGeometry(3.44,4.7,6,12).rotateX(Math.PI/2),carbon,0,0,-2.86);
  body.add(new T.TorusGeometry(3.27,.68,6,24),0xbe5920,0,0,.22);
  body.add(new T.TorusGeometry(2.47,.27,6,24),edge,0,0,.26);
  body.box(steel,0,0,-4.6,18.2,4.6,5);
  body.box(carbon,0,3.8,-5.2,6.34,3,3);
  body.box(0xc65822,0,5.12,-5.2,7.6,1.5,4);
  for(let i=0;i<9;i++) lamps.box(ice,-3.2+i*.8,5.2,-3.12,.61,.35,.15);
  const mills:T.Group[]=[];
  for(const s of sides){
    body.add(plate([[s*2,-7],[s*11,-8],[s*13,-5],[s*7,1],[s*3,.5]],1.68),0x80516a,0,-.9,0);
    body.box(0x8f441f,s*6,0,-2.4,5.3,4.82,4.41);
    body.add(new T.CylinderGeometry(2.1,2.52,3.6,12).rotateX(Math.PI/2),steel,s*6,0,-.4);
    body.box(carbon,s*9.86,.44,-4,2.8,5.9,6);
    for(let i=0;i<5;i++) lamps.box(gold,s*9.82,i-1.66,-.92,1.56,.22,.27);
    const mill=new T.Group(), teeth=new Batch(), neon=new Batch();
    teeth.add(new T.TorusGeometry(1.69,.37,5,12),0x945735,0,0,0);
    teeth.add(new T.ConeGeometry(1.5,1.64,9).rotateX(Math.PI/2),edge,0,0,1.1);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      const x=Math.cos(a),y=Math.sin(a);
      teeth.add(new T.BoxGeometry(1.05,.62,.89).rotateZ(a+.39),i%2?0xd07328:edge,2.24*x,2.24*y,0);
      neon.add(new T.BoxGeometry(.42,.48,.11).rotateZ(a+.39),gold,2.46*x,2.46*y,.51);
    }
    mill.add(teeth.mesh(armor),neon.mesh(lights));
    mill.position.set(6*s,0,1.56);
    mills.push(mill);
    group.add(mill);
    for(let i=0;i<3;i++){
      body.box(edge,s*(2.65+i*.62),4.7,-5,.16,3.9+i*.94,.16);
      lamps.box(red,s*(2.65+i*.62),6.72+i*.47,-5,.23,.28,.23);
    }
  }
  const ring=new Batch();
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    ring.add(new T.BoxGeometry(.57,.28,.45).rotateZ(a),i%3?0xe55015:gold,-3.2*Math.sin(a),3.2*Math.cos(a),.86);
  }
  spin.add(ring.mesh(lights));
  group.add(body.mesh(armor),lamps.mesh(lights),spin);
  return {group,update(e:Hostile,m:Mission){
    const t=m.pilot.elapsed;
    for(const mill of mills) mill.rotation.z=Math.sign(mill.position.x)*t*(2.36+m.phase);
    spin.rotation.z=-t*.76;
    core.rotation.z=t*2.19;
    lights.color.setScalar(1.17+e.charge*1.68);
    armor.emissive.setHex(e.flash>t?0x4a2529:0x160718);
  }};
}
