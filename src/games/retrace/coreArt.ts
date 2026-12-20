import * as T from 'three';
import { Batch, halo, place, randomSequence } from './geometry';
import { deviceAngles, deviceOrbit, orbitPoint, portRadius, pulsePosition, vents, type Core } from './core';
import { smooth } from './transit';

const tau=Math.PI*2;
const armor=0x253547, basalt=0x0d1929, nickel=0x65859d, steel=0x38526c;
const copper=0xaf6f4b,ice=0x81e6ff,fire=0xff8323;
const metal=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.56});
const lit=()=>new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(1.75,1.54,1.28)});
function radial(b:Batch,n:number,color:number,r:number,y:number,h:number,d:number,w:number,a=0){
  for(let i=0;i<n;i++){
    const t=i*tau/n+a;
    b.add(new T.BoxGeometry(w,h,d).rotateY(t),color,r*Math.sin(t),y,r*Math.cos(t));
  }
}

// Only the inner surface is shaded per pixel. Outer plates, cables and
// glazed observation decks are merged into a handful of static meshes.
function plasma(){
  return new T.ShaderMaterial({
    uniforms:{time:{value:0},heat:{value:1},power:{value:1},breach:{value:-1},impact:{value:new T.Vector3()}},
    vertexShader:`
      varying vec3 local;
      varying vec3 sight;
      void main(){
        local=normalize(position);
        vec4 mv=modelViewMatrix*vec4(position,1.);
        sight=vec3(dot(normalMatrix*normal,normalize(-mv.xyz)));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 local;
      varying vec3 sight;
      uniform float time,heat,power,breach;
      uniform vec3 impact;
      void main(){
        vec3 p=local*4.4;
        float n=0.;
        for(int i=0;i<4;i++){
          p+=sin(p.zxy*1.33+time*.51+cos(p.yzx-time*.47))*.66;
          n+=abs(dot(sin(p),cos(p.zxy*.71)))*.175;
          p=p.yzx*1.36+vec3(2.3,1.7,3.);
        }
        float rim=pow(1.-clamp(sight.x,0.,1.),2.);
        float vein=pow(max(0.,1.-abs(n-.47)*6.),3.);
        vec3 col=mix(vec3(.87,.033,.002),vec3(3.9,1.07,.17),smoothstep(.15,.83,n));
        col+=vec3(2.9,2.2,1.13)*(rim+vein*.62);
        // Grow connected faults away from the player's last impact, in
        // local surface space. A dark shell follows the advancing white edge.
        vec3 ash=vec3(.013,.023,.038);
        if(breach>=0.){
          vec3 v=normalize(local);
          vec3 tangent=normalize(cross(impact,vec3(0.,1.,0.)));
          float arc=acos(clamp(dot(impact,v),-1.,1.));
          float angle=atan(dot(v,cross(impact,tangent)),dot(v,tangent)+.0001);
          float field=arc+.077*sin(angle*9.+arc*5.)+.034*sin(arc*9.);
          float front=breach*1.8-field;
          float branch=angle+.079*sin(arc*10.+angle*5.)+.018*sin(arc*39.+angle*9.);
          float crack=abs(sin(branch*6.+.3*cos(arc*4.)));
          float flank=abs(sin(branch*17.+arc*7.8));
          float vein=(1.-smoothstep(.025,.155,crack))+
            (1.-smoothstep(.03,.14,flank))*(1.-smoothstep(.32,.91,crack));
          vec3 edge=vec3(4.6,1.65,.27)*vein;
          col=mix(col,ash+edge+.09*col,smoothstep(-.04,.1,front));
          col+=vec3(3.1,1.73,.94)*exp(-abs(front)*11.);
          ash+=vein*vec3(.017,.031,.05);
        }
        gl_FragColor=vec4(mix(ash,col*heat,power),1.);
        #include <colorspace_fragment>
      }`
  });
}

function machinery(radius:number,index:number){
  const root=new T.Group();
  const b=new Batch(),l=new Batch();
  b.add(new T.TorusGeometry(radius,.23,6,100).rotateX(Math.PI/2),armor,0,0,0);
  for(const sign of [-1,1]){
    const r=radius+sign*.31;
    b.add(new T.TorusGeometry(r,.078,5,100).rotateX(Math.PI/2),nickel,0,.15,0);
    l.add(new T.TorusGeometry(r,.038,4,96).rotateX(Math.PI/2),index%2?fire:ice,0,-.13,0);
  }
  radial(b,24,index%2?steel:copper,radius,0,.66,1.05,1.23);
  radial(b,48,basalt,radius,.33,.18,.73,.49);
  radial(l,48,index%2?0xffb555:ice,radius+.53,0,.15,.11,.38);
  const lights=lit();
  root.add(b.mesh(metal()),l.mesh(lights));
  return {root,lights};
}

