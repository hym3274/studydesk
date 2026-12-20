import * as T from 'three';
import { shotLength, shotOf, shotTime, transportAge, type Sequence } from './story';
import { departure } from './moonSite';
import { carrier } from './orbiter';
import { incursion, transmission } from './transmission';
import { lunarDepot } from './depot';
import { ruinedBridge } from './setpieces';
import { refuge } from './refuge';
import { greenhouse } from './greenhouse';
import { fleetCraft } from './fleet';
import { weather } from './weather';
import { hangar } from './hangar';
import { fighter, ring } from './models';
import { Batch, halo, place } from './geometry';
import { smooth } from './transit';

// Nagi flies the same airframe with a blue identification stripe. The 2187
// version batches paint into vertex colours instead of separate materials.
export function escort(era:number,glow:T.Texture){
  const ship=fighter(era,glow);
  const stripe=new T.Color(0x1587ff);
  ship.traverse(obj=>{
    if(!(obj instanceof T.Mesh)) return;
    const color=obj.material.color;
    if(color && color.r>.5 && color.g<.13 && color.b<.12) color.copy(stripe);
    const rgb=obj.geometry.getAttribute('color');
    if(!rgb) return;
    for(let j=0;j<rgb.count;j++){
      if(rgb.getX(j)>.55 && rgb.getY(j)<.06 && rgb.getZ(j)<.05) rgb.setXYZ(j,stripe.r,stripe.g,stripe.b);
    }
  });
  return ship;
}

function exhaust(glow:T.Texture){
  const flame=new T.Group();
  const core=new T.MeshBasicMaterial({color:0xb5fcff,transparent:true,opacity:.78,depthWrite:false,blending:T.AdditiveBlending});
  for(const s of [-1,1]){
    place(flame,new T.CylinderGeometry(.008,.18,3.8,7).rotateX(Math.PI/2),core,.7*s,0,1.9);
    halo(flame,glow,0x40bdff,2.96,2.96,s*.7,0,.28);
  }
  return flame;
}

// The recovered lab feed is a cutaway, not a target the pilot could save.
function extraction(glow:T.Texture){
  const root=new T.Group(),bay=new Batch(),lamps=new Batch();
  const carrier=fleetCraft(10,'sentry',glow).group,device=ring(2,glow);
  device.scale.setScalar(.43);
  device.position.set(0,-2.64,0);
  carrier.add(device);
  const clamp=new T.MeshStandardMaterial({color:0x546379,roughness:.62});
  for(const s of [-1,1]){
    place(carrier,new T.BoxGeometry(.24,2,.49),clamp,s*1.28,-1.18,0);
    place(carrier,new T.BoxGeometry(.57,.43,.64),clamp,s*1.28,-2,0);
    bay.box(0x243749,s*9.7,2,-3,8,16,11);
    bay.box(0x09121c,s*5.9,1,-1,1.1,13,8);
    for(let j=0;j<9;j++){
      const y=j*1.47-4.73;
      bay.box(0x617387,s*8,y,2.31,4.2,1.1,.32);
      lamps.box(j%2?0xe95624:0xf9bc32,s*5.76,y,3.1,.53,.95,.31);
      lamps.box(0x73d5fe,s*(6.33+.2*(j%3)),y,2.57,.43,.2,.2);
    }
    lamps.box(0xff4d32,0,2+s*6.3,3.1,10.8,.32,.33);
    for(let k=0;k<6;k++){
      bay.box(0x65778a,0,2+s*6.63,2-k*2,12,1.2,1.17);
      lamps.box(0x68bcff,0,2+s*5.92,2-k*2,4.6,.24,.45);
    }
  }
  bay.box(0x0e1627,0,0,-10,30,26,2);
  root.position.set(0,25,-23);
  root.add(bay.mesh(new T.MeshLambertMaterial({vertexColors:true})),
    lamps.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2,1.8,1.8)})),carrier);
  return {root,pose(camera:T.PerspectiveCamera,v:number){
    const exit=smooth(.46,1,v),rise=smooth(.1,.71,v);
    carrier.position.set(.5+exit*6,1.28+3*rise+2*exit,-5.6+13*rise+5*exit);
    carrier.rotation.set(-.07-.14*exit,.38*exit,-.04+.25*exit);
    device.rotation.z=2.1*v;
    camera.position.set(4.5+exit*6,27.1+rise*3.1,root.position.z+17.8+exit*4);
    camera.lookAt(carrier.position.x,24+carrier.position.y,root.position.z+carrier.position.z);
    camera.fov=camera.aspect<1.04?60:46;
  }};
}

