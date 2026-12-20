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
  uniform float dry,longitude;
  uniform float orbitView;
  #ifdef FLIGHT_EARTH
    uniform vec3 centre;
    uniform float size, haze, travel;
  #endif
  void main(){
    vec3 n=normalize(local);
    #ifdef FLIGHT_EARTH
      // The camera covers distances far beyond the playable flight corridor.
      // Ray/sphere intersection keeps the horizon smooth at ground level and
      // lets satellites move in front without extending the depth buffer.
      vec3 dir=n;
      vec3 toEarth=centre-cameraPosition;
      float ahead=dot(dir,toEarth);
      float distance2=dot(toEarth,toEarth)-size*size;
      float chord=ahead*ahead-distance2;
      if(chord<0. || ahead<=0.)discard;
      float hit=distance2/(ahead+sqrt(chord));
      n=normalize(hit*dir-toEarth);
      float incidence=clamp(dot(n,-dir),0.,1.);
    #endif
    vec3 p=n;
    p.xy=mat2(.963,.269,-.269,.963)*p.xy;
    p.yz=mat2(.934,-.357,.357,.934)*p.yz;
    float lat=asin(clamp(p.y,-1.,1.));
    float lng=atan(p.x,p.z)+mix(1.984,1.68,orbitView)+time*.003+longitude;
    vec2 uv=vec2(lng*.15915494+.5,lat*.31830989+.5);
    vec3 map=texture2D(atlas,uv).rgb;
    vec3 sun=normalize(vec3(.55,.81,-.84+orbitView*1.21));
    float light=dot(n,sun);
    float day=smoothstep(-.19,.29,light);
    float twilight=exp(-abs(light)*11.);
    #ifdef FLIGHT_EARTH
      float edge=1.-incidence;
    #else
      float edge=1.-max(0.,n.z);
    #endif
    vec2 q=uv*vec2(410.,205.);
    float terrain=fbm(q*.9);
    float ripple=randomAt(q*4.);
    float snow=smoothstep(1.25,1.48,abs(lat)+.17*terrain);
    float land=smoothstep(.12,.83,map.r+.28*(ripple-.5));
    // Shoreline mask is the blue channel of the same geographical atlas.
    float tidal=smoothstep(.23,.65,map.b+.18*ripple);
    land=max(land,dry*.91*tidal);
    vec3 ocean=mix(vec3(.006,.037,.104),vec3(.032,.28,.39),map.b*(.39+terrain));
    vec3 soil=mix(vec3(.026,.066,.058),vec3(.29,.235,.158),smoothstep(.36,.77,terrain));
    soil=mix(soil,vec3(.64,.278,.084)*(.54+terrain)+.16*terrain,dry);
    ocean=mix(ocean,vec3(.06,.097,.103),dry*.93);
    soil*=.55+.85*ripple;
    vec3 albedo=mix(mix(ocean,soil,land),vec3(.75,.86,1.),snow*(1.-dry*.65));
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
    c+=vec3(1.,.522,.17)*lights*(1.-.91*dry)*(1.-day)*(.24+.76*land);
    vec2 wind=q*vec2(.42,.57)+time*.012;
    vec2 swirl=vec2(fbm(wind*.19),fbm(wind*.23+8.));
    vec2 cloudUV=wind+swirl*3.4;
    float cloud=fbm(cloudUV);
    float depth=smoothstep(.53,.805,cloud+.033*ripple);
    float lit=clamp(.68+(cloud-fbm(cloudUV+vec2(-.12,.18)))*3.5,.07,1.);
    vec3 vapor=vec3(.006,.014,.035)+day*lit*vec3(.58,.76,.97)+vec3(.32,.134,.041)*twilight;
    depth*=1.-dry*.71;
    c=mix(c*(1.-depth*.26),vapor,depth*.87);
    c+=vec3(.26,.115,.024)*dry*day*cloud;
    c+=vec3(.012,.086,.225)*day*(.54+edge)*(1.-dry*.81)+vec3(.001,.004,.014);
    float sunward=smoothstep(-.2,.96,dot(n.xy,vec2(.53,.85)));
    vec3 glow=mix(vec3(.019,.214,.74),vec3(.17,.61,1.),sunward);
    glow=mix(glow,vec3(.69,.395,.17),dry*.85);
    c+=glow*(pow(edge,2.7)*.62+pow(edge,13.)*2.3);
    c+=vec3(1.,.52,.18)*pow(sunward,26.)*pow(edge,6.)*1.7;
    #ifdef FLIGHT_EARTH
      vec3 horizon=mix(vec3(.33,.63,1.),vec3(1.,.56,.27),dry*.74);
      c=mix(c,horizon*(.72+.24*sunward),haze*(.36+.54*edge*edge));
      c+=vec3(.5,.82,1.)*haze*pow(edge,13.)*.4;
      // Local cloud banks live on a shell just above the ground. Sampling
      // the same view ray as the globe prevents a flat layer in front of space.
      if(haze>.02 && hit<570.){
        float layer=min(5.,.67*distance2/(2.*size+6.));
        float cloud2=distance2-layer*(2.*size+layer);
        float airHit=cloud2/(ahead+sqrt(max(0.,ahead*ahead-cloud2)));
        vec2 at=(cameraPosition.xz+airHit*dir.xz-vec2(0.,travel))*.028;
        float plume=fbm(at);
        float slope=plume-fbm(at-vec2(.22,.08));
        float shade=clamp(.61+3.*slope,.02,1.);
        vec3 color=mix(vec3(.11,.24,.46),vec3(1.,1.11,1.27),shade);
        color*=mix(vec3(1.),vec3(1.14,.93,.74),dry);
        float cover=smoothstep(.31,.72,plume)*smoothstep(.02,.49,haze);
        c=mix(c,color,cover*(1.-smoothstep(290.,570.,hit))*.89);
      }
    #endif
    c=c/(1.+.52*c);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`;

const spaceShader=noise+`
  uniform vec2 size,origin;
  uniform float radius,dry;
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
    vec3 haze=mix(vec3(.078,.44,1.),vec3(.73,.29,.104),dry);
    bg+=haze*.18*exp(-dist*4.)*(.16+.84*side);
    bg+=haze*exp(-dist*57.)*(.18+.82*side);
    bg+=mix(vec3(.4,.78,1.2),vec3(1.,.63,.4),dry)*exp(-dist*221.)*side;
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

// Same cloud, geography and city-light atlas as the route chart.
export function orbitalEarth(era:number){
  const grain=noiseTexture();
  const atlas=new T.TextureLoader().load(new URL('./atlas.png',import.meta.url).href);
  atlas.wrapS=T.RepeatWrapping;
  const time={value:0},centre={value:new T.Vector3()},size={value:83},haze={value:0},travel={value:0};
  const globe=new T.Mesh(new T.SphereGeometry(1,24,16),new T.ShaderMaterial({
    defines:{FLIGHT_EARTH:1},side:T.BackSide,depthWrite:false,
    uniforms:{time,centre,size,haze,travel,grain:{value:grain},atlas:{value:atlas},dry:{value:era===2?1:0},longitude:{value:0},orbitView:{value:1}},
    vertexShader:`
      varying vec3 local;
      varying vec2 coords;
      void main(){
        local=position;
        coords=uv;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:earthShader
  }));
  globe.renderOrder=-850;globe.frustumCulled=false;
  return {globe,time,centre,size,haze,travel,grain,dispose(){grain.dispose();atlas.dispose();}};
}

export function orbit(renderer:T.WebGLRenderer,texture:T.Texture){
  const scene=new T.Scene(),cam=new T.OrthographicCamera(0,1,1,0,.1,6000);
  const grain=noiseTexture(),lunar=lunarSurface();
  const atlas=new T.TextureLoader().load(new URL('./atlas.png',import.meta.url).href);
  atlas.wrapS=T.RepeatWrapping;
  const time={value:0},size={value:new T.Vector2()},origin={value:new T.Vector2()},radius={value:0};
  const dryness={value:0},longitude={value:0};
  const sky=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    uniforms:{time,size,origin,radius,grain:{value:grain},dry:dryness},vertexShader:vertex,fragmentShader:spaceShader
  }));
  const globe=new T.Mesh(new T.SphereGeometry(1,112,76),new T.ShaderMaterial({
    uniforms:{time,grain:{value:grain},atlas:{value:atlas},dry:dryness,longitude,orbitView:{value:0}},vertexShader:vertex,fragmentShader:earthShader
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
  function render(w:number,h:number,t:number,ex:number,ey:number,r:number,mx:number,my:number,mr:number,dry:boolean,page:number){
    time.value=t;
    dryness.value=dry?1:0;
    longitude.value=[0,1.74,.42,.65,1.86,0][page]??0;
    size.value.set(w,h);origin.value.set(ex,h-ey);radius.value=r;
    cam.right=w;cam.bottom=-h;cam.updateProjectionMatrix();
    stars.scale.set(w,h,3500);
    sky.scale.set(w,h,1);sky.position.set(w/2,-h/2,-3900);
    globe.position.set(ex,-ey,-2110);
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
