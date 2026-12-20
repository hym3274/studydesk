import type { Cut } from './dialogue';
import { drawRecord } from './records';
import { chapters, lineStart, shotLength, shotTime, shotOf, pilotId, signalAge, signalLayout, type Sequence, type Speaker } from './story';
import { years } from './flight';
import { smooth } from './transit';
import { area, levels, stageNumber } from './levels';
import type { DamageSource, Mission } from './mission';

const white='#f2f9ff',navy='#061023',gold='#ffd064',ice='#7bebff',slate='#aac7df';
const accents:Record<Speaker,string>={'レン':gold,'ナギ':ice,'通信者':'#ff9575','管制':white,
  'ユイ':'#a3f8d3','居住区の子供':'#ffe7b3',GAIA:'#ff7e74','':white};
type Pen=CanvasRenderingContext2D;
const face='"Noto Sans JP",sans-serif';

function text(c:Pen,value:string,x:number,y:number,size:number,color=white,align:CanvasTextAlign='left',max=c.canvas.width){
  c.textAlign=align;
  c.font='700 '+size+'px '+face;
  c.textBaseline='middle';
  c.fillStyle=color;
  c.fillText(value,x,y,max);
}

function shape(c:Pen,fill:string,points:number[][]){
  c.beginPath();
  for(const p of points)c.lineTo(p[0]!,p[1]!);
  c.closePath();
  c.fillStyle=fill;c.fill();
}

function trim(c:Pen,x:number,y:number,w:number,h:number,color:string,cut=h*.15){
  shape(c,color,[[x,y+cut],[x+cut,y],[x+w,y],[x+w,y+h-cut],[x+w-cut,y+h],[x,y+h]]);
}

function shade(c:Pen,top:number,bottom:number,alpha:number){
  const ramp=c.createLinearGradient(0,top,0,bottom);
  ramp.addColorStop(0,'rgba(1,7,20,'+alpha+')');
  ramp.addColorStop(1,'rgba(1,7,20,0)');
  c.fillStyle=ramp;c.fillRect(0,top,c.canvas.width,bottom-top);
}

// The unidentified lunar operator stays on a weak signal until contact is established.
function patch(c:Pen,x:number,y:number,unit:number,who:Speaker,t:number){
  c.save();
  c.translate(x,y);c.scale(unit,unit);
  const color=accents[who],nagi=who==='ナギ',hidden=who==='通信者';
  const alloy=nagi?'#c6f0fd':'#e1eaf2';
  trim(c,0,0,80,80,color,12);
  trim(c,1.5,1.5,77,77,'#10263e',11);
  c.clip();
  c.fillStyle='#203750';
  for(let i=-2;i<7;i++) c.fillRect(0,i*15+4,80,.9);
  if(who!=='レン' && !nagi && !hidden){
    c.strokeStyle=color;c.lineWidth=1.5;
    if(who==='GAIA'){
      for(let j=0;j<4;j++){
        c.beginPath();c.ellipse(40,40,28,9,.74*j+t*.25,0,2*Math.PI);c.stroke();
      }
      c.fillStyle=color;c.beginPath();c.arc(40,40,6,0,Math.PI*2);c.fill();
    }else{
      c.fillStyle=color;
      for(let i=0;i<13;i++){
        const a=2+(6-Math.abs(i-6))*4*Math.abs(Math.cos(t*6+i*.8));
        c.fillRect(14+i*4,40-a,2.3,2*a);
      }
    }
    c.restore();return;
  }
  if(nagi){c.translate(80,0);c.scale(-1,1);}
  const polygon=(paint:string,...points:number[][])=>shape(c,paint,points);
  polygon('#071021',[0,77],[11,66],[26,62],[56,63],[76,76],[80,84],[0,84]);
  polygon('#385573',[7,76],[23,65],[31,71],[46,76],[56,81],[4,81]);
  polygon('#070f1d',[12,41],[14,22],[27,9],[46,6],[61,13],[70,29],[68,47],[63,57],[57,71],[36,67],[20,58]);
  const shell=hidden?'#19304b':alloy;
  polygon(shell,[13,36],[16,22],[28,11],[45,8],[58,14],[69,28],[52,25],[34,31],[20,49]);
  polygon(hidden?'#19304b':'#59778d',[16,38],[16,24],[23,17],[34,12],[25,22],[28,37]);
  polygon(color,[38,10],[45,9],[53,14],[62,25],[56,25],[46,15]);
  polygon('#080f20',[26,39],[35,28],[61,24],[70,28],[68,42],[57,53],[35,50]);
  if(!hidden){
    const visor=c.createLinearGradient(0,26,0,52);
    visor.addColorStop(0,'#080f20');visor.addColorStop(.45,'#275677');visor.addColorStop(.51,color);visor.addColorStop(1,'#12283c');
    c.fillStyle=visor;c.beginPath();c.moveTo(34,36);c.lineTo(46,29);c.lineTo(66,28);c.lineTo(65,40);
    c.lineTo(58,48);c.lineTo(41,46);c.fill();
    polygon(white,[44,31],[52,29],[45,38],[40,38]);
  }
  polygon('#41576a',[32,47],[46,51],[55,45],[65,49],[61,62],[56,68],[42,65],[31,57]);
  polygon(shell,[47,54],[55,47],[64,50],[62,54],[57,53],[52,57]);
  polygon('#0c1e34',[33,51],[43,55],[52,66],[40,63],[31,57]);
  for(let i=0;i<3;i++) c.fillRect(54+i*2.8,56-i,1.58,6);
  for(const [r,paint] of [[13,navy],[10,shell],[7,'#395371']] as const){
    c.fillStyle=paint;c.beginPath();c.arc(22,43,r,0,2*Math.PI);c.fill();
  }
  for(const d of nagi?[0]:[-2,2]) polygon(color,[18,44+d],[22,41+d],[26,44+d],[26,42+d],[22,39+d],[18,42+d]);
  if(hidden){
    c.fillStyle='#071427bc';c.fillRect(0,0,80,80);
    for(let j=0;j<12;j++){
      const a=t*22+j*4;
      c.fillStyle=j%2?'#f58c6aa1':'#889cb487';
      c.fillRect(30+29*Math.sin(a),j*6.5,12+13*Math.cos(a*3),2);
    }
    text(c,'?',41,40,35,white,'center');
  }
  c.fillStyle='#04132644';
  for(let j=3;j<80;j+=4)c.fillRect(0,j,80,1);
  c.restore();
}

