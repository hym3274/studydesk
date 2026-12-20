import * as T from 'three';
import { distanceAt, relayPosition, type Route, type Wall } from './course';
import { Batch, place, randomSequence } from './geometry';
import type { Mission } from './mission';
import type { Track } from './track';

const dark=0x14243e, alloy=0x527596, ice=0x62e9ff, amber=0xff9b39;
const sides=[-1,1];

function structure(body:Batch,light:Batch,flat=false) {
  const group=new T.Group();
  const material=flat ? new T.MeshBasicMaterial({vertexColors:true}) : new T.MeshLambertMaterial({vertexColors:true});
  group.add(body.mesh(material),light.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.7,1.7,1.7)})));
  return group;
}

function stoneArch() {
  const rock=new Batch(), lights=new Batch();
  for(const s of sides){
    for(let k=0;k<4;k++){
      rock.add(new T.CylinderGeometry(6-k*.5,6.6-k*.5,6.4,6),[0x271a4e,0x471955,0x9a355e,0xfc6243][k]!,
        s*(18.9-k*.43),2+k*6,0);
    }
    rock.add(new T.BoxGeometry(11,4,6).rotateZ(s*-.48),0x542260,s*11,19,0);
    for(let j=0;j<3;j++) lights.box(0xffad54,s*(11.7-j*1.2),16.4+j*.55,3.1,.64,.31,.21);
  }
  rock.box(0x852758,0,22,0,33,4,6.4);
  rock.box(0xff7239,0,24.4,0,30,1.1,5.9);
  return structure(rock,lights,true);
}

// Ribs, guide lamps and an opaque vault sized to keep the full control envelope open.
function tunnelSection(port:boolean) {
  const frame=new Batch(), lights=new Batch();
  for(const s of sides){
    frame.box(dark,s*13.8,8.1,0,1.12,17.4,13.2);
    frame.box(alloy,s*13,8,0,.83,17,1.2);
    frame.add(new T.BoxGeometry(5,.94,1.4).rotateZ(-s*.79),alloy,s*11.9,15,0);
    for(const y of [2,6,10,13]){
      frame.box(0x273d56,s*13.1,y,0,.5,1.76,12.7);
      lights.box(y===10?amber:ice,s*12.76,y,0,.18,.18,12.35);
    }
    lights.box(ice,s*12.47,6.8,0,.26,10,.64);
    frame.box(port?alloy:0xe7bd81,s*11.6,.3,0,3.8,.8,12.9);
    frame.box(dark,s*10,17.45,0,1,1,13.2);
  }
  frame.box(dark,0,18.3,0,29,1.28,13.3);
  frame.box(alloy,0,17.5,0,24,.67,1.55);
  for(let k=-2;k<=2;k++) lights.box(port?ice:amber,4*k,17,0,2.5,.29,.63);
  return structure(frame,lights);
}

function windTower() {
  const body=new Batch(), lamps=new Batch();
  body.add(new T.CylinderGeometry(.72,2.2,68,10),0xf3f5f0,0,-34,0);
  for(let i=0;i<3;i++) body.add(new T.CylinderGeometry(.93,1.04,1.25,10),0xf15326,0,-4-i*3,0);
  body.add(new T.CylinderGeometry(1.55,1.55,4.8,12).rotateX(Math.PI/2),0xfaffff,0,0,-.32);
  lamps.add(new T.SphereGeometry(.26),0xff1e21,0,1.53,0);
  const tower=structure(body,lamps);
  const blades=new Batch(), tips=new Batch();
  for(let j=0;j<3;j++){
    const a=j*Math.PI*2/3;
    blades.add(new T.CylinderGeometry(.24,1,17,5).rotateZ(a),0xfffef0,-8.5*Math.sin(a),8.5*Math.cos(a),0);
    tips.add(new T.CylinderGeometry(.24,.4,2,5).rotateZ(a),0xfb431d,-16*Math.sin(a),16*Math.cos(a),0);
  }
  blades.add(new T.SphereGeometry(1.39,16,12),0xff4825,0,0,.3);
  const rotor=structure(blades,tips);
  rotor.name='blades';
  rotor.position.z=2.25;
  tower.add(rotor);
  return tower;
}

