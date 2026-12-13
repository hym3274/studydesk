import { motion, target, years, type Flight } from './flight';
import { eraAt, type Field } from './levels';
import { distanceAt, forkX, sectorTime, type Route } from './course';
import { escapeDepth, missionGate, type Mission } from './mission';

export type Destination={
  field:Field; era:number; sector:number; route:Route; phase:number;
  time:number; distance:number; x:number; y:number; key:string;
};
export type Transit={
  from:number; to:number; duration:number; elapsed:number;
  hit:boolean; reduced:boolean;
  reverse:boolean; previousSector:number;
};

export function destination(f:Flight,m?:Mission,route:Route=m?.route??'coast',practice:Field='crossing'):Destination {
  const field=m?.level.field??practice;
  const sector=m?Math.min(4,m.sector+1):0;
  const chasing=m?.sector===4;
  const phase=chasing?m.phase+1:0;
  const era=m?eraAt(m.level,sector,phase):(f.era+1)%years.length;
  // Mount the preview camera at the ring's actual world coordinates. A chase
  // ring can open anywhere along the route, depending on when the core breaks.
  const time=m?(chasing?m.warpAt:sector*sectorTime):f.elapsed;
  const distance=m?(chasing?m.distance+escapeDepth(m):distanceAt(time)):motion(f).distance+motion(f).toGate;
  const gate=m?missionGate(m):target(f);
  const x=m?.sector===0?(route==='coast'?-forkX:forkX):gate?.x??0;
  const y=gate?.y??7;
  const key=[field,sector,phase,route,era,m?'flight':f.passed].join('/');
  return {field,sector,route,era,phase,time,distance,x,y,key};
}

export function approaching(m:Mission) {
  if(Number.isFinite(m.warpAt)) return escapeDepth(m);
  return missionGate(m)?.depth??Infinity;
}

export function beginTransit(from:number,f:Flight,previousSector:number,hit:boolean,reduced:boolean):Transit {
  const to=f.era;
  if(from===to) throw new Error('同じ時代には転移できません');
  const duration=reduced?.52:hit?2.5:1.875;
  return {from,to,duration,elapsed:0,hit,reduced,reverse:to<from,previousSector};
}

export function smooth(a:number,b:number,value:number) {
  const s=Math.min(1,Math.max(0,(value-a)/(b-a)));
  return s*s*(3-2*s);
}

// The dial uses whole decades between the known dates. Keep the unknown launch
// and arrival digits as X, just as they are shown during flight.
export function dateAt(tr:Transit,p:number) {
  const endpoints=[1990,2040,2187];
  if(p<=.21) return years[tr.from]!;
  if(p>=.75) return years[tr.to]!;
  const progress=smooth(.21,.75,p);
  const a=endpoints[tr.from]!,b=endpoints[tr.to]!;
  const decade=Math.round((a*(1-progress)+b*progress)/10)*10;
  if((b>a && decade<=a)||(b<a && decade>=a)) return years[tr.from]!;
  if((b>a && decade>=b)||(b<a && decade<=b)) return years[tr.to]!;
  return String(decade);
}

export function drawTransit(c:CanvasRenderingContext2D,tr:Transit) {
  const w=c.canvas.width,h=c.canvas.height;
  const p=tr.elapsed/tr.duration;
  const open=smooth(0,.17,p)*(1-smooth(.76,1,p));
  c.save();
  if(tr.reduced) {
    c.fillStyle='rgba(7,20,43,'+Math.sin(Math.PI*p)*.84+')';
    c.fillRect(0,0,w,h);
    c.restore();
    return;
  }

  const u=Math.min(w/810,h/510);
  const bh=h*.083*open;
  c.fillStyle='rgba(1,5,16,.94)';
  c.fillRect(0,0,w,bh);
  c.fillRect(0,h-bh,w,bh);
  const flash=Math.max(0,1-Math.abs(p-.874)/.119);
  if(flash){
    c.fillStyle='rgba(177,248,255,'+flash*flash*.5+')';
    c.fillRect(0,bh,w,h-bh*2);
  }
  c.globalAlpha=open;
  c.textBaseline='middle';
  c.textAlign='center';
  c.fillStyle='white';
  c.shadowColor='rgb(0,15,36)';
  c.shadowBlur=6*u;
  const shift=smooth(.21,.75,p)*(tr.reverse?-1:1)*40;
  const middle=w/2;
  const center=h*.825;
  c.translate(middle,center);
  for(let j=-20;j<=20;j++){
    const k=j+Math.floor(shift);
    const x=(k-shift)*10*u;
    const d=Math.min(1,Math.abs(x)/(181*u));
    if(d<.25 || d>=1) continue;
    c.globalAlpha=open*(1-d)*(1-d)*1.7;
    c.fillStyle=k%5?'white':'rgb(79,235,255)';
    const len=(k%5?6:18)*u;
    c.fillRect(x,-len/2,(k%5?1:2)*u,len);
  }
  c.globalAlpha=open;
  c.fillStyle='white';
  c.font='italic 900 '+(34*u)+'px Arial, sans-serif';
  c.fillText(dateAt(tr,p),0,0);
  c.font='bold '+(14*u)+'px "Noto Sans JP", sans-serif';
  c.fillStyle='rgb(146,240,255)';
  c.fillText(years[tr.from]+'　　 →　　 '+years[tr.to],0,h*.126);
  c.restore();
}