function drawSignal(c:Pen,age:number,reduce:boolean,unit:number,identified:boolean) {
  const w=c.canvas.width,h=c.canvas.height;
  const {narrow,x,y}=signalLayout(w/h);
  const cx=w*x,cy=h*y;
  const t=reduce?4:age,match=t>=2.62;
  const radius=Math.min(narrow?w*.405:w*.248,h*(narrow?.172:.283));
  const accent=match?gold:ice;
  c.save();
  c.translate(cx,cy);
  c.lineWidth=unit;
  c.strokeStyle='#82bada10';
  c.beginPath();
  for(let i=-16;i<=16;i++){
    const d=radius*i/4;
    c.moveTo(d,-h);c.lineTo(d,h);c.moveTo(-w,d);c.lineTo(w,d);
  }
  c.stroke();
  c.strokeStyle='#7cabd03d';
  c.beginPath();
  c.arc(0,0,radius,0,2*Math.PI);c.stroke();
  c.rotate(.07*t);
  for(let i=0;i<80;i++){
    c.rotate(2*Math.PI/80);
    c.fillStyle=i%5?'#6b91ad70':accent;
    c.fillRect(radius+4*unit,0,unit*(i%5?3:9),unit*1.4);
  }
  c.restore();
  const left=w*(narrow?.072:.079);
  const top=h*(narrow?.216:identified?.229:.298),sz=Math.min(unit,narrow?h/725:h/518);
  const id=match?pilotId:pilotId.slice(0,Math.floor(t/2.62*pilotId.length)).padEnd(pilotId.length,'–');
  text(c,identified?'作戦妨害者の追跡記録':'受信した識別子',left,top,17*sz,slate);
  text(c,id,left-2*sz,top+46*sz,46*sz,accent);
  const offset=narrow?w*.492:0;
  text(c,'自機　'+pilotId,left+offset,narrow?top:top+102*sz,19*sz,white);
  text(c,match?(identified?'追跡対象　レン機':'機体番号と一致'):'照合中',left+offset,top+(narrow?46:146)*sz,21*sz,accent);
}