function station() {
  const body=new Batch(), lights=new Batch();
  for(const s of sides){
    body.box(dark,s*22,7,0,13,27,18);
    body.box(alloy,s*21,6,0,14,8,22);
    body.box(dark,s*22,20,0,16,3,20);
    for(let k=0;k<7;k++){
      body.box(0x1c2c48,s*20,6,-8+k*2.9,13,10,.38);
      lights.box(k%2?ice:amber,s*13.44,6,-8+k*2.9,.2,7,.2);
    }
    for(const y of [-4,16,19]) lights.box(ice,s*22,y,0,16.1,.3,20.3);
    body.add(new T.CylinderGeometry(3,4.7,4,10),alloy,s*22,-8,0);
    lights.add(new T.CylinderGeometry(4.61,3.15,1.32,10),ice,s*22,-10.5,0);
    // Solar wings and the structural booms holding them off the side of the platform.
    body.box(0xe2e9ef,s*42,11,0,33,.79,.8);
    for(let j=0;j<7;j++){
      body.box(0x19378d,s*(31+j*4),11,0,3.76,.5,21);
      for(let k=0;k<5;k++) lights.box(0x276aba,s*(31+j*4),11.25,-10+k*5,3.5,.12,.14);
    }
    body.box(alloy,s*22,28,-6,.53,16,.53);
    lights.box(0xff3114,s*22,36,-6,.68,.62,.68);
  }
  body.box(dark,0,-4.5,0,32,2,9);
  lights.box(ice,0,-3.42,0,29,.17,1.2);
  return structure(body,lights);
}

function conduit() {
  const metal=new Batch(), lights=new Batch();
  for(let k=0;k<12;k++){
    const a=k*Math.PI/6, x=Math.sin(a)*17, y=7+Math.cos(a)*17;
    metal.add(new T.BoxGeometry(8.95,1.6,3).rotateZ(-a),alloy,x,y,0);
    metal.add(new T.BoxGeometry(5,2,3.4).rotateZ(-a),dark,x,y,0);
    lights.add(new T.BoxGeometry(4,.48,.22).rotateZ(-a),k%3===0?amber:ice,x,y,1.8);
  }
  return structure(metal,lights);
}

function barrier() {
  // Normalised to a unit square. The visible red area and collision plane
  // share the same limit in course coordinates.
  const group=new T.Group();
  const face=new T.MeshBasicMaterial({
    color:0xff2236,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide,fog:false
  });
  place(group,new T.PlaneGeometry(),face);
  const bars=new Batch(), neon=new Batch();
  for(let i=0;i<8;i++){
    neon.box(0xff3147,0,i/8-.44,.04,1,.017,.032);
  }
  for(const side of sides) {
    bars.box(0x360e25,0,side*.476,0,1,.052,.3);
    bars.box(0x360e25,side*.488,0,0,.024,1,.3);
    neon.box(0xff284e,side*.487,0,.21,.012,1,.1);
    for(let j=0;j<14;j++){
      neon.box(0xff7332,(j+.5)/14-.5,side*.475,.21,.052,.03,.1);
    }
  }
  const strips=structure(bars,neon,true);
  strips.traverse(obj=>{if(obj instanceof T.Mesh) obj.material.fog=false;});
  group.add(strips);
  return {group,face};
}

function wallPanel(w:Wall) {
  const vertical=w.direction==='right' || w.direction==='left';
  const edge={left:12,right:-12,up:0,down:16}[w.direction];
  const middle=(edge+w.limit)/2, length=Math.abs(edge-w.limit);
  return {
    x:vertical?middle:0, y:vertical?8:middle,
    width:vertical?length:24, height:vertical?16:length
  };
}

function cave() {
  const body=new Batch(),glints=new Batch();
  const rng=randomSequence(535);
  for(let j=0;j<=14;j++) {
    const a=(j-7)*Math.PI/11;
    const x=17*Math.sin(a),y=6.4+14.9*Math.cos(a);
    body.add(new T.DodecahedronGeometry(4.45,0).scale(1.22,.82,2.36).rotateZ(-a),
      [0x225680,0x187d9f,0x1f7eae,0x3bbbc9][j%4]!,x,y,0);
    const h=.92+2.03*rng();
    if(j%2===1 && y>14) body.add(new T.ConeGeometry(.73,h,5).rotateZ(Math.PI-a),
      0x70cfdc,x*.84,y-2.9,2.85);
    if(j%4===2) glints.add(new T.OctahedronGeometry(1).scale(.26,1.23,.24).rotateZ(-a+.26),0x5ce4ff,x*.81,y*.858,0);
  }
  return structure(body,glints);
}

function collector() {
  const body=new Batch(), lights=new Batch();
  for(const s of sides){
    body.box(0x24374e,s*23,-14,0,10,61,11);
    body.box(0xcfebeb,s*22.5,13,0,11,8,13.4);
    for(let k=0;k<4;k++){
      body.add(new T.CylinderGeometry(.9,1.18,22,8),0xbe4526,s*(17.4+k*1.31),1,2.5);
      lights.add(new T.CylinderGeometry(1.21,1.21,.56,8),ice,s*(17.4+k*1.31),5,2.5);
    }
    body.box(0xf86934,s*22,18,0,12,2.3,14);
    body.add(new T.BoxGeometry(10,.83,1.56).rotateZ(.64*s),alloy,s*13,21,0);
    for(const y of [3,6,9,11,15]) lights.box(ice,s*16.9,y,0,.41,.23,12);
  }
  body.box(0x354758,0,26,0,27,3,4);
  lights.box(ice,0,24.4,0,25,.19,1.33);
  return structure(body,lights);
}

