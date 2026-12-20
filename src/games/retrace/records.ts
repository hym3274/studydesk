import { lifeSupport, shotOf, shotTime, type Sequence } from './story';
type Pen=CanvasRenderingContext2D;
const light='#d6ecf7',blue='#73e3fc',gold='#fbcc78',red='#ff876f';
const panel='#031324ee';

function label(c:Pen,s:string,x:number,y:number,size=15,color=light,align:CanvasTextAlign='left',max=500){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
  c.font='bold '+size+'px "Noto Sans JP",sans-serif';c.fillText(s,x,y,max);
}
function path(c:Pen,color:string,...points:number[][]){
  c.fillStyle=color;c.beginPath();
  for(const [x,y] of points)c.lineTo(x!,y!);
  c.closePath();c.fill();
}
function plane(c:Pen,x:number,y:number,r:number,large:boolean,color:string){
  c.save();c.translate(x,y);c.scale(r,r);
  if(large){
    // The frontal view of the first large drone has three lenses and
    // swept X-shaped outriggers. Use that silhouette in all four records.
    c.fillStyle=color;c.fillRect(-34,-2.4,68,4.8);
    for(const s of [-1,1]){
      for(const v of [-1,1]){
        path(c,color,[14*s,v*1],[19*s,v*4],[29*s,v*12],[33*s,v*11],[24*s,v*1.8]);
      }
    }
    for(const [x,r] of [[-16,4.9],[0,10.7],[16,4.9]] as const){
      c.fillStyle=color;c.beginPath();c.arc(x,0,r,0,Math.PI*2);c.fill();
      c.fillStyle='#aaa397';c.beginPath();c.arc(x,0,r*.42,0,Math.PI*2);c.fill();
    }
  }else{
    path(c,color,[0,-16],[3,-5],[13,5],[13,7],[4,6],[7,13],[0,10],[-7,13],[-4,6],[-13,7],[-13,5],[-3,-5]);
  }
  c.restore();
}

// One low-resolution observation negative. Display exactly the same frame
// at the first debrief and in the two later archive comparisons.
let original:HTMLCanvasElement|undefined;
function photograph(){
  if(original)return original;
  const image=document.createElement('canvas');image.width=300;image.height=141;
  const c=image.getContext('2d')!;
  const sky=c.createLinearGradient(0,0,0,100);
  sky.addColorStop(0,'#676769');sky.addColorStop(1,'#efe6d4');
  c.fillStyle=sky;c.fillRect(0,0,300,100);
  c.fillStyle='#9c9587';c.fillRect(0,99,300,42);
  for(let i=0;i<132;i++){
    c.fillStyle=i%2?'#ece0cc':'#64605b';
    c.fillRect(i*137%299,100+i*13%41,2+i%14,1);
  }
  path(c,'#7a7265',[0,59],[25,50],[40,92],[63,85],[80,107],[120,112],[0,126]);
  path(c,'#534e49',[0,75],[16,61],[38,107],[56,115],[78,117],[0,139]);
  path(c,'#877d70',[300,42],[268,61],[257,86],[236,89],[225,102],[210,105],[300,119]);
  c.save();c.translate(141,43);c.rotate(-.16);
  plane(c,0,0,.93,true,'#272725');plane(c,-44,29,.58,false,'#292827');plane(c,49,41,.7,false,'#212222');
  c.restore();
  // Deterministic grain and horizontal scan lines, independent of event time.
  for(let i=0;i<3850;i++){
    c.fillStyle=i%2?'#fff4dd2c':'#120e0b28';
    c.fillRect(Math.floor(Math.sin(i*71.71)*148+150),Math.floor(Math.cos(i*45.27)*70+70),1,1);
  }
  c.fillStyle='#1a101523';
  for(let y=1;y<141;y+=2)c.fillRect(0,y,300,1);
  for(const x of [12,288])for(const y of [11,130]){
    c.fillStyle='#faf4de';c.fillRect(x,y,x>150?-10:10,1);c.fillRect(x,y,1,y>70?-6:6);
  }
  original=image;
  return image;
}