function wrapText(value:string,limit:number){
  const result:string[]=[];
  while(value.length>limit){
    let i=Math.max(1,limit);
    const comma=Math.max(value.lastIndexOf('。',limit-1),value.lastIndexOf('、',limit-1));
    if(comma>=limit*.7)i=comma+1;
    while(i<value.length && '。、？！』」'.includes(value[i]!))i++;
    result.push(value.slice(0,i));value=value.slice(i);
  }
  result.push(value);
  return result;
}

function drawLog(c:Pen,s:Sequence){
  const {width:w,height:h}=c.canvas;
  const u=Math.min(w/564,h/520),x=w*.08;
  const font=Math.max(12,u*15);
  c.fillStyle='rgba(3,12,28,.96)';c.fillRect(0,h*.118,w,h*.882);
  text(c,'通信ログ',x,h*.18,24*u,white);
  text(c,'← →　移動　　 L　閉じる',w-x,h*.18,14*u,ice,'right',w*.55);
  let y=h*.886;
  for(let i=s.index;i>=0;i--){
    const [name,words]=s.lines[i]!;
    if(!name)continue;
    const chunks=wrapText(words,Math.max(1,Math.floor(w*.8/font)));
    y-=chunks.length*font*1.34;
    if(y<h*.28)break;
    text(c,name,x,y-font*1.39,14*u,accents[name]);
    chunks.forEach((row,k)=>text(c,row,x,y+k*font*1.34,font,i===s.index?white:slate,'left',w*.83));
    y-=3*font;
  }
  filmControls(c,true);
}

// Layout and hit testing share the same rectangles at every pixel ratio.
export function cinemaButtons(w:number,h:number,log=false){
  const compact=w/h<1.1;
  const width=Math.min(w*.96,h*(log?1.24:1.28));
  const height=log?h*.107:Math.max(h*.067,Math.min(38,h*.1));
  const x=(w-width)/2;
  const button=(from:number,to:number,code:string,label:string)=>({
    x:x+width*from,y:h-height,w:width*(to-from),h:height,code,label
  });
  return log?[
    button(0,.33,'prev','◀　前の通信'),
    button(.33,.67,'log','再生に戻る'),
    button(.67,1,'next','次の通信　▶'),
  ]:[
    button(0,.21,'prev','◀　戻る'),
    button(.21,.59,'next',compact?'タップで次へ':'Space / クリック　次へ'),
    button(.59,.79,'log',compact?'ログ':'L　通信ログ'),
    button(.79,1,'pause',compact?'停止':'P　一時停止'),
  ];
}

function filmControls(c:Pen,log=false){
  const {width:w,height:h}=c.canvas;
  const u=Math.min(w/(w/h<1.1?514:895),h/533);
  for(const b of cinemaButtons(w,h,log)){
    text(c,b.label,b.x+b.w/2,h*(log?.945:.968),Math.max(11,u*(log?16:14)),log?gold:slate,'center',b.w*.94);
  }
}

export function skipBox(w:number,h:number){
  const u=Math.min(w/580,h/535);
  const width=Math.max(106,112*u), height=Math.max(38,34*u);
  return {x:w*.96-width,y:h*.064-height/2,w:width,h:height};
}

function transition(c:Pen,s:Sequence,reduced:boolean){
  const {width:w,height:h}=c.canvas;
  const cut=shotOf(s),t=shotTime(s),left=shotLength(s)-t;
  const staticShot=(cut==='lost'||cut==='interference'||cut==='silence'||cut==='storm')&&t<1.45;
  const jump=cut==='jump'||cut==='jumpHome'||cut==='returnGate'||cut==='lunarGate';
  if(!reduced && (staticShot||cut==='jump'&&left<1.5)){
    c.save();
    c.fillStyle='#b8ddff';
    for(let i=0;i<52;i++){
      const f=Math.sin(i*5+Math.floor(t*18)*.79);
      c.globalAlpha=.09+.06*f;
      c.fillRect(w*(.16+f*.5),h*(i/52+.03*f),w*(.39+.44*Math.cos(i*33)),h*(.002+i%3*.002));
    }
    c.restore();
  }
  const cutIn=cut==='sea'||cut==='home'||cut==='refuge'||cut==='daysLater'||cut==='farewell'||cut==='planet'||cut==='seedling';
  let black=jump?1-smooth(.13,cut==='jump'?.91:.51,left):cutIn?1-smooth(0,.77,t):0;
  if(cut==='credits')black=1-smooth(0,.75,left);
  if(cut==='comparison')black=1-smooth(0,.34,Math.abs(2.1-t));
  if(black>0){
    c.fillStyle='rgba(0,3,8,'+black+')';c.fillRect(0,0,w,h);
  }
}