export function ruinedBridge() {
  const body=new Batch(), lights=new Batch();
  for(const side of sides) {
    const dx=side*18;
    body.box(0x2b3844,dx,.3,0,7,8,8);
    body.add(new T.BoxGeometry(8,5.8,9).rotateZ(side*.32),0x938b7d,dx,4.2,0);
    body.add(new T.BoxGeometry(8.4,.9,9.1).rotateZ(side*.32),0xd65324,dx,5.6,0);
    for(let i=0;i<3;i++) {
      const h=5+i*1.8;
      body.add(new T.CylinderGeometry(.58,.68,h,8).rotateZ(-side*.28),0x8a472f,side*(17+i*1.6),h*.55,3);
    }
    // Broken spans dive into the water short of the playable corridor.
    for(const z of [-2.9,2.9]){
      body.add(new T.BoxGeometry(12,.84,.87).rotateZ(side*.85),0x7c543c,side*14,2,z);
      for(let k=0;k<4;k++){
        body.add(new T.BoxGeometry(2.5,.22,.22).rotateZ(side*(k%2?.11:1.55)),0x895131,
          side*(10.7+1.5*k),.28+1.72*k,z);
      }
    }
    for(let i=0;i<6;i++){
      body.add(new T.BoxGeometry(1.48,.44,3).rotateY(.7*i),i%2?0x576363:0xaf5426,
        side*(12+i%3),.06,7+i*1.48);
      lights.box(0x428585,side*12,.06,6+i*1.48,.2,.04,1.27);
    }
  }
  return structure(body,lights);
}

function antenna() {
  const mount=new Batch(), signal=new Batch();
  mount.add(new T.CylinderGeometry(2,4.5,16,8),alloy,0,-9,0);
  mount.add(new T.CylinderGeometry(5.1,4.2,1.8,10),dark,0,-1,0);
  for(let j=0;j<7;j++){
    const r=3+j;
    mount.add(new T.CylinderGeometry(r+1,r,1.28,16,1,true),j%2?0xc3ebff:0x95b4d1,0,(j+1)*1.28,0);
  }
  mount.add(new T.CylinderGeometry(.42,.78,12,8),amber,0,6,0);
  signal.add(new T.SphereGeometry(1.15,10,6),0xff2730,0,12,0);
  signal.add(new T.TorusGeometry(9.8,.32,5,20).rotateX(Math.PI/2),ice,0,9.78,0);
  return structure(mount,signal);
}

function orbitalRelay(){
  const body=new Batch(), panels=new Batch();
  body.add(new T.CylinderGeometry(2.4,2.4,9,8).rotateX(Math.PI/2),0xf9ebda,0,0,0);
  body.add(new T.CylinderGeometry(1.8,1.8,10,8).rotateX(Math.PI/2),alloy,0,0,0);
  body.box(amber,0,0,0,32,.67,1.73);
  for(const s of sides){
    body.add(new T.TorusGeometry(2.47,.26,5,12),0xe87a2e,0,0,s*3);
    for(let i=0;i<5;i++){
      const x=s*(4.5+i*3.23);
      body.box(0x8e99b1,x,0,1,3.29,9,.45);
      for(let j=0;j<4;j++) panels.box(j%2?0x254abb:0x2e3990,x,j*2.23-3.29,1.36,3.04,2.06,.26);
    }
    panels.box(0xfa3426,s*19.2,0,1,.63,.54,.57);
  }
  return structure(body,panels);
}

