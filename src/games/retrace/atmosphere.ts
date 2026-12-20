import * as T from 'three';
import { horizon } from './horizon';
import type { Field } from './levels';
import { deepSpace, iceSurface, planet, polarDay, regolith, space, winterNight } from './skies';
import { randomSequence } from './geometry';

// All skies are evaluated from the viewing ray. The sea is a separate mesh at y=0.
const sunset = `
  vec2 p=d.xy/-d.z;
  float y=floor(d.y*70.)/70.;
  vec3 c=mix(vec3(1.,.43,.15),vec3(.92,.08,.39),smoothstep(-.01,.14,y));
  c=mix(c,vec3(.16,.055,.39),smoothstep(.12,.36,y));
  c=mix(c,vec3(.045,.035,.19),smoothstep(.32,.6,y));
  vec2 sun=p-vec2(-.205,.151);
  float r=length(sun);
  c+=vec3(.21,.09,.03)*max(0.,1.-r*3.5);
  if(r<.124 && (sun.y>-.008 || fract(sun.y*51.)>.12-sun.y*3.3)){
    c=mix(vec3(1.,.29,.07),vec3(1.,1.,.55),smoothstep(-.13,.071,sun.y));
  }
  if(d.y>.21 && hash(floor(gl_FragCoord.xy))>.996) c+=vec3(.45,.5,.62);
  return c;
`;

const daytime = `
  vec3 c=mix(vec3(.96,1.,.84),vec3(.11,.81,1.),smoothstep(0.,.28,d.y));
  c=mix(c,vec3(.035,.39,.9),smoothstep(.20,.60,d.y));
  vec2 p=d.xz/max(.028,d.y)*1.72+vec2(time*.068,0.);
  float f=noiseAt(p)+.42*noiseAt(p*3.)+.14*noiseAt(p*7.);
  float cover=smoothstep(.032,.114,d.y);
  c=mix(c,vec3(.77,.95,1.),smoothstep(.925,.959,f)*cover);
  c=mix(c,vec3(.998,1.,.96),smoothstep(.978,1.02,f)*cover);
  float a=length(d-vec3(-.38,.32,-.868));
  c+=vec3(.4,.23,.01)*max(0.,1.-a*2.8);
  if(a<.069) c=vec3(1.,1.,.83);
  return c;
`;

const twilight = `
  vec3 sun=normalize(solar);
  float a=max(0.,dot(d,sun));
  float y=max(d.y,0.);
  vec3 c=mix(vec3(.96,.48,.27),vec3(.27,.43,.64),smoothstep(.01,.255,y));
  c+=vec3(.66,.43,.18)*exp(-abs(y-.105)*13.)*pow(a,11.);
  c=mix(c,vec3(.038,.092,.18),smoothstep(.17,.61,y));
  vec2 p=d.xz/(y+.12)*.92+vec2(time*.012,0.);
  float f=clouds(p*vec2(.7,1.52));
  vec2 high=d.xz/(.08+y)*vec2(1.3,4.7)+time*.006;
  c+=vec3(.16,.092,.045)*smoothstep(.37,.72,clouds(high))*smoothstep(.09,.3,y);
  float lit=clamp((clouds(p*vec2(.7,1.52)+vec2(.03,-.052))-f)*6.+.4,0.,1.);
  float cover=smoothstep(.35,.65,f)*smoothstep(.047,.215,y);
  vec3 vapor=mix(vec3(.23,.28,.36),vec3(.075,.13,.22),smoothstep(.13,.53,y));
  vapor+=vec3(.82,.6,.36)*lit*pow(a,16.)+lit*.085;
  c=mix(c,vapor,cover);
  c+=vec3(1.,.52,.18)*(pow(a,36.)*.6+pow(a,430.)*.61)*(1.-cover*.87);
  c+=vec3(1.,.77,.49)*smoothstep(.99973,.99983,a)*2.;
  return c;
`;

