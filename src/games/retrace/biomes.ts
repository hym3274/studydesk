import * as T from 'three';
import { District, campus, desert, launchPort, mountain, ocean, perimeter, river, urban,
  type Animation, type Visit } from './sceneryTiles';
import { Batch, disposeTree, place } from './geometry';
import { crater, lunarPass } from './moonSite';
import { arsenal, deckSection, launchDeck, relayHall, sectionAt } from './defenseBay';
import { inland } from './inland';
import { riverWorks } from './riverWorks';
import { orbitalStation, relays } from './orbitalStation';
import { orbitalEarth } from './orbit';
import { smooth } from './transit';
import type { Track } from './track';
import type { StageId } from './levels';

const tau=2*Math.PI;

// Radius increases beyond the renderer's far plane while the height above
// the same atlas decreases. The close end spans the entire cockpit horizon.
export function orbitApproach(ascent:boolean,time:number,high=false,dive=0){
  if(ascent){
    const launch=smooth(18,46,time);
    const size=156+2580*(1-launch)**3;
    return {size,y:44*launch-47*(1-launch)-size,z:-70-241*launch,haze:1-launch};
  }
  // The lower route skims the atmosphere first. Both branches meet at
  // the exact same altitude and velocity before the final descent.
  const glide=high?smooth(23,30,time):smooth(15,24,time);
  // Keep the orbital observatory above the limb through both pursuit gates.
  // Only the last pass takes the camera down to the tops of the clouds.
  const entry=.39*glide+.05*smooth(30,55,time)+.56*smooth(0,6,dive);
  const size=83+125*smooth(0,44,time)+3200*entry**2.7;
  // Keep both the lowest possible aircraft and the chase camera outside
  // the cloud shell while the local curvature flattens into a horizon.
  const top=48-48*entry-8*entry**2-12*smooth(.39,.61,entry);
  return {size,y:top-size,z:-311+253*entry,haze:entry};
}