export function drawRecord(c:Pen,s:Sequence,reduced:boolean){
  const status=lifeSupport(s);
  const cut=shotOf(s),t=reduced?10:shotTime(s);
  const {width:w,height:h}=c.canvas;
  c.save();
  c.translate(w*.5,h*.455);
  const u=Math.min(w/610,h/607);
  c.scale(u,u);
  const plate=(name:string)=>{
    c.fillStyle=panel;c.fillRect(-251,-124,502,248);
    c.fillStyle=blue;c.fillRect(-251,-124,5,28);
    label(c,name,-231,-102,14,blue);
    c.fillStyle='#67829e88';c.fillRect(-231,-83,462,1);
  };
  if(cut==='identity'){
    // Keep the recovered photograph next to RN-017 while the archive
    // explains the identifier. Leave the aircraft scan visible on small screens.
    if(w/h>=1.1){
      const width=Math.min(w*.184,h*.295);
      c.resetTransform();
      const left=w*.079,top=h*.57;
      c.drawImage(photograph(),left,top,width,width*.47);
      c.strokeStyle=blue;c.lineWidth=1;c.strokeRect(left,top,width,width*.47);
    }
  }else if(cut==='archive'){
    plate('RE:TRACE　／　派遣記録の照合');
    c.imageSmoothingEnabled=false;
    c.drawImage(photograph(),-229,-63,156,74);
    label(c,'赤岩海岸　旧観測所',-151,33,14,light,'center');
    c.fillStyle='#327089';c.fillRect(-46,-50,2,94);
    const rows=[['1997','観測所が３機を撮影'],['2047','２機が帰還　写真を照合'],['2187','同じ写真の原本を確認']] as const;
    for(const [i,[year,what]] of rows.entries()){
      const y=-50+i*46;
      const active=t>.51*i;
      c.fillStyle=active?blue:'#327089';
      c.fillRect(-49,y-4,8,8);
      label(c,year,-29,y,18,active?gold:light);
      label(c,what,37,y,15,light);
    }
    label(c,'過去への無人機の派遣を停止',0,91,18,blue,'center');
  }else if(cut==='photo'){
    const compare=s.stage===13;
    plate(compare?'赤岩海岸　旧観測所　/　保存記録':'赤岩海岸　旧観測所　/　1997 年');
    c.imageSmoothingEnabled=false;
    if(compare){
      // Both archives contain this very same photograph. The visit during
      // mission 14 is never treated as the moment it was taken.
      const image=photograph();
      for(const side of [-1,1]){
        const x=side*117;
        c.drawImage(image,x-111,-68,222,104);
        label(c,side<0?'2047 年　帰還時の資料':'2187 年　保存されていた原本',x,53,14,light,'center');
      }
      const incident=s.index>=3;
      const note=incident?'施設の損壊は無人機の派遣前から記録されていた':'1997 年に撮影　　戦闘機 2 機と大型機 1 機が一致';
      label(c,note,0,84,15,gold,'center');
    }else{
      c.drawImage(photograph(),-229,-67,333,157);
      label(c,'観測写真',121,-51,16,gold);
      label(c,'戦闘機　2',121,-6,15);
      label(c,'大型機　1',121,23,15);
      label(c,'1997',121,77,26);
    }
  }else if(cut==='match'){
    // The comparison is an inset. Keep the actual line of parked aircraft
    // and the eye and outriggers of the central machine unobstructed.
    c.resetTransform();
    const small=w/h<1.1,k=Math.min(w/(small?570:980),h/548);
    c.translate(w*.048,h*(small?.245:.224));c.scale(k,k);
    c.fillStyle=panel;c.fillRect(0,0,163,104);
    c.fillStyle=blue;c.fillRect(0,0,4,21);
    label(c,'赤岩海岸　機体記録',12,14,14,blue);
    c.drawImage(photograph(),0,0,300,89,5,28,153,46);
    c.fillStyle=blue;c.fillRect(5,28+(reduced?22:t*27%46),153,1.2);
    label(c,t<1.25?'照合中':'機体形状が一致',82,89,14,gold,'center');
  }else if(status){
    const safe=status==='released',powered=status!=='plan',local=status==='local'||safe;
    plate('居住区　／　'+(safe?'切離し結果':local?'地域制御に移行':powered?'独立電源に移行':'切替計画'));
    const systems=[
      ['独立電源', '電力', powered?'供給中':'接続準備',powered],
      ['地域制御', '水・空気', local?'稼働中':'切替待ち',local],
      ['環境修復', '植林・水処理', '稼働を継続',true],
      ['GAIA中枢','軍事指令',safe?'切離し完了':'接続中',false]
    ] as const;
    for(const [i,[name,destination,caption,on]] of systems.entries()){
      const y=-56+i*46,off=i===3&&safe;
      const tint=i===3?red:on?blue:gold;
      label(c,name,-225,y,17,light);
      c.strokeStyle=tint;c.lineWidth=2;
      c.setLineDash(on||i===3?[]:[5,4]);
      c.beginPath();c.moveTo(-133,y);c.lineTo(-112,y);
      if(off){c.lineTo(-94,y-12);c.moveTo(-94,y);}
      c.lineTo(-73,y);c.stroke();c.setLineDash([]);
      if(!off)path(c,tint,[-67,y],[-76,y+4],[-76,y-4]);
      label(c,destination,-54,y,16,light);
      c.fillStyle=tint+'24';c.fillRect(79,y-15,151,30);
      label(c,caption,154,y,16,tint,'center');
    }
  }else if(cut==='theft'){
    const y=.366*h/u;
    c.fillStyle=panel;c.fillRect(-254,y-22,508,59);
    c.fillStyle=red;c.fillRect(-254,y-22,4,59);
    label(c,'月面実験区画　／　監視映像',-237,y-6,13,blue);
    label(c,'GAIA回収機がリングの試作機と設計データを搬出',-237,y+17,18,light);
    const blink=reduced||Math.floor(t*2)%2===0;
    if(blink){
      c.fillStyle=red;c.beginPath();c.arc(234,y-6,4.6,0,Math.PI*2);c.fill();
    }
  }else if(cut==='observatory'){
    label(c,'飛行記録　1997 年　赤岩海岸・旧観測所',0,122,16,light,'center');
  }else if(cut==='lunarTransfer'||cut==='earthTransfer'){
    const earth=cut==='earthTransfer';
    c.translate(0,h*.267/u);
    c.scale(.78,.78);
    plate('軌道輸送船　／　航路');
    const x=(reverse:boolean)=>reverse?-150:150;
    const p=Math.min(1,t/3.9);
    c.strokeStyle='#648ca8';c.lineWidth=1.5;c.beginPath();
    c.moveTo(-150,18);c.quadraticCurveTo(0,-94,150,18);c.stroke();
    for(const m of [false,true]){
      const xx=x(earth===m);
      c.fillStyle=m?'#aab3c1':'#478ab0';c.beginPath();c.arc(xx,18,m?13:35,0,Math.PI*2);c.fill();
      label(c,m?'月':'地球',xx,85,18,light,'center');
    }
    const xx=-150+300*p,yy=18-224*p*(1-p);
    path(c,gold,[xx+11,yy],[xx-10,yy-6],[xx-7,yy],[xx-10,yy+6]);
  }else if(cut==='credits'){
    c.fillStyle='rgba(1,8,20,.75)';c.fillRect(-w/u,-h/u,2*w/u,2*h/u);
    label(c,'RE:TRACE',0,-48,74,light,'center');
    label(c,'REN     /     NAGI     /     YUI',0,43,16,blue,'center');
    label(c,'FLIGHT RECORD    01 — 18',0,88,13,gold,'center');
  }
  c.restore();
}
