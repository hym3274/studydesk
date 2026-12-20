import * as T from 'three';
import { place } from './geometry';
import { ring } from './models';
import { buildEnemy } from './actors';
import { radius } from './flight';

// The cloud field and aperture share coordinates. The hole expands along with
// the actual ring, and the drone passes behind the membrane before it is hidden.
export function weather(glow:T.Texture){
  const root=new T.Group(),gate=ring(2,glow);
  const intruder=buildEnemy('pursuit',glow,'crossing').group;
  const time={value:0},density={value:0},clearance={value:0},calm={value:0};
  const clouds=place(root,new T.PlaneGeometry(300,200),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time,density,clearance,calm},
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform float time, density, clearance, calm;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      float fbm(vec2 p){
        float c=0.,f=.56;
        for(int j=0;j<5;j++){
          c+=f*noise(p);f*=.503;p=mat2(1.76,-.87,.87,1.76)*p+5.63;
        }
        return c;
      }
      void main(){
        float r=length(coord),d=r-clearance;
        float a=mix(.17,.034,calm)*time+clearance/(5.+r);
        vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*coord*.084;
        float folds=fbm(p*.89+time*.068);
        float cloud=fbm(p*1.41+folds*1.78-vec2(time*.19,.0));
        vec3 shade=mix(vec3(.009,.022,.055),vec3(.39,.49,.6),smoothstep(.22,.94,cloud));
        shade+=vec3(.13,.38,.61)*exp(-abs(d)*.19)*folds;
        float flash=pow(max(0.,cos(time*1.42)),38.)*clamp(.76-.01*r,0.,1.);
        shade+=vec3(.55,.7,1.)*flash*cloud;
        shade=mix(shade,mix(vec3(.22,.32,.54),vec3(1.25,.7,.42),cloud),calm);
        gl_FragColor=vec4(shade,density*smoothstep(-6.,6.,d+(folds-.54)*7.));
        #include <colorspace_fragment>
      }`
  }));
  const glass=place(gate,new T.CircleGeometry(radius+.05,72),new T.ShaderMaterial({
    uniforms:{time},side:T.DoubleSide,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float time;
      varying vec2 coord;
      void main(){
        float r=length(coord),theta=atan(coord.y,coord.x+.0001);
        float z=log(r+.09);
        float stripe=.5+.5*cos(z*42.+time*6.+sin(theta*7.+time)*2.);
        float line=pow(.5+.5*sin(theta*46.+z*5.+time*.77),10.);
        vec3 c=mix(vec3(.015,.024,.092),vec3(.088,.37,.54),r*r);
        c+=vec3(.12,.38,.52)*(.43*stripe+.7*line)*r;
        c+=vec3(.61,1.35,1.56)*(pow(r,12.)+.52*pow(1.-r,4.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }),0,0,-.04);
  glass.renderOrder=-1;
  root.add(gate,intruder);
  return {root,gate,intruder,update(t:number,storm:number,size:number,z:number,y:number,evening=false){
    calm.value=evening?1:0;
    time.value=t;
    density.value=storm;
    clearance.value=size?size*(radius+.6):-8;
    clouds.visible=storm>0;
    clouds.position.set(0,y,Math.min(z-1,-1));
    gate.visible=size>0;
    gate.scale.setScalar(size);
    gate.position.set(0,y,z);
    gate.rotation.z=.18*t;
    intruder.visible=false;
  }};
}
