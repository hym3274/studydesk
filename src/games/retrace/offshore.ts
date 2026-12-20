import * as T from 'three';
import { Batch, place, randomSequence } from './geometry';

const tau=Math.PI*2;
const indigo=0x243e65,white=0xe9edf3,orange=0xe86529,glass=0x3178a0,ice=0x94eaff;

// Both early eras share the land contours and water level. The camera stays
// above sea level and within the same 360-degree offshore volume as the vault.
function seaAndSky(root:T.Group,era:0|1){
  const time={value:0};
  const dome=place(root,new T.SphereGeometry(390,48,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:`
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float sun=dot(d,normalize(vec3(-.65,.33,-1.)));
        vec3 sky=mix(vec3(.55,.9,.98),vec3(.012,.16,.63),smoothstep(.0,.5,d.y));
        sky+=vec3(1.,.72,.28)*(pow(max(0.,sun),52.)*.6+step(.9986,sun)*1.38);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled=false;dome.renderOrder=-888;
  place(root,new T.CircleGeometry(350,96).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{time,age:{value:era}},
    vertexShader:`
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float time,age;
      varying vec3 world;
      void main(){
        vec3 v=normalize(cameraPosition-world);
        vec2 q=world.xz;
        float s=length(q), a=atan(q.x,q.y);
        float shore=157.+15.*sin(3.*a)+14.*cos(7.*a)+3.*sin(17.*a);
        float w=sin(q.y*1.76+time*1.6+3.*sin(q.x*.31+time*.48))+sin(q.y*.85+q.x*.24-time*.93);
        float light=pow(max(0.,dot(v,normalize(vec3(.65,.33,1.)))),24.);
        float reflection=light*(.2+smoothstep(.62,1.91,w)*1.41);
        vec3 c=mix(vec3(.008,.073,.23),vec3(.018,.56,.58),smoothstep(75.,shore+6.,s+w*4.));
        c+=vec3(.08,.25,.37)*(1.-v.y)+reflection*vec3(1.,.83,.63);
        c+=vec3(.6,.87,.95)*(.39*step(1.85,w)+.93*smoothstep(shore-4.,shore,s+w*2.));
        if(age<.5)c=floor(c*14.)/14.;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }),0,-37,0);
  return time;
}

function shore(root:T.Group,b:Batch){
  const rng=randomSequence(2);
  const vertex:number[]=[],colors:number[]=[];
  const ink=new T.Color();
  const point=(a:number,j:number)=>{
    const r=157+15*Math.sin(3*a)+14*Math.cos(7*a)+3*Math.sin(17*a);
    const h=27+18*Math.sin(4*a)+13*Math.sin(11*a)+4*Math.cos(a*31);
    const y=[-38,-35,-31,-24,-12+h*.24,h*.96-1,h*.51-19,-36][j]!;
    const k=r+[0,3,9,19,26,61,94,127][j]!;
    return [Math.sin(a)*k,y,Math.cos(a)*k];
  };
  for(let i=0;i<174;i++){
    const a=tau*i/174,next=tau*(i+1)/174;
    for(let j=0;j<7;j++){
      const p=point(a,j),q=point(next,j),r=point(next,j+1),s=point(a,j+1);
      vertex.push(...p,...q,...r,...p,...r,...s);
      const palette=[0xffedc4,0xebc18e,0x7e905a,0x338056,0x2c6b59,0x497765,0x255674];
      ink.setHex(palette[j]!).multiplyScalar(.77+rng()*.34);
      for(let k=0;k<6;k++)colors.push(ink.r,ink.g,ink.b);
    }
    const [x,y,z]=point(a,4) as [number,number,number];
    b.add(new T.DodecahedronGeometry(2.5+rng()*4).scale(1.7,1,1.55),i%2?0x19705d:0x376f42,x,y,z);
    if(i%3===0){
      const r=243+rng()*24,h=25+16*Math.sin(8*a)+rng()*12;
      for(let j=0;j<3;j++){
        b.add(new T.IcosahedronGeometry(9.1+6*rng(),1).scale(1.9+j,.52+j*.21,1.26).rotateY(a),
          j>0?0xf7fbff:0xc5e6ee,Math.sin(a)*r,h+3*j,Math.cos(a)*r);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertex,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  root.add(new T.Mesh(geometry,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,flatShading:true})));
}

function marineResearch(b:Batch,l:Batch){
  const rng=randomSequence(101);
  for(let i=0;i<124;i++){
    const a=i*tau/124,s=Math.sin(a),c=Math.cos(a);
    const tall=(i%17)<6;
    const high=7+rng()*(tall?51:13),y=-32;
    const r=150+15*Math.sin(3*a)+14*Math.cos(7*a);
    const x=s*r,z=c*r;
    b.add(new T.BoxGeometry(8.7,12,11).rotateY(a),indigo,x,-36,z);
    b.add(new T.BoxGeometry(6.7,high,6.7).rotateY(a),i%3?white:0x86b5ca,x,y+high*.5,z);
    for(let k=1;k<high/4;k++)b.add(new T.BoxGeometry(6.14,1.54,.31).rotateY(a),
      glass,x-s*3.36,y+k*4,z-c*3.36);
    if(tall){
      b.add(new T.BoxGeometry(4.7,2.1,4.7).rotateY(a),indigo,x,y+high+.96,z);
      b.box(white,x,y+high+4,z,.32,8,.32);
      l.box(orange,x,y+high+8,z,.56,.42,.56);
    }
    if(i%14!==0)continue;
    const rx=s*111,rz=c*111;
    for(const sign of [-1,1]){
      b.add(new T.CylinderGeometry(1.41,2.26,33,8),indigo,rx+sign*4,-24,rz);
    }
    b.add(new T.CylinderGeometry(10,7,4.6,12),white,rx,-8,rz);
    b.add(new T.CylinderGeometry(7.3,7.3,5.4,12),glass,rx,-3,rz);
    b.add(new T.CylinderGeometry(8.1,8.1,1,12),white,rx,-.12,rz);
    for(let j=0;j<4;j++){
      b.add(new T.CylinderGeometry(.38,.64,12,8),indigo,rx+3*Math.sin(j*1.57),5,rz+3*Math.cos(j*1.57));
    }
    b.add(new T.SphereGeometry(8.3,20,6,0,tau,2.16,.98).rotateZ(.61).rotateY(a),white,rx,17,rz);
    l.add(new T.TorusGeometry(10,.218,4,24).rotateX(Math.PI/2),ice,rx,-6,rz);
    b.add(new T.CylinderGeometry(.28,.49,26,7),orange,rx,10,rz);
    for(let k=0;k<6;k++)b.box(white,rx,12+k*2,rz,3.4-k*.41,.25,.39);
    l.box(0xff623a,rx,23,rz,.61,.61,.61);
  }
}

export function offshore(era:0|1){
  const root=new T.Group(),b=new Batch(),lights=new Batch();
  const time=seaAndSky(root,era);
  shore(root,b);
  if(era)marineResearch(b,lights);
  root.add(b.mesh(new T.MeshLambertMaterial({vertexColors:true,flatShading:true})));
  if(!lights.empty)root.add(lights.mesh(new T.MeshBasicMaterial({vertexColors:true})));
  return {root,time};
}
