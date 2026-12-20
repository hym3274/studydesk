import * as T from 'three';
import { Batch, place } from './geometry';
import { smooth } from './transit';

const ink=0x0a1225, hull=0x22344a, steel=0x516881, trim=0x9fb4c2;
const amber=0xffb02e, blue=0x68edff, white=0xf1ffff, paint=0xe99524;
const sides=[-1,1];

// Local origin is the launch carriage, one metre above the deck. All of the
// static ribs, floor panels, gantries and markings share two draw calls.
export function hangar(glow:T.Texture){
  const group=new T.Group(),metal=new Batch(),lamps=new Batch();
  const body=new T.MeshStandardMaterial({vertexColors:true,metalness:.28,roughness:.54});
  const light=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.7,1.7,1.7)});
  const box=metal.box.bind(metal),lit=lamps.box.bind(lamps);
  box(ink,0,-1.62,-1,19,.5,37);
  box(ink,0,6.74,-1,19,.58,37);
  box(ink,0,2.5,16,19,8.3,.55);
  for(let j=0;j<14;j++){
    const z=-17.2+j*2.42;
    box(j%3?hull:steel,0,-1.37,z,2.58,.12,2.29);
    lit(amber,0,-1.29,z,.085,.03,1.51);
    for(const s of sides){
      box(hull,s*5.17,-1.39,z,7.22,.19,2.36);
      box(steel,s*1.46,-1.28,z,.115,.21,2.36);
      box(trim,s*3.85,-1.28,z,.086,.02,2.29);
      box(paint,s*6.31,-1.28,z,.14,.02,2.29);
      for(let k=0;k<3;k++){
        metal.add(new T.BoxGeometry(.28,.022,.68).rotateY(s*.65),paint,s*6.89,-1.28,z-.8+.8*k);
      }
      box(ink,s*4.28,-1.27,z,.39,.06,1.48);
      lit(white,s*4.28,-1.22,z,.2,.035,1.23);
      box(hull,s*8.77,2.4,z,.4,8,2.38);
      for(let k=0;k<5;k++) box(ink,s*8.53,.85+.14*k,z,.08,.077,1.57);
      box(steel,s*4.55,6.45,z,7.12,.15,2.28);
      if(j%2===0){
        box(steel,s*8.28,2.4,z,.74,7.9,.43);
        box(trim,s*7.89,1.53,z,.07,5.23,.14);
        metal.add(new T.BoxGeometry(4.3,.59,.6).rotateZ(-s*.72),hull,s*6.59,5.04,z);
        metal.add(new T.BoxGeometry(3.38,.095,.63).rotateZ(-s*.72),trim,s*6.59,4.89,z);
        box(hull,0,6.23,z,10,.41,.64);
        lit(white,s*3.04,5.99,z,3.53,.046,.32);
        box(ink,s*7.5,.1,z,1.46,2.8,1.7);
        box(hull,s*7.45,.26,z,1.48,2.28,1.72);
        for(const y of [.26,.64,1]) lit(y===1?amber:blue,s*6.68,y,z,.07,.105,1.14);
      }
    }
  }
  for(const s of sides){
    for(const [y,x,r] of [[5.93,1.46,.16],[5.93,1.01,.12],[4.11,7.79,.21],[3.7,7.79,.13]] as const){
      metal.add(new T.CylinderGeometry(r,r,33,8).rotateX(Math.PI/2),steel,s*x,y,-1);
    }
    box(steel,s*7.69,1.83,-.8,1.9,.18,33);
    box(paint,s*6.74,2.84,-.8,.071,.084,33);
    for(let j=0;j<24;j++) box(paint,s*6.74,2.31,-16+j*1.36,.071,1.06,.071);
    box(ink,s*5.47,2.16,15.43,2.66,7.1,.5);
    lit(blue,s*4.01,2.44,15.24,.11,5,.14);
    box(steel,s*7.73,2.25,-16.78,3.35,8.5,1);
    box(ink,s*5.96,2.25,-16.65,.47,8.4,1.49);
    lit(amber,s*5.66,2.25,-15.84,.126,7.16,.12);
    for(let j=0;j<6;j++){
      box(hull,s*5.64,.49,15-j*.76,2.1,3.32,.71);
      lit(blue,s*4.54,1.44,15-j*.76,.081,.46,.64);
    }
  }
  for(let j=0;j<8;j++) box(hull,0,-.71+j*.87,15.45,7.3,.79,.33);
  lit(amber,0,5.31,15,7.23,.11,.13);
  box(ink,0,5.9,-16.76,12,1.32,1.51);
  for(let i=-3;i<=3;i++) lit(white,i*1.52,5.4,-15.95,1.24,.15,.1);
  group.add(metal.mesh(body),lamps.mesh(light));
  const doors:T.Group[]=[],shoes:T.Mesh[]=[];
  const status=new T.MeshBasicMaterial({color:0xff4721});
  for(const s of sides){
    const leaf=new T.Group(),frame=new Batch();
    frame.box(hull,s*3.02,2.24,0,6.06,7.5,.33);
    for(let j=0;j<7;j++){
      const y=-.92+j*1.02;
      frame.box(steel,s*3.04,y,.24,5.81,.93,.18);
      frame.box(hull,s*3.04,y,.34,5.2,.71,.063);
      frame.box(ink,s*1.05,y,.41,.39,.87,.19);
      frame.box(ink,s*5.1,y,.41,.39,.87,.19);
    }
    frame.box(ink,s*.32,2,.38,.55,7,.37);
    for(let i=0;i<10;i++) frame.add(new T.BoxGeometry(.72,.26,.06).rotateZ(s*.47),paint,s*.37,-.91+i*.68,.62);
    for(const j of [-1,1]) frame.add(new T.BoxGeometry(2.5,.27,.08).rotateZ(s*j*.73),trim,s*2.94,2+j*.79,.49);
    leaf.add(frame.mesh(body));
    place(leaf,new T.BoxGeometry(.095,6.9,.13),status,s*.083,2,.7);
    group.add(leaf);doors.push(leaf);
    const mount=new Batch();
    mount.box(ink,0,-.98,0,1,.62,3.92);
    mount.box(steel,0,-.7,0,.53,.52,3.14);
    for(const z of [-1.3,1.3]) mount.box(paint,0,-.63,z,.61,.56,.36);
    const shoe=mount.mesh(body);
    group.add(shoe);shoes.push(shoe);
  }
  const shade=place(group,new T.PlaneGeometry(8.6,6.36).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:glow,color:0x000005,transparent:true,depthWrite:false,opacity:.93}),0,-1.14,0);
  const rail=new Batch();
  for(const s of sides) for(let j=-4;j<=4;j++){
    rail.add(new T.BoxGeometry(.14,.04,1.04).rotateY(-s*.84),blue,s*.52,-1.24,j*4);
  }
  const runners=rail.mesh(light);
  group.add(runners);
  const fill=new T.PointLight(0xa7dfff,51,16,2);
  fill.position.set(-3,4,3);
  group.add(fill);
  const lamp=new T.PointLight(0xff972b,32,13,2);
  lamp.position.set(4,2,-3);
  group.add(lamp);
  return {group,update(p:number,time:number,reduce:boolean){
    const open=smooth(.36,.645,p);
    const release=smooth(.605,.71,p);
    for(let i=0;i<2;i++){
      doors[i]!.position.set(sides[i]!*open*6.02,0,-16.96);
      shoes[i]!.position.set(sides[i]!*(.83+release*.62),-release*.86,0);
    }
    status.color.setHex(open>.65?0x63ffff:0xff5720);
    shade.material.opacity=.93-.52*release;
    runners.position.z=reduce?0:-((time*2.1+release*3)%4);
    lamp.intensity=(reduce?20:24+11*Math.sin(6*time))*(1-open);
  }};
}
