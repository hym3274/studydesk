import * as T from 'three';
import { halo, place, plate, Batch, randomSequence } from './geometry';
import { escapeDepth, farShot, sweepDuration, sweepRadius, type Hostile, type Mission } from './mission';
import type { Track } from './track';
import { forkX, type Point } from './course';
import { ring } from './models';
import { carrier, fragment, guardian } from './hostiles';
import type { Field } from './levels';

const armor=0x25213e, accent=0xff383c, trim=0x754481, hot=0xffca6a;
const sides=[-1,1];

function buildEnemy(kind:Hostile['pattern'], glow:T.Texture, field:Field) {
  if(kind==='rock') return fragment(glow);
  if(kind==='boss' && field==='polar') return guardian(glow);
  if(kind==='boss' && field==='moon') return carrier(glow);
  const group=new T.Group(), hull=new Batch(), detail=new Batch();
  const heavy=kind==='pursuit'||kind==='sentry';
  const chief=kind==='boss';
  const radius=chief?1.58:heavy?.84:.58;
  const pods:T.Group[]=[];
  const body=new T.MeshLambertMaterial({vertexColors:true,emissive:0x180d23});
  const lights=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.6,1.4,1.25),fog:false});

  // All craft face the chase camera. The bright central eye is also the lock point.
  hull.add(new T.IcosahedronGeometry(radius*1.5,1).scale(1.36,.93,1),armor,0,0,0);
  hull.add(new T.TorusGeometry(radius*1.12,radius*.32,6,12),trim,0,0,radius);
  detail.add(new T.TorusGeometry(radius*.91,radius*.099,5,24),accent,0,0,radius*1.27);
  detail.add(new T.SphereGeometry(radius*.75,12,8),hot,0,0,radius*1.16);
  halo(group,glow,0xff3250,radius*6,radius*4,0,0,radius*1.96);
  const spin=new T.Group();
  group.add(spin);

  if(chief){
    const crown=new Batch();
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4;
      crown.add(new T.BoxGeometry(1.28,.26,.42).rotateZ(a),k%2?hot:0xff355d,
        -2.62*Math.sin(a),2.62*Math.cos(a),.4);
    }
    spin.add(crown.mesh(lights));
    hull.add(new T.TorusGeometry(2.55,.29,6,32),armor,0,0,0);
    hull.box(armor,0,0,-.7,11.4,1.6,1.8);
    for(const sign of sides){
      const wing=new T.Group(), metal=new Batch(), vents=new Batch();
      wing.scale.x=sign;
      wing.position.x=sign*2.65;
      group.add(wing);
      pods.push(wing);
      metal.add(plate([[-.5,-2.9],[3.4,-2.22],[6.68,.24],[5.42,1.2],[.1,.54]],.75,.08),0x252e47,0,-.38,0);
      metal.add(plate([[1.58,-2.45],[3.36,-2.26],[6.72,.21],[5.48,1.1]],.79),0xb7254d,0,-.37,0);
      metal.add(new T.OctahedronGeometry(1).scale(1.44,1.3,3),0x9ea7c5,1.92,0,-.1);
      metal.add(new T.CylinderGeometry(.94,1.25,2.55,8).rotateX(Math.PI/2),armor,1.99,0,.7);
      for(const v of sides){
        const blade=plate([[0,0],[1.82,0],[4.1,2.36],[3.6,2.92],[2.61,2.25]],.49,.045)
          .rotateX(-v*Math.PI/2);
        metal.add(blade,0x612950,1.74,v*.39,.16);
        metal.add(new T.BoxGeometry(2.4,.32,.62).rotateZ(v*.75),accent,4.51,v*1.23,.43);
        vents.add(new T.BoxGeometry(1.8,.12,.22).rotateZ(v*.75),hot,4.58,v*1.22,.82);
      }
      for(let k=0;k<4;k++) vents.box(0xff3752,.16+.31*k,0,.94,.14,.67,.19);
      vents.add(new T.TorusGeometry(.67,.12,6,14),0xff4b33,1.99,0,2.05);
      vents.add(new T.SphereGeometry(.45,12,8),0xff4864,1.99,0,2.01);
      wing.add(metal.mesh(body),vents.mesh(lights));
      halo(wing,glow,0xff1846,4.3,2.34,1.99,0,2.51);
    }
  } else if(kind==='sentry'){
    hull.add(new T.TorusGeometry(1.83,.32,4,6),0x60738c,0,0,-.2);
    for(let k=0;k<4;k++){
      const a=k*.5*Math.PI+Math.PI*.25;
      const x=Math.cos(a),y=Math.sin(a);
      hull.add(new T.BoxGeometry(1.85,.64,1.28).rotateZ(a),0x784483,1.94*x,1.94*y,0);
      detail.add(new T.BoxGeometry(.87,.32,.29).rotateZ(a),0xff4864,2.13*x,2.13*y,.78);
    }
  } else {
    for(const sign of sides){
      const wing=new T.Group(), fin=new Batch(), lamps=new Batch();
      wing.scale.x=sign;
      group.add(wing);
      const swept=kind==='sweep', claw=kind==='ambush';
      const span=heavy ? 2.9 : swept ? 3.28 : 2.52;
      const rise=claw?1.13:heavy?.17:swept?-.38:.72;
      fin.add(plate([[.28,-1],[span,-1.18],[span*.72,.33],[.23,.45]],.32)
        .rotateZ(Math.atan2(rise,span)),armor,0,-.16,0);
      fin.add(new T.BoxGeometry(span*.77,.24,.54).rotateZ(Math.atan2(rise,span)),accent,span*.51,rise*.54,.08);
      fin.add(new T.OctahedronGeometry(1).scale(.54,heavy?1.27:.53,1.32),trim,span*.76,rise*.81,-.15);
      lamps.box(hot,span*.76,rise*.81,1.02,.34,.18,.1);
      if(heavy || claw){
        fin.add(new T.BoxGeometry(.37,2.64,.77).rotateZ(claw?-.51:.24),accent,span*.78,0,-.42);
        lamps.box(0xff5880,span*.78,-.64,.17,.5,.12,.17);
      }
      wing.add(fin.mesh(body),lamps.mesh(lights));
    }
  }
  group.add(hull.mesh(body),detail.mesh(lights));
  return {group,update(e:Hostile,m:Mission){
    const time=m.pilot.elapsed;
    const flashing=time<e.flash;
    body.emissive.setHex(flashing ? chief?0x572037:0x9e4227 : 0x1e0c2a);
    spin.rotation.z=time*(1.16+m.phase*.86);
    for(const wing of pods) {
      const sign=wing.scale.x;
      wing.rotation.z=sign*(.1*Math.sin(time*2.25)+m.phase*.18+(m.sweep?.fired?.43:0));
      wing.rotation.y=sign*.17*Math.cos(time*2);
    }
    if(chief) lights.color.setRGB(2,1.4-.4*m.phase,1+m.phase*.57);
    else lights.color.setScalar(1.44+e.charge*2.8);
  }};
}

