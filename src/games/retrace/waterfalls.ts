import * as T from 'three';
import { randomSequence } from './geometry';

// Ribbons leave fractures in the dam, accelerate vertically and spread at
// the surface. Their shared UV field also drives the spray and impact foam.
export function waterfalls(){
  const root=new T.Group();
  const random=randomSequence(769);
  const position:number[]=[],uv:number[]=[],index:number[]=[];
  function sheet(side:number,x:number,z:number,h:number,w:number,reach:number,foam:boolean){
    const cols=18,rows=foam?6:16;
    for(let j=0;j<=rows;j++){
      const v=j/rows;
      for(let i=0;i<=cols;i++){
        const u=i/cols-.5;
        const drift=u*w*(foam?1+v:1+v*v*.26);
        const ripple=Math.cos(i*3.2+v*1.5)*.24;
        const d=foam?v*reach:reach*v+ripple;
        const y=foam?.155+random()*.09:h*(1-v*v)+ripple;
        const k=position.length/3;
        position.push(side*(x-d+drift*.32),y,z+drift+d*.33);
        uv.push(u+.5,foam?2+v:v);
        if(i&&j) index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
      }
    }
  }
  for(const s of [-1,1]){
    for(const [offset,height,width] of [[0,14,6.9],[-10,17,2.2],[8,10,1.36]] as const){
      const z=(s<0?-128:-163)+offset;
      sheet(s,22.6,z,height,width,6.9,false);
      sheet(s,16.3,z+2.2,0,width+1,4.2,true);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  const time={value:0};
  const mat=new T.MeshBasicMaterial({
    color:0xc8f3ff,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
  });
  mat.customProgramCacheKey=()=>'spillway';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=time;
    shader.vertexShader='varying vec2 flow;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nflow=uv;');
    shader.fragmentShader=`
      varying vec2 flow;
      uniform float seconds;
      float drop(vec2 cell){
        vec3 v=fract(cell.xyx*vec3(.1031,.1030,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float stream(vec2 p){
        vec2 a=floor(p),b=smoothstep(0.,1.,fract(p));
        return mix(mix(drop(a),drop(a+vec2(1.,0.)),b.x),
                   mix(drop(a+vec2(0.,1.)),drop(a+1.),b.x),b.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      bool foam=flow.y>1.5;
      float v=foam?flow.y-2.:flow.y;
      float t=seconds*(foam?.38:.53);
      vec2 q=flow*vec2(22.,foam?7.:3.);
      float n=stream(q-vec2(0.,3.*t));
      n+=.64*stream(q*2.1-vec2(.05*t,t*6.8));
      n+=.29*stream(q*5.7-vec2(-.27*t,t*16.));
      float center=1.-abs(2.*flow.x-1.);
      float edge=smoothstep(.0,.42,center);
      float fade=foam?1.-smoothstep(.0,.93,v):smoothstep(.03,.24,v);
      float bubbles=smoothstep(.75,1.,v);
      diffuseColor.rgb*=vec3(.24,.37,.46)*(.64+n)+.47*bubbles+smoothstep(1.12,1.66,n)*.34;
      diffuseColor.a=edge*fade*(foam?.83:.67)*smoothstep(.24,1.21,n+.4*center);
    `);
  };
  root.add(new T.Mesh(geo,mat));
  // Analytic spray arcs. Only one time uniform changes each frame.
  const sprays:number[]=[],seeds:number[]=[];
  for(const s of [-1,1]) for(let j=0;j<154;j++){
    sprays.push(s*(15.4+random()),.06,(s<0?-126:-161)+(random()-.5)*8);
    seeds.push(random(),random(),random());
  }
  const drops=new T.BufferGeometry();
  drops.setAttribute('position',new T.Float32BufferAttribute(sprays,3));
  drops.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
  const spray=new T.Points(drops,new T.ShaderMaterial({
    uniforms:{seconds:time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float seconds;
      attribute vec3 seed;
      varying float fade;
      void main(){
        float age=fract(seconds*(.51+seed.x*.45)+seed.y);
        vec3 p=position+vec3(-sign(position.x)*age*3.2,(1.1+seed.z*3.2)*4.*age*(1.-age),age*1.4);
        vec3 transformed=p;
        #include <project_vertex>
        vec4 mv=mvPosition;
        fade=(1.-age)*.18*(1.-smoothstep(63.,139.,-mv.z));
        gl_PointSize=clamp((380.+620.*seed.y)/max(.1,-mv.z),1.,80.);
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.57,.88,1.,fade*(1.-smoothstep(.0,.49,d)));
        #include <colorspace_fragment>
      }`
  }));
  spray.name='mist';
  root.add(spray);
  return {root,time};
}