function cloudDeck(grain:T.Texture,era:number){
  const offset={value:0},density={value:0};
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{grain:{value:grain},offset,density,dry:{value:era===2?1:0}},
    vertexShader:`
      varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float offset,dry,density;
      varying vec3 point;
      float clouds(vec2 p){
        float c=0.,w=.54;
        for(int i=0;i<5;i++){
          c+=w*texture2D(grain,p/256.).r;
          w*=.5;
          p=mat2(1.69,-1.17,1.17,1.69)*p;
        }
        return c;
      }
      void main(){
        vec2 p=vec2(point.x,point.z-offset)*.032;
        float billow=clouds(p);
        float d=length(point-cameraPosition);
        float shade=clamp(.6+(billow-clouds(p-vec2(.24,.11)))*3.,0.,1.);
        vec3 color=mix(vec3(.17,.34,.59),vec3(.97,1.,1.12),shade);
        color=mix(color,color*vec3(1.17,.95,.77),dry);
        float alpha=density*smoothstep(.32,.7,billow)*(1.-smoothstep(260.,485.,d));
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  });
  const group=new T.Mesh(new T.PlaneGeometry(970,516).rotateX(-Math.PI/2),material);
  return {group,offset,density};
}
function airspace(root:T.Group,id:StageId,era:number){
  const ascent=id===7,desert=id===4;
  const daylight=new T.Color(desert?0xd4894b:0x1086db);
  const horizon=new T.Color(desert?0xffdda3:0xbce9f2);
  const high=new T.Color(0x000921);
  const mix={value:0};
  const planet=desert?undefined:orbitalEarth(era);
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{altitude:mix,top:{value:daylight},rim:{value:horizon},space:{value:high},
      centre:planet?.centre??{value:new T.Vector3()},radius:planet?.size??{value:0},
      airColor:{value:new T.Color(era===2?0xe89057:0x4a9eff)}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 pt=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=pt.xyww;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 top,rim,space;
      uniform float altitude,radius;
      uniform vec3 centre,airColor;
      float rand(vec2 p){return fract(sin(dot(p,vec2(111.93,334.17)))*346.238);}
      void main(){
        vec3 dir=normalize(ray);
        float sun=max(0.,dot(dir,normalize(vec3(-.45,.35,-1.))));
        float haze=exp(-max(0.,dir.y)*3.1);
        vec3 air=mix(top,rim,haze)+vec3(1.,.69,.35)*(.42*pow(sun,18.)+2.1*pow(sun,860.));
        vec2 grid=dir.xy/(.4+abs(dir.z))*440.;
        float stars=step(.9985,rand(floor(grid)))*(.5+.5*rand(floor(grid)*31.));
        vec3 c=mix(air,space+stars,altitude);
        if(radius>0. && altitude>0.){
          vec3 delta=centre-cameraPosition;
          float along=dot(dir,delta);
          // Tangent to the same sphere used by the surface shader.
          float edge=max(0.,length(delta-dir*along)-radius);
          float halo=exp(-edge/(2. +.005*radius))*smoothstep(0.,90.,along);
          c+=airColor*halo*altitude*(.84+.96*sun);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=place(root,new T.SphereGeometry(410,22,16),material);
  dome.frustumCulled=false;dome.renderOrder=-900;
  if(planet)root.add(planet.globe);
  // Only the take-off passes directly through the local weather. Above
  // the troposphere all clouds are attached to the curved Earth.
  const clouds=ascent && planet?cloudDeck(planet.grain,era):undefined;
  if(clouds)root.add(clouds.group);
  return {update(v:Visit){
    if(!planet)return;
    const age=v.film?(ascent?v.sector===3?55:10:0):v.time;
    const near=orbitApproach(ascent,age,v.high,v.dive);
    mix.value=ascent?smooth(18,42,age):1-.84*near.haze**1.7;
    planet.time.value=v.film?19:v.time+19;
    planet.globe.visible=!ascent||age>=18;
    planet.size.value=near.size;
    planet.centre.value.set(v.x*.8,v.height+near.y,near.z);
    planet.haze.value=near.haze;
    planet.travel.value=v.distance;
    if(clouds){
      clouds.group.position.set(v.x,v.height+67-5.2*age,-254);
      clouds.offset.value=v.distance;
      clouds.density.value=.73*(1-smooth(17,25,age));
      clouds.group.visible=clouds.density.value>.007;
    }
  },dispose(){planet?.dispose();}};
}

function citadel(root:T.Group,inside:boolean){
  const frame=new Batch(),lights=new Batch();
  // A single landmark, never tiled. Grow in local perspective until the
  // approach camera can see detail in the hangars, ducts and inner aperture.
  for(let j=0;j<7;j++){
    const r=18+j*9.5;
    frame.add(new T.TorusGeometry(r,3.3+j*.32,6,64),j%2?0x102536:0x294256,0,0,j*-5);
    lights.add(new T.TorusGeometry(r+2.87,.19,4,96),j%2?0xf39632:0x49b9e2,0,0,-j*5+2);
    for(let k=0;k<40;k++){
      const a=tau*(k+j*.33)/40,x=-r*Math.sin(a),y=r*Math.cos(a);
      frame.add(new T.BoxGeometry(3+j*.74,7.3,6).rotateZ(a),k%3?0x1b2c41:0x517487,x,y,-j*5+2);
      lights.add(new T.BoxGeometry(1+j*.44,.35,.13).rotateZ(a),j%3?0x7ef1ff:0xff8542,x,y,-j*5+5.2);
    }
  }
  for(const sign of [-1,1]){
    for(let k=0;k<21;k++){
      const x=sign*(67+k*6),h=88+25*Math.cos(k*3.9);
      frame.box(0x243247,x,h*.45-35,-34,6.1,h,24);
      frame.box(0x7996a2,x,h-36,-32,1.6,28,1.4);
      for(let j=0;j<20;j++)lights.box(j%4?0x437993:0xffca71,x,4.2*j-28,-21.9,4.1,.15,.14);
    }
  }
  const city=new T.Group();
  // A recessed passage avoids a patch of sky through the wall. Only the
  // exterior has a movable door. The inner facility has its own gate.
  const doors:T.Group[]=[];
  if(!inside){
    const tube=new T.CylinderGeometry(14,14,70,32,1,true).rotateX(Math.PI/2).scale(-1,1,1);
    frame.add(tube,0x101b2a,0,0,-36);
    frame.add(new T.CircleGeometry(15,32),0x050c16,0,0,-70);
    for(let k=0;k<8;k++){
      const z=-5-k*8;
      frame.add(new T.TorusGeometry(13.4,.63,5,32),0x1b354a,0,0,z);
      lights.add(new T.TorusGeometry(12.86,.12,4,40),k%3?0x52c4e6:0xfb8c33,0,0,z+.15);
    }
    const door=new Batch(),edge=new Batch();
    for(let k=-7;k<=7;k++){
      const width=Math.sqrt(17*17-4*k*k);
      door.box(k%2?0x2a4762:0x345779,width*.5,2*k,-.91,width,1.98,1.4);
      edge.box(k%2?0xff8c30:0xeb6324,.46,k*2,0,.37,1.42,.16);
      if(k%3===0)edge.box(0xfebe63,width*.42,k*2,0,width*.54,.14,.16);
    }
    const half=new T.Group();
    half.add(door.mesh(new T.MeshLambertMaterial({vertexColors:true})),
      edge.mesh(new T.MeshBasicMaterial({vertexColors:true})));
    doors.push(half,half.clone());
    doors[1]!.scale.x=-1;
    city.add(...doors);
  }
  city.add(frame.mesh(new T.MeshStandardMaterial({vertexColors:true,roughness:.53,metalness:.38})),
    lights.mesh(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2.3,2.1,2)})));
  root.add(city);
  return (v:Visit)=>{
    // The final airlock is at the far end of the shipyard. It cannot be
    // visible inside the open fleet or relay halls earlier in the sortie.
    city.visible=!inside || v.distance>2870;
    if(!city.visible)return;
    const p=v.approach?.travel??(inside?smooth(51,60,v.time):smooth(0,60,v.time));
    for(const door of doors)door.position.x=door.scale.x*15.2*smooth(0,1,v.approach?.open??0);
    city.position.set(v.x*.66,inside?15:31,-(inside?230:288)+p*(inside?165:201));
    city.scale.setScalar((inside?.55:.88)+p*.47);
  };
}

function observatory(root:T.Group){
  const body=new Batch();
  body.box(0xd9c5a4,0,3,0,8,6,9);
  body.box(0xa46143,0,6,0,8.4,.47,9.4);
  body.box(0x273e4a,0,4,4.5,6.5,1.7,.22);
  body.box(0x526172,0,7,0,1.6,4,1.6);
  const base=new T.Group(),head=new T.Group();
  base.add(body.mesh(new T.MeshLambertMaterial({vertexColors:true})),head);
  head.position.y=9;
  place(head,new T.BoxGeometry(2,1.71,3.2),new T.MeshStandardMaterial({color:0x536581}));
  place(head,new T.CylinderGeometry(.71,.61,1,12).rotateX(Math.PI/2),new T.MeshPhongMaterial({color:0x153646}),0,0,1.8);
  place(head,new T.CircleGeometry(.49,10),new T.MeshBasicMaterial({color:0x4eacc4}),0,0,2.32);
  root.add(base);
  return (v:Visit)=>{
    base.visible=v.film||v.sector===1||v.sector===3;
    base.position.set(v.film?-6:-17,0,v.film?-15:-65);
    head.rotation.y=1-smooth(0,2.7,v.time)*.84;
  };
}

export function buildRegion(id:StageId,era:number,track:Track){
  const root=new T.Group(),ticks:Animation[]=[],release:(()=>void)[]=[];
  const terrain=(builder:(d:District)=>void,visible?:(v:Visit)=>boolean,altitude?:(v:Visit)=>number,
    section?:(index:number)=>boolean)=>{
    const district=new District(id,era);
    builder(district);
    const tile=district.complete(section);
    root.add(tile.group);track.follow(tile.group);
    ticks.push(v=>{
      tile.group.visible=visible?.(v)??true;
      if(tile.group.visible){
        if(id===2 && !v.film)tile.group.scale.y=.47+.53*smooth(0,15,v.time);
        tile.group.position.y=altitude?.(v)??0;
        tile.update(v);
      }
    });
  };
  switch(id){
    case 2:case 12:terrain(urban);break;
    case 6:terrain(campus);break;
    case 3:case 15:
      terrain(river);
      ticks.push(riverWorks(root,track,id===15,era));
      break;
    case 4:terrain(desert);break;
    case 5:terrain(ocean);break;
    case 7:
      terrain(launchPort,v=>v.film?v.sector!==3:v.time<37,v=>v.film?0:-355*smooth(23,37,v.time));
      terrain(relays,v=>v.film?v.sector===3:v.time>=24,v=>v.film?0:315*(1-smooth(24,39,v.time)));break;
    case 9:case 10:
      terrain(crater);
      ticks.push(lunarPass(root,track,id===10,era));
      break;
    case 11:
      // Pass below the monitoring platforms on the last dive. Close to
      // the planet the low and high routes see the same bank of satellites.
      terrain(relays,v=>!v.film && (v.dive??0)<3.8,
        v=>Math.max(0,v.height*.8+16*smooth(12,23,v.time))+345*smooth(0,3.8,v.dive??0));
      break;
    case 13:if(era===0)ticks.push(observatory(root));break;
    case 14:terrain(mountain);break;
    case 16:
      terrain(perimeter);
      if(era===2)ticks.push(citadel(root,false));
      break;
    case 17:
      terrain(perimeter,undefined,undefined,n=>sectionAt(n)==='duct');
      terrain(arsenal,undefined,undefined,n=>sectionAt(n)==='dock');
      terrain(launchDeck,undefined,undefined,deckSection);
      terrain(relayHall,undefined,undefined,n=>sectionAt(n)==='relay');
      ticks.push(citadel(root,true));
      break;
  }
  if([2,3,6,12,14,15].includes(id))ticks.push(inland(root,id,era));
  if(id===7||id===11||id===4){
    const atmosphere=airspace(root,id,era);
    ticks.push(atmosphere.update);release.push(atmosphere.dispose);
    if(id!==4){
      const station=orbitalStation(root,id===7,era);
      if(station)ticks.push(station);
    }
  }
  return {root,update:(v:Visit)=>ticks.forEach(tick=>tick(v)),dispose(){
    disposeTree(root);release.forEach(fn=>fn());
  }};
}