const recordingLabels:Partial<Record<Cut,string>>={
  match:'月面第３格納庫　監視映像', switchyard:'上流変電所　送電再開',
  flooded:'飛行記録　水没した発電所', logistics:'飛行記録　洋上都市',
  comparison:'地球観測記録', silence:'管制施設　応答待ち',
  reply:'第３管制区　受信中', contact:'第３管制区　受信中', dispute:'第３管制区　受信中',
  lunarTransfer:'軌道輸送船　月へ移動中', earthTransfer:'軌道輸送船　地球へ移動中',
  lunarGate:'月面到着　時間移動', stairwell:'地下入口', refuge:'地下居住区',
  daysLater:'数日後　地下居住区', seedling:'地下居住区', theft:'実験区画',
};

export function drawRadio(c:Pen,s:Sequence,era:number,reduced:boolean,muted:boolean){
  const {width:w,height:h}=c.canvas;
  const u=Math.min(w/895,h/533),mobile=w/h<1.1;
  const unit=mobile?Math.min(w/514,h/518):u;
  const t=reduced?0:s.elapsed,p=s.elapsed/s.duration,chapter=chapters[s.stage];
  const launch=s.kind==='launch';
  const [who,line]=s.lines[s.index]!;
  const accent=accents[who],dt=s.elapsed-lineStart(s);
  const left=w*.044;
  const outro=reduced?1:smooth(0,.42,s.duration-s.elapsed);
  const bar=h*.036*(reduced?1:smooth(0,.45,s.elapsed));
  c.save();
  c.globalAlpha=outro;
  const signal=signalAge(s);
  const cut=shotOf(s);
  if(signal!==undefined)drawSignal(c,signal,reduced,unit,cut==='identity');
  shade(c,0,h*.26,.82);shade(c,h,h*.61,.88);
  drawRecord(c,s,reduced);
  transition(c,s,reduced);
  c.fillStyle='#02060d';c.fillRect(0,0,w,bar);c.fillRect(0,h-bar,w,bar);
  const head=h*.098;
  const labelBackdrop=c.createLinearGradient(0,0,Math.min(w*.95,440*unit),0);
  labelBackdrop.addColorStop(0,'#030d1ed9');
  labelBackdrop.addColorStop(.67,'#030d1eab');
  labelBackdrop.addColorStop(1,'#030d1e00');
  c.fillStyle=labelBackdrop;
  c.fillRect(0,head-22*unit,w,65*unit);
  c.fillStyle=gold;c.fillRect(left,head-unit*12,3*unit,24*unit);
  const prologue=launch && s.stage===0 && era===1;
  const ending=s.stage===17 && !launch && ['daysLater','farewell','sunset','lastGate','jumpHome','home','credits','seedling'].includes(cut);
  const location=prologue?'PROLOGUE   赤岩海岸':ending?'EPILOGUE   帰る場所':
    stageNumber(s.stage)+'   '+(launch?chapter.base:levels[s.stage].name);
  text(c,location,left+12*unit,head,19*unit,white,'left',w*.56);
  const record=cut==='empty' && s.stage===5?'logistics':cut;
  const detail=recordingLabels[record]??(ending?'赤岩海岸':prologue?'飛行訓練':launch?chapter.task:'作戦記録');
  text(c,years[era]+' 年    /    '+detail,left+12*unit,head+26*unit,14*unit,white,'left',w*.81);
  const box=skipBox(w,h);
  trim(c,box.x,box.y,box.w,box.h,'#071427ca',6);
  text(c,s.log?'L   ログを閉じる':s.paused?'Enter   再開':'Enter   スキップ',box.x+box.w/2,box.y+box.h/2,box.w*.111,white,'center');
  const width=mobile?w*.94:Math.min(w*.86,738*u);
  const x=(w-width)/2;
  const ht=(mobile?(line.length>39?156:114):line.length>56?117:96)*unit;
  const y=h*.936-ht;
  if(!s.log && who){
  c.save();
  c.globalAlpha=outro*(reduced?1:smooth(-.18,.1,dt));
  trim(c,x,y,width,ht,'rgba(4,14,31,.91)',11*unit);
  const icon=mobile?80*unit:76*unit;
  patch(c,x+8*unit,y+(ht-icon)/2,icon/80,who,t);
  const start=x+icon+23*unit;
  const nameY=y+21*unit;
  text(c,who,start,nameY,15*unit,accent);
  const meterX=start+(who.length*15+12)*unit;
  c.fillStyle=accent;
  for(let j=0;j<18;j++){
    const peak=2+Math.abs(Math.sin(j*7.3)*Math.cos(11*t-j))*(j>12?5:13);
    c.fillRect(meterX+j*3.75*unit,nameY-unit*peak/2,unit*1.9,unit*peak);
  }
  if(who==='レン' && (s.stage>7 || (s.stage===7 && cut==='number'))){
    text(c,pilotId,x+width-18*unit,nameY,14*unit,accent,'right');
  }
  const available=x+width-start-13*unit;
  const font=Math.max(12,(mobile?19:18)*unit);
  const lines=wrapText(line,Math.max(12,Math.floor(available/font)));
  const row=(ht-37*unit)/lines.length;
  lines.forEach((part,i)=>text(c,part,start,y+32*unit+row*(i+.5),Math.min(font,row*.86),white,'left',available));
  c.restore();
  c.fillStyle='#637d9966';c.fillRect(x,y+ht,width,2*unit);
  c.fillStyle=accent;c.fillRect(x,y+ht,width*p,2*unit);
  for(const end of s.ends.slice(0,-1)){
    c.fillStyle=navy;c.fillRect(x+width*end/s.duration,y+ht,3*unit,2*unit);
  }
  }
  if(!s.paused && !s.log && who)filmControls(c);
  if(s.log){
    drawLog(c,s);
  }else if(s.paused){
    c.globalAlpha=1;
    c.fillStyle='rgba(3,10,24,.62)';c.fillRect(0,0,w,h);
    text(c,'一時停止',w/2,h*.43,33*unit,white,'center');
    text(c,'P  再開　　 M  '+(muted?'音を出す':'消音')+'　　 Esc  タイトルへ',w/2,h*.54,15*unit,ice,'center');
  }else if(!reduced){
    const black=1-smooth(0,.38,s.elapsed);
    c.fillStyle='rgba(1,6,17,'+black+')';c.fillRect(0,0,w,h);
  }
  c.restore();
}