const river = `
  vec3 c=mix(vec3(.45,.09,.59),vec3(.08,.04,.3),clamp(eye.y,0.,1.));
  c=mix(vec3(1.,.30,.39),c,smoothstep(.0,.085,eye.y));
  float reflection=abs(eye.x-.2+.036*hash(floor(gl_FragCoord.yy)));
  if(reflection<.118 && hash(floor(gl_FragCoord.yy))>.34) c=vec3(1.,.38,.21);
  if(fract(p.y/8.)<.03 && eye.y>-.28) c=vec3(.82,.19,.53);
  float stripe=abs(fract(p.x*.2)-.5);
  if(stripe<.008 && eye.y>-.36) c+=vec3(.19,.16,.35);
  return c;
`;

const lagoon = `
  vec2 uv=p*vec2(.25,.58);
  float foam=noiseAt(uv+time*.18)+.55*noiseAt(uv*2.2-time*.23);
  vec3 c=mix(vec3(.1,.56,.92),vec3(.03,.91,.83),smoothstep(.01,.7,eye.y));
  c=mix(c,vec3(.035,.74,.87),smoothstep(.74,.76,foam));
  if(foam>1.087) c=vec3(.53,1.,.98);
  if(foam>1.24 || (abs(eye.x-.38)<.17 && foam>1.06)) c=vec3(1.);
  if(abs(foam-1.1)<.018 && eye.y>.14) c=vec3(.92,1.,1.);
  c=mix(c,vec3(.69,.96,1.),1.-smoothstep(.005,.079,eye.y));
  return c;
`;

const harbour = `
  vec2 uv=screen.xy/screen.w*.5+.5;
  vec2 q=p*vec2(.62,1.36);
  q+=vec2(.59,-.72)*noiseAt(p*.36+time*.13);
  vec2 wind=vec2(.39,.58)*time;
  vec2 n=texture2D(grain,(q+wind)/256.).rg-.5;
  n+=.58*(texture2D(grain,(q*2.7-wind)/256.).rg-.5);
  n+=.31*(texture2D(grain,(q*6.2+wind)/256.).rg-.5);
  n+=.18*(texture2D(grain,(q*12.7-wind)/256.).rg-.5);
  float near=smoothstep(.012,.37,eye.y);
  vec2 reflectedUV=vec2(uv.x,1.-uv.y)+n*vec2(.039,.146)*near;
  vec3 mirror=texture2D(reflection,clamp(reflectedUV,.002,.998)).rgb;
  float fresnel=.27+.73*pow(clamp(1.-eye.y-n.y*.12,0.,1.),3.);
  vec3 c=mix(vec3(.014,.053,.084),mirror,fresnel);
  vec3 normal=normalize(vec3(n.x*.26,1.,n.y*.4));
  vec3 light=normalize(solar);
  float spec=max(0.,dot(reflect(-eye,normal),light));
  c+=vec3(1.,.53,.21)*(1.7*pow(spec,610.)+.14*pow(spec,24.));
  float crest=smoothstep(.29,.82,n.y+n.x*.34);
  c+=vec3(.025,.054,.078)*(crest+.3*max(n.x,0.));
  c+=vec3(.14,.54,.56)*pow(crest,6.)*near*max(.02,n.x);
  c*=.84+.16*smoothstep(.0,.34,eye.y);
  float wake=abs(abs(p.x-plane.x)-.26*max(0.,p.y-plane.y));
  c+=vec3(.21,.36,.4)*(1.-smoothstep(.0,.85,wake))*step(plane.y,p.y)*near*abs(n.y);
  return c;
`;

const noiseGLSL = `
  uniform float time;
  uniform sampler2D grain;
  uniform vec3 solar;
  varying vec3 pos;
  varying vec4 screen;
  float hash(vec2 p){ return fract(sin(dot(p,vec2(113.27,57.13)))*179.91); }
  float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
  float clouds(vec2 p){
    float f=0.;
    float scale=.51;
    for(int i=0;i<6;i++){
      f+=noiseAt(p)*scale;
      p=mat2(1.6,1.3,-1.3,1.6)*p;
      scale*=.5;
    }
    return f;
  }
`;

