import { drawMarker } from './markers';
import { escapeTarget } from './barrage';
import { sightDepth } from './trajectory';
import { years, reentryHeat } from './flight';
import { directions, forkX, guidance, relayPosition, safe, sectorTime, type Point } from './course';
import { area } from './levels';
import { boss, hull, inSweep, missionGate, rollCooldown, rollDuration, type Mission } from './mission';

type Projection=(p:Point)=>{x:number;y:number;visible:boolean};
const cyan='rgb(94,246,255)', amber='rgb(255,213,78)', red='rgb(255,70,92)';
const ink='rgba(5,13,32,.88)';
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));

// Soft backing for text over noon skies, glare on water and the core's corona.
// Keep the sight and the playable centre entirely transparent.
export function shadeInstruments(c:CanvasRenderingContext2D,unit:number){
  const {width:w,height:h}=c.canvas;
  const depth=Math.min(h*.27,122*unit);
  for(const edge of [0,h]){
    const top=edge===0;
    const fade=c.createLinearGradient(0,edge,0,top?depth:h-depth);
    fade.addColorStop(0,'rgba(1,10,25,.73)');
    fade.addColorStop(.44,'rgba(1,10,25,.43)');
    fade.addColorStop(1,'rgba(1,10,25,0)');
    c.fillStyle=fade;
    c.fillRect(0,top?0:h-depth,w,depth);
  }
}