export function reactor(glow:T.Texture){
  const root=new T.Group();
  const heartMaterial=plasma();
  const heart=place(root,new T.SphereGeometry(8.12,64,42),heartMaterial,0,0,0);
  const rings=Array.from({length:6},(_,i)=>{
    const ring=machinery(10.82+i*1.38,i);
    root.add(ring.root);
    return ring;
  });
  const petals=new T.Group();
  root.add(petals);
  const shell=metal(), seams=lit(),blade=new Batch(),edges=new Batch();
  for(let j=0;j<5;j++){
    const part=new T.SphereGeometry(9.32+(j%2)*.26,8,5,-.226,.452,.14+j*.269,.245);
    blade.add(part,[steel,armor,nickel,armor,basalt][j]!,0,0,0);
    edges.add(new T.SphereGeometry(9.39+(j%2)*.26,9,2,-.226,.452,.135+j*.269,.013),fire,0,0,0);
    const a=.27+j*.269;
    for(const sign of [-1,1]){
      blade.add(new T.BoxGeometry(.42,1.37,.4).rotateZ(-Math.PI/2+a),copper,
        -Math.sin(a)*9.43,Math.cos(a)*9.43,sign*1.18*Math.sin(a));
    }
  }
  const panel=new T.Group();panel.add(blade.mesh(shell),edges.mesh(seams));
  for(let i=0;i<24;i++)petals.add(panel.clone());

  const corona=new T.Group();
  halo(corona,glow,0xff863f,53,53,0,0,0);
  root.add(corona);
  const nodes=deviceAngles.map(angle=>{
    const device=new T.Group();
    const hull=new Batch(),fiber=new Batch();
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2;
      hull.add(new T.BoxGeometry(.78,1.6,.9).rotateZ(a),nickel,-Math.sin(a)*1.75,Math.cos(a)*1.75,0);
      fiber.add(new T.BoxGeometry(.47,1.28,.12).rotateZ(a),ice,-Math.sin(a)*1.75,Math.cos(a)*1.75,.52);
    }
    hull.add(new T.TorusGeometry(1.48,.36,6,8),basalt,0,0,.23);
    fiber.add(new T.OctahedronGeometry(1.22),0xffde57,0,0,.4);
    device.add(hull.mesh(metal()),fiber.mesh(lit()));
    halo(device,glow,0xffaf30,7,7,0,0,1);
    device.rotation.y=angle;
    root.add(device);
    return device;
  });
  // Triangular shutters read differently from the four-pronged guard units.
  const shutter=new T.Group();
  const rim=new Batch(),gap=new Batch();
  rim.add(new T.CylinderGeometry(1.58,1.73,1.4,9).rotateX(Math.PI*.5),basalt,0,0,-.74);
  gap.add(new T.TorusGeometry(1.19,.12,5,22),ice,0,0,.06);
  for(let k=0;k<3;k++){
    const a=k*tau/3,x=-Math.sin(a),y=Math.cos(a);
    rim.add(new T.BoxGeometry(.92,1.16,.84).rotateZ(a),armor,1.54*x,1.54*y,0);
    gap.add(new T.ConeGeometry(.41,.8,4).rotateZ(Math.PI+a),0xffcb49,1.64*x,1.64*y,.43);
  }
  gap.add(new T.OctahedronGeometry(.96),ice,0,0,.17);
  shutter.add(rim.mesh(metal()));
  const litAperture=new T.Group();
  litAperture.add(gap.mesh(lit()));
  halo(litAperture,glow,0x74edff,5.1,5.1,0,0,.83);
  const ports=Array.from({length:3},()=>{
    const g=shutter.clone(),light=litAperture.clone();
    g.add(light);root.add(g);
    return {g,light};
  });
  const sparks=place(root,new T.IcosahedronGeometry(8.45,3),new T.MeshBasicMaterial({
    color:0xffde91,transparent:true,opacity:.17,wireframe:true,blending:T.AdditiveBlending
  }),0,0,0);

  // One batch of short incandescent fragments, with no individual physics
  // objects. Their radii accelerate out of the shell, then cool and fade.
  const rng=randomSequence(18047),fragments=new Batch();
  for(let i=0;i<160;i++){
    const a=rng()*tau,b=Math.acos(2*rng()-1),r=8.4+rng()*2;
    fragments.add(new T.OctahedronGeometry(.026+rng()*.068).scale(1,2.5,1).rotateX(b).rotateY(a),
      i%3?0xff912d:0xfff3b2,r*Math.sin(a)*Math.sin(b),r*Math.cos(b),r*Math.cos(a)*Math.sin(b));
  }
  const ember=lit();
  ember.transparent=true;ember.blending=T.AdditiveBlending;ember.depthWrite=false;
  const shards=fragments.mesh(ember);
  root.add(shards);

  // Only the most recently disabled node can be cooling at any given time.
  // Keep its impact in world space while the pilot turns to the next lock.
  const breach=new T.Group(),flash=new T.Group();
  const wave=place(breach,new T.TorusGeometry(1,.037,5,36),new T.MeshBasicMaterial({
    color:0xffd580,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }),0,0,0);
  const burst=shards.clone();
  burst.material=ember.clone();
  halo(flash,glow,0xffb44b,13,13,0,0,0);
  breach.add(flash,burst);
  root.add(breach);

  function animate(c:Core,reduce:boolean){
    const end=c.phase==='shutdown'||c.phase==='clear';
    const last=c.phase==='heart'||c.phase==='reinforcement'||end;
    const left=c.devices.filter(d=>d.hp>0).length;
    const power=end?1-smooth(.2,5.12,c.age):1;
    const clock=reduce?0:end?c.time-c.age+Math.min(c.age,4.2):c.time;
    const beat=(end?Math.max(0,1-c.age/5):1)*(reduce?.35:(.5+.5*Math.cos(pulsePosition(c)*tau))**7);
    const shot=reduce?0:1-smooth(0,.145,c.time-c.flash);
    heartMaterial.uniforms.time!.value=clock;
    heartMaterial.uniforms.heat!.value=.75+.56*beat+shot*.44+(last?.42:0);
    heartMaterial.uniforms.power!.value=power;
    heartMaterial.uniforms.breach!.value=end?(reduce?2:c.age):-1;
    if(end){
      heartMaterial.uniforms.impact!.value.copy(c.beam?.to??orbitPoint(c.angle,0)).normalize();
    }
    shards.visible=end&&!reduce&&c.age<3.5;
    if(shards.visible){
      shards.scale.setScalar(1+2.6*(1-Math.exp(-c.age*1.19)));
      shards.rotation.set(.15*c.age,.2*c.age,0);
      ember.opacity=(1-smooth(.68,3.38,c.age))*smooth(0,.13,c.age);
    }
    const dt=c.collapse?c.time-c.collapse.at:Infinity;
    breach.visible=!reduce&&dt<.92;
    if(breach.visible && c.collapse){
      const p=c.collapse.position;
      breach.position.copy(p);breach.rotation.y=Math.atan2(p.x,p.z);
      flash.scale.setScalar(1-smooth(.036,.5,dt));
      const expansion=1-Math.exp(-dt*3.34);
      wave.scale.setScalar(1+expansion*4.7);
      wave.material.opacity=.92*(1-smooth(.06,.54,dt));
      burst.scale.setScalar(.12+.52*expansion);
      burst.rotation.set(.37*dt,dt*.36,0);
      burst.material.opacity=1-smooth(.13,.9,dt);
    }
    heart.scale.setScalar(1+.02*beat);
    corona.scale.setScalar((1+.06*beat+.12*shot)*power);
    seams.color.setScalar(1.4*power);
    sparks.visible=power>0 && !left;
    sparks.material.opacity=power*(end?.48*(1-smooth(.08,1.1,c.age)):.062+shot*.22);
    sparks.scale.setScalar(end?1+smooth(0,2,c.age)*.33:1);
    sparks.rotation.set(0,clock*.09,clock*.06);
    const open=(6-left)/6;
    const shed=last?(c.phase==='reinforcement'&&!reduce?smooth(.25,3.74,c.age):1):0;
    petals.rotation.y=clock*.076;
    petals.children.forEach((p,i)=>{
      const s=i%2?-1:1;
      p.rotation.set(s<0?Math.PI:0,(i>>1)*Math.PI/6+s*clock*.022,0,'YXZ');
      const split=shed+(reduce?0:.17*Math.sin(i*17.4+clock)*shed*(1-shed));
      p.position.y=s*(open*2.9+split*3.8);
      p.scale.setScalar(1-split*.35);
    });
    rings.forEach(({root:g,lights},i)=>{
      const stop=1.13+i*.54;
      const t=end && !reduce?c.time-c.age+Math.min(c.age,stop):clock;
      g.rotation.set((i-2.6)*.446+.134*Math.sin(t*.23+i),i*1.28+t*.104,t*(i%2?-.18:.16)+i*.66,'ZXY');
      lights.color.setScalar(end?1.44*(1-smooth(stop-.66,stop,c.age)):1.38+.52*beat);
    });
    const openings=vents(c);
    ports.forEach(({g,light},i)=>{
      const focus=openings[i];
      g.visible=!!focus;
      if(!focus)return;
      g.position.copy(orbitPoint(focus.angle,.55*focus.y,portRadius));
      g.rotation.set(0,focus.angle,clock*.27,'YXZ');
      // The dark end cap stays in the armour. Only open apertures carry
      // the bright triangular sight or count as targets in the simulation.
      light.visible=!focus.sealed;
      g.scale.setScalar(reduce?1:smooth(0,.56,c.age)*(1-smooth(0,1.16,c.transit?.age??0)));
    });
    nodes.forEach((g,i)=>{
      const d=c.devices[i];
      g.visible=!!d?.hp;
      if(!d)return;
      g.position.copy(orbitPoint(d.angle,d.y*.55,deviceOrbit));
      g.rotation.z=clock*.56;
    });
  }
  return {root,animate};
}