export function noiseTexture(){
  const random=randomSequence(829);
  const bytes=Uint8Array.from({length:256*256*2},()=>random()*256);
  const texture=new T.DataTexture(bytes,256,256,T.RGFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=texture.minFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function atmosphere(era:number, reflection:T.Texture,field:Field) {
  const uniforms={
    time:{value:0}, grain:{value:noiseTexture()}, reflection:{value:reflection},
    offset:{value:0}, plane:{value:new T.Vector2()}, solar:{value:new T.Vector3(.119,.105,-1)}
  };
  const moon=field==='moon', polar=field==='polar';
  const peaks=era===2?horizon(field,uniforms.grain.value):undefined;
  const spaceGlobe=moon?planet(uniforms.grain.value):undefined;
  const skySource=moon?(era===2?deepSpace:space):polar?(era===2?winterNight:polarDay):[sunset,daytime,twilight][era];
  const water=moon?regolith:polar?(era===2?harbour:iceSurface):[river,lagoon,harbour][era];
  const reflecting=era===2 && !moon;
  const sky=new T.Mesh(new T.SphereGeometry(520,24,12),new T.ShaderMaterial({
    side:T.BackSide, uniforms, depthWrite:false,
    vertexShader:`
      varying vec3 pos;
      varying vec4 screen;
      void main(){
        pos=position;
        screen=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=screen;
      }`,
    fragmentShader:noiseGLSL+`
      vec3 skyColor(vec3 d){ ${skySource} }
      void main(){
        vec3 c=skyColor(normalize(pos));
        gl_FragColor=sRGBTransferEOTF(vec4(c,1.));
        #include <colorspace_fragment>
      }`
  }));
  // Late sky avoids executing the cloud shader behind opaque buildings.
  // The globe must write depth in front of the sky but behind the lunar floor.
  sky.renderOrder=5;
  const sea=new T.Mesh(new T.PlaneGeometry(1000,1000,reflecting?136:1,reflecting?180:1).rotateX(-Math.PI/2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader:`
        uniform float time,offset;
        varying vec3 pos;
        varying vec4 screen;
        void main(){
          pos=position;
          ${reflecting?'pos.y+=.059*sin((pos.z-offset)*.86+time+pos.x)+.035*cos(pos.x*1.7-time);':''}
          screen=projectionMatrix*modelViewMatrix*vec4(pos,1.);
          gl_Position=screen;
          // Eye-to-ground distance uses the displaced lunar floor below y=0.
          ${moon?'pos=(modelMatrix*vec4(pos,1.)).xyz;':''}
        }`,
      fragmentShader:noiseGLSL+`
        uniform sampler2D reflection;
        uniform float offset;
        uniform vec2 plane;
        vec3 water(vec2 p,vec3 eye){ ${water} }
        void main(){
          vec3 c=water(pos.xz-vec2(0.,offset),normalize(cameraPosition-pos));
          ${polar && era===2?'c=c*vec3(.46,.74,1.)+vec3(.002,.038,.047);':''}
          gl_FragColor=${reflecting?'vec4(c,1.)':'sRGBTransferEOTF(vec4(c,1.))'};
          #include <colorspace_fragment>
        }`
    }));
  sea.renderOrder=2;
  if(moon) sea.position.y=-16;
  return {sky,sea,peaks,solar:uniforms.solar.value,globe:spaceGlobe?.globe,update(time:number,distance:number,x:number){
    spaceGlobe?.update(time);
    if(peaks) peaks.position.x=x*.62;
    uniforms.time.value=time;
    uniforms.offset.value=distance;
    uniforms.plane.value.set(x,-distance);
  },dispose(){uniforms.grain.value.dispose();}};
}

// An HDR studio panorama for the paint and metal reflections. Three prefilters it by roughness.
export function environment() {
  const w=256,h=128, data=new Uint16Array(w*h*4);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const y=j/h-.5, a=i/w;
    const sky=y>0 ? .64+.8*Math.exp(-y*8) : .065;
    const sun=12*Math.exp(-((a-.27)**2+y*y)*1050);
    const strip=y>-.05 && y<.19 && (i%32)<4 ? 1.9 : 0;
    const values=[sky*.56+sun+strip,sky*.73+sun*.58+strip,sky+sun*.21+strip,1];
    for(let k=0;k<4;k++) data[(j*w+i)*4+k]=T.DataUtils.toHalfFloat(values[k]!);
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;
  map.needsUpdate=true;
  return map;
}
