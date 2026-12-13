import * as T from 'three';
import { Batch, halo, randomSequence } from './geometry';
import { radius } from './flight';
import { fighter, ring } from './models';
import { smooth, type Transit } from './transit';

const mix=T.MathUtils.lerp;
const colors=[0xff4b64,0xffbc43,0x46bfff];

// The tunnel is a continuously deformed cylindrical mesh. Each rib and particle
// travels down the same centre line, giving the camera real perspective parallax.
function tunnel(){
  const params={
    axis:{value:new T.Matrix3()}, entry:{value:new T.Vector3()}, nearEnd:{value:0}, farEnd:{value:0},
    bend:{value:0}, time:{value:0}, progress:{value:0}, signedTurn:{value:1},
    aperture:{value:0}, tint:{value:new T.Color()}
  };
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:params,
    vertexShader:`
      uniform mat3 axis;
      uniform vec3 entry;
      uniform float nearEnd, farEnd, bend, time, aperture, progress;
      varying vec2 coords;
      void main(){
        float u=uv.x*6.283185307, v=uv.y;
        float z=mix(nearEnd,farEnd,v);
        float depth=smoothstep(0.,.21,progress);
        vec3 rim=axis*vec3(cos(u),sin(u),0.);
        vec3 dir=mix(rim,vec3(cos(u),sin(u),0.),depth*smoothstep(0.,.39,v));
        float r=mix(aperture,10.,depth*smoothstep(0.,.39,v))+.4*sin(14.*v+time*4.)*bend;
        vec2 center=entry.xy*mix(1.,pow(1.-v,5.),depth);
        center+=bend*vec2(2.85*sin(5.6*v+time*.82),1.92*cos(6.25*v+time))*sin(v*3.14159);
        vec3 p=vec3(center,-z)+dir*r;
        coords=vec2(uv.x,z);
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float time,progress,signedTurn,nearEnd,farEnd;
      uniform vec3 tint;
      varying vec2 coords;
      float hash(float n){ return fract(sin(n*17.77)*43758.54); }
      float stripe(float v, float width){
        float d=abs(fract(v)-.5);
        float aa=max(fwidth(v)*.55,.001);
        return 1.-smoothstep(width-aa,width+aa,d);
      }
      void main(){
        float z=coords.y;
        float u=coords.x+signedTurn*(.0021*z+.016*time);
        float along=z+time*52.;
        float lane=floor(u*96.);
        float h=hash(lane);
        float v=along*.041+h*5.;
        float aq=stripe(u*96.,.29);
        vec3 blue=vec3(.018,.35,.85);
        vec3 tone=mix(blue,tint,.29+.18*sin(u*18.849+time));
        vec3 c=vec3(.002,.004,.025)+.11*tone;
        c+=tone*(.17+.08*cos(u*37.7))*(.5+.5*sin(37.699*u+along*.11));
        c+=tone*(.09+.29*step(.72,h))*stripe(u*48.,.13);
        c+=tone*(.32+.57*h)*aq*stripe(v,.19)*step(.49,h);
        c+=vec3(.55,.91,1.)*stripe(u*24.,.018)*stripe(along*.052+lane*.1,.41);
        c+=tone*.17*stripe(along*.17,.027);
        c+=tint*.22*stripe(along*.083,.044);
        float rim=1.-smoothstep(.0,1.34,min(abs(z-nearEnd),abs(farEnd-z)));
        c+=rim*vec3(.56,.88,1.);
        c+=vec3(.27,.53,.71)*pow(max(0.,z/110.),3.);
        c+=.17*tint*exp(-90.*abs(progress-.5));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const shell=new T.Mesh(new T.PlaneGeometry(1,1,80,38),material);
  shell.frustumCulled=false;
  return {shell,params};
}

function frames(){
  const root=new T.Group(), alloy=new Batch(), lights=new Batch();
  const sections=24;
  for(let j=0;j<sections;j++){
    const a=2*Math.PI*j/sections, x=Math.cos(a),y=Math.sin(a);
    const radial=(b:Batch,color:number,width:number,height:number,length:number,r:number,z:number)=>
      b.add(new T.BoxGeometry(height,width,length).rotateZ(a),color,r*x,r*y,z);
    radial(alloy,0x0c102e,2.25,.53,.88,8.88,0);
    radial(alloy,0x364575,2.19,.29,.24,8.78,.44);
    radial(lights,j%6===0?0xff9630:0x56efff,1.87,.11,.27,8.52,.52);
    radial(lights,0xafedff,.062,.25,.31,8.83,.57);
    if(j%6===0) {
      radial(alloy,0x101332,.86,1.31,.98,8.24,0);
      radial(lights,0xff8342,.41,.87,.33,8.18,.62);
      radial(lights,0xffdaac,.12,.81,5.1,8.24,-2.94);
    }
  }
  root.add(alloy.mesh(new T.MeshBasicMaterial({vertexColors:true})),
    lights.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  return Array.from({length:9},(_,j)=>j===0?root:root.clone());
}

function trails() {
  const random=randomSequence(419);
  const count=320;
  const seeds=Array.from({length:count},()=>({
    r:random()*3.94+4.21,a:random()*Math.PI*2,z:random()*103,s:random()*7+.84
  }));
  const geometry=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*6),3);
  const color=new T.BufferAttribute(new Float32Array(count*8),4);
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',color);
  const mesh=new T.LineSegments(geometry,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }));
  mesh.frustumCulled=false;
  return {mesh,update(near:number,far:number,p:number,travel:number,direction:number,tint:T.Color) {
    for(let j=0;j<count;j++){
      const a=seeds[j]!;
      const z=(a.z+travel*1.32)%103;
      const angle=a.a+direction*(p*1.7+z*.013);
      const x=Math.cos(angle)*a.r,y=Math.sin(angle)*a.r;
      const intensity=z>near && z<far ? Math.min(.93,(z-near)*.16,(far-z)*.16) : 0;
      const c=j%8===0?tint:undefined;
      color.setXYZW(j*2,c?.r??.33,c?.g??.93,c?.b??1,intensity);
      color.setXYZW(j*2+1,.37,.87,1,0);
      position.setXYZ(2*j,x,y,-z);
      position.setXYZ(2*j+1,x,y,-z-a.s);
    }
    position.needsUpdate=color.needsUpdate=true;
  }};
}

// The source and destination models share a camera-space clipping plane. The
// scan replaces real meshes a wing at a time, including the canopy and exhaust.
function hull(era:number,glow:T.Texture) {
  const mesh=fighter(era,glow);
  const cut=new T.Plane();
  const sprites:T.Sprite[]=[];
  mesh.traverse(o=>{
    if(o instanceof T.Mesh) {
      o.material.clippingPlanes=[cut];
      o.castShadow=o.receiveShadow=false;
    }
    if(o instanceof T.Sprite) sprites.push(o);
  });
  return {mesh,cut,sprites};
}

// Cover only the area outside the real entrance. Project the old world in
// screen coordinates so it stays stationary as the rim moves past the camera.
function exteriorMask(){
  const image={value:null as T.Texture|null},alpha={value:1};
  const material=new T.ShaderMaterial({
    uniforms:{image,alpha},depthWrite:false,depthTest:false,side:T.DoubleSide,
    vertexShader:`
      varying vec4 clip;
      void main(){
        clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying vec4 clip;
      uniform sampler2D image;
      uniform float alpha;
      void main(){
        gl_FragColor=vec4(texture2D(image,clip.xy/clip.w*.5+.5).rgb,alpha);
        #include <colorspace_fragment>
      }`
  });
  const mask=new T.Mesh(new T.RingGeometry(1,45,96),material);
  mask.frustumCulled=false;
  mask.renderOrder=-5;
  const fade=new T.Mesh(new T.PlaneGeometry(64,64),material.clone());
  fade.material.transparent=true;
  fade.position.z=-1;
  return {mask,image,fade};
}

export function passage(renderer:T.WebGLRenderer,glow:T.Texture){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.15,180);
  const {shell,params:s}=tunnel();
  const ribs=frames(),dust=trails();
  const outer=exteriorMask();
  const rims=[0,1,2].map(era=>ring(era,glow));
  shell.renderOrder=-10;
  scene.add(outer.mask,outer.fade,...rims);
  const planes=[0,1,2].map(i=>hull(i,glow));
  const aircraft=new T.Group(),scan=new T.Group();
  for(const plane of planes) aircraft.add(plane.mesh);
  const light=new T.DirectionalLight(0xb3e8ff,2.95);
  light.position.set(3,10,-4);
  const rim=new T.DirectionalLight(0x499bff,3.14);
  rim.position.set(-5,2,3);
  const luminance=new T.PointLight(0x46edff,11,7);
  const line=new T.Mesh(new T.BoxGeometry(.031,4.2,.048),
    new T.MeshBasicMaterial({color:0xbbffff,transparent:true,blending:T.AdditiveBlending}));
  scan.add(line,luminance);
  halo(scan,glow,0x64ffff,1.14,6,0,0,.05);
  scene.add(shell,...ribs,dust.mesh,aircraft,scan,light,rim,new T.HemisphereLight(0xbed9ff,0x323559,1.93));
  const pose=new T.Matrix4(),spin=new T.Quaternion(),angle=new T.Euler();
  const entry=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion();
  const axisMatrix=new T.Matrix4(),front=new T.Vector3();
  const forward=new T.Vector3(0,0,1),normal=new T.Vector3(),tilt=new T.Quaternion();
  const from=new T.Color(),to=new T.Color();

  function render(tr:Transit,view:T.PerspectiveCamera,ship:T.Group,opening:T.Object3D,rimEra:number,env:T.Texture|null,exterior:T.Texture){
    const p=tr.elapsed/tr.duration;
    const enter=smooth(0,.20,p),exit=smooth(.61,.99,p);
    const bend=enter*(1-exit);
    const sign=tr.reverse?-1:1;
    const time=p*2.5;
    const zoom=enter*(1-smooth(.74,1,p));
    camera.aspect=view.aspect;
    camera.fov=view.fov+zoom*13;
    camera.updateProjectionMatrix();
    scene.environment=env;
    scene.environmentIntensity=.64;
    pose.multiplyMatrices(view.matrixWorldInverse,opening.matrixWorld);
    pose.decompose(entry,rotation,scale);
    const near=mix(-entry.z,-8,enter);
    const far=mix(mix(near+.01,106,smooth(0,.21,p)),-1.4,Math.pow(exit,1.58));
    const drive=291*(p*.36+.64*smooth(.03,.88,p));
    const aperture=mix(radius*scale.x,10,enter);
    rotation.slerp(spin.identity(),enter);
    // The rim may spin through 180 degrees. Only tilt the tube to the
    // entrance plane so its interpolated cross section cannot fold in half.
    tilt.setFromUnitVectors(forward,normal.copy(forward).applyQuaternion(rotation));
    s.axis.value.setFromMatrix4(axisMatrix.makeRotationFromQuaternion(tilt));
    front.set(entry.x*(1-enter),entry.y*(1-enter),-near);
    s.entry.value.copy(front);
    s.nearEnd.value=near;
    s.farEnd.value=far;
    s.aperture.value=aperture;
    outer.mask.visible=!tr.reduced && near>.15;
    outer.mask.position.copy(front);
    outer.mask.quaternion.copy(rotation);
    outer.mask.scale.setScalar(aperture);
    outer.image.value=exterior;
    outer.fade.visible=tr.reduced;
    outer.fade.material.uniforms.image!.value=exterior;
    outer.fade.material.uniforms.alpha!.value=1-smooth(0,1,p);
    for(const [i,obj] of rims.entries()){
      obj.visible=outer.mask.visible && i===rimEra;
      if(!obj.visible) continue;
      obj.position.copy(front);
      obj.quaternion.copy(rotation);
      obj.scale.setScalar(aperture/radius);
      obj.rotateZ(time*.44);
    }
    shell.visible=aircraft.visible=dust.mesh.visible=!tr.reduced;
    s.time.value=drive/52;
    s.bend.value=bend;
    s.progress.value=p;
    s.signedTurn.value=sign;
    from.setHex(colors[tr.from]!);
    to.setHex(colors[tr.to]!);
    s.tint.value.copy(from).lerp(to,smooth(.29,.68,p));
    for(let i=0;i<ribs.length;i++){
      const ring=ribs[i]!;
      const z=(i*13-drive%117+117)%117;
      const v=(z-near)/(far-near);
      ring.visible=!tr.reduced && z>near+1.3 && z<far && enter>.35;
      if(!ring.visible) continue;
      const scale=bend*Math.sin(v*Math.PI);
      ring.position.set(2.85*Math.sin(5.6*v+s.time.value*.82)*scale,1.92*Math.cos(6.25*v+s.time.value)*scale,-z);
      ring.rotation.set(.079*Math.cos(i+p*6),.088*Math.sin(i+p*5),sign*(i*.36+p*2.42));
      ring.scale.setScalar(.94+.041*Math.sin(i+time));
    }
    dust.update(near,far,p,drive,sign,s.tint.value);

    ship.updateMatrixWorld(true);
    pose.multiplyMatrices(view.matrixWorldInverse,ship.matrixWorld);
    pose.decompose(aircraft.position,aircraft.quaternion,scale);
    const arc=smooth(.03,.28,p)*(1-smooth(.70,.98,p));
    aircraft.position.x=mix(aircraft.position.x,sign*Math.sin(p*2*Math.PI)*1.54,arc);
    aircraft.position.y=mix(aircraft.position.y,-1.51+.74*Math.sin(time*3),arc);
    aircraft.position.z=mix(aircraft.position.z,-11.8+2.84*Math.cos(4*Math.PI*p-2.77),arc);
    angle.set(.19+.2*Math.sin(p*3.14),sign*.52*Math.sin(p*6.28),sign*.52*Math.sin(p*6.28+.56),'YXZ');
    aircraft.quaternion.slerp(spin.setFromEuler(angle),arc);
    const wipe=smooth(.32,.69,p);
    const cut=aircraft.position.x+sign*(wipe*9-4.5);
    for(let i=0;i<planes.length;i++){
      const part=planes[i]!;
      const old=i===tr.from;
      part.mesh.visible=(old && wipe<1) || (i===tr.to && wipe>0);
      if(!part.mesh.visible) continue;
      const dir=sign*(old?1:-1);
      part.cut.setComponents(dir,0,0,-dir*cut);
      for(const sprite of part.sprites) sprite.visible=old===(wipe<.5);
    }
    scan.visible=!tr.reduced && wipe>.1 && wipe<.9;
    scan.position.set(cut,aircraft.position.y,aircraft.position.z+2.83);
    const saved=renderer.autoClear;
    const clipping=renderer.localClippingEnabled;
    renderer.autoClear=false;
    renderer.localClippingEnabled=true;
    renderer.clearDepth();
    renderer.render(scene,camera);
    renderer.localClippingEnabled=clipping;
    renderer.autoClear=saved;
  }
  function dispose(){
    const materials=new Set<T.Material>();
    scene.traverse(o=>{
      if(o instanceof T.Mesh || o instanceof T.LineSegments || o instanceof T.Sprite){
        if(!(o instanceof T.Sprite)) o.geometry.dispose();
        materials.add(o.material);
      }
    });
    for(const mat of materials) {
      if(mat instanceof T.MeshToonMaterial) mat.gradientMap?.dispose();
      mat.dispose();
    }
  }
  return {render,dispose};
}
