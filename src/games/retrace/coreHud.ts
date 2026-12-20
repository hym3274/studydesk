import { altitudeLimit, evadePrompt, orbitCooldown, avoidance, beamWidth, coreAim, coreMax, irisGap, sightAngle, shieldHP, waveHeight, type orbitPoint, wingPosition, supportPosition, transitTime, wrap, type Core, type Hazard } from './core';
import { shadeInstruments } from './hud';
import { years } from './flight';
import { hull, type Mission } from './mission';
import { smooth } from './transit';

type Pen=CanvasRenderingContext2D;
export type OrbitalProject=(p:ReturnType<typeof orbitPoint>)=>{x:number;y:number};
const white='#f7fcff',ice='#79eaff',gold='#ffd276',danger='#ff815b',night='#061225';
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const intro=[
  [2.25,'ユイ','あれが軍事指令コアよ。外周の防衛装置を停止させて。'],
  [5.25,'レン','……でかすぎだろ。']
] as const;
const rescue=[
  [.15,'ナギ','レン！　待たせたな！'],[1.72,'レン','遅いぞ！'],
  [2.78,'ナギ','文句は帰ってから聞く！'],[4.61,'ユイ','外周は私たちが引き受ける。二人とも、コアをお願い！']
] as const;

// Aiming should never tell the pilot to undo an evasive move. Keep the
// reticle visible and give the incoming attack priority on the affected axis.
export function showAimGuide(aim:{delta:number;lock:boolean},incoming:Hazard[],now:number){
  const turn=Math.abs(aim.delta)>=sightAngle;
  return incoming.every(h=>h.impact-now>1.12 && (
    aim.lock || h.kind==='missile' || (turn?h.kind!=='beam':h.kind==='beam')
  ));
}

