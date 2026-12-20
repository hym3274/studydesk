import * as T from 'three';
import { navigation } from './navigation';
import { buildRegion } from './biomes';
import { coreView } from './coreView';
import { coreStart,shutdownTime, type Core } from './core';
import { coastView } from './panorama';
import { cinema } from './cinematics';
import { filmSetting, signalAge, shotOf, shotTime, type Sequence } from './story';
import { signature } from './signature';
import { atmosphere, environment } from './atmosphere';
import { descentAge, motion, passedGate, reentryHeat, target, type Flight } from './flight';
import { disposeTree, radialTexture } from './geometry';
import { landscape } from './landscape';
import { fighter, ring } from './models';
import { post } from './post';
import { slipstream } from './slipstream';
import { Track } from './track';
import { actors } from './actors';
import { createMission, missionGate, rollDuration, type Mission } from './mission';
import { distanceAt, type Point } from './course';
import { scenery } from './setpieces';
import { portals } from './portals';
import type { Destination, Transit } from './transit';
import { smooth } from './transit';
import { passage } from './passage';
import { isClassic, levels, type Field, type StageId } from './levels';

function stage(era:number, glow:T.Texture, reflection:T.Texture, track:Track, field:Field) {
  const scene=new T.Scene();
  const shore=landscape(era,field), sky=atmosphere(era,reflection,field);
  const gate=ring(era,glow), ship=fighter(era,glow);
  const passing=gate.clone(), secondary=gate.clone(), stream=slipstream(era);
  scene.add(passing,secondary,stream.group);
  track.follow(shore.root);
  track.follow(stream.beacons);
  if(field==='moon'||(field==='polar' && era!==1)) stream.beacons.visible=false;
  const sun=new T.DirectionalLight(era===2 ? 0xffc893 : 0xfff4e0,era===2 ? 3.8 : 2.05);
  sun.position.set(-7,12,5);
  if(era===2){
    scene.environment=environment();
    scene.environmentIntensity=.47;
    sun.position.set(9,14,-28);
    sun.target.position.set(0,4,-3);
    scene.add(sun.target);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-26,right:26,top:20,bottom:-20,near:.5,far:75});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.025;
    sun.shadow.bias=-.0003;
    const fill=new T.DirectionalLight(0x9bd6ff,1.04);
    fill.position.set(-5,8,3);
    scene.add(fill);
  }
  const ambient=era===2 ? new T.HemisphereLight(0xb2ddff,0x253a58,.54)
    : new T.HemisphereLight(0xfffcf8,0x91bbfc,1.92);
  scene.fog=era===0 ? new T.Fog(0xff627b,42,192)
    : new T.FogExp2(era===1 ? 0xb4edff : 0x596d87,era===1 ? .0087 : .0083);
  if(field==='polar'){
    scene.fog=new T.FogExp2(era===1?0xb0e5ff:era===2?0x405576:0x637f9d,era===2?.0072:.0086);
    sun.color.setHex(era===1?0xffe0bd:0xadcfff);
    sun.intensity=era===1?1.81:2.14;
    if(era===2) sun.color.setHex(0xc4d4ff);
  } else if(field==='moon'){
    scene.fog=new T.Fog(0x100f30,72,222);
    sun.color.setHex(0xffc88a);
    sun.intensity=3.1;
    ambient.intensity=.53;
    if(era===2){
      scene.environmentIntensity=.34;
      scene.fog=new T.Fog(0x19192d,90,244);
      sun.color.setHex(0xffe5ca);
    }
  }
  scene.add(ambient,sun,gate,ship,shore.root,sky.sky,sky.sea);
  if(sky.peaks) scene.add(sky.peaks);
  if(sky.globe) scene.add(sky.globe);
  const initialFog=scene.fog,initialSun=sun.color.clone();
  const earth=sky.globe?.position.clone();
  const lighting=[ambient.intensity,sun.intensity] as const;
  const beacons=stream.beacons.visible;
  let overlay:ReturnType<typeof buildRegion>|undefined;
  let region:StageId|undefined;
  const localFog=new T.FogExp2(0x213956,.0057);
  function location(id:StageId|undefined,time:number,sector:number,high:boolean,shot?:ReturnType<typeof filmSetting>|true,dive=0){
    const film=!!shot,settings=shot===true?undefined:shot;
    const approach=settings?.approach;
    const custom=id!==undefined && !isClassic(id);
    const space=id===7||id===11;
    const openForest=id===3||id===15;
    const distant=id===9||id===10;
    shore.root.visible=!custom||id===13||id===14||id===16&&era===0;
    sky.sky.visible=!space&&id!==4&&id!==17;
    sky.sea.visible=!custom||distant||openForest||id===5||id===13||id===14||id===16;
    if(sky.peaks)sky.peaks.visible=!custom||id===14||distant;
    if(sky.globe&&earth){
      sky.globe.visible=!space && id!==10 && (id!==9||time<8&&!film);
      sky.globe.position.copy(earth);
      if(id===9)sky.globe.position.y-=earth.length()*.47*smooth(.15,8,time);
    }
    stream.beacons.visible=beacons&&(!custom||id===13);
    const closedCity=id===12 && era===2;
    if(closedCity)sky.sky.visible=false;
    scene.background=id===17||closedCity?localFog.color:null;
    scene.fog=initialFog;
    ambient.intensity=lighting[0];sun.intensity=lighting[1];
    sun.color.copy(initialSun);
    if(overlay)overlay.root.visible=false;
    if(!custom)return;
    if(region!==id){
      overlay?.dispose();
      region=id;
      overlay=buildRegion(id,era,track);
      scene.add(overlay.root);
    }
    if(overlay){
      overlay.root.visible=true;
      overlay.update({time,sector,high,film,approach,dive,street:settings?.street,x:track.x,height:track.height,distance:track.distance});
    }
    if(space||id===4||id===16||id===17||openForest||id===6||closedCity){
      scene.fog=localFog;
      localFog.density=approach?.0036:space?.0024:id===4?.008:id===17?.006:.0056;
      localFog.color.setHex(id===17?0x112037:space?0x263c5f:id===4?0xffbb7c:openForest?(id===3&&era===2?0xbb8d65:0x709977):era===2?0x354860:0x82abce);
      if(closedCity){
        localFog.color.setHex(0x13243e);localFog.density=.0093;
        sun.color.setHex(0x94aaff);sun.intensity=.84;ambient.intensity=.14;
      }
      if(space||openForest||id===4){
        sun.color.setHex(id===4?0xffcc80:0xffefd1);
        sun.intensity=2.36;ambient.intensity=1.31;
      }
    }
  }
  function releaseRegion(){
    overlay?.dispose();
    region=undefined;
    overlay=undefined;
  }
  return {
    location,field,
    prepare(id:StageId){
      if(region!==id)releaseRegion();
    },
    coverCoast(){
      shore.root.visible=false;
      if(sky.peaks)sky.peaks.visible=false;
    },
    scene,ship,gate,passing,secondary,stream,sea:sky.sea,solar:sky.solar,
    background(time:number,climbing:boolean,panorama=false){
      shore.update(time,track.distance,climbing,panorama);
      sky.update(time,track.distance,track.x);
      ship.visible=stream.group.visible=gate.visible=passing.visible=secondary.visible=false;
      sun.position.x=(era===2?9:-7)+track.x;
      sun.target.position.x=track.x;
      sun.target.updateMatrixWorld();
    },
    update(f:Flight,time:number,title:boolean,boost:number,m:Mission|undefined,reduce:boolean,heat:number){
      const distance=track.distance;
      shore.update(time,distance,m?.sector===3);
      sky.update(time,distance,f.x+track.x);
      sun.position.x=(era===2?9:-7)+track.x;
      sun.target.position.x=track.x;
      sun.target.updateMatrixWorld();
      ship.position.set(track.x+f.x,track.height+f.y+Math.sin(time*3)*.04,0);
      const roll=m ? Math.min(1,(time-m.rollAt)/rollDuration) : 1;
      const spin=m && !reduce ? -m.rollSign*2*Math.PI*roll*roll*(3-2*roll) : 0;
      ship.rotation.set(track.pitch+f.pitch,track.yaw+(title?.14*Math.sin(time*.6):f.roll*.16),
        title?-.13:f.roll+track.bank+spin,'YXZ');
      ship.visible=!m || m.state==='defeat' || time-m.hurtAt>.82 || Math.floor(time*12)%4!==0;
      stream.group.visible=!title;
      if(!title) stream.update(ship,f,distance,boost,heat);
      secondary.visible=false;
      if(m){
        const p=missionGate(m);
        gate.visible=!!p && p.depth<160;
        if(p){
          track.position(gate.position,p);
          track.orient(gate,p.depth,time*.44);
        }
        // Keep the missed rim in world space until the trailing camera clears it.
        const depth=m.lastGateAt<0 ? -Infinity : distanceAt(m.lastGateAt)-distance;
        passing.visible=m.lastGateAt>m.lastWarp && depth>-18;
        if(passing.visible){
          const {lastGateX:x,lastGateY:y}=m;
          track.position(passing.position,{x,y,depth});
          track.orient(passing,depth,time*.44);
          if(m.sector===1){
            secondary.visible=true;
            track.position(secondary.position,{x:-x,y,depth});
            track.orient(secondary,depth,-time*.53);
          }
        }
        return;
      }
      gate.rotation.set(0,0,0);
      passing.rotation.set(0,0,0);
      const next=target(f);
      gate.visible=!!next;
      if(next) gate.position.set(next.x,title?next.y+.45:next.y,title?-25:-next.distance);
      gate.rotation.z=time*.44;
      // Only a missed practice gate remains behind the aircraft after crossing.
      const past=!title && next && !f.lastHit ? passedGate(f) : undefined;
      passing.visible=!!past;
      if(past){
        passing.position.set(past.x,past.y,past.z);
        passing.rotation.z=gate.rotation.z;
      }
    },
    dispose(){
      releaseRegion();
      sky.dispose();
      sun.shadow.dispose();
      scene.environment?.dispose();
      disposeTree(scene);
    }
  };
}

