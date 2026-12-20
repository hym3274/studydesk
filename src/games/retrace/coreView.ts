import * as T from 'three';
import { buildEnemy } from './actors';
import { fleetCraft } from './fleet';
import { escort } from './cinematics';
import { orbitPoint, orbitRadius, orbitRoll, beamWidth, waveHeight, irisGap, pulsePosition, wingPosition, supportPosition, transitTime, type Core, type Hazard } from './core';
import { reactor, vault } from './coreArt';
import { offshore } from './offshore';
import { Batch, disposeTree, halo, place } from './geometry';
import { fighter } from './models';
import type { post } from './post';
import { smooth } from './transit';

type FX=ReturnType<typeof post>;
const tau=Math.PI*2;
const forward=new T.Vector3(0,0,1);
const start=new T.Vector3(),end=new T.Vector3(),delta=new T.Vector3();
type Position={x:number;y:number;z:number};

// As altitude changes, account for both the pilot-camera distance and
// the optical axis. The craft stays in the lower third without camera roll.
export function aimCamera(camera:T.PerspectiveCamera,c:Core,reduced:boolean){
  const pan=c.phase==='entry'&&!reduced?smooth(.1,3.9,c.age)*(1-smooth(4.5,7,c.age)):0;
  const pull=!reduced&&(c.phase==='shutdown'||c.phase==='clear')?smooth(.7,7.2,c.age):0;
  const y=c.height+1.99+.08*c.height+pan*5+pull*5.2;
  camera.position.copy(orbitPoint(c.angle-.127*pan+.042*pull,y,72.7+16.8*pan+14*pull));
  camera.lookAt(0,c.height*.26+pull*1.2,0);
  camera.fov=Math.max(49,2*T.MathUtils.radToDeg(Math.atan(.62/camera.aspect)))+pan*22+pull*17;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
}