export function scenery() {
  const root=new T.Group();
  const props:{level:number;era:number; mesh:T.Group; d:number; route?:Route; x:number; y:number; rotor?:T.Object3D}[]=[];
  let level=0, era=0;
  function add(mesh:T.Group,d:number,route?:Route,x=0,y=0) {
    const copy=mesh.clone();
    root.add(copy);
    props.push({level,era,mesh:copy,d,route,x,y,rotor:copy.getObjectByName('blades')});
  }
  const arch=stoneArch();
  for(const t of [2.5,5.4,8.8,9.2,9.6,12.8]) add(arch,distanceAt(t));
  era=1;
  const bore=tunnelSection(false), subway=tunnelSection(true);
  for(let i=0;i<15;i++) {
    add(bore,distanceAt(20.25)+12*i,'coast');
  }
  const turbine=windTower();
  for(let i=0;i<13;i++) add(turbine,distanceAt(16.8+i*.91),'ridge',(i%2?-1:1)*(31+i%3),i%3*4+4);
  era=2;
  for(let i=0;i<15;i++) add(subway,distanceAt(35.87)+12*i);
  const hub=station(), hoop=conduit();
  for(const t of [31.8,34.3,41.5,43.5]) add(hoop,distanceAt(t));
  level=1;
  const caveWall=cave();
  // The same arch continues beyond the gate. With the ice gone, only the
  // broken station supports remain at these coordinates.
  for(const age of [0,1]){
    era=age;
    for(let i=0;i<17;i++) add(caveWall,distanceAt(19.82)+i*12,'coast');
    for(let i=0;i<10;i++) add(caveWall,distanceAt(29.3)+i*12,'coast');
  }
  era=1;
  const dish=antenna();
  for(let i=0;i<6;i++) add(dish,distanceAt(17.4+1.76*i),'ridge',(i%2?-1:1)*26,-3);
  const coil=collector(), wreck=ruinedBridge();
  for(const t of [3.15,6.67,10.4,12.3,17.4,25.9,31.9,33.1,35.7,39.6,40.3,41.1,45.7,49.1,53.9,57.6]){
    era=1;
    add(coil,distanceAt(t));
    era=2;
    add(wreck,distanceAt(t));
  }
  era=1;
  for(const t of [46.8,47.17,47.54,51.1,51.65,52.2,55.8]) add(hoop,distanceAt(t));
  level=14;
  for(const age of [1,2]){
    era=age;
    for(let j=0;j<7;j++)add(turbine,distanceAt(17.7+j*1.67),'ridge',(j%2?-1:1)*46,1+j%3*4);
  }
  level=8;
  // Only a small survey station and one relay predate the industrial mine.
  const sat=orbitalRelay();
  for(let j=0;j<7;j++){
    const sign=j%2?1:-1;
    era=1;
    if(j===3) add(sat,distanceAt(16.8+1.45*j),'ridge',sign*36,15+j%3*4);
    era=2;
    add(sat,distanceAt(45.1+2*j),undefined,-sign*39,7-j%3*10);
  }
  for(const t of [6.1,11.4,24.8,31.8,35.1,39.9,43.4,48.3,53.9,57.4]) add(hub,distanceAt(t));
  for(const t of [3.4,7.3,9.1,12.7,23.3,26.2,32.5,36.6,42.2,46.7,50.1,55.9]) add(hoop,distanceAt(t));
  const field=barrier();
  const relay=new T.Group();
  const core=new T.MeshBasicMaterial({color:0xffbf20,fog:false});
  place(relay,new T.OctahedronGeometry(1.43),core);
  place(relay,new T.TorusGeometry(1.42,.22,5,8),new T.MeshBasicMaterial({color:0x25142c}));
  const passed=field.group.clone(),passedRelay=relay.clone();
  root.add(field.group,relay,passed,passedRelay);

  function positionBarrier(track:Track,m:Mission,wall:Wall|undefined,panelMesh:T.Group,device:T.Group){
    const depth=wall?wall.distance-m.distance:Infinity;
    device.visible=!!wall?.relay && depth<140;
    if(wall && device.visible){
      track.position(device.position,{...relayPosition(wall),depth:depth-.55});
      device.rotation.z=m.pilot.elapsed*2.1;
    }
    panelMesh.visible=!!wall && depth<139;
    if(wall && panelMesh.visible){
      const panel=wallPanel(wall);
      track.position(panelMesh.position,{...panel,depth});
      panelMesh.scale.set(panel.width,panel.height,1);
    }
  }

  function update(track:Track,m:Mission,visibleEra=m.pilot.era) {
    for(const p of props) {
      const depth=p.d-m.distance;
      p.mesh.visible=p.era===visibleEra && (m.level.id===p.level||m.level.id===13&&p.level===0) && (!p.route||p.route===m.route) && depth<195 && depth>-30;
      if(!p.mesh.visible) continue;
      track.position(p.mesh.position,{x:p.x,y:p.y,depth});
      if(p.rotor) p.rotor.rotation.z=p.d+m.pilot.elapsed*1.1;
      if(p.mesh.position.y>45) track.orient(p.mesh,depth);
    }
    const wall=m.level.walls[m.route][m.nextWall];
    positionBarrier(track,m,wall,field.group,relay);
    positionBarrier(track,m,m.passedWall,passed,passedRelay);
    core.color.setHex(m.pilot.elapsed-m.relayFlash<.12?0xffffff:m.relayHp>1?0xffc829:0xff7820);
    field.face.opacity=.28+.085*Math.sin(13*m.pilot.elapsed);
  }
  return {root,update};
}
