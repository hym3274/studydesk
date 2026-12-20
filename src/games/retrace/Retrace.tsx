import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { initial, interval, radius, step, target, years } from './flight';
import { score, type Masters } from './audio';
import { world } from './world';
import { adaptiveResolution } from './resolution';
import { advance, createMission, tickRate, type Mission } from './mission';
import type { Route } from './course';
import { area, levels, stageNumber, nextStage, type Difficulty, type StageId } from './levels';
import { createProgress } from './progress';
import { demonstration } from './demo';
import { drawHud } from './hud';
import { beginTransit, drawTransit, type Transit } from './transit';
import { skipCoreIntro } from './core';
import { drawCoreHud } from './coreHud';
import { sequence, eventEra, revealTime, seekLine, stepSequence, type Sequence } from './story';
import { drawRadio, drawDebrief, reportButtons, skipBox, cinemaButtons } from './radio';

export function run(screen: HTMLCanvasElement, exit:()=>void, sound:boolean, buffer=document.createElement('canvas')) {
  const gl=buffer.getContext('webgl2',{antialias:true,alpha:false});
  const ctx=screen.getContext('2d',{alpha:false});
  if(!gl || !ctx) return;
  const scene=world(buffer,gl);
  const keys=new Set<string>();
  const masters:Masters=new Map();
  let muted=!sound;
  let flight=initial(), music:ReturnType<typeof score>|undefined;
  let mode:'map'|'title'|'playing'|'paused'|'done'|'cinema'='title';
  let shot:Sequence|undefined;
  let resultsTime=0,record=false,opened=false;
  let still:HTMLCanvasElement|undefined;
  let mission:Mission|undefined;
  let crossing:Transit|undefined;
  let panorama:number|undefined;
  const progress=createProgress();
  let stage:StageId=progress.latest(), difficulty:Difficulty='standard';
  let demo:ReturnType<typeof demonstration>|undefined;
  let nextDemo:Route='coast';
  let pending=0, roll=false, fire=false;
  let preview:number|undefined;
  let dirty=true,contextLost=false;
  let frame=0, previous=performance.now(), clock=0;
  const quality=adaptiveResolution();
  // The displayed canvas remains usable if Chrome temporarily frees the
  // WebGL buffer. Freeze both clocks until the renderer has its context back.
  function lostNotice(){
    const {width:w,height:h}=screen;
    ctx!.save();
    ctx!.fillStyle='#07162e';
    ctx!.fillRect(0,0,w,h);
    ctx!.fillStyle='white';
    ctx!.textAlign='center';
    ctx!.font='700 '+Math.max(15,Math.min(h/25,w/23))+'px "Noto Sans JP",sans-serif';
    ctx!.fillText('3D表示の復旧を待っています',w/2,h*.48,w*.94);
    ctx!.fillStyle='#9ee5fe';
    ctx!.font='500 '+Math.max(13,Math.min(h/32,w/28))+'px "Noto Sans JP",sans-serif';
    ctx!.fillText('Esc かクリックで一覧へ',w/2,h*.59,w*.94);
    ctx!.restore();
  }
  function loseContext(e:Event){
    e.preventDefault();
    contextLost=true;
    keys.clear();
    pause();
    cancelAnimationFrame(frame);
    screen.style.cursor='pointer';
    lostNotice();
  }
  function restoreContext(){
    if(!contextLost)return;
    // Three.js restores GPU resources first. Rebuild our portal snapshots
    // too, even when the canvas size did not change during the interruption.
    contextLost=false;
    screen.style.cursor='';
    still=undefined;
    fitWorld(true);
    dirty=true;
    previous=performance.now();
    frame=requestAnimationFrame(draw);
  }
  function fitWorld(force=false){
    const {width,height}=quality.size(screen.width,screen.height);
    if(force || buffer.width!==width || buffer.height!==height)scene.resize(width,height);
  }
  function resize(){
    dirty=true;
    still=undefined;
    const scale=Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight);
    screen.width=Math.round(innerWidth*scale);
    screen.height=Math.round(innerHeight*scale);
    if(contextLost)lostNotice();
    else fitWorld();
  }
  function holdFilm(paused:boolean){
    if(!shot) return;
    shot.paused=paused;
    music?.hold(paused||shot.log);
    previous=performance.now();
    dirty=true;
  }
  function pause(){
    dirty=true;
    if(mode==='cinema'){
      holdFilm(true);
      return;
    }
    keys.clear();
    roll=fire=false;
    if(mode==='playing') mode='paused';
    music?.dispose();
    music=undefined;
  }
  function play(briefing=false){
    preview=undefined;
    shot=briefing?sequence(stage,'launch'):undefined;
    mode=briefing?'cinema':'playing';
    music?.dispose();
    music=undefined;
    try { music=score(flight.elapsed,muted,!!mission,masters,briefing,mission?.core); } catch { /* Sound is optional. */ }
    if(crossing) music?.transfer(crossing);
    if(panorama!==undefined)music?.panorama();
    previous=performance.now();
    dirty=true;
  }
  function start(kind:'mission'|'restart'|'retry'|'practice'|'demo'){
    if(!progress.unlocked(stage)) return;
    still=undefined;
    screen.style.cursor='';
    keys.clear();
    pending=0;
    crossing=undefined;panorama=undefined;
    roll=fire=false;
    demo=undefined;
    if(kind==='demo'){
      demo=demonstration(nextDemo);
      nextDemo=nextDemo==='coast'?'ridge':'coast';
    }
    mission=kind==='practice'?undefined:createMission(kind==='retry'?mission?.checkpoint:{stage,difficulty});
    flight=mission?.pilot??{...initial(),era:levels[stage].eras[0]};
    play(kind==='mission');
  }
  function returnToBase(){
    still=undefined;
    mode='cinema';
    keys.clear();
    screen.style.cursor='';
    shot=sequence(stage,'return',flight.era);
    if(!music)try { music=score(0,muted,true,masters,true); } catch { /* Replay works without sound. */ }
    music?.replay();
    previous=performance.now();
    dirty=true;
  }
  function playArchive(kind:'launch'|'return'){
    if(!progress.unlocked(stage)||!progress.cleared(stage))return;
    // No mission object: replay cannot fire, award points or unlock stages.
    mission=undefined;
    keys.clear();preview=undefined;crossing=undefined;panorama=undefined;
    demo=undefined;still=undefined;
    mode='cinema';
    shot=sequence(stage,kind);
    try { music=score(0,muted,true,masters,true); } catch { /* Sound is optional. */ }
    previous=performance.now();
    dirty=true;
  }
  function showReport(){
    if(shot){
      music?.dispose();
      music=undefined;
    }
    mode='done';
    resultsTime=0;
    dirty=true;
    screen.style.cursor='';
  }
  function returnToTitle(){
    mode='title'; pause(); shot=undefined; still=undefined;
    flight=initial(); mission=undefined; demo=undefined; crossing=undefined;panorama=undefined;
    screen.style.cursor='';
  }
  function reportAction(code:string){
    if(code==='Escape') returnToTitle();
    else if(code==='KeyV' && shot?.kind==='return') returnToBase();
    else if(code==='KeyR') start('restart');
    else if(code==='Enter'){
      if(mission?.state==='defeat') start('retry');
      else openMap(true);
    }
  }
  function endFilm(){
    if(!shot) return;
    keys.clear();
    screen.style.cursor='';
    if(shot.paused) holdFilm(false);
    if(shot.log)toggleLog();
    stepSequence(shot,shot.duration);
    if(!mission){openMap();return;}
    if(shot.kind==='launch'){
      mode='playing';
      shot=undefined;
      music?.launch();
    }else{
      showReport();
    }
    previous=performance.now();
    dirty=true;
  }
  function toggleLog(){
    if(!shot)return;
    shot.log=!shot.log;
    music?.hold(shot.log || shot.paused);
    dirty=true;
    previous=performance.now();
  }
  function advanceFilm(direction:-1|1){
    if(!shot)return;
    seekLine(shot,direction);
    if(shot.elapsed>=shot.duration)endFilm();
    else {previous=performance.now();dirty=true;}
  }
  function resumeFlight(){
    panorama=undefined;
    pending=0;keys.clear();roll=fire=false;
    music?.arrive(flight);
    previous=performance.now();
  }
  function openMap(advance=false){
    music?.dispose();
    music=undefined;
    mode='map';
    still=undefined;
    shot=undefined;
    screen.style.cursor='';
    keys.clear();
    const map=scene.navigation();
    map.select(stage,true);
    if(advance && stage<levels.length-1 && progress.unlocked(nextStage(stage))){
      stage=nextStage(stage);
      map.select(stage);
    }
    dirty=true;
  }
  function choose(command:import('./navigation').Command){
    if(command==='difficulty') difficulty=difficulty==='standard'?'ace':'standard';
    else if(command==='back') {
      mode='title'; mission=undefined; flight=initial(); demo=undefined;
    } else if(command==='launch') start('mission');
    else if(command==='archive'||command==='briefing')playArchive(command==='archive'?'return':'launch');
    else if(command!==stage && progress.unlocked(command)) {
      stage=command;
      scene.navigation().select(stage);
    }
    screen.style.cursor='';dirty=true;
  }
  function pointer(e:MouseEvent){
    if(contextLost){if(e.type==='click')exit();return;}
    const rect=screen.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
    const click=e.type==='click';
    const contains=(box:ReturnType<typeof skipBox>)=>x*screen.width>=box.x && x*screen.width<=box.x+box.w &&
      y*screen.height>=box.y && y*screen.height<=box.y+box.h;
    if(mode==='cinema' && shot){
      screen.style.cursor='pointer';
      if(!click)return;
      const top=contains(skipBox(screen.width,screen.height));
      const command=cinemaButtons(screen.width,screen.height,shot.log).find(contains)?.code;
      if(shot.log){
        if(top||command==='log')toggleLog();
        else if(command==='prev'||command==='next')advanceFilm(command==='prev'?-1:1);
      }else if(shot.paused)holdFilm(false);
      else if(top)endFilm();
      else if(!shot.lines[shot.index]![0])advanceFilm(1);
      else if(command==='log')toggleLog();
      else if(command==='pause')holdFilm(true);
      else advanceFilm(command==='prev'?-1:1);
      return;
    }
    if(mode==='done' && mission && !demo){
      const inside=reportButtons(screen.width,screen.height,mission.state==='defeat').find(contains);
      screen.style.cursor=inside?'pointer':'';
      if(click && inside)reportAction(inside.code);
      return;
    }
    if(mode==='map'){
      const map=scene.navigation();
      const command=map.hit(x*screen.width,y*screen.height);
      map.hover(command);
      screen.style.cursor=command===undefined?'':'pointer';
      if(click && command!==undefined) choose(command);
    } else {
      const available=mode==='title' && preview===undefined && y>.69 && y<.87 && Math.abs(x-.5)<.31;
      screen.style.cursor=available?'pointer':'';
      if(available && click) openMap();
    }
  }
  function down(e:KeyboardEvent){
    if(e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if(contextLost){if(e.code==='Escape'&&!e.repeat)exit();return;}
    if(e.code==='KeyM' && !e.repeat){
      muted=!muted;
      music?.mute(muted);
      dirty=true;
      return;
    }
    if(mode==='title' && /^Digit[123]$/.test(e.code)){
      preview=Number(e.code.slice(-1))-1;
      dirty=true;
      return;
    }
    if(mode==='map' && e.code==='KeyB'){
      e.preventDefault();
      if(!e.repeat)choose('briefing');
      return;
    }
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Enter','Escape','KeyP',
      'KeyL','Space','ShiftLeft','ShiftRight','KeyG','KeyR','KeyV'].includes(e.code)) return;
    e.preventDefault();
    if(e.repeat) return;
    if(mode==='map'){
      if(e.code==='Escape') choose('back');
      if(e.code==='Enter') choose('launch');
      if(e.code==='KeyV') choose('archive');
      if(['ArrowLeft','KeyA'].includes(e.code)) choose(progress.move(stage,-1));
      if(['ArrowRight','KeyD'].includes(e.code)) choose(progress.move(stage,1));
      if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(e.code)) choose('difficulty');
      return;
    }
    keys.add(e.code);
    if(mode==='cinema' && shot?.log && ['Escape','Enter','KeyL'].includes(e.code)){toggleLog();return;}
    if(e.code==='Escape'){
      if(preview!==undefined) preview=undefined;
      else if(mode==='title') exit();
      else if(mode==='cinema'&&!mission)openMap();
      else returnToTitle();
      dirty=true;
      return;
    }
    if(mode==='cinema' && shot){
      if(e.code==='KeyP' || (shot.paused && e.code==='Enter')) holdFilm(!shot.paused);
      else if(e.code==='KeyL')toggleLog();
      else if(e.code==='Enter')endFilm();
      else if(e.code==='ArrowLeft')advanceFilm(-1);
      else if(e.code==='ArrowRight'||e.code==='Space')advanceFilm(1);
    } else if(mode==='playing'){
      if(e.code==='KeyP') pause();
      else if(demo && e.code==='Enter') start('mission');
      else if(panorama!==undefined){
        if(e.code==='Enter')resumeFlight();
      }else if(mission?.core && e.code==='Enter')skipCoreIntro(mission.core);
      else if(!crossing && (e.code==='ShiftLeft'||e.code==='ShiftRight')) roll=true;
      else if(!crossing && e.code==='Space') fire=true;
    } else if(mode==='paused'){
      if(e.code==='KeyP'||e.code==='Enter') play();
    } else if(mode==='title'){
      if(preview===undefined){
        if(e.code==='ArrowLeft'||e.code==='KeyA') stage=progress.move(stage,-1);
        if(e.code==='ArrowRight'||e.code==='KeyD') stage=progress.move(stage,1);
        if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(e.code)) difficulty=difficulty==='standard'?'ace':'standard';
      }
      if(e.code==='KeyG') start('practice');
      if(e.code==='KeyV') start('demo');
      if(e.code==='Enter') {
        if(preview===undefined) openMap();
        else start('mission');
      }
    } else if(mode==='done'){
      if(mission && !demo) reportAction(e.code);
      else if(e.code==='KeyV' && demo) start('demo');
      else if(e.code==='Enter') start(!mission?'practice':'mission');
    }
  }
  const up=(e:KeyboardEvent)=>keys.delete(e.code);
  const pressed=(a:string,b:string)=>Number(keys.has(a)||keys.has(b));
  function draw(now:number){
    if(contextLost)return;
    const dt=Math.max(0,Math.min(.2,(now-previous)/1000));
    previous=now;
    clock+=dt;
    const measuring=(mode==='playing' && !crossing && !mission?.core?.transit) ||
      (mode==='cinema' && !shot?.paused && !shot?.log) ||
      (mode==='title' && preview===undefined);
    if(quality.sample(dt,measuring))fitWorld();
    const pen=ctx!;
    const w=screen.width,h=screen.height,m=w/2,u=Math.min(w/960,h/580);
    const size=Math.max(14*u,Math.min(w/28,h/31));
    if(mode==='map'){
      scene.navigation().draw(ctx!,dt,clock,scene.reduced.matches,difficulty,progress);
      frame=requestAnimationFrame(draw);
      return;
    }
    if(mode==='cinema' && shot){
      if((!shot.paused && !shot.log) || dirty){
        const finished=stepSequence(shot,dt);
        if(!shot.paused && !shot.log) music?.scene(shot);
        scene.sequence(shot,eventEra(shot),mission?.core);
        ctx!.drawImage(buffer,0,0,w,h);
        drawRadio(ctx!,shot,eventEra(shot),scene.reduced.matches,muted);
        dirty=false;
        if(finished) endFilm();
      }
      frame=requestAnimationFrame(draw);
      return;
    }
    if(mode==='done' && mission && !demo){
      if(dirty || resultsTime<1){
        resultsTime+=dt;
        // Keep the final 3D frame while animating just the 2D report.
        if(!still){
          if(shot) scene.sequence(shot,eventEra(shot),mission.core);
          else scene.render(flight,flight.elapsed,false,flight.era,mission,mission.level.field);
          still=document.createElement('canvas');
          still.width=w;still.height=h;
          still.getContext('2d')!.drawImage(buffer,0,0,w,h);
        }
        ctx!.drawImage(still,0,0);
        drawDebrief(ctx!,mission,resultsTime,scene.reduced.matches,record,opened);
        dirty=false;
      }
      frame=requestAnimationFrame(draw);
      return;
    }
    const title=mode==='title';
    if(!dirty && (preview!==undefined || mode==='paused' || mode==='done')){
      frame=requestAnimationFrame(draw);
      return;
    }
    if(mode==='playing'){
      const dx=pressed('ArrowRight','KeyD')-pressed('ArrowLeft','KeyA');
      const dy=pressed('ArrowUp','KeyW')-pressed('ArrowDown','KeyS');
      if(panorama!==undefined){
        panorama+=dt;
        if(panorama>=revealTime)resumeFlight();
      }else if(crossing){
        crossing.elapsed+=dt;
        if(crossing.elapsed>=crossing.duration){
          const reveal=mission && progress.firstArrival(stage,crossing.to,!!demo);
          crossing=undefined;
          if(reveal){
            panorama=0;keys.clear();roll=fire=false;pending=0;music?.panorama();
          }else music?.arrive(flight);
          if(!mission && !target(flight)) { keys.clear(); music?.finish(true); mode='done'; }
        }
      } else if(mission){
        pending+=dt*tickRate;
        const ticks=Math.floor(pending);
        pending-=ticks;
        if(ticks>0){
          const from=flight.era, previous=mission.sector, warp=mission.lastWarp, hits=mission.gateHits;
          advance(mission,ticks,demo??{dx,dy,fire:fire||keys.has('Space'),roll},true);
          roll=fire=false;
          if(mission.lastWarp!==warp) {
            crossing=beginTransit(from,flight,previous,previous===4||hits<mission.gateHits,scene.reduced.matches);
            music?.transfer(crossing);
          } else music?.update(flight,mission);
          music?.events(mission.cues);
        }
        if(mission.state==='defeat'||mission.state==='victory'){
          keys.clear();
          music?.finish(mission.state==='victory');
          if(!demo && mission.state==='victory'){
            record=mission.points>progress.best(stage,difficulty);
            const next=nextStage(stage);
            const locked=!progress.unlocked(next);
            progress.complete(stage,difficulty,mission.points);
            opened=locked && progress.unlocked(next);
            returnToBase();
          }else showReport();
          frame=requestAnimationFrame(draw);
          return;
        }
      } else {
        const before=flight.passed;
        const from=flight.era;
        const next=target(flight)!;
        step(flight,dt,dx,dy);
        music?.update(flight);
        if(flight.passed!==before){
          if(flight.lastHit){
            crossing=beginTransit(from,flight,before,true,scene.reduced.matches);
            music?.transfer(crossing);
          } else music?.gate(flight.lastHit,next.x-flight.x);
        }
        if(!target(flight) && !crossing) { keys.clear(); music?.finish(); mode='done'; }
      }
    }
    if(panorama!==undefined && (mode==='playing'||mode==='paused')){
      if(!dirty && mode==='paused'){frame=requestAnimationFrame(draw);return;}
      scene.panorama(panorama);
      ctx!.drawImage(buffer,0,0,w,h);
      if(mode==='paused'){
        dirty=false;
        ctx!.fillStyle='rgba(4,14,32,.6)';ctx!.fillRect(0,0,w,h);
        label('一時停止',m,h*.41,size*2);
        label('Enter　再開　　 Esc　タイトルへ',m,h*.59,size);
        frame=requestAnimationFrame(draw);
        return;
      }
      if(panorama>4.86){
        ctx!.save();
        ctx!.textAlign='center';ctx!.shadowColor='#040918';ctx!.shadowBlur=7;
        ctx!.font='700 '+size+'px "Noto Sans JP",sans-serif';ctx!.fillStyle='#fff';
        ctx!.fillText('ナギ　 あいつ、行くぞ！',m,h*.88);
        ctx!.restore();
      }
      frame=requestAnimationFrame(draw);
      return;
    }
    // Compare scenes with identical camera, flight position and lighting time.
    const comparing=preview!==undefined;
    const field=mission?.level.field??levels[stage].field;
    const era=title && !comparing ? levels[stage].eras[0] : preview;
    const {point,aim,projectedScale,project}=scene.render(flight,comparing?2.7:title?clock:flight.elapsed,title,era,mission,field,crossing,title?stage:undefined);
    dirty=false;
    ctx!.drawImage(buffer,0,0,w,h);
    if(title && !comparing){
      const contrast=levels[stage].eras[0]===2?0:2;
      ctx!.save();
      ctx!.beginPath();
      ctx!.moveTo(m+w*.10,0);
      ctx!.lineTo(w,0);
      ctx!.lineTo(w,h);
      ctx!.lineTo(m-w*.10,h);
      ctx!.closePath();
      ctx!.clip();
      scene.render(flight,clock,true,contrast,undefined,field,undefined,stage);
      ctx!.drawImage(buffer,0,0,w,h);
      ctx!.strokeStyle='white';
      ctx!.lineWidth=3*u;
      ctx!.stroke();
      ctx!.restore();
    }
    const shade=pen.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'rgba(3,12,34,.53)');
    shade.addColorStop(.42,'rgba(3,12,34,0)');
    shade.addColorStop(.64,'rgba(3,12,34,0)');
    if(title) shade.addColorStop(.81,'rgba(3,12,34,.65)');
    shade.addColorStop(1,'rgba(3,12,34,.86)');
    pen.fillStyle=shade;
    pen.fillRect(0,0,w,h);
    function label(value:string,x:number,y:number,fontSize=size,color='white',align:CanvasTextAlign='center'){
      pen.textAlign=align;
      pen.font='bold '+fontSize+'px "Noto Sans JP", sans-serif';
      pen.fillStyle=color;
      pen.shadowBlur=5*u;
      pen.shadowColor='rgb(6,19,46)';
      pen.fillText(value,x,y,w*.94);
      pen.shadowBlur=0;
    }
    if(preview!==undefined){
      label(years[preview]!,w*.045,h*.09,size*1.45,'white','left');
      label('1  2  3　時代を切り替え　　Esc　タイトルへ',m,h*.94,size*.9);
    } else if(title){
      pen.save();
      pen.translate(m,h*.315);
      pen.transform(1,0,-.23,1,0,0);
      pen.font='1000 '+(126*u)+'px Arial, sans-serif';
      pen.textAlign='left';
      const start=-pen.measureText('RE:TRACE').width/2;
      pen.fillStyle='rgb(8,20,47)';
      pen.fillText('RE:TRACE',start,8*u);
      pen.strokeStyle='rgb(8,20,47)';
      pen.lineWidth=8*u;
      pen.strokeText('RE:TRACE',start,0);
      pen.fillStyle='white';
      pen.fillText('RE:TRACE',start,0);
      pen.fillStyle='orangered';
      pen.fillText(':',start+pen.measureText('RE').width,0);
      pen.restore();
      const level=levels[stage];
      label(years[level.eras[0]]!,w*.05,h*.093,size,'white','left');
      label(years[level.eras[0]===2?0:2]!,w*.95,h*.093,size,'white','right');
      const top=progress.best(stage,difficulty);
      if(top) label('最高  '+top+' 点',w*.95,h*.148,size*.8,'rgb(255,222,126)','right');
      const name=stageNumber(stage)+'  '+level.name;
      label(progress.unlocked(1)?'←　'+name+'　→':name,m,h*.748,size*1.18);
      label('↑ ↓　'+(difficulty==='standard'?'通常':'上級')+'　　 Enter　ステージ選択',m,h*.824,size*1.03,'rgb(255,225,137)');
      label('矢印 / WASD　移動　　Space　連射　　Shift　回転回避',m,h*.9,size*.91);
      label('G　ゲート練習　　V　デモ　　1 2 3　時代を見る　　Esc　一覧',m,h*.961,size*.78,'rgb(197,230,255)');
    } else if(mode==='playing' && crossing){
      drawTransit(pen,crossing);
    } else if(mode==='playing' && mission){
      if(mission.core)drawCoreHud(pen,mission,mission.core,scene.coreProject,muted,scene.reduced.matches);
      else drawHud(pen,mission,project,muted);
      if(!demo && mission.state==='finishing' && !scene.reduced.matches){
        const fade=Math.max(0,1-(mission.finishAt-flight.elapsed)/.42);
        pen.fillStyle='rgba(1,6,17,'+fade+')';
        pen.fillRect(0,0,w,h);
      }
      if(demo) label('デモ飛行　　Enter で出撃',m,h*(w/h<1.1?.205:.15),size*.85,'rgb(255,213,78)');
    } else if(mode==='playing'){
      label(years[flight.era]!,w*.045,h*.09,size*1.5,'white','left');
      label('GATE   '+flight.hits+' / 6',w*.955,h*.09,size*1.15,'white','right');
      const distance=target(flight)!.distance;
      const gx=(1+point.x)*m,gy=(1-point.y)*h/2,ringRadius=radius*h*projectedScale;
      // At long range the retro gate is narrower than one pixel. Keep its inner edge legible.
      const fade=Math.min(1,Math.max(0,(distance-38)/32));
      if(fade>0){
        pen.save();
        pen.globalAlpha=fade;
        pen.beginPath();
        pen.arc(gx,gy,ringRadius+1.4*u,0,Math.PI*2);
        pen.lineWidth=4.4*u; pen.strokeStyle='midnightblue'; pen.stroke();
        pen.lineWidth=2*u; pen.strokeStyle=flight.era===1?'gold':'aqua'; pen.stroke();
        pen.restore();
      }
      label(Math.ceil(distance)+' m',Math.min(w-size*2,Math.max(size*2,gx)),
        Math.min(h*.78,Math.max(h*.17,gy-ringRadius*1.25-size)),size);
      const x=(1+aim.x)*m, y=(1-aim.y)*h/2;
      pen.beginPath();
      pen.arc(x,y,5*u,0,Math.PI*2);
      pen.moveTo(x-15*u,y); pen.lineTo(x-8*u,y);
      pen.moveTo(x+15*u,y); pen.lineTo(x+8*u,y);
      pen.lineWidth=4*u; pen.strokeStyle='midnightblue'; pen.stroke();
      pen.lineWidth=2*u; pen.strokeStyle='white'; pen.stroke();
      const since=flight.elapsed%interval;
      const recent=flight.passed>0 && since<2;
      const report=recent?(flight.lastHit?'ゲートを通過しました。現在は'+years[flight.era]+'年です。':'通過できませんでした。次のゲートに向かってください。'):'照準をリングの内側に合わせてください。';
      label(report,m,h*.91,size);
      label('P　 一時停止　　 M　'+(muted?'音を出す':'消音'),m,h*.97,size*.77);
    } else {
      pen.fillStyle='rgba(4,14,32,.6)';
      pen.fillRect(0,0,w,h);
      if(mode==='paused'){
        label('一時停止',m,h*.36,size*2);
        label(mission?'矢印 / WASD　移動　　Space　連射　　Shift　回転回避':'矢印 / WASD でリングに照準を合わせてください',m,h*.495,size);
        if(mission) label(mission.core?'左右で旋回速度を変え、上下で弱点に高さを合わせます。追尾弾だけは回転で回避できます。':mission.sector===4?'赤い範囲攻撃は回転では防げません。光った範囲の外へ移動してください。':'動く敵は進行方向の少し先を狙います。赤い壁は矢印の方向に避けてください。',m,h*.566,size*.85);
        label('Enter　再開　　 M　'+(muted?'音を出す':'消音')+'　　 Esc　タイトルへ',m,h*.7,size,'rgb(163,237,255)');
      } else if(mission){
        label('デモ飛行終了',m,h*.31,size*2);
        const level=mission.level;
        const location=area(level,mission.sector,mission.route,flight.era);
        const branch=level.branches[mission.route];
        const route=location===branch?'ルート':mission.sector>0?'　'+branch+'ルート':'';
        label(location+route,m,h*.396,size*.9,'rgb(163,237,255)');
        label(mission.points+' 点　　 撃破 '+mission.kills+' 機　　 リング '+mission.gateHits+' / 4',m,h*.5,size*1.08);
        const accuracy=Math.round(100*mission.landed/Math.max(1,mission.fired));
        const objective=stage===1?'　　 壁の解除 '+mission.relays+' 回':stage===8?'　　 岩の破壊 '+mission.rocks+' 個':'';
        label('命中率 '+accuracy+' %'+objective,m,h*.56,size*.88,'rgb(197,230,255)');
        label('Enter　出撃　　 V　別ルートのデモ',m,h*.685,size);
        label('Esc　タイトルへ',m,h*.76,size*.86,'rgb(197,230,255)');
      } else {
        label('ゲート通過　'+flight.hits+' / 6',m,h*.45,size*2);
        label('Enter で再挑戦　 Esc でタイトルへ',m,h*.58);
      }
    }
    frame=requestAnimationFrame(draw);
  }
  resize();
  buffer.addEventListener('webglcontextlost',loseContext);
  buffer.addEventListener('webglcontextrestored',restoreContext);
  screen.addEventListener('click',pointer);
  screen.addEventListener('mousemove',pointer);
  window.addEventListener('resize',resize);
  window.addEventListener('keydown',down);
  window.addEventListener('keyup',up);
  window.addEventListener('blur',pause);
  frame=requestAnimationFrame(draw);
  return ()=>{
    cancelAnimationFrame(frame);
    mode='title';
    pause();
    buffer.removeEventListener('webglcontextlost',loseContext);
    buffer.removeEventListener('webglcontextrestored',restoreContext);
    screen.removeEventListener('click',pointer);
    screen.removeEventListener('mousemove',pointer);
    window.removeEventListener('resize',resize);
    window.removeEventListener('keydown',down);
    window.removeEventListener('keyup',up);
    window.removeEventListener('blur',pause);
    scene.dispose();
  };
}

export default function Retrace(){
  const ref=useRef<HTMLCanvasElement>(null);
  const navigate=useNavigate();
  const sound=useLocation().state?.sound===true;
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const stop=run(ref.current!,()=>navigate('/'),sound);
    if(!stop) setFailed(true);
    return stop;
  },[navigate,sound]);
  if(failed) return <main>この環境ではWebGL 2を使えません。<Link to="/">一覧へ</Link></main>;
  return <canvas ref={ref} aria-label="RE:TRACE。左右でステージ選択。上下で通常と上級を切り替え。Enterまたはクリックでマップを開き、目的地を選んで出撃。クリア済みのステージはマップでBが出撃映像、Vが帰投映像。通信はSpaceで次へ、左で戻る、Lでログ、Enterでスキップ。矢印キーかWASDで移動。Spaceで連射。Shiftで通常弾を回避。最終戦の円形戦では左右で旋回、上下で高度を調整し、Shiftで追尾弾を回避。Pで一時停止。Mで音を切り替え。Gでゲート練習。Vでデモ飛行。Escで戻る。" style={{display:'block',width:'100%',height:'100dvh'}} />;
}