export function nextBox(w:number,h:number){
  const mobile=w/h<1.15,unit=Math.min(w/(mobile?560:960),h/560);
  return {x:w*(mobile?.079:.064),y:h*.749,w:mobile?w*.83:Math.min(360*unit,w*.83),h:Math.min(h*.115,Math.max(44,48*unit))};
}

export function reportButtons(w:number,h:number,lost:boolean){
  const main=nextBox(w,h);
  const width=w/h<1.15?w*.83:w*.46;
  const secondary=[
    ...(lost?[]:[{code:'KeyV',label:'V  通信を再生'}]),
    {code:'KeyR',label:lost?'R  最初から':'R  再挑戦'},
    {code:'Escape',label:'Esc  タイトルへ'}
  ];
  return [{...main,label:'Enter',code:'Enter'},...secondary.map(({label,code},i)=>({
    label,code,x:main.x+width*i/secondary.length,y:h*.881,
    w:width/secondary.length-w*.009,h:h*.089
  }))];
}

const tips:Record<DamageSource,string>={
  beam:'回転レーザーは左右で旋回速度を変えて避けます。',
  wave:'衝撃波の高さから上か下に離れましょう。',
  iris:'防衛リングが届く前に上下で隙間に入りましょう。',
  missile:'追尾弾が届く直前にShiftで回転できます。',
  pulse:'敵の弾に当たりました。直前にShiftで回転できます。',
  trace:'追跡弾は一発ごとに狙い直します。最後の弾まで同じ方向に動きましょう。',
  burst:'連射を受けました。最後の弾が通り過ぎるまで移動しましょう。',
  fan:'拡散弾に当たりました。弾の列と直角に動きましょう。',
  orbit:'母船の環状弾に被弾。輪の中央を抜けてから移動しましょう。',
  collision:'敵機に衝突。すれ違う直前に回転で避けられます。',
  wall:'壁に衝突。矢印の方向に移動しましょう。',
  rock:'岩に衝突。岩は２発で壊せます。',
  passage:'赤い帯で被弾。２本の帯の間を通りましょう。',
  disk:'円形の範囲攻撃で被弾。円の外まで移動しましょう。',
  band:'赤い帯で被弾。回転では防げません。帯の外に移動しましょう。'
};