export function cinema(glow:T.Texture){
  const root=new T.Group(),bay=hangar(glow);
  const escorts=new Map<number,T.Group>();
  const jet=exhaust(glow),sky=weather(glow);
  root.add(bay.group,jet,sky.root);
  const target=new T.Vector3();
  let transport:T.Group|undefined,shuttle:T.Group|undefined;
  let uplink:ReturnType<typeof transmission>|undefined;
  let raiders:ReturnType<typeof incursion>|undefined;
  let depot:ReturnType<typeof lunarDepot>|undefined;
  let hall:ReturnType<typeof refuge>|undefined;
  let garden:ReturnType<typeof greenhouse>|undefined;
  let scout:T.Group|undefined;
  let ruins:T.Group|undefined;
  let evidence:ReturnType<typeof extraction>|undefined;

  // Displacement is evaluated from the shot clock, so a pause, resize or
  // frame drop never changes the timing of the launch or the position of a cut.
  function launchDistance(scene:Sequence){
    // Match the 107 m/s initial boost at the moment control passes to the pilot.
    return .15*scene.duration*107;
  }
  function fromBay(scene:Sequence){
    return scene.kind==='launch' && scene.stage<8 && shotOf(scene)==='formation';
  }
  function distance(scene:Sequence,reduce:boolean){
    if(!fromBay(scene)){
      const cut=shotOf(scene);
      if(cut==='transport')return 36;
      if(scene.stage>=8&&scene.stage<=10)return 0;
      if(scene.stage===16||scene.stage===17&&scene.kind==='launch')return reduce?0:scene.elapsed*7;
      if(cut==='resolve'||cut==='argument')return reduce?0:shotTime(scene)*3;
      if(['hangar','report','photo','alarm','observatory','comparison','traffic','empty','match','switchyard','theft','flooded','stairwell','refuge','daysLater'].includes(cut))return 0;
      return reduce?36:scene.elapsed*(cut==='sea'?46:cut==='forest'?6:18);
    }
    if(reduce) return 0;
    const launch=Math.max(0,(scene.elapsed/scene.duration-.7)/.3);
    return launchDistance(scene)*(launch*launch-1);
  }

  function pose(scene:Sequence,camera:T.PerspectiveCamera,ship:T.Group,era:number,reduce:boolean,baseFov:number){
    const t=scene.elapsed,cut=shotOf(scene),length=shotLength(scene),age=shotTime(scene);
    const launch=fromBay(scene),p=launch?t/scene.duration:Math.min(1,age/length);
    const travel=launch && !reduce?distance(scene,false)+launchDistance(scene):0;
    const low=camera.aspect<1.05;
    const height=7;
    const angle=reduce?0:t;
    camera.up.set(0,1,0);
    camera.fov=baseFov;
    ship.visible=true;
    ship.position.set(0,height,0);
    ship.rotation.set(0,0,0,'YXZ');
    const parked=scene.kind==='return' && scene.stage===0 && ['hangar','report','photo','alarm'].includes(cut);
    bay.group.visible=parked||launch && travel<36;
    sky.root.visible=false;
    for(const wing of escorts.values()) wing.visible=false;
    const bank=Math.sin(angle*.89);
    let jetSize=.48;
    if(transport)transport.visible=false;
    if(shuttle)shuttle.visible=false;
    if(uplink)uplink.root.visible=false;
    if(raiders)raiders.root.visible=false;
    if(depot)depot.root.visible=false;
    if(hall)hall.root.visible=false;
    if(garden)garden.root.visible=false;
    if(scout)scout.visible=false;
    if(ruins)ruins.visible=false;
    if(evidence)evidence.root.visible=false;
    const residential=cut==='refuge'||cut==='report'&&scene.stage===12||cut==='daysLater'||
      cut==='power' && (scene.stage===14||age<11);
    if(cut==='lunarTransfer'||cut==='earthTransfer'){
      ship.visible=false;
      const view=reduce?.5:p;
      if(cut==='lunarTransfer'){
        if(!shuttle){shuttle=carrier(1);root.add(shuttle);}
        shuttle.visible=true;
        shuttle.position.set(4-8*view,28+view,-19-13*view);
        shuttle.rotation.set(.11,.35,.18);
        camera.position.set(-12,30,18);
        camera.lookAt(0,22.7,-23);
      }else{
        const pos=departure(transportAge(scene,reduce));
        camera.position.set(pos.x-17,pos.y-5,pos.z+30+view*13);
        camera.lookAt(pos.x,pos.y-5,pos.z);
      }
      camera.fov=low?baseFov:45;
    }else if(cut==='silence'||cut==='reply'||cut==='contact'||cut==='operations'){
      if(!uplink){uplink=transmission(glow);root.add(uplink.root);}
      ship.visible=false;
      uplink.root.visible=true;
      uplink.pose(camera,cut,reduce?.58:p,angle,low);
    }else if(cut==='alarm' && scene.stage===10){
      if(!raiders){raiders=incursion(glow);root.add(raiders.root);}
      ship.visible=false;
      raiders.root.visible=true;
      raiders.pose(camera,reduce?.69:p,low);
    }else if(cut==='match'){
      if(!depot){depot=lunarDepot(glow);root.add(depot.root);}
      ship.visible=false;
      depot.root.visible=true;
      depot.pose(camera,reduce?.53:p);
    }else if(cut==='switchyard'){
      const move=reduce?.5:smooth(.07,.96,p);
      ship.visible=false;
      camera.position.set(-6+6*move,31-9*move,24-9*move);
      camera.lookAt(-2,13,-60);
      camera.fov=low?baseFov:46;
    }else if(cut==='seedling'){
      if(!garden){garden=greenhouse(glow);root.add(garden.root);}
      ship.visible=false;garden.root.visible=true;
      garden.pose(camera,age,reduce);
    }else if(cut==='theft'){
      if(!evidence){evidence=extraction(glow);root.add(evidence.root);}
      ship.visible=false;
      evidence.root.visible=true;
      evidence.pose(camera,reduce?.56:p);
    }else if(cut==='flooded'){
      // A wide view of the same washed-out spans visible on the flight path.
      if(!ruins){
        ruins=ruinedBridge();
        ruins.position.set(0,-2.2,-37);
        const distant=ruins.clone();
        distant.position.set(-7,-.7,-37);
        distant.rotation.y=-.32;
        ruins.add(distant);
        root.add(ruins);
      }
      ship.visible=false;
      ruins.visible=true;
      const pan=reduce?.5:smooth(0,1,p);
      camera.position.set(7-pan*9,7.4-pan*3.8,low?12:0);
      camera.lookAt(low?-15:0,.55,-37);
      camera.fov=low?46:39;
    }else if(residential){
      if(!hall){hall=refuge(glow);root.add(hall.root);}
      ship.visible=false;
      hall.root.visible=true;
      hall.pose(camera,reduce?6:age,cut==='power'&&scene.stage===14,cut==='power'||cut==='daysLater');
    }else if(parked){
      bay.group.position.set(0,height,0);
      bay.update(.27,angle,reduce);
      camera.position.set(4.5+bank*.41,9.45,-6.5);
      camera.lookAt(-.35,6.89,0);
      jetSize=0;
    }else if(launch){
      const release=smooth(.605,.71,p),rise=smooth(.7,.855,p);
      bay.group.position.set(0,height,travel);
      bay.update(p,t,reduce);
      ship.position.y=height+release*.47-rise*.47;
      ship.rotation.x=.054*Math.sin(rise*Math.PI);
      jetSize=.04+(reduce?.42:smooth(.54,.72,p)*(1.24-.74*rise));
      if(!reduce && p<.345){
        const v=p/.345;
        camera.position.set(4.35+v*2.18,height+1.58+v*.46,-5.65+v*2.84);
        camera.lookAt(target.set(0,height-.22,0));
        camera.fov=low?baseFov+5:43;
      }else{
        const dolly=reduce?1:smooth(.34,.695,p);
        camera.position.set(reduce?0:(1-dolly)*-4.74,height+2.1+dolly*.66+rise*.954,5.25+dolly*2.6+rise*4.95);
        camera.lookAt(target.set(0,height-.24+rise*.63,-.57-rise*3.5));
        if(!reduce){
          camera.fov=baseFov-12+rise*27;
          camera.rotation.order='YXZ';
          camera.rotation.x=T.MathUtils.lerp(camera.rotation.x,-.093,rise);
        }
      }
    }else{
      let wing=escorts.get(era);
      if(!wing){
        wing=escort(era,glow);
        root.add(wing);escorts.set(era,wing);
      }
      const approach=scene.stage===16||scene.stage===17&&scene.kind==='launch';
      wing.visible=!approach||cut==='citadel'||cut==='lost';
      const tick=reduce?0:age;
      const bob=.19*Math.sin(angle*1.6);
      const view=reduce?.52:p;
      const dive=cut==='sea',lift=cut==='lift';
      const storm=cut==='storm',arrival=cut==='anomaly',intruder=cut==='intruder';
      const jump=cut==='jump'||cut==='jumpHome',warp=cut==='returnGate'||cut==='lunarGate';
      const traveling=cut==='coast'||storm||arrival||intruder||jump||warp||cut==='lastGate';
      const altitude=dive?9-7.68*smooth(0,.87,view):lift?1.32+10.68*smooth(0,.36,view):
        approach?31:scene.stage>=8&&scene.stage<=10?39:cut==='argument'?43:cut==='resolve'?26:
        traveling?23:cut==='forest'?19:cut==='comparison'||cut==='planet'?34:12;
      const moving=traveling||dive||lift;
      ship.position.set(.88+.46*bank,altitude+bob,0);
      ship.rotation.set(.023,bank*.035,-.12+bank*.11,'YXZ');
      wing.position.set(-5.52+.57*bank,altitude+1.17+.44*Math.sin(angle),-4.5);
      wing.rotation.set(-.024,.055,-.19+.27*Math.sin(angle*.77),'YXZ');
      camera.position.set(-1.58,altitude+3.4,11.65);
      camera.lookAt(-.47,altitude+.34,-3.5);
      camera.fov=low?baseFov+7:47;
      if(traveling){
        sky.root.visible=true;
        const into=reduce?0:jump?smooth(.04,.86,p):warp?smooth(Math.max(0,1-2.6/length),1,p):0;
        const last=cut==='lastGate'||cut==='jumpHome';
        const size=storm?0:arrival||cut==='lastGate'?4.36*smooth(0,.41,view):4.36;
        const z=arrival?-67+15*view:intruder?-52+11*view:-41+54*into;
        const noise=storm?smooth(0,.3,view):arrival||intruder||cut==='jump'?1:0;
        sky.update(angle,last?.38:noise,size,z,altitude+2,last);
        const bankAngle=reduce?0:storm?.088*Math.sin(angle*.88):jump?.31*into:.017*noise;
        const shake=reduce?0:noise*(jump?.61*into:.071);
        const x=shake*Math.sin(t*39);
        camera.position.set(x,altitude+2.25+shake*Math.sin(t*46),11.3);
        camera.lookAt(0,altitude+1.46,-33);
        camera.rotateZ(bankAngle);
        camera.fov=baseFov+5+24*into;
        ship.rotation.z=-bankAngle*1.8+.11*bank;
        wing.position.y+=bank*noise*1.6;
        if(cut==='coast'){
          if(!scout){scout=fleetCraft(13,'pursuit',glow).group;root.add(scout);}
          scout.position.set(9*(1-view),altitude+4,-11-35*view);
          scout.rotation.set(.12,.42,-view*.65);
          scout.visible=view<.87;
        }
        if(intruder||arrival && view>.73){
          const slip=intruder?1:reduce?.55:smooth(.73,1,view);
          const drone=sky.intruder;
          drone.visible=slip<1;
          drone.position.set(18*(1-slip),altitude+2.8+slip*4,-4+(z+1)*slip);
          drone.rotation.set(.1,Math.PI-.36,-.69+.7*slip);
        }
        jetSize=.6+1.73*into;
      }else if(dive||lift){
        const angle=dive?-.24+.29*smooth(.7,1,view):.34*Math.sin(Math.PI*smooth(0,.33,view));
        ship.rotation.x=angle;
        ship.rotation.z=dive?.52*(1-view):-.19*bank;
        wing.rotation.x=angle;
        camera.position.y=altitude+2.73;
        camera.lookAt(0,altitude-.2+angle*7,-9);
        if(!reduce)camera.rotateZ(dive?-.36*(1-view):angle*.22);
        jetSize=1.31;
      }else if(cut==='pursuit'){
        sky.root.visible=true;
        sky.update(angle,0,0,0,0);
        const drone=sky.intruder;
        drone.visible=true;
        drone.position.set(-15+19*view,altitude+3+bank,-60+42*view);
        drone.rotation.set(-.031,Math.PI*(1-smooth(.21,.74,view)),.31*bank);
        camera.lookAt(-1,altitude-1.6,-21);
      }else if(cut==='citadel'){
        if(!transport){transport=carrier();root.add(transport);}
        const rise=smooth(.02,.81,view);
        // Leave the heavier transport loitering above the seaward pylons.
        const high=60-29*rise;
        transport.visible=view<.76;
        transport.position.set(17+15*rise,60,-24+55*rise);
        transport.rotation.set(0,-.94,.07);
        ship.position.y=high+bob;
        wing.position.y=high+2+bob;
        ship.rotation.x=-.18*Math.sin(Math.PI*rise);
        wing.rotation.x=ship.rotation.x;
        sky.root.visible=true;
        sky.update(angle,.93-.91*smooth(.09,.67,view),0,-53,high);
        camera.position.set(7-10*rise,high+8-5*rise,21-9*rise);
        camera.lookAt(4-4*rise,high-2+1.45*rise,-14);
        camera.fov=low?baseFov:50-6*rise;
      }else if(cut==='lost'){
        const depart=reduce?1:smooth(0,2.4,tick);
        sky.root.visible=!reduce && age<6;
        if(sky.root.visible)sky.update(angle,.88*(1-smooth(1.26,6,age)),0,-11,altitude);
        wing.position.x-=depart*23;
        wing.position.y-=depart*5;
        wing.position.z-=depart*26;
        wing.rotation.z=depart*1.21;
        wing.visible=depart<1;
        camera.position.set(-2.7+6*view,altitude+2.8+view,12+view*4);
        camera.lookAt(-4+5*smooth(.12,.57,view),altitude+.55,-12);
        camera.fov=low?baseFov:53-11*view;
      }else if(cut==='detour'||cut==='ingress'){
        const side=cut==='detour'?1:-1;
        camera.position.set(side*(8-3*view),altitude+1.6+view,-5.5-view);
        camera.lookAt(.47,altitude-.4,.36);
        camera.fov=low?baseFov:37;
        ship.rotation.z=side*(.39-.29*view);
      }else if(cut==='alone'){
        const high=scene.stage===16?0:1-smooth(0,1,view);
        camera.position.set(-4+11*high,altitude+4+11*high,14+13*high);
        camera.lookAt(0,altitude-.86,-7);
        camera.fov=low?baseFov:58+6*high;
        sky.root.visible=high>0;
        if(sky.root.visible)sky.update(angle,.46*high,0,-24,altitude+6);
      }else if(cut==='refusal'){
        const enter=smooth(.15,1,view);
        camera.position.set(-2*(1-enter),altitude+2,11+enter*3);
        camera.lookAt(0,altitude+1,-32);
        camera.fov=low?baseFov:47+enter*16;
        jetSize=.54+enter*1.29;
      }else if(cut==='argument'||cut==='dispute'){
        const nagi=scene.lines[scene.index]![0]==='ナギ';
        const lead=nagi?wing:ship,side=nagi?-1:1;
        camera.position.set(lead.position.x+side*(5.8+view),altitude+3.5,lead.position.z-6.2);
        camera.lookAt(lead.position.x-side*.68,lead.position.y-.25,lead.position.z);
        camera.fov=low?baseFov:41;
      }else if(cut==='resolve'||cut==='plan'){
        camera.position.set(-8.15+2*view,altitude+4.2+view*2,7.5-2*view);
        camera.lookAt(-2.74,altitude+.63,-2);
        camera.fov=low?baseFov:46;
      }else if(cut==='logistics'){
        // Recall the same elevated railway from stage 06, now with an
        // explanation of who is actually running the empty city.
        ship.visible=wing.visible=false;
        camera.position.set(8-16*view,16.85+view,1-10*view);
        camera.lookAt(-4+8*view,14.95,-32);
        camera.fov=low?baseFov:36;
      }else if(cut==='stairwell'){
        ship.visible=wing.visible=false;
        camera.position.set(7.4-6.7*view,4.7-2*view,-25-8.7*view);
        camera.lookAt(-10,2.12,-38);
        camera.fov=low?baseFov:43;
      }else if(cut==='observatory'){
        ship.visible=wing.visible=false;
        camera.position.set(-.8-4.4*view,11.8,1-8*view);
        camera.lookAt(-6,8.6,-15);
        camera.fov=low?baseFov:36;
      }else if(cut==='moon'){
        camera.position.set(-.83,altitude+1.47,15+view*2);
        camera.lookAt(0,altitude+2.8,-33);
        camera.fov=low?baseFov:45;
      }else if(cut==='transport'){
        const sec=transportAge(scene,reduce),pos=departure(sec),lift=smooth(.5,12,sec);
        camera.position.set(-5-8*lift,12+22*lift,-9+2*lift);
        camera.lookAt(pos.x,pos.y-1.1,pos.z);
        camera.fov=low?baseFov+4:39;
        wing.visible=ship.visible=false;
      }else if(cut==='comparison'||cut==='planet' && p<.73){
        wing.visible=ship.visible=false;
        camera.position.set(-5,26,7);
        camera.lookAt(0,-45,-310);
        camera.fov=low?baseFov:41;
      }else if(cut==='training'||cut==='home'){
        const amount=reduce?0:smooth(.03,.95,view);
        camera.position.set(9.3-11*amount,altitude+3.15+amount*2,6.8+amount*6);
        camera.lookAt(-.3,altitude+.4,-.44);
        camera.fov=low?baseFov+5:44;
      }else if(cut==='traffic'||cut==='forest'||cut==='empty'||cut==='power'){
        ship.visible=wing.visible=false;
        camera.position.set(3,altitude+3.2,2);
        camera.lookAt(-10+22*view,altitude+(cut==='forest'?-12:2),-32);
      }else if(!reduce && !moving && p>.36 && p<.69){
        camera.position.set(10-p*7,altitude+2.31,-8);
        camera.lookAt(.2,altitude-.36,-.16);
      }
    }
    jet.position.copy(ship.position);
    jet.quaternion.copy(ship.quaternion);
    jet.translateZ(era===0?1.55:1.86);
    jet.scale.set(1,1,Math.max(.001,jetSize*(1+.058*Math.sin(angle*41))));
    jet.visible=ship.visible && jetSize>.08;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {root,pose,distance};
}