export function vault(){
  const root=new T.Group(),hull=new Batch(),windows=new Batch(),trim=new Batch();
  const rng=randomSequence(7161);
  place(root,new T.SphereGeometry(106,50,30),new T.MeshBasicMaterial({color:0x080e1b,side:T.BackSide}),0,0,0);
  for(let j=-6;j<=6;j++){
    const beta=j*.217;
    const y=100*Math.sin(beta),r=100*Math.cos(beta);
    const n=Math.floor(70*Math.cos(beta));
    hull.add(new T.TorusGeometry(r,.54,5,100).rotateX(Math.PI/2),steel,0,y,0);
    trim.add(new T.TorusGeometry(r-.81,.09,4,100).rotateX(Math.PI/2),j%2?0x487c9c:0x286698,0,y-.94,0);
    for(let k=0;k<n;k++){
      const a=tau*(k+.5*(j%2))/n;
      const x=Math.sin(a),z=Math.cos(a);
      const thick=1+rng()*7;
      hull.add(new T.BoxGeometry(8.35,12+rng()*8,thick).rotateX(-beta).rotateY(a),
        [basalt,armor,0x1a2b3f,0x122338][k%4]!,x*r,y,z*r);
      const depth=r-(thick*.5+.22)*Math.cos(beta);
      windows.add(new T.BoxGeometry(.5+rng()*5.1,.14,.28).rotateY(a),rng()<.12?0xf4b46b:0x5983a1,
        x*depth,y-(thick*.5+.22)*Math.sin(beta),z*depth);
    }
  }
  for(let i=0;i<18;i++){
    const a=i*tau/18;
    hull.add(new T.TorusGeometry(94,1.18,5,60,Math.PI).rotateZ(-Math.PI/2).rotateY(a),armor,0,0,0);
    trim.add(new T.TorusGeometry(92.73,.076,4,60,Math.PI).rotateZ(-Math.PI/2).rotateY(a),0x47778c,0,0,0);
  }
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const y=side*(23+i*7),radius=5+i*3;
      hull.add(new T.CylinderGeometry(radius+1,radius,7,24),i%2?steel:basalt,0,y,0);
      trim.add(new T.TorusGeometry(radius+.6,.24,5,48).rotateX(Math.PI/2),i===0?fire:ice,0,y,0);
      radial(hull,16,armor,radius,side*(40+i*6),19,1.8,1.8,i/13);
    }
    radial(hull,16,steel,60,side*54,6,15,2);
    radial(windows,48,ice,59,side*50,1,1,1);
  }
  // Suspended dry docks, conduits and lines of personnel windows for scale.
  for(let i=0;i<28;i++){
    const a=i*tau/28,x=Math.sin(a),z=Math.cos(a);
    for(let j=0;j<3;j++){
      const y=(i%2?1:-1)*(25+rng()*8);
      const r=74+j*2.6;
      hull.add(new T.BoxGeometry(2.5,12+j*7,2.7).rotateY(a),j%2?steel:armor,r*x,y,r*z);
      for(let k=0;k<14;k++){
        windows.add(new T.BoxGeometry(1.9,.07,.1).rotateY(a),k%4===0?0xecbe84:0x6496ad,
          (r-1.37)*x,y+5-.65*k,(r-1.37)*z);
      }
    }
  }
  const running=lit(),power=lit();
  root.add(hull.mesh(metal()),windows.mesh(power),trim.mesh(running));
  return {root,setPower(end:number){
    running.color.setScalar(1.1-.94*smooth(0,4,end));
    power.color.setScalar(.98-.84*smooth(1,5,end)+1.7*smooth(5.65,7.2,end));
  }};
}
