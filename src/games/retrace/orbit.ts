import * as T from 'three';
import { noiseTexture } from './atmosphere';
import { randomSequence } from './geometry';
import { fighter } from './models';

const vertex=`
  varying vec3 local;
  varying vec2 coords;
  void main(){
    local=position;
    coords=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const noise=`
  uniform float time;
  uniform sampler2D grain;
  varying vec3 local;
  varying vec2 coords;
  float randomAt(vec2 v){return texture2D(grain,v/256.).r;}
  float fbm(vec2 p){
    float value=0.;
    float gain=.51;
    for(int i=0;i<6;i++){
      value+=gain*randomAt(p);
      p=mat2(1.82,.961,-.961,1.82)*p;
      gain*=.524;
    }
    return value;
  }
`;

// Geographical data and lighting are independent. Terrain, night lights and
// weather rotate on the same sphere at slightly different angular speeds.
const earthShader=noise+`
  uniform sampler2D atlas;
  void main(){
    vec3 n=normalize(local);
    vec3 p=n;
    p.xy=mat2(.963,.269,-.269,.963)*p.xy;
    p.yz=mat2(.934,-.357,.357,.934)*p.yz;
    float lat=asin(clamp(p.y,-1.,1.));
    float lng=atan(p.x,p.z)+1.984+time*.003;
    vec2 uv=vec2(lng*.15915494+.5,lat*.31830989+.5);
    vec3 map=texture2D(atlas,uv).rgb;
    vec3 sun=normalize(vec3(.55,.81,-.84));
    float light=dot(n,sun);
    float day=smoothstep(-.19,.29,light);
    float twilight=exp(-abs(light)*11.);
    float edge=1.-max(0.,n.z);
    vec2 q=uv*vec2(410.,205.);
    float terrain=fbm(q*.9);
    float ripple=randomAt(q*4.);
    float snow=smoothstep(1.25,1.48,abs(lat)+.17*terrain);
    float land=smoothstep(.12,.83,map.r+.28*(ripple-.5));
    vec3 ocean=mix(vec3(.006,.037,.104),vec3(.032,.28,.39),map.b*(.39+terrain));
    vec3 soil=mix(vec3(.026,.066,.058),vec3(.29,.235,.158),smoothstep(.36,.77,terrain));
    soil*=.55+.85*ripple;
    vec3 albedo=mix(mix(ocean,soil,land),vec3(.75,.86,1.),snow);
    vec3 view=vec3(0.,0.,1.);
    float glint=pow(max(0.,dot(n,normalize(sun+view))),48.);
    vec3 c=albedo*vec3(.75,.89,1.)*(.088+day*(.34+max(0.,light)));
    c+=vec3(1.,.70,.36)*glint*(1.-land)*(.16+.5*ripple);
    c+=vec3(.018,.12,.27)*map.b*(1.-day)*.24;
    vec2 towns=uv*vec2(3150.,1575.);
    float point=randomAt(towns*1.4);
    float roads=1.-smoothstep(.003,.04,abs(.5-randomAt(towns*.36)));
    float city=clamp(map.g+.12*map.b,0.,1.);
    float lights=(smoothstep(.56,.937,point)*3.2+.49*roads+.115)*sqrt(city);
    c+=vec3(1.,.522,.17)*lights*(1.-day)*(.24+.76*land);
    vec2 wind=q*vec2(.42,.57)+time*.012;
    vec2 swirl=vec2(fbm(wind*.19),fbm(wind*.23+8.));
    vec2 cloudUV=wind+swirl*3.4;
    float cloud=fbm(cloudUV);
    float depth=smoothstep(.53,.805,cloud+.033*ripple);
    float lit=clamp(.68+(cloud-fbm(cloudUV+vec2(-.12,.18)))*3.5,.07,1.);
    vec3 vapor=vec3(.006,.014,.035)+day*lit*vec3(.58,.76,.97)+vec3(.32,.134,.041)*twilight;
    c=mix(c*(1.-depth*.26),vapor,depth*.87);
    c+=vec3(.012,.086,.225)*day*(.54+edge)+vec3(.001,.004,.014);
    float sunward=smoothstep(-.2,.96,dot(n.xy,vec2(.53,.85)));
    vec3 glow=mix(vec3(.019,.214,.74),vec3(.17,.61,1.),sunward);
    c+=glow*(pow(edge,2.7)*.62+pow(edge,13.)*2.3);
    c+=vec3(1.,.52,.18)*pow(sunward,26.)*pow(edge,6.)*1.7;
    c=c/(1.+.52*c);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`;

const spaceShader=noise+`
  uniform vec2 size,origin;
  uniform float radius;
  void main(){
    vec2 p=coords*vec2(size.x/size.y,1.);
    float v=p.y-p.x*.32-.24;
    float nebula=fbm(p*5.2);
    float dust=fbm(p*16.7+vec2(2.5*nebula,0.));
    float band=exp(-abs(v+.46*(nebula-.5))*6.)*smoothstep(.25,.81,dust);
    vec3 bg=vec3(.0008,.0023,.0087)+vec3(.002,.007,.024)*nebula;
    bg+=mix(vec3(.008,.039,.091),vec3(.135,.051,.07),smoothstep(.35,.78,nebula))*band;
    vec2 delta=(size*coords-origin)/radius;
    float dist=max(0.,length(delta)-1.);
    vec2 light=normalize(vec2(.45,.90));
    float side=max(0.,dot(normalize(delta),light));
    float sun=length(delta-light);
    bg+=vec3(.011,.074,.19)*exp(-dist*4.)*(.16+.84*side);
    bg+=vec3(.078,.44,1.)*exp(-dist*57.)*(.18+.82*side);
    bg+=vec3(.4,.78,1.2)*exp(-dist*221.)*side;
    bg+=vec3(1.,.47,.16)*(.33*exp(-sun*8.)+1.7*exp(-sun*51.));
    bg+=vec3(.54,.37,.2)*exp(-abs(delta.y-light.y)*380.)*exp(-sun*4.2);
    gl_FragColor=vec4(bg,1.);
    #include <colorspace_fragment>
  }`;

function lunarSurface(){
  const tile=document.createElement('canvas');
  tile.width=1024;tile.height=512;
  const c=tile.getContext('2d')!,random=randomSequence(81);
  c.fillStyle='#a6a6a6';c.fillRect(0,0,1024,512);
  for(let i=0;i<8900;i++){
    const x=random()*1024,y=random()*512,r=1+random()**6*(i<38?63:i<240?23:9);
    const shade=c.createRadialGradient(x,y,0,x,y,r);
    shade.addColorStop(0,'#595959a0');
    shade.addColorStop(.72,'#62626294');
    shade.addColorStop(.82,'#dbdbdba2');
    shade.addColorStop(1,'#aaaaaa00');
    c.fillStyle=shade;c.fillRect(x-r,y-r,r*2,r*2);
  }
  const texture=new T.CanvasTexture(tile);
  texture.wrapS=T.RepeatWrapping;
  return texture;
}

export function orbit(renderer:T.WebGLRenderer,texture:T.Texture){
  const scene=new T.Scene(),cam=new T.OrthographicCamera(0,1,1,0,.1,6000);
  const grain=noiseTexture(),lunar=lunarSurface();
  const atlas=new T.TextureLoader().load(new URL('./atlas.png',import.meta.url).href);
  atlas.wrapS=T.RepeatWrapping;
  const time={value:0},size={value:new T.Vector2()},origin={value:new T.Vector2()},radius={value:0};
  const sky=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    uniforms:{time,size,origin,radius,grain:{value:grain}},vertexShader:vertex,fragmentShader:spaceShader
  }));
  const globe=new T.Mesh(new T.SphereGeometry(1,112,76),new T.ShaderMaterial({
    uniforms:{time,grain:{value:grain},atlas:{value:atlas}},vertexShader:vertex,fragmentShader:earthShader
  }));
  const moon=new T.Mesh(new T.SphereGeometry(1,72,48),new T.MeshStandardMaterial({
    map:lunar,bumpMap:lunar,bumpScale:1.22,color:0x8ba5cf,roughness:.95
  }));
  const lamp=new T.DirectionalLight(0xfff6de,3.2);
  lamp.position.set(-7,4,.5);
  const craft=fighter(2,texture);
  const random=randomSequence(392),positions:number[]=[],magnitudes:number[]=[];
  for(let i=0;i<3100;i++){
    positions.push(random(),-random(),-1);
    magnitudes.push(.26+random()**6*1.96);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('magnitude',new T.Float32BufferAttribute(magnitudes,1));
  const stars=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float magnitude;
      uniform float time;
      varying float strength;
      void main(){
        strength=magnitude*(.79+.21*sin(time*1.45+position.y*800.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=1.+magnitude*magnitude;
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        float d=length(gl_PointCoord-.5);
        vec3 tone=mix(vec3(.48,.76,1.),vec3(1.,.81,.61),step(1.81,strength));
        gl_FragColor=vec4(tone*strength,.76*exp(-d*8.));
        #include <colorspace_fragment>
      }`
  }));
  const fill=new T.HemisphereLight(0x96c8ff,0x374575,.55);
  const key=new T.DirectionalLight(0xcbeaff,2.1);
  key.position.set(1,2,4);
  // A separate light layer for the ship keeps the moon's night side dark.
  craft.traverse(obj=>obj.layers.set(1));
  scene.add(sky,globe,moon,stars,lamp,fill,craft,key);
  key.layers.set(1);
  lamp.layers.enable(1);
  fill.layers.enable(1);
  function render(w:number,h:number,t:number,ex:number,ey:number,r:number,mx:number,my:number,mr:number){
    time.value=t;
    size.value.set(w,h);origin.value.set(ex,h-ey);radius.value=r;
    cam.right=w;cam.bottom=-h;cam.updateProjectionMatrix();
    stars.scale.set(w,h,3500);
    sky.scale.set(w,h,1);sky.position.set(w/2,-h/2,-3900);
    globe.position.set(ex,-ey,-1800);
    globe.scale.setScalar(r);
    moon.position.set(mx,-my,-760);
    moon.scale.setScalar(mr);
    moon.rotation.y=t*.01;
    renderer.setRenderTarget(null);
    cam.layers.set(0);
    renderer.render(scene,cam);
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    cam.layers.set(1);
    renderer.clearDepth();
    renderer.render(scene,cam);
    renderer.autoClear=clear;
  }
  return {craft,render,dispose(){
    for(const tex of [grain,lunar,atlas]) tex.dispose();
    const materials=new Set<T.Material>();
    scene.traverse(o=>{
      if(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite){
        if(!(o instanceof T.Sprite)) o.geometry.dispose();
        materials.add(o.material);
      }
    });
    for(const material of materials) material.dispose();
  }};
}