function projectile(friendly:boolean,glow:T.Texture) {
  const group=new T.Group();
  const color=new T.MeshBasicMaterial({color:friendly?0x7bffff:0xff1c63,fog:false});
  const hotCore=new T.MeshBasicMaterial({color:0xfffbd2,fog:false});
  if(friendly){
    for(const s of sides){
      place(group,new T.CylinderGeometry(.064,.102,3.6,5).rotateX(Math.PI/2),color,s*.45,0,0);
      place(group,new T.SphereGeometry(.126,6,4),hotCore,s*.45,0,-1.72);
    }
  } else {
    place(group,new T.OctahedronGeometry(.51),color);
    place(group,new T.SphereGeometry(.272,8,6),hotCore,0,0,.33);
    place(group,new T.TorusGeometry(.59,.054,4,16),color);
    halo(group,glow,0xff1445,2.6,2.6,0,0,.65);
  }
  return group;
}

function debris(glow:T.Texture) {
  const group=new T.Group(), random=randomSequence(123);
  const flare=new T.MeshBasicMaterial({color:0xff6728,transparent:true,depthWrite:false,fog:false});
  const shell=place(group,new T.IcosahedronGeometry(1,1),flare);
  const wave=new T.MeshBasicMaterial({color:0xffdc70,transparent:true,depthWrite:false,fog:false});
  const ring=place(group,new T.TorusGeometry(1,.024,5,28),wave);
  const geo=new T.OctahedronGeometry(1);
  const shards=new T.InstancedMesh(geo,wave,15);
  const sparks=Array.from({length:shards.count},()=>new T.Vector3(random()-.5,random()-.5,random()-.5).normalize());
  const transform=new T.Object3D();
  shards.frustumCulled=false;
  group.add(shards);
  halo(group,glow,0xff5320,8,8,0,0,1);
  return {group,update(b:Mission['bursts'][number],time:number){
    const age=(time-b.at)/(b.kind==='wreck'?1.6:.64);
    const size=b.kind==='wreck'?4:b.kind==='explosion'?1.35:b.kind==='shield'?.83:.28;
    group.scale.setScalar(size*(1-age**3));
    shell.scale.setScalar(Math.min(1,age*8+.28)*1.52);
    flare.opacity=Math.max(0,1-age*1.92);
    wave.opacity=1-age;
    ring.scale.setScalar(.45+4.6*age);
    for(let k=0;k<shards.count;k++) {
      const v=sparks[k]!;
      transform.position.copy(v).multiplyScalar(.64+(3+k%6)*age);
      transform.position.y-=age*age*2.2;
      transform.rotation.set(k,age*12,k*age);
      transform.scale.set(.09,.28,.08);
      transform.updateMatrix();
      shards.setMatrixAt(k,transform.matrix);
    }
    shards.instanceMatrix.needsUpdate=true;
  }};
}