export function drawHud(c:CanvasRenderingContext2D,m:Mission,project:Projection,muted:boolean) {
  const w=c.canvas.width, h=c.canvas.height, mid=w/2;
  const u=Math.min(w/875,h/530);
  const narrow=w/h<1.1;
  const f=m.pilot,t=f.elapsed;
  const unit=narrow?Math.min(w/500,h/600):u;
  const textSize=unit*15;
  const pad=unit*25;
  const xy=(p:Point)=>{
    const q=project(p);
    return {x:(1+q.x)*mid,y:(1-q.y)*h/2,visible:q.visible};
  };
  function label(text:string,x:number,y:number,px:number,align:CanvasTextAlign='center',color='white',limit=w*.94) {
    c.font='bold '+px+'px "Noto Sans JP", sans-serif';
    c.fillStyle=color;
    c.textAlign=align;
    c.textBaseline='middle';
    c.shadowBlur=3*unit;
    c.shadowColor=ink;
    c.fillText(text,x,y,limit);
    c.shadowBlur=0;
  }
  function stroke(color:string,weight=2) {
    c.lineWidth=(weight+2.2)*unit;
    c.strokeStyle=ink;
    c.stroke();
    c.lineWidth=weight*unit;
    c.strokeStyle=color;
    c.stroke();
  }
  function bar(x:number,y:number,width:number,height:number,fill:number,color:string) {
    c.fillStyle=ink;
    c.fillRect(x-2*unit,y-2*unit,width+4*unit,height+4*unit);
    c.fillStyle='rgba(255,255,255,.2)';
    c.fillRect(x,y,width,height);
    c.fillStyle=color;
    c.fillRect(x,y,clamp(fill,0,1)*width,height);
  }

  c.save();
  const heat=reentryHeat(m);
  if(heat>0){
    const air=c.createLinearGradient(0,h*.4,0,h);
    air.addColorStop(0,'rgba(252,149,56,0)');
    air.addColorStop(1,'rgba(255,151,54,'+heat*.24+')');
    c.fillStyle=air;c.fillRect(0,h*.4,w,h*.6);
  }
  const hit=1-(t-m.hurtAt)/.42;
  if(hit>0) {
    const damage=c.createRadialGradient(mid,h/2,0,mid,h/2,Math.hypot(mid,h/2));
    damage.addColorStop(.38,'rgba(255,0,26,0)');
    damage.addColorStop(1,'rgba(255,12,36,'+hit*.76+')');
    c.fillStyle=damage;
    c.fillRect(0,0,w,h);
  }
  // The fixed sight projects the launch line, independent of the nearest enemy.
  const gate=missionGate(m);
  const approaching=gate && gate.depth<140;
  const wall=m.level.walls[m.route][m.nextWall];
  const warning=wall && wall.distance-m.distance<115;
  const aim=xy({x:f.x,y:f.y,depth:sightDepth});
  if(aim.visible && m.state==='running'){
    c.beginPath();
    c.arc(aim.x,aim.y,6*unit,0,2*Math.PI);
    for(const sign of [-1,1]){
      c.moveTo(aim.x+sign*10*unit,aim.y);
      c.lineTo(aim.x+sign*18*unit,aim.y);
    }
    stroke('white',1.65);
    if(t-m.hitAt<.109){
      c.beginPath();
      for(const sx of [-1,1]) for(const sy of [-1,1]){
        c.moveTo(aim.x+sx*7*unit,aim.y+sy*7*unit);
        c.lineTo(aim.x+sx*11*unit,aim.y+sy*11*unit);
      }
      stroke(amber,2.3);
    }
  }

  for(const e of m.enemies) {
    if(e.hp<=0 || e.depth<2) continue;
    const p=xy(e);
    if(!p.visible) continue;
    const size=clamp(h*(e.pattern==='boss'||e.pattern==='rock'?2.7:1.65)/(e.depth+10),10*unit,54*unit);
    const marker=e.flash>t || e.pattern==='rock'?amber:red;
    drawMarker(c,f.era,'enemy',p.x,p.y-size*1.13-9*unit,unit,marker);
    if(m.level.id===11 && e.pattern==='pursuit' && (e.charge>0||e.salvo)){
      // The brackets contract on the interceptor before the first launch.
      // Leave the player's sight and wall guidance unobstructed.
      const d=size*(e.salvo?1.3:1.3+.64*(1-e.charge));
      c.beginPath();
      for(const s of [-1,1])for(const v of [-1,1]){
        c.moveTo(p.x+s*d,p.y+v*d*.52);
        c.lineTo(p.x+s*d,p.y+v*d);
        c.lineTo(p.x+s*d*.52,p.y+v*d);
      }
      stroke(amber,1.8);
    }else if(e.charge>0){
      c.beginPath();
      c.arc(p.x,p.y,size*1.13,-Math.PI/2,-Math.PI/2+Math.PI*2*e.charge);
      stroke(red,1.6);
    }
  }

  // Highlight incoming pulses only when they are on a collision course.
  for(const shot of m.shots){
    if(shot.friendly) continue;
    if(shot.arrival-t>.87 || Math.hypot(shot.endX-f.x,shot.endY-f.y)>1.87) continue;
    const p=xy(shot);
    if(!p.visible) continue;
    c.beginPath();
    c.arc(p.x,p.y,Math.max(unit*8,h*.7/(shot.depth+10)),0,Math.PI*2);
    stroke(red,1.4);
  }

  let voice=m.message.until>t ? m.message.text : '';
  if(warning) {
    const depth=wall.distance-m.distance, d=guidance(wall);
    const correct=safe(wall,f.x,f.y);
    const p=xy({...d,depth});
    const x=clamp(p.x,30*unit,w-30*unit),y=clamp(p.y,.18*h,.77*h);
    drawMarker(c,f.era,wall.direction,x,y,unit,correct?cyan:amber);
    if(wall.relay){
      const q=xy({...relayPosition(wall),depth});
      const r=clamp(h*1.6/(depth+10),7*unit,37*unit);
      c.beginPath();
      c.moveTo(q.x-r,q.y); c.lineTo(q.x,q.y-r);
      c.lineTo(q.x+r,q.y); c.lineTo(q.x,q.y+r);
      c.closePath();
      stroke(t-m.relayFlash<.12?'white':amber);
    }
    if(!correct) voice=wall.relay?'装置を撃つか'+directions[wall.direction]:directions[wall.direction];
    else voice='';
  }
  if(gate && approaching){
    const both=m.sector===0;
    for(const x of both?[-forkX,forkX]:[gate.x]){
      const p=xy({...gate,x});
      if(!p.visible) continue;
      const radius=clamp(h*3/(gate.depth+10),12*unit,h*.26);
      if(gate.depth>45){
        c.beginPath();
        c.arc(p.x,p.y,radius,0,Math.PI*2);
        stroke(cyan);
      }
      if(gate.depth>10){
        const other=both?xy({...gate,x:-x}):p;
        const dx=both?Math.sign(x)*Math.max(0,unit*29-Math.abs(p.x-other.x)/2):0;
        label(both?m.level.branches[x<0?'coast':'ridge']:'修復 +1',p.x+dx,p.y-radius-18*unit,textSize,'center',cyan);
      }
    }
  }
  const band=m.sweep;
  if(band && !band.fired){
    const danger=inSweep(band,f);
    const gap=band.shape==='passage',disk=band.shape==='disk';
    if(danger){
      voice=gap?'左右の赤い帯の間に入って！':disk?'狙われてるよ。円の外に出て！':'回転では防げないよ。赤い範囲から出て！';
      if(gap && !band.vertical) voice='上下の赤い帯の間に入って！';
      const instruction=disk?'円の外へ':gap?'隙間へ移動':band.vertical?'左右に移動':'上下に移動';
      label(instruction,mid,h*.24,textSize*1.16,'center',amber);
      const safe=escapeTarget(band,f);
      const direction=safe.x!==f.x?(safe.x>f.x?'right':'left'):(safe.y>f.y?'up':'down');
      const pilot=xy({x:f.x,y:f.y,depth:0});
      const dx=direction==='left'?-1:direction==='right'?1:0;
      const dy=direction==='up'?-1:direction==='down'?1:0;
      drawMarker(c,f.era,direction,pilot.x+dx*64*unit,pilot.y+dy*50*unit,unit*1.25,cyan);
    }
  }

  shadeInstruments(c,unit);
  label(years[f.era]!,pad,pad*1.27,22*unit,'left');
  label(area(m.level,m.sector,m.route,f.era),pad+68*unit,pad*1.27,13*unit,'left');
  for(let i=0;i<hull;i++) {
    c.save();
    c.translate(pad+unit*(2+18*i),pad+20*unit);
    c.transform(1,0,-.28,1,0,0);
    bar(0,0,15*unit,6*unit,Number(m.health>i),m.health>2?cyan:red);
    c.restore();
  }
  const points=String(m.points).padStart(6,'0');
  label(points,w-pad,pad*1.27,22*unit,'right');
  label('撃破  '+m.kills,w-pad,pad+24*unit,13*unit,'right');
  const bossCraft=boss(m);
  if(bossCraft || m.state==='finishing'){
    const y=narrow?pad+61*unit:pad+5*unit;
    const hp=m.level.boss.hp;
    const width=Math.min(w*.52,280*unit),gap=6*unit,segment=(width-2*gap)/3;
    const chasing=Number.isFinite(m.warpAt);
    const status=!bossCraft?'撃破':chasing?'追跡中':(m.phase+1)+' / 3';
    label((m.level.id===17?'':'中ボス　')+m.level.boss.name+'　'+status,mid,y,textSize,'center','white',width*1.13);
    hp.forEach((max,index)=>{
      // Deplete from the right. Cleared sections stay empty after the jump.
      const fill=!bossCraft?0:index===m.phase?bossCraft.hp/max:Number(index>m.phase);
      bar(mid+width/2-segment-index*(segment+gap),y+14*unit,segment,7*unit,fill,
        index===m.phase?(bossCraft && bossCraft.flash>t?'white':red):'rgb(199,53,83)');
    });
  } else if(!narrow && m.sector<4){
    bar(mid-72*u,pad*1.3,144*u,2.5*u,t/(sectorTime*4),cyan);
    for(let k=0;k<5;k++) {
      c.save();
      c.translate(mid+(-72+k*36)*u,pad*1.3+1.25*u);
      c.rotate(Math.PI/4);
      c.fillStyle=k<=m.sector?cyan:'white';
      c.fillRect(-3*u,-3*u,6*u,6*u);
      c.restore();
    }
  }

  const rolling=t-m.rollAt<rollDuration;
  const ready=t-m.rollAt>=rollCooldown;
  label(rolling?'回転中':ready?'Shift  回転':'回復中',pad,h-pad*1.4,13*unit,'left',ready?cyan:'white');
  bar(pad,h-pad*.83,83*unit,3.5*unit,(t-m.rollAt)/rollCooldown,cyan);
  label('P  一時停止',w-pad,h-pad*1.4,13*unit,'right');
  label('M  '+(muted?'音を出す':'消音'),w-pad,h-pad*.68,12*unit,'right');
  if(voice){
    const y=h-(narrow?88:42)*unit;
    c.font='bold '+textSize+'px "Noto Sans JP", sans-serif';
    const length=Math.min(c.measureText(voice).width+93*unit,w*(narrow?.92:.66));
    const left=mid-length/2;
    c.fillStyle='rgba(4,15,35,.84)';
    c.fillRect(left,y-19*unit,length,38*unit);
    c.fillStyle=cyan;
    c.fillRect(left,y-19*unit,3*unit,38*unit);
    label(m.level.id===17?'ユイ':'ナギ',left+34*unit,y,13*unit,'center',cyan);
    label(voice,left+62*unit,y,textSize,'left','white',length-75*unit);
  }
  c.restore();
}