export function drawDebrief(c:Pen,m:Mission,elapsed:number,reduced:boolean,record:boolean,opened:boolean){
  const {width:w,height:h}=c.canvas,compact=w/h<1.15;
  const u=Math.min(w/(compact?560:960),h/560);
  const lost=m.state==='defeat',accent=lost?'#ff967d':gold;
  const t=reduced?5:elapsed,step=smooth(0,.52,t);
  const box=nextBox(w,h),x=box.x;
  const width=compact?w*.83:w*.46;
  const fade=c.createLinearGradient(0,0,compact?w:width*1.59,0);
  fade.addColorStop(0,'#020a18f7');fade.addColorStop(.62,'#031127de');fade.addColorStop(1,compact?'#06102399':'#02071600');
  c.save();
  c.fillStyle=fade;c.fillRect(0,0,w,h);
  c.translate((step-1)*29*u,0);
  const next=levels[m.level.id+1];
  text(c,stageNumber(m.level.id)+'    /    '+m.level.name,x,h*.131,17*u,ice);
  text(c,lost?'撃墜されました':'任務完了',x-2*u,h*.222,46*u,lost?accent:white,'left',width);
  const report=lost?tips[m.defeatedBy??'pulse']:chapters[m.level.id].finding;
  text(c,report,x,h*.302,Math.max(12,16*u),slate,'left',width);
  c.fillStyle='#a5cce156';c.fillRect(x,h*.365,width,u);
  c.fillStyle=accent;c.fillRect(x,h*.365,width*.19,2*u);
  const tally=Math.round(smooth(.05,.84,t)*m.points);
  text(c,tally.toLocaleString('ja-JP')+' 点',x,h*.455,39*u,accent);
  if(!lost && record && t>.8) text(c,'自己ベスト',x+width,h*.465,15*u,gold,'right');
  const stats=[['撃破',m.kills+' 機'],['リング',m.gateHits+' / 4'],['命中率',Math.round(100*m.landed/Math.max(m.fired,1))+' %'],
    lost?['再開時の点数',m.checkpoint.points.toLocaleString('ja-JP')+' 点']:
    m.level.id===1?['壁の解除',m.relays+' 回']:m.level.id===8?['岩の破壊',m.rocks+' 個']:['残り耐久',String(m.health)]];
  stats.forEach(([title,value],i)=>{
    c.globalAlpha=smooth(.11+i*.09,.35+i*.09,t);
    text(c,title!,x+width*i*.25,h*.561,Math.max(11,13*u),slate,'left',width*.245);
    text(c,value!,x+width*i*.25,h*.608,17*u,white);
  });
  c.globalAlpha=1;
  if(lost){
    const place=m.core?'GAIA CORE　'+years[m.checkpoint.core!.era]+' 年':area(m.level,m.sector,m.route,m.checkpoint.era??m.pilot.era);
    text(c,'再開地点　'+place,x,h*.703,16*u,ice,'left',width);
  }else if(next) text(c,(opened?'解放　':'次の任務　')+stageNumber(next.id)+'  '+next.name,x,h*.703,16*u,ice);
  trim(c,x,box.y,box.w,box.h,accent,9*u);
  text(c,'Enter',x+17*u,box.y+box.h/2,14*u,navy);
  text(c,lost?'この区間から再開':'ステージ選択へ',x+box.w*.54,box.y+box.h/2,Math.max(13,17*u),navy,'center');
  text(c,'›',x+box.w-22*u,box.y+box.h*.43,28*u,navy,'center');
  for(const button of reportButtons(w,h,lost).slice(1)){
    const {x,y,w:bw,h:bh,label}=button;
    trim(c,x,y,bw,bh,'#8fbeed18',5*u);
    text(c,label,x+bw/2,y+bh/2,Math.max(11,13*u),white,'center',bw*.91);
  }
  c.restore();
}