function ray(parent:T.Object3D,color:number){
  const m=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const mesh=place(parent,new T.CylinderGeometry(1,1,1,6).rotateX(Math.PI/2),m,0,0,0);
  function set(a:Position,b:Position,width:number,alpha=1){
    start.copy(a);end.copy(b);delta.subVectors(end,start);
    mesh.position.lerpVectors(start,end,.5);
    mesh.scale.set(width,width,delta.length());
    mesh.quaternion.setFromUnitVectors(forward,delta.normalize());
    m.opacity=alpha;mesh.visible=true;
  }
  return {mesh,set};
}
function warning(root:T.Group,glow:T.Texture){
  const group=new T.Group();
  const red=new T.MeshBasicMaterial({color:0xff5327,transparent:true,opacity:.83,depthWrite:false});
  const edge=new T.MeshBasicMaterial({color:0xffcb75,transparent:true,depthWrite:false});
  const wave=place(group,new T.CylinderGeometry(1,1,1,100,1,true),red,0,0,0);
  wave.material.side=T.DoubleSide;
  // A laser strikes the full altitude band, unlike a missile. Project its
  // exact angular sector as two rails and an advancing striped curtain.
  const sweep=new T.ShaderMaterial({
    uniforms:{strength:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float strength;
      varying vec2 v;
      void main(){
        float side=abs(v.x-.5)*2.;
        float rail=smoothstep(.95,.99,side);
        float stripes=step(.76,fract(v.y*19.-side*3.4))*smoothstep(.49,.9,side);
        float f=.075+.18*stripes+.64*rail+.036*cos(v.x*73.);
        gl_FragColor=vec4(mix(vec3(.95,.044,.021),vec3(1.,.51,.18),rail),strength*f);
        #include <colorspace_fragment>
      }`
  });
  const curtain=place(group,new T.CylinderGeometry(1,1,32,18,1,true,-beamWidth,2*beamWidth),sweep);
  const bands=[-1,1].map(()=>place(group,new T.TorusGeometry(1,.0026,5,128).rotateX(Math.PI/2),edge,0,0,0));
  // The two banks of the rotating iris mark the dangerous space. Their
  // edges line up with the gap used by the simulation at the impact tick.
  // A single translucent surface per bank keeps the gap readable even
  // when both sides of a cylinder line up across the centre of the screen.
  const grid=new T.ShaderMaterial({
    uniforms:{alpha:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float alpha;
      varying vec2 v;
      void main(){
        float x=fract(v.x*64.);
        float rail=1.-smoothstep(.01,.085,abs(x-.5));
        float warning=abs(fract(v.y*4.-x*.4)-.5);
        float stripe=(1.-smoothstep(.02,.085,warning))*step(.54,x);
        gl_FragColor=vec4(mix(vec3(.86,.035,.012),vec3(1.,.39,.054),rail),
          alpha*(.22+.61*rail+.44*stripe));
        #include <colorspace_fragment>
      }`
  });
  const cage=new T.Mesh(new T.CylinderGeometry(1,1,1,128,1,true),grid);
  const iris=[cage,cage.clone()];
  group.add(...iris);
  const missile=place(group,new T.OctahedronGeometry(.37),edge,0,0,0);
  halo(missile,glow,0xff7934,2.9,2.9,0,0,0);
  const laser=ray(group,0xff4b32),guides=[ray(group,0xff7748),ray(group,0xff7748)];
  root.add(group);
  return (h:Hazard|undefined,clock:number)=>{
    group.visible=!!h;
    if(!h)return;
    const p=(clock-h.born)/(h.impact-h.born),a=h.angle;
    const alpha=1-smooth(h.impact,h.impact+.365,clock);
    const r=16+(orbitRadius-16)*p;
    missile.visible=h.kind==='missile';
    laser.mesh.visible=h.kind==='beam'||missile.visible;
    curtain.visible=h.kind==='beam';
    if(curtain.visible){
      curtain.rotation.y=a;
      curtain.scale.set(r,1,r);
      sweep.uniforms.strength!.value=alpha*(.53+.47*smooth(.31,.95,p));
    }
    wave.visible=h.kind==='wave';
    if(wave.visible){
      wave.position.y=h.y;
      wave.scale.set(r,2*waveHeight,r);
      red.opacity=(h.spent?.28:.087)*alpha;
    }
    bands.forEach((b,i)=>{
      b.visible=wave.visible||h.kind==='iris';
      const sign=i===0?-1:1;
      b.scale.set(r,Math.min(105,r*1.38),r);
      b.position.y=h.y+sign*(wave.visible?waveHeight:irisGap);
      b.rotation.y=sign*clock;
      const bank=iris[i]!;
      bank.visible=h.kind==='iris';
      if(bank.visible){
        bank.position.y=h.y+sign*(11+irisGap);
        bank.scale.set(r,22,r);
        bank.rotation.y=clock*sign*.35;
      }
      guides[i]!.mesh.visible=h.kind==='beam';
      if(h.kind==='beam')guides[i]!.set(orbitPoint(a+sign*beamWidth,h.y,12),orbitPoint(a+sign*beamWidth,h.y,78),.138,alpha*.77);
    });
    edge.opacity=alpha*.84;
    grid.uniforms.alpha!.value=alpha*(.29+.27*smooth(.55,1,p));
    if(missile.visible){
      missile.position.copy(orbitPoint(a,h.y,r));
      missile.rotation.x=clock*6;
      laser.set(orbitPoint(a,h.y,r-6),missile.position,.18,alpha);
    }else if(h.kind==='beam'){
      const phase=a-.64*(1-Math.min(1,p));
      laser.set(orbitPoint(phase,0,7),orbitPoint(phase,h.y*1.16,79),h.spent?2.17:.149,alpha);
    }
  };
}

function aperture(){
  // Both images use the exact same orbit pose and damage state. Only the
  // surrounding geography and the era's colour pass differ across the rim.
  const old=new T.WebGLRenderTarget(1,1),next=old.clone();
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={oldMap:{value:old.texture},newMap:{value:next.texture},aspect:{value:1},age:{value:0}};
  const mat=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 v;void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D oldMap,newMap;
      uniform float aspect,age;
      void main(){
        vec2 uv=(v-.5)*vec2(aspect,1.);
        float r=length(uv);
        float theta=atan(uv.y,uv.x);
        float size=length(vec2(aspect,1.))*.58;
        float p=smoothstep(.0,.98,age);
        float d=r+.12-size*p*1.34;
        float band=exp(-abs(d)*24.);
        vec2 shift=(v-.5)*band*.08;
        vec3 a=texture2D(oldMap,v-shift).rgb;
        vec3 b=texture2D(newMap,v+shift).rgb;
        float t=1.-smoothstep(-.008,.008,d);
        float ribs=pow(.5+.5*cos(theta*56.+age*27.),6.);
        vec3 light=vec3(.19,.65,1.3)*band*(.77+ribs*.76)+vec3(.91,.99,1.)*exp(-abs(d)*265.);
        gl_FragColor=vec4(mix(a,b,t)+light,1.);
        #include <colorspace_fragment>
      }`
  });
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  screen.frustumCulled=false;
  return {old,next,resize(w:number,h:number){
    const factor=Math.min(1,960/w,650/h);
    old.setSize(Math.round(w*factor),Math.round(h*factor));
    next.setSize(old.width,old.height);
    uniforms.aspect.value=w/h;
  },draw(renderer:T.WebGLRenderer,p:number){
    uniforms.age.value=p;
    renderer.setRenderTarget(null);renderer.render(screen,camera);
  },dispose(){old.dispose();next.dispose();screen.geometry.dispose();mat.dispose();}};
}

function bulkhead(){
  const armor=new Batch(),lights=new Batch();
  armor.box(0x0e1c2e,0,0,0,22,32,.61);
  for(let i=0;i<29;i++){
    armor.box(i%2?0x25445e:0x142842,(i%4)*.07,i-14,.48,21.24,.87,.31);
    lights.box(i%3===0?0xffac41:0x96d5ff,10.71,i-14,.7,.066,.75,.1);
    for(let k=0;k<12;k++){
      lights.box(k%5?0x729bb1:0xffb468,9.94-k*.29,i-14,.66,.15,.054,.1);
    }
  }
  for(let i=-2;i<=2;i++)armor.box(0x344657,i*4.4,0,1,.31,32,.61);
  const panel=new T.Group();
  panel.add(armor.mesh(new T.MeshStandardMaterial({vertexColors:true})),lights.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  return panel;
}

export function coreView(renderer:T.WebGLRenderer,fx:FX,glow:T.Texture) {
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(52,1,.06,510);
  const hall=vault(),star=reactor(glow);
  const shores=[offshore(0),offshore(1)];
  const space=[...shores.map(s=>s.root),hall.root];
  const cockpit=fighter(2,glow),nagi=escort(2,glow);
  for(const ship of [cockpit,nagi]){
    for(const s of [-1,1]){
      halo(ship,glow,0x64dfff,2.31,2.19,s*.7,.04,1.96);
      place(ship,new T.ConeGeometry(.17,1.93,6).rotateX(1.57),
        new T.MeshBasicMaterial({color:0x98ecff,transparent:true,opacity:.72,blending:T.AdditiveBlending,depthWrite:false}),
        s*.7,.015,2.84);
    }
  }
  const ambient=new T.HemisphereLight(0xbde3ff,0x2e4266,1.44);
  const sun=new T.DirectionalLight(0xc6e7ff,2.7);
  const hot=new T.PointLight(0xff9340,2400,80,2);
  const rimLight=new T.DirectionalLight(0xffb260,1.7);
  rimLight.position.set(-45,17,-24);
  const combat=new T.Group();
  const doors=[bulkhead()];doors.push(doors[0]!.clone());
  const seam=aperture();
  const plane=new T.Vector3(),temp=new T.Vector3();
  const laser=ray(combat,0x68edff);
  const spark=new T.Group();
  halo(spark,glow,0xffdf93,7,7,0,0,0);
  combat.add(spark);
  const hazards=[warning(combat,glow),warning(combat,glow),warning(combat,glow)];
  const fog=new T.FogExp2(0x142439,.0046);
  const sky=new T.Color();
  scene.background=sky;scene.fog=fog;
  scene.add(...space,star.root,ambient,sun,hot,rimLight,cockpit,nagi,combat,...doors);
  const friend=buildEnemy('vee',glow,'crossing').group;
  friend.traverse(obj=>{
    if(obj instanceof T.Mesh){
      const rgb=obj.geometry.getAttribute('color');
      if(rgb)for(let i=0;i<rgb.count;i++){
        if(rgb.getX(i)>.5)rgb.setXYZ(i,.046,.92,1);
      }
    }
    if(obj instanceof T.Sprite)obj.material.color.setHex(0x52ddff);
  });
  const wingmen=Array.from({length:8},(_,i)=>{
    const g=i?friend.clone():friend;
    g.scale.setScalar(1.23);
    const gun=ray(combat,0x5be7ff);
    scene.add(g);return {g,gun};
  });
  // Two friendly drones cover each enemy battery. Both sides have visible
  // endpoints, always outside the pilot's orbit lane. These are scenery
  // only: neither the return fire nor a friendly hit alters the simulation.
  const sentry=fleetCraft(17,'sentry',glow).group;
  const batteries=Array.from({length:4},(_,i)=>{
    const g=i?sentry.clone():sentry;
    const hit=new T.Group(),counter=ray(combat,0xff945a);
    halo(hit,glow,0xffbc6a,9,9,0,0,0);
    scene.add(g,hit);
    return {g,hit,counter};
  });
  const nagiShot=ray(combat,0x55caff);
  const fleet=new T.Group();
  const enemyHull=new Batch(),engines=new Batch();
  const rng=(i:number)=>Math.abs(Math.sin(i*286.58));
  for(let i=0;i<190;i++){
    const a=i*2.38,r=43+rng(i)*39;
    const x=r*Math.sin(a),z=r*Math.cos(a),y=(i%2?1:-1)*(18+13*rng(i+39));
    enemyHull.add(new T.OctahedronGeometry(.49).scale(1.86,.42,1).rotateY(a),0x6985a0,x,y,z);
    engines.box(i%3?0xff6631:0xffb83b,x,y+.08,z,.39,.124,.54);
  }
  fleet.add(enemyHull.mesh(new T.MeshLambertMaterial({vertexColors:true})),engines.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  scene.add(fleet);

  let fleetActive=false;
  function pose(c:Core,reduce:boolean){
    const t=c.time;
    const intro=c.phase==='entry',ending=c.phase==='shutdown'||c.phase==='clear';
    const friends=ending||c.phase==='heart'||c.phase==='reinforcement';
    const age=ending?c.age:0;
    const a=c.angle;
    star.animate(c,reduce);
    for(const shore of shores)shore.time.value=reduce?0:t;
    hall.setPower(age);
    const pulse=reduce?0:.5+.5*Math.cos(pulsePosition(c)*tau);
    hot.intensity=(2050+850*pulse)*(1-smooth(1,5,age));
    sun.position.copy(orbitPoint(a+.86,54,35));
    fleet.rotation.y=reduce?0:t*.08;
    fleetActive=!ending||age<3.5;
    // At the threshold, slide the doors clear, then pull back into the sphere.
    const part=intro?smooth(.39,2.87,c.age):1;
    doors.forEach((door,i)=>{
      const sign=i===0?-1:1;
      door.visible=intro && part<1;
      door.scale.x=-sign;
      door.position.set(sign*(11.05+part*18),1.5,63);
    });
    plane.copy(orbitPoint(a,c.height,orbitRadius));
    cockpit.position.copy(plane);
    cockpit.scale.setScalar(.262);
    cockpit.rotation.set(-Math.atan2(c.height*.74,orbitRadius),a-c.velocity*.23,-.55*c.velocity,'YXZ');
    if(!reduce)cockpit.rotateZ(-c.sign*tau*smooth(0,orbitRoll,t-c.roll));
    aimCamera(camera,c,reduce);
    nagi.visible=friends;
    const wing=wingPosition(c);
    nagi.position.copy(wing.position);
    nagi.rotation.set(-Math.atan2(wing.position.y,orbitRadius),wing.angle,-.32,'YXZ');
    nagi.scale.setScalar(ending?.29:.54);
    nagiShot.mesh.visible=friends && !ending && t%1.67<.31;
    if(nagiShot.mesh.visible)nagiShot.set(nagi.position,orbitPoint(wing.angle,2,10),.12);
    batteries.forEach(({g,hit,counter},i)=>{
      const side=i%2?1:-1,up=i<2?-1:1;
      const cycle=(t*1.21+i*.283)%1;
      const offset=reduce?0:Math.sin(t*.86+i);
      g.visible=friends && (!ending||age<3);
      hit.visible=counter.mesh.visible=false;
      if(!g.visible)return;
      const angle=a+side*(1.56+offset*.14);
      const position=orbitPoint(angle,up*(15+offset*2+46*smooth(.12,3,age)),29+offset*3);
      g.position.copy(position);
      g.scale.setScalar(.96);
      g.rotation.set(-.08*up,angle+side*.5,.34*side,'YXZ');
      const ready=c.phase!=='reinforcement'||c.age>4.1;
      if(ending||!ready)return;
      if(!reduce && cycle>.52 && cycle<.73){
        counter.set(position,supportPosition(c,i).position,.064,.62);
      }
      if(!reduce && cycle<.32){
        hit.visible=true;
        hit.position.copy(position);
        hit.scale.setScalar(1-smooth(.02,.32,cycle));
      }
    });
    wingmen.forEach(({g,gun},i)=>{
      const pilot=supportPosition(c,i),p=pilot.position;
      const target=batteries[i%4]!.g;
      g.visible=friends && pilot.visible;
      g.position.copy(p);
      if(ending||c.phase==='reinforcement'&&c.age<4.1){
        g.rotation.set(.18*Math.sign(p.y),pilot.angle+Math.PI,ending?.35:-.28,'YXZ');
      }else{
        g.lookAt(target.position);
        if(!reduce)g.rotateZ(.26*Math.sin(t+i));
      }
      gun.mesh.visible=g.visible && !ending && (c.phase!=='reinforcement'||c.age>4.1) &&
        (t*1.21+(i%4)*.283+(i>=4?.92:0))%1<.17;
      if(gun.mesh.visible)gun.set(p,target.position,.084);
    });
    hazards.forEach((update,i)=>update(c.threats[i],t));
    const b=c.beam;
    laser.mesh.visible=!!b && t-b.at<.102;
    spark.visible=!!b?.hit && t-b.at<.118;
    if(b && spark.visible){
      spark.position.copy(b.to);
      spark.scale.setScalar(.95-smooth(.01,.128,t-b.at)*.88);
    }
    if(b && laser.mesh.visible)laser.set(cockpit.position,b.to,.044,b.hit?.96:.59);
  }
  function eraScene(era:number,out:T.WebGLRenderTarget|null){
    space.forEach((group,i)=>{group.visible=i===era;});
    fleet.visible=era===2&&fleetActive;
    sky.setHex(era===2?0x050e1d:era?0x77cbee:0x439cf2);
    fog.color.setHex(era===2?0x19304b:era?0xcbedfa:0xaaddfd);
    fog.density=era===2?.0037:.0029;
    ambient.intensity=era===2?1.3:2.16;
    renderer.setRenderTarget(era===0?fx.small:era===2?fx.full:out);
    renderer.render(scene,camera);
    if(era===0)fx.pixelate(out);
    if(era===2)fx.composite(out);
  }
  function draw(c:Core,aspect:number,reduce:boolean){
    renderer.shadowMap.enabled=false;
    camera.aspect=aspect;fx.setPaneCount(0);
    pose(c,reduce);
    if(c.transit){
      const p=c.transit.age/transitTime;
      if(reduce){eraScene(p<.5?c.era:c.transit.to,null);return;}
      seam.resize(renderer.domElement.width,renderer.domElement.height);
      eraScene(c.era,seam.old);eraScene(c.transit.to,seam.next);
      seam.draw(renderer,p);
    }else eraScene(c.era,null);
  }
  return {draw,project:(point:Position)=>temp.copy(point).project(camera),
    dispose(){seam.dispose();disposeTree(scene);}};
}