export function drawCoreHud(c:Pen,m:Mission,core:Core,project:OrbitalProject,muted:boolean,reduce:boolean){
  const w=c.canvas.width,h=c.canvas.height,cx=w/2,cy=h/2;
  const mobile=w/h<1.15,u=Math.min(w/(mobile?540:956),h/554);
  const q=core,stage=q.phase;
  c.save();c.textBaseline='middle';c.lineJoin='round';
  const text=(line:string,x:number,y:number,size=15,color=white,align:CanvasTextAlign='center',max=w*.91)=>{
    c.fillStyle=color;c.textAlign=align;c.shadowColor='#000918';c.shadowBlur=4*u;
    c.font='700 '+Math.max(11,size*u)+'px "Noto Sans JP",sans-serif';
    c.fillText(line,x,y,max);c.shadowBlur=0;
  };
  const line=(x:number,y:number,a:number,b:number,color:string,size=2)=>{
    c.strokeStyle=color;c.lineWidth=size*u;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
  };
  const arc=(x:number,y:number,r:number,a:number,b:number,color:string,width:number)=>{
    c.strokeStyle=color;c.lineWidth=u*width;c.beginPath();c.arc(x,y,r,a,b);c.stroke();
  };
  const plate=(y:number,height:number,width:number)=>{
    c.fillStyle='rgba(3,14,30,.86)';c.fillRect(cx-width*.5,y-height*.5,width,height);
  };
  function allies(){
    for(const index of [0,1]){
      const ally=supportPosition(q,index);
      if(!ally.visible)continue;
      const p=project(ally.position);
      if(Math.abs(p.x)>.89 || p.y<-.46 || p.y>.5)continue;
      const x=cx*(1+p.x),y=cy*(1-p.y)-14*u;
      if(stage==='reinforcement')text('◇ 援軍',x,y,13,ice);
      else {
        line(x-4*u,y-3*u,x,y,ice,1.9);
        line(x+4*u,y-3*u,x,y,ice,1.9);
      }
    }
  }
  if(stage==='shutdown'||stage==='clear'){
    const fade=smooth(6.2,8,q.age);
    if(fade>0){
      c.fillStyle='rgba(4,12,23,'+fade*.47+')';c.fillRect(0,h*.86,w,h*.14);
      text('居住区　　電力供給を確認',cx,h*.923,17,ice);
    }
  }else if(stage==='entry'||stage==='reinforcement'){
    const lines=stage==='entry'?intro:rescue;
    const current=lines.filter(row=>row[0]<=q.age).at(-1);
    c.fillStyle='#020918';c.fillRect(0,0,w,h*.053);c.fillRect(0,h*.94,w,h*.06);
    text('Enter　スキップ',w*.956,h*.088,13,white,'right');
    if(stage==='reinforcement'){
      allies();
      const p=project(wingPosition(q).position);
      text('◇ ナギ',cx*(1+p.x),cy*(1-p.y)-14*u,14,ice);
      if(q.age>3.1)text('味方機　外周に到着',cx,h*.18,16,ice);
    }
    if(current){
      plate(h*.848,54*u,Math.min(w*.94,660*u));
      text(current[1]+'　 '+current[2],cx,h*.848,18,white);
    }
  }else if(q.transit){
    const age=q.transit.age/transitTime;
    text(years[age>.68?q.transit.to:q.era]+' 年',cx,h*.19,30);
    text('軍事指令コアを追跡',cx,h*.912,17,ice);
  }else{
    shadeInstruments(c,u);
    const aim=coreAim(q);
    const count=q.devices.filter(d=>d.hp>0).length;
    const target=project(aim.target);
    const px=clamp(cx*(1+target.x),w*.12,w*.88),py=clamp(cy*(1-target.y),h*.22,h*.72);
    const gap=aim.y-q.height;
    const color=aim.lock?gold:ice;
    const offset=Math.abs(aim.delta);
    const guide=offset>=sightAngle?(aim.delta>0?'右に加速　▶':'◀　左に旋回'):
      aim.lock?'射撃可能':gap>0?'▲　上昇':'▼　下降';
    const reticle=(x:number,y:number,r:number,tint:string)=>{
      for(const a of [0,.5,1,1.5]){
        arc(x,y,r,(a+.08)*Math.PI,(a+.42)*Math.PI,night,5);
        arc(x,y,r,(a+.08)*Math.PI,(a+.42)*Math.PI,tint,2.3);
      }
    };
    if(offset<1.22){
      reticle(px,py,21*u,color);
      if(aim.lock){
        line(px-6*u,py,px+6*u,py,gold,1.6);line(px,py+6*u,px,py-6*u,gold,1.6);
      }
      if(aim.device){
        line(px-18*u,py+29*u,px+18*u,py+29*u,night,5);
        line(px-18*u,py+29*u,px+(-18+36*aim.device.hp/shieldHP)*u,py+29*u,color,3);
      }
    }
    // Orbit plot is player-relative. A small diamond represents each live lock.
    const x=w-64*u,y=h-79*u,r=34*u;
    arc(x,y,r,0,Math.PI*2,'#06152dcc',14);
    arc(x,y,r,0,Math.PI*2,'#6992af',1.3);
    arc(x,y,9*u,0,Math.PI*2,gold,2);
    for(const d of q.devices){
      const a=wrap(d.angle-q.angle);
      const dx=x+r*Math.sin(a),dy=y+r*Math.cos(a);
      if(!d.hp)continue;
      c.save();c.translate(dx,dy);c.rotate(.785);c.fillStyle=d===aim.device?gold:white;
      c.fillRect(-4*u,-4*u,8*u,8*u);c.restore();
    }
    for(const port of aim.ports){
      const a=wrap(port.angle-q.angle);
      if(port.sealed){
        arc(x,y,r,Math.PI/2-a-.16,Math.PI/2-a+.16,'#637383',1.8);
        continue;
      }
      const tint=port===aim.port?gold:ice;
      arc(x,y,r,Math.PI/2-a-sightAngle,Math.PI/2-a+sightAngle,tint,3);
      const sx=x+r*Math.sin(a),sy=y+r*Math.cos(a);
      line(sx,sy,x+(r-7*u)*Math.sin(a),y+(r-7*u)*Math.cos(a),tint,3);
    }
    line(x-5*u,y+r+8*u,x,y+r-1*u,ice,3);line(x,y+r-1*u,x+5*u,y+r+8*u,ice,3);
    const incoming=q.threats.filter(t=>!t.spent);
    const threat=incoming[0];
    if(showAimGuide(aim,incoming,q.time)){
      // Put the guidance next to the lock, never directly over the player.
      // Keep room at both extremes for the altitude scale and the radar.
      const side=px>cx+w*.04?-1:1;
      const width=Math.max(78,u*(offset>=sightAngle?123:94)),height=Math.max(18,u*26);
      const tag=clamp(px+side*(width/2+34*u),width/2+w*.087,w*.913-width/2);
      const y=clamp(py-12*u,h*.248,h*.58);
      c.fillStyle='rgba(2,15,31,.82)';
      c.fillRect(tag-width/2,y-height/2,width,height);
      line(tag-side*width*.5,y-height/2,tag-side*width*.5,y+height/2,color,2);
      text(guide,tag,y,15,color,'center',width*.9);
    }
    const y0=mobile?86*u:36*u,bar=Math.min(334*u,w*.65);
    text('GAIA CORE',cx,y0-5*u,18,white);
    line(cx-bar/2,y0+17*u,cx+bar/2,y0+17*u,night,11);
    if(count){
      const cell=bar/q.devices.length;
      q.devices.forEach((device,i)=>{
        if(device.hp<=0)return;
        const start=cx-bar/2+cell*i;
        line(start,y0+17*u,start+(cell-2*u)*device.hp/shieldHP,y0+17*u,device===aim.device?gold:ice,6);
      });
    }else line(cx-bar/2,y0+17*u,cx-bar/2+bar*q.hp/coreMax,y0+17*u,gold,6);
    const redirected=q.sealed && q.time-q.sealed.at<2.8;
    const objective=redirected?'隔壁が閉じた　別の開口部へ':count?'防衛装置　残り '+count+' 基':stage==='heart'?'内核を攻撃':aim.port?'回転する開口部を狙え':'外装を破壊';
    text(objective,cx,y0+40*u,14,count?ice:gold);
    text(years[q.era]+' 年',23*u,29*u,21,white,'left');
    text(m.points.toLocaleString('ja-JP')+' 点',w-24*u,29*u,16,white,'right');
    c.fillStyle=night;c.fillRect(22*u,47*u,(13*hull+2)*u,10*u);
    for(let i=0;i<hull;i++){
      c.fillStyle=i<m.health?(m.health<3?danger:ice):'#314356';c.fillRect((24+i*13)*u,49*u,11*u,6*u);
    }
    const rollReady=clamp((q.time-q.roll)/orbitCooldown,0,1);
    text(rollReady>=1?'Shift　回避':'回避　再装填',24*u,h-58*u,13,rollReady>=1?ice:white,'left');
    line(24*u,h-42*u,(24+88*rollReady)*u,h-42*u,ice,3);
    if(threat){
      const width=Math.min((incoming.length===1?288:435)*u,w*(mobile?.91:.56)),t=h*(mobile?.84:.904);
      plate(t,43*u,width);
      incoming.forEach((threat,i)=>{
        const column=width/incoming.length,center=cx-width/2+column*(i+.5);
        const dt=threat.impact-q.time;
        const escape=avoidance(q,threat);
        const {safe,direction}=escape;
        const vertical=safe?'高度を維持':direction<0?'▼ 下降':'▲ 上昇';
        const horizontal=direction<0?'◀ 左へ移動':'右へ移動 ▶';
        const warning=threat.kind==='wave'?'衝撃波　'+vertical:
          threat.kind==='iris'?'防衛リング　'+vertical:
          threat.kind==='missile'?'追尾弾　'+(safe?(escape.rolling?'回避中':'弾道の外'):
            dt<evadePrompt?(rollReady>=1?'Shift で回避':horizontal):'接近中'):
          'レーザー　'+(safe?'射線の外':horizontal);
        text(warning,center,t,16,safe?ice:danger,'center',column*.93);
        if(threat.kind==='beam'||threat.kind==='missile'){
          const a=wrap(threat.angle-q.angle);
          const span=threat.kind==='beam'?beamWidth:.1;
          arc(x,y,r,Math.PI/2-a-span,Math.PI/2-a+span,danger,5);
        }else{
          const top=h*.29,span=h*.38,gx=34*u;
          const side=(v:number)=>clamp(top+span*(altitudeLimit-v)/(2*altitudeLimit),top,top+span);
          const iris=threat.kind==='iris',dy=iris?irisGap:waveHeight;
          line(gx,top,gx,top+span,night,12);
          line(gx,top,gx,top+span,iris?danger:ice,6);
          line(gx,side(threat.y+dy),gx,side(threat.y-dy),iris?ice:danger,6);
          // Mark the safe corridor by shape as well as colour. The two
          // notches bracket the iris. For a shock wave use only the safe side.
          for(const sign of [-1,1]){
            if(!iris && sign!==direction)continue;
            const edge=side(threat.y+sign*dy);
            const leg=iris?-sign:sign;
            line(gx+5*u,edge,gx+12*u,edge,white,2);
            line(gx+12*u,edge,gx+12*u,edge-leg*8*u,white,2);
          }
          const y=side(q.height);
          line(gx-10*u,y,gx+11*u,y,night,6);
          line(gx-10*u,y,gx+11*u,y,white,3);
        }
        const left=column*.49*dt/(threat.impact-threat.born);
        line(center-left,t+20*u,center+left,t+20*u,safe?ice:danger,3);
      });
    }else if(stage==='shield' && q.age<14){
      text('← → 旋回　　↑ ↓ 高度　　Space 射撃',cx,h*.88,15,white,'center',w*.54);
    }
    if(stage==='heart'){
      allies();
      const p=project(wingPosition(q).position);
      text('◇ ナギ',cx*(1+p.x),cy*(1-p.y)-13*u,13,ice);
      text('味方　外周を援護中',w-24*u,53*u,12,ice,'right');
    }
    if(!threat)text('P　一時停止　　 M　'+(muted?'音を出す':'消音'),cx,h*.963,12,white);
    if(!reduce && m.pilot.elapsed-m.hurtAt<.35){
      c.strokeStyle='rgba(255,95,65,.45)';c.lineWidth=14*u;c.strokeRect(0,0,w,h);
    }
  }
  c.restore();
}