export function world(canvas:HTMLCanvasElement,context:WebGL2RenderingContext) {
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
  renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(58,1,.1,640), reflected=camera.clone();
  const glass=portals();
  const effects=post(renderer,2,glass.images), windowFx=post(renderer,0);
  const glow=radialTexture();
  const track=new Track();
  const stages=new Map<string,ReturnType<typeof stage>>();
  function getStage(field:Field,era:number){
    const key=field+era;
    let item=stages.get(key);
    if(!item){
      item=stage(era,glow,effects.mirror.texture,track,field);
      stages.set(key,item);
    }
    return item;
  }
  const action=actors(glow), places=scenery();
  let map:ReturnType<typeof navigation>|undefined;
  let film:ReturnType<typeof cinema>|undefined;
  let view:ReturnType<typeof coastView>|undefined;
  let orbit:ReturnType<typeof coreView>|undefined;
  let archiveView:Core|undefined;
  let signal:ReturnType<typeof signature>|undefined;
  const tunnel=passage(renderer,glow);
  const opening=new T.Object3D();
  getStage('crossing',0).scene.add(action.root,places.root);
  const lens=camera.clone(), gateCenter=new T.Vector3();
  let captured:Transit|undefined;
  const scouts=new Map<string,Mission>();

  // Keep the three eras of the current landscape ready for instant
  // transitions. A recording can visit another landscape temporarily.
  // Only change the cache at chapter boundaries, never inside a portal.
  let chapter:StageId|undefined;
  function prepareChapter(id:StageId){
    if(chapter===id)return;
    chapter=id;
    captured=undefined;
    scouts.clear();
    signal?.dispose();signal=undefined;
    if(id!==17 && orbit){
      orbit.dispose();orbit=undefined;archiveView=undefined;
    }
    action.prepare(id);
    for(const [key,item] of stages){
      if(item.field===levels[id].field){
        item.prepare(id);
        continue;
      }
      for(const group of [action.root,places.root,glass.group,film?.root,view?.root]){
        if(group?.parent===item.scene)group.removeFromParent();
      }
      item.dispose();
      stages.delete(key);
    }
  }

  function drawStage(active:ReturnType<typeof stage>,era:number,field:Field,
    view:T.PerspectiveCamera,output:T.WebGLRenderTarget|null=null){
    const fx=output?windowFx:effects;
    fx.setPaneCount(output||!glass.group.visible?0:glass.count);
    renderer.shadowMap.enabled=era===2;
    if(era===2 && field!=='moon' && active.sea.visible){
      reflected.copy(view);
      reflected.position.y=-view.position.y;
      reflected.rotation.x=-view.rotation.x;
      reflected.rotation.z=-view.rotation.z;
      active.sea.visible=false;
      // The water materials share the same reflection sampler in both passes.
      renderer.setRenderTarget(effects.mirror);
      renderer.render(active.scene,reflected);
      active.sea.visible=true;
      renderer.shadowMap.autoUpdate=false;
    }
    renderer.setRenderTarget(era===0?fx.small:era===2?fx.full:output);
    renderer.render(active.scene,view);
    renderer.shadowMap.autoUpdate=true;
    if(era===0) fx.pixelate(output);
    if(era===2) fx.composite(output);
  }

  function backdrop(field:Field,era:number,time:number,distance:number,m:Mission|undefined,sector:number){
    const other=getStage(field,era);
    track.update(m,distance);
    other.location(m?.level.id,time,sector,m?.route==='ridge');
    other.background(time,sector===3);
    glass.group.visible=action.root.visible=false;
    places.root.visible=!!m;
    if(m){
      if(places.root.parent!==other.scene) other.scene.add(places.root);
      places.update(track,m,era);
    }
    return other;
  }

  function preview(spec:Destination,rt:T.WebGLRenderTarget,distance:number,mission?:Mission){
    let scout:Mission|undefined;
    if(mission) {
      scout=scouts.get(spec.key);
      if(!scout){
        scout=createMission({stage:mission.level.id,route:spec.route,sector:spec.sector});
        scouts.set(spec.key,scout);
      }
      scout.pilot.era=spec.era;
      scout.distance=distance;
      scout.pilot.elapsed=spec.time;
      scout.nextWall=scout.level.walls[spec.route].filter(w=>w.time<=spec.time).length;
    }
    const other=backdrop(spec.field,spec.era,spec.time,distance,scout,spec.sector);
    lens.copy(camera);
    // Clip geometry between the eye and the gateway, retaining the exact
    // camera projection, roll, aspect and branch-specific course deformation.
    track.position(gateCenter,{x:spec.x,y:spec.y,depth:spec.distance-distance});
    gateCenter.applyMatrix4(camera.matrixWorldInverse);
    lens.near=Math.max(.1,-gateCenter.z-(mission?.sector===4?5:1.5));
    lens.updateProjectionMatrix();
    drawStage(other,spec.era,spec.field,lens,rt);
  }
  const marker=new T.Vector3(), aim=new T.Vector3();
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let baseFov=58;
  const projected=new T.Vector3();
  function project(p:Point){
    track.position(projected,p).project(camera);
    return {x:projected.x,y:projected.y,visible:Math.abs(projected.z)<1};
  }
  function panorama(seconds:number,home=false){
    const active=getStage('crossing',2);
    const distance=90+(reduced.matches?0:seconds*7.8);
    track.update(undefined,distance);
    active.location(0,seconds,0,false,true);
    active.background(seconds,true,true);
    glass.group.visible=places.root.visible=action.root.visible=false;
    view??=coastView(glow);
    if(view.root.parent!==active.scene)active.scene.add(view.root);
    view.pose(camera,active.ship,seconds,home,reduced.matches,baseFov);
    const fog=active.scene.fog!;
    const saved=fog.color.clone();
    if(home)fog.color.setHex(0xe59b75);
    // The sky and its reflection have one shared light source.
    active.solar.set(home?.84:.32,home?.102:.222,-1);
    drawStage(active,2,'crossing',camera);
    active.solar.set(.119,.105,-1);
    fog.color.copy(saved);
    view.root.visible=false;
  }
  return {
    panorama,
    coreProject:(point:{x:number;y:number;z:number})=>orbit!.project(point),
    reduced,
    navigation:()=>map??=navigation(renderer,glow),
    resize(w:number,h:number){
      camera.aspect=w/h;
      baseFov=T.MathUtils.radToDeg(2*Math.atan(Math.max(.55,.64/camera.aspect)));
      camera.fov=baseFov;
      camera.updateProjectionMatrix();
      renderer.setSize(w,h,false);
      effects.resize(w,h);
      const ratio=Math.min(1,1152/w,648/h);
      const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
      glass.resize(pw,ph);
      windowFx.resize(pw,ph);
      captured=undefined;
    },
    sequence(shot:Sequence,era:number,core?:Core){
      prepareChapter(shot.stage);
      const cut=shotOf(shot);
      // The order to detach the network is given in the disabled vault.
      // Keep the actual final camera angle, including when replaying the log.
      if(cut==='release'||cut==='networkSafe'){
        orbit??=coreView(renderer,effects,glow);
        // An archive viewed from the map has no live simulation.
        if(!core)archiveView??={...coreStart(),phase:'clear',age:shutdownTime,time:shutdownTime,hp:0,devices:[]};
        const frozen=core??archiveView!;
        orbit.draw({...frozen,age:frozen.age+shot.elapsed,time:frozen.time+shot.elapsed},camera.aspect,reduced.matches);
        return;
      }
      if(cut==='sunset')return panorama(shotTime(shot),true);
      const setting=filmSetting(shot,reduced.matches);
      const field=levels[setting.location].field;
      const age=signalAge(shot);
      if(age!==undefined){
        signal??=signature(getStage(field,2).ship);
        signal.render(renderer,camera.aspect,age,reduced.matches);
        return;
      }
      film??=cinema(glow);
      const active=getStage(field,era);
      const distance=film.distance(shot,reduced.matches);
      track.update(undefined,distance);
      active.location(setting.location,setting.time,setting.sector,false,setting);
      active.background(shot.elapsed,false);
      if(cut==='anomaly'||cut==='intruder'||cut==='jump'||cut==='storm' && shotTime(shot)>5.6)active.coverCoast();
      glass.group.visible=places.root.visible=action.root.visible=false;
      if(film.root.parent!==active.scene) active.scene.add(film.root);
      film.root.visible=true;
      film.pose(shot,camera,active.ship,era,reduced.matches,baseFov);
      drawStage(active,era,field,camera);
      film.root.visible=false;
    },
    render(f:Flight,time:number,title:boolean,era=f.era,m?:Mission,field:Field='crossing',tr?:Transit,selected?:StageId){
      if(m)prepareChapter(m.level.id);
      if(m?.core){
        orbit??=coreView(renderer,effects,glow);
        orbit.draw(m.core,camera.aspect,reduced.matches);
        return {project,point:marker,projectedScale:1,aim};
      }
      const inTube=!!tr && !tr.reduced;
      const active=getStage(field,era);
      const travel=motion(f);
      const movement=title || reduced.matches?0:1;
      const launch=tr?smooth(.68,1,tr.elapsed/tr.duration):1;
      const thrust=movement*launch*(m?Math.max(0,1-(time-Math.max(m.lastWarp,0))/1.35)**2:travel.boost);
      const distance=m?.distance??(title?time*30:travel.distance);
      track.update(m,distance);
      const turn=movement*f.roll, climb=movement*f.pitch;
      const impact=m?Math.max(0,1-(time-m.hurtAt)*3):0;
      const heat=reentryHeat(m);
      const vibration=movement*(.008+.036*thrust+.17*impact+.064*heat);
      camera.fov=baseFov+(title?0:3)+thrust*12+Math.abs(turn)*2;
      camera.updateProjectionMatrix();
      const back=title?9.85:11.45+thrust*1.35;
      const yaw=track.yaw, pitch=track.pitch;
      const lag=back*Math.cos(pitch);
      camera.position.set(
        track.x+Math.sin(yaw)*lag+f.x*.69+turn*1.18+vibration*Math.sin(time*47),
        track.height+f.y*.94+(title?2.62:4.09)-Math.sin(pitch)*back-climb*.76+vibration*Math.cos(time*63),
        Math.cos(yaw)*lag
      );
      const lookAhead=track.path?.yaw(track.distance+13)??0;
      camera.rotation.set(title?-.121:pitch-.093+climb*.055,
        yaw+.42*(lookAhead-yaw)+turn*.054,turn*.155+track.bank*.36*movement,'YXZ');
      camera.updateMatrixWorld();
      if(!title && !tr && m?.level.id!==17) glass.prepare(f,m,field,(spec,rt)=>preview(spec,rt,distance,m));
      if(tr && captured!==tr){
        // Outside the aperture retain the old shoreline. The hole and the
        // whole tunnel always look into the destination, from the first frame.
        const old=backdrop(field,tr.from,time,distance,m,tr.previousSector);
        drawStage(old,tr.from,field,camera,glass.exterior);
        captured=tr;
      }
      if(!tr) captured=undefined;
      track.update(m,distance);
      // The vault is exclusive to 2187. Show its offshore site in earlier years.
      const region=selected===17 && era!==2?16:selected;
      active.location(m?.level.id??region,time,m?.sector??0,m?.route==='ridge',undefined,descentAge(m));
      active.update(f,time,title,thrust,m,reduced.matches,heat);
      if(!title && !tr && m?.level.id!==17) {
        if(glass.group.parent!==active.scene) active.scene.add(glass.group);
        glass.update(track,f,m);
      }
      glass.group.visible=!title && !tr && m?.level.id!==17;
      places.root.visible=!!m;
      action.root.visible=!!m && !tr;
      if(m){
        if(places.root.parent!==active.scene) active.scene.add(places.root);
        places.update(track,m,era);
        if(action.root.parent!==active.scene) active.scene.add(action.root);
        if(!tr) {
          action.update(track,m);
          const gate=missionGate(m);
          if(gate && m.sector===0) action.fork(active.secondary,track,m,gate);
        }
      }
      if(tr){
        active.gate.visible=active.secondary.visible=active.passing.visible=false;
        active.stream.group.visible=false;
        active.ship.visible=!inTube;
      }
      drawStage(active,era,field,camera);
      if(tr){
        const sectorJump=m && tr.previousSector<4;
        const chase=m && !sectorJump;
        const past=m?undefined:passedGate(f);
        const x=sectorJump?m.lastGateX:chase?0:past?.x??f.x;
        const y=sectorJump?m.lastGateY:chase?7:past?.y??f.y;
        opening.position.set(track.x+x,track.height+y,0);
        track.orient(opening,0,chase?time*1.6:time*.44);
        opening.scale.setScalar(chase?4.25:1);
        opening.updateMatrixWorld();
        tunnel.render(tr,camera,active.ship,opening,chase?2:tr.from,active.scene.environment,glass.exterior.texture);
      }
      const gatePosition=active.gate.position;
      return {project,point:marker.copy(gatePosition).project(camera),
        projectedScale:camera.projectionMatrix.elements[5]!/(2 * (camera.position.z-gatePosition.z)),
        aim:aim.set(f.x,f.y,active.gate.position.z).project(camera)};
    },
    dispose(){
      orbit?.dispose();
      signal?.dispose();
      map?.dispose();
      glass.dispose();
      tunnel.dispose();
      for(const group of [action.root,places.root,film?.root,view?.root])if(group)disposeTree(group);
      for(const item of stages.values()) item.dispose();
      track.dispose();
      effects.dispose();
      windowFx.dispose();
      glow.dispose();
      renderer.dispose();
    }
  };
}
