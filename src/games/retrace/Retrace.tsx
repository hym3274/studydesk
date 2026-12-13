import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { initial, interval, radius, step, target, years } from './flight';
import { score, type Masters } from './audio';
import { world } from './world';
import { advance, createMission, tickRate, type Mission } from './mission';
import type { Route } from './course';
import { area, levels, nextStage, type Difficulty, type StageId } from './levels';
import { demonstration } from './demo';
import { drawHud } from './hud';
import { beginTransit, drawTransit, type Transit } from './transit';

function run(screen: HTMLCanvasElement, exit:()=>void, sound:boolean) {
  const buffer=document.createElement('canvas');
  const gl=buffer.getContext('webgl2',{antialias:true,alpha:false});
  const ctx=screen.getContext('2d',{alpha:false});
  if(!gl || !ctx) return;
  const scene=world(buffer,gl);
  const keys=new Set<string>();
  const masters:Masters=new Map();
  let muted=!sound;
  let flight=initial(), music:ReturnType<typeof score>|undefined;
  let mode:'map'|'title'|'playing'|'paused'|'done'='title';
  let mission:Mission|undefined;
  let crossing:Transit|undefined;
  let stage:StageId=0, difficulty:Difficulty='standard';
  const best=new Map<string,number>();
  function record(value=0,id=stage) {
    const key='retrace:best:'+id+':'+difficulty;
    if(!best.has(key)) {
      let points=0;
      try { points=Number(localStorage.getItem(key)); } catch { /* Local storage is optional. */ }
      best.set(key,Number.isSafeInteger(points) && points>0 ? points : 0);
    }
    const prior=best.get(key)!;
    if(value>prior){
      best.set(key,value);
      try { localStorage.setItem(key,String(value)); } catch { /* Session only. */ }
    }
    return best.get(key)!;
  }
  let demo:ReturnType<typeof demonstration>|undefined;
  let nextDemo:Route='coast';
  let pending=0, roll=false, fire=false;
  let preview:number|undefined;
  let dirty=true;
  let frame=0, previous=performance.now(), clock=0;
  function resize(){
    dirty=true;
    const scale=Math.min(devicePixelRatio,1920/innerWidth,1080/innerHeight);
    screen.width=Math.round(innerWidth*scale);
    screen.height=Math.round(innerHeight*scale);
    scene.resize(screen.width,screen.height);
  }
  function pause(){
    dirty=true;
    keys.clear();
    roll=fire=false;
    if(mode==='playing') mode='paused';
    music?.dispose();
    music=undefined;
  }
  function play(){
    preview=undefined;
    mode='playing';
    music?.dispose();
    music=undefined;
    try { music=score(flight.elapsed,muted,!!mission,masters); } catch { /* Sound is optional. */ }
    if(crossing) music?.transfer(crossing);
    previous=performance.now();
    dirty=true;
  }
  function start(kind:'mission'|'retry'|'practice'|'demo'){
    keys.clear();
    pending=0;
    crossing=undefined;
    roll=fire=false;
    demo=undefined;
    if(kind==='demo'){
      demo=demonstration(nextDemo);
      nextDemo=nextDemo==='coast'?'ridge':'coast';
    }
    mission=kind==='practice'?undefined:createMission(kind==='retry'?mission?.checkpoint:{stage,difficulty});
    flight=mission?.pilot??{...initial(),era:levels[stage].eras[0]};
    play();
  }
  function openMap(advance=false){
    music?.dispose();
    music=undefined;
    mode='map';
    screen.style.cursor='';
    keys.clear();
    const map=scene.navigation();
    map.select(stage,true);
    if(advance && stage<levels.length-1){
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
    else if(command!==stage) {
      stage=command;
      scene.navigation().select(stage);
    }
    screen.style.cursor='';dirty=true;
  }
  function pointer(e:MouseEvent){
    const rect=screen.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
    const click=e.type==='click';
    if(mode==='map'){
      const map=scene.navigation();
      const command=map.hit(x*screen.width,y*screen.height);
      map.hover(command);
      screen.style.cursor=command===undefined?'':'pointer';
      if(click && command!==undefined) choose(command);
    } else {
      const available=(mode==='title' && preview===undefined && y>.69 && y<.87 && Math.abs(x-.5)<.31)
        || (mode==='done' && !demo && mission?.state==='victory' && Math.abs(y-.685)<.05);
      screen.style.cursor=available?'pointer':'';
      if(available && click) openMap(mode==='done');
    }
  }
  function down(e:KeyboardEvent){
    if(e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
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
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Enter','Escape','KeyP',
      'Space','ShiftLeft','ShiftRight','KeyG','KeyR','KeyV'].includes(e.code)) return;
    e.preventDefault();
    if(e.repeat) return;
    if(mode==='map'){
      if(e.code==='Escape') choose('back');
      if(e.code==='Enter') choose('launch');
      if(['ArrowLeft','KeyA'].includes(e.code)) choose(nextStage(stage,-1));
      if(['ArrowRight','KeyD'].includes(e.code)) choose(nextStage(stage));
      if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(e.code)) choose('difficulty');
      return;
    }
    keys.add(e.code);
    if(e.code==='Escape'){
      if(preview!==undefined) preview=undefined;
      else if(mode==='title') exit();
      else { pause(); mode='title'; flight=initial(); mission=undefined; demo=undefined; crossing=undefined; }
      dirty=true;
      return;
    }
    if(mode==='playing'){
      if(e.code==='KeyP') pause();
      else if(demo && e.code==='Enter') start('mission');
      else if(!crossing && (e.code==='ShiftLeft'||e.code==='ShiftRight')) roll=true;
      else if(!crossing && e.code==='Space') fire=true;
    } else if(mode==='paused'){
      if(e.code==='KeyP'||e.code==='Enter') play();
    } else if(mode==='title'){
      if(preview===undefined){
        if(e.code==='ArrowLeft'||e.code==='KeyA') stage=nextStage(stage,-1);
        if(e.code==='ArrowRight'||e.code==='KeyD') stage=nextStage(stage);
        if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(e.code)) difficulty=difficulty==='standard'?'ace':'standard';
      }
      if(e.code==='KeyG') start('practice');
      if(e.code==='KeyV') start('demo');
      if(e.code==='Enter') {
        if(preview===undefined) openMap();
        else start('mission');
      }
    } else if(mode==='done'){
      if(e.code==='KeyR' && mission) start('mission');
      if(e.code==='KeyV' && demo) start('demo');
      if(e.code==='Enter'){
        if(mission?.state==='victory' && !demo) return openMap(true);
        start(!mission?'practice':!demo && mission.state==='defeat'?'retry':'mission');
      }
    }
  }
  const up=(e:KeyboardEvent)=>keys.delete(e.code);
  const pressed=(a:string,b:string)=>Number(keys.has(a)||keys.has(b));
  function draw(now:number){
    const dt=Math.max(0,Math.min(.2,(now-previous)/1000));
    previous=now;
    clock+=dt;
    const w=screen.width,h=screen.height,m=w/2,u=Math.min(w/960,h/580);
    const size=Math.max(14*u,Math.min(w/28,h/31));
    if(mode==='map'){
      scene.navigation().draw(ctx!,dt,clock,scene.reduced.matches,difficulty,levels.map(level=>record(0,level.id)));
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
      if(crossing){
        crossing.elapsed+=dt;
        if(crossing.elapsed>=crossing.duration){
          crossing=undefined;
          music?.arrive(flight);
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
          if(!demo && mission.state==='victory') record(mission.points);
          music?.finish(mission.state==='victory');
          mode='done';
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
    // Compare scenes with identical camera, flight position and lighting time.
    const comparing=preview!==undefined;
    const field=mission?.level.field??levels[stage].field;
    const era=title && !comparing ? levels[stage].eras[0] : preview;
    const {point,aim,projectedScale,project}=scene.render(flight,comparing?2.7:title?clock:flight.elapsed,title,era,mission,field,crossing);
    dirty=false;
    ctx!.drawImage(buffer,0,0);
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
      scene.render(flight,clock,true,contrast,undefined,field);
      ctx!.drawImage(buffer,0,0);
      ctx!.strokeStyle='white';
      ctx!.lineWidth=3*u;
      ctx!.stroke();
      ctx!.restore();
    }
    const pen=ctx!;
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
      const top=record();
      if(top) label('最高  '+top+' 点',w*.95,h*.148,size*.8,'rgb(255,222,126)','right');
      label('←　0'+(stage+1)+'  '+level.name+'　→',m,h*.748,size*1.18);
      label('↑ ↓　'+(difficulty==='standard'?'通常':'上級')+'　　 Enter　ステージ選択',m,h*.824,size*1.03,'rgb(255,225,137)');
      label('矢印 / WASD　移動　　Space　連射　　Shift　回転回避',m,h*.9,size*.91);
      label('G　ゲート練習　　V　デモ　　1 2 3　時代を見る　　Esc　一覧',m,h*.961,size*.78,'rgb(197,230,255)');
    } else if(mode==='playing' && crossing){
      drawTransit(pen,crossing);
    } else if(mode==='playing' && mission){
      drawHud(pen,mission,project,muted);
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
        if(mission) label(mission.sector===4?'赤い範囲攻撃は回転では防げません。光った範囲の外へ移動してください。':'動く敵は進行方向の少し先を狙います。赤い壁は矢印の方向に避けてください。',m,h*.566,size*.85);
        label('Enter　再開　　 M　'+(muted?'音を出す':'消音')+'　　 Esc　タイトルへ',m,h*.7,size,'rgb(163,237,255)');
      } else if(mission){
        const lost=mission.state==='defeat';
        label(demo?'デモ飛行終了':lost?'撃墜されました':'中ボス撃破',m,h*.31,size*2);
        const level=mission.level;
        const branch=mission.sector>0?'　'+level.branches[mission.route]+'ルート':'';
        label(area(level,mission.sector,mission.route)+branch,m,h*.396,size*.9,'rgb(163,237,255)');
        label(mission.points+' 点　　 撃破 '+mission.kills+' 機　　 リング '+mission.gateHits+' / 4',m,h*.5,size*1.08);
        const accuracy=Math.round(100*mission.landed/Math.max(1,mission.fired));
        const objective=stage===1?'　　 壁の解除 '+mission.relays+' 回':stage===2?'　　 岩の破壊 '+mission.rocks+' 個':'';
        label('命中率 '+accuracy+' %'+objective,m,h*.56,size*.88,'rgb(197,230,255)');
        label(demo?'Enter　出撃　　 V　別ルートのデモ':lost?'Enter　この区間から再開':'Enter　ステージ選択へ',m,h*.685,size);
        label((demo?'':'R　最初から　　 ')+'Esc　タイトルへ',m,h*.76,size*.86,'rgb(197,230,255)');
      } else {
        label('ゲート通過　'+flight.hits+' / 6',m,h*.45,size*2);
        label('Enter で再挑戦　 Esc でタイトルへ',m,h*.58);
      }
    }
    frame=requestAnimationFrame(draw);
  }
  resize();
  screen.addEventListener('click',pointer);
  screen.addEventListener('mousemove',pointer);
  window.addEventListener('resize',resize);
  window.addEventListener('keydown',down);
  window.addEventListener('keyup',up);
  window.addEventListener('blur',pause);
  frame=requestAnimationFrame(draw);
  return ()=>{
    cancelAnimationFrame(frame);
    pause();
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
  return <canvas ref={ref} aria-label="RE:TRACE。左右でステージ選択。上下で通常と上級を切り替え。Enterまたはクリックでマップを開き、目的地を選んで出撃。矢印キーかWASDで移動。Spaceで連射。Shiftで通常弾を回避。Pで一時停止。Gでゲート練習。Vでデモ飛行。Escで戻る。" style={{display:'block',width:'100%',height:'100dvh'}} />;
}