function sweepField() {
  const group=new T.Group();
  const panel=new T.MeshBasicMaterial({color:0xff154d,transparent:true,depthWrite:false,side:T.DoubleSide,fog:false});
  place(group,new T.BoxGeometry(sweepRadius*2,25,39),panel);
  const edges=new T.MeshBasicMaterial({color:0xff1a41,fog:false,transparent:true,depthWrite:false});
  for(const s of sides) place(group,new T.BoxGeometry(.09,22,.08),edges,sweepRadius*s,0,18);
  return {group,panel,edges};
}

// Keep draw objects alive across waves and era changes. Hidden slots never render.
export function actors(glow:T.Texture) {
  const root=new T.Group();
  const sweep=sweepField();
  const portal=ring(2,glow);
  root.add(sweep.group,portal);
  const enemies=new Map<string,ReturnType<typeof buildEnemy>[]>();
  const pulses:T.Group[]=[], bolts:T.Group[]=[], bursts:ReturnType<typeof debris>[]=[];
  function position(track:Track,group:T.Group,p:Point,angle=0){
    group.visible=true;
    track.position(group.position,p);
    track.orient(group,p.depth,angle);
  }
  function update(track:Track,m:Mission){
    const time=m.pilot.elapsed;
    for(const list of enemies.values()) for(const item of list) item.group.visible=false;
    for(const listToDraw of [m.enemies,m.passingEnemies]) for(const e of listToDraw){
      if(e.pattern==='boss' && e.depth>escapeDepth(m)) continue;
      const kind=e.pattern==='boss'?m.level.field:e.pattern;
      let list=enemies.get(kind);
      if(!list) {list=[];enemies.set(kind,list);}
      let item=list.find(v=>!v.group.visible);
      if(!item){
        item=buildEnemy(e.pattern,glow,m.level.field);
        list.push(item);
        root.add(item.group);
      }
      position(track,item.group,e,e.bank);
      item.update(e,m);
    }
    let n=0,k=0;
    for(const listToDraw of [m.shots,m.passingShots]) for(const shot of listToDraw) {
      const pool=shot.friendly?bolts:pulses;
      const index=shot.friendly?n++:k++;
      if(index===pool.length) {
        const craft=projectile(shot.friendly,glow);
        pool.push(craft);
        root.add(craft);
      }
      const mesh=pool[index]!;
      position(track,mesh,shot);
      if(shot.friendly) {
        mesh.scale.setScalar(1-T.MathUtils.smoothstep(shot.depth,120,farShot));
        mesh.rotation.set(Math.atan2(shot.vy,Math.hypot(shot.vx,shot.vz)),
          Math.atan2(-shot.vx,shot.vz),0,'YXZ');
      } else {
        const fade=1-T.MathUtils.smoothstep(time-shot.arrival,1.5,2);
        mesh.scale.setScalar((1+.13*Math.sin(time*22))*fade);
      }
    }
    for(let j=n;j<bolts.length;j++) bolts[j]!.visible=false;
    for(let j=k;j<pulses.length;j++) pulses[j]!.visible=false;
    for(let j=0;j<m.bursts.length;j++){
      if(j===bursts.length){
        const fx=debris(glow);
        bursts.push(fx);
        root.add(fx.group);
      }
      const b=m.bursts[j]!, item=bursts[j]!;
      position(track,item.group,b);
      item.update(b,time);
    }
    for(let j=m.bursts.length;j<bursts.length;j++) bursts[j]!.group.visible=false;
    const band=m.sweep;
    sweep.group.visible=!!band;
    if(band){
      position(track,sweep.group,{x:band.vertical?band.center:0,y:band.vertical?7:band.center,depth:15},
        band.vertical?0:Math.PI/2);
      const fade=1-T.MathUtils.smoothstep(time-band.fireAt,.1,sweepDuration);
      sweep.panel.opacity=band.fired?.53*fade:.12+.07*Math.sin(time*28);
      sweep.edges.opacity=fade;
    }
    const remaining=m.warpAt-time;
    portal.visible=Number.isFinite(remaining) && remaining>=0;
    if(portal.visible){
      position(track,portal,{x:0,y:7,depth:escapeDepth(m)},time*1.6);
      portal.scale.setScalar(4.25);
    }
  }

  // The paired gates are drawn in the current period's style.
  function fork(secondary:T.Group,track:Track,m:Mission,p:Point){
    secondary.visible=m.sector===0 && p.depth<160;
    if(secondary.visible) position(track,secondary,{...p,x:p.x<0?forkX:-forkX},-m.pilot.elapsed*.53);
  }
  return {root,update,fork};
}
