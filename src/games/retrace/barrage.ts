import type { Pattern } from './course';
import type { Field } from './levels';

export type ShotStyle='pulse'|'burst'|'fan'|'orbit'|'trace';
export type Round={delay:number; dx:number; dy:number; travel:number; style:ShotStyle};
export type Salvo={originX:number; originY:number; start:number; rounds:Round[]};
type Emitter={pattern:Pattern|'boss'; slot:number; volley:number; originX:number};

// Coordinates are offsets from a snapshot of the pilot at the first shot.
// A delay moves the emitter, never the target. All rounds fly straight.
export function roundsFor(e:Emitter,field:Field,phase:number,ace:boolean):Round[]{
  const rounds:Round[]=[];
  const direction=e.volley%2===0?1:-1;
  const shot=(style:ShotStyle,dx:number,dy:number,travel:number,delay=0)=>{
    rounds.push({style,dx,dy,travel:travel*(ace?.86:1),delay});
  };
  switch(e.pattern){
    case 'vee':
      // The leader introduces a single aimed shot before the flanks fire.
      shot('pulse',0,0,1.33);
      if(ace && !e.slot) for(const s of [-1,1]) shot('pulse',s*3.8,0,1.33);
      break;
    case 'sweep': {
      // The pair rake the horizontal line in opposite directions.
      const side=(Math.sign(e.originX)||1)*(e.slot===0?1:-1);
      for(let i=-1;i<=1;i++) shot('burst',-i*side*3.2,0,1.12,(i+1)*.14);
      break;
    }
    case 'pursuit':
      for(let i=0;i<(ace?4:3);i++) shot('burst',0,0,.98,i*.155);
      break;
    case 'ambush':
      // Each flanker fires a sloping fan, leaving room above or below.
      for(const i of [-1,0,1]) shot('fan',3.2*i,(e.slot?-1:1)*2.2*i,1.22);
      break;
    case 'sentry':
      shot('fan',0,0,1.32);
      for(const s of [-1,1]){
        const vertical=(e.slot+e.volley)%2===0;
        shot('fan',vertical?0:s*3.15,vertical?s*3.15:0,1.32);
      }
      break;
    case 'boss': {
      const travel=1.26-.08*phase;
      if(field==='crossing'){
        // A fan, then a second pass across the other axis.
        const count=phase===0?1:2;
        for(let i=-count;i<=count;i++){
          shot('fan',direction>0?i*3.45:0,direction>0?0:i*3.1,travel);
        }
        if(phase===2) for(const s of [-1,1]) shot('burst',s*2.45,s*2.45*direction,travel,.31);
      }else if(field==='polar'){
        // Sweeping diagonal pairs from the two power units.
        for(let i=-1;i<=1;i++){
          shot('burst',i*3.32,i*2.48*direction,travel,(i+1)*.17);
          if(phase>0 && i!==0) shot('fan',i*3.32,-i*2.48*direction,travel,(i+1)*.17);
        }
        if(phase===2) shot('burst',0,0,travel,.51);
      }else{
        // The carrier leaves a safe eye at the centre. Later phases fill
        // it only after the outer ring has passed.
        const count=6+phase*2;
        for(let i=0;i<count;i++){
          const angle=(i+e.volley*.5)*2*Math.PI/count;
          shot('orbit',Math.cos(angle)*4.6,Math.sin(angle)*4.2,travel,phase===2?i*.045:0);
        }
        if(phase>0) shot('burst',0,0,travel,phase===1?.39:.63);
      }
      break;
    }
  }
  return rounds;
}

export type Sweep={
  vertical:boolean; center:number; fireAt:number; fired:boolean;
  // No special shape means the original solid band.
} & ({shape?:'passage'}|{shape:'disk';centerY:number});
export const sweepRadius=2.25;
export const corridorHalfWidth=2.45;
export const diskRadius=3.85;

export function inSweep(band:Sweep,p:{x:number;y:number}){
  if(band.shape==='disk') return Math.hypot(p.x-band.center,p.y-band.centerY)<diskRadius;
  const distance=Math.abs((band.vertical?p.x:p.y)-band.center);
  return band.shape==='passage'?distance>corridorHalfWidth:distance<sweepRadius;
}

// An arrow must never lead into a wall of the flight envelope. Try both
// exits, including the shorter vertical path when near the rim of a disk.
type Position={x:number;y:number};
export function escapeTarget(band:Sweep,p:Position):Position {
  if(band.shape==='passage'){
    return band.vertical?{x:band.center,y:p.y}:{x:p.x,y:band.center};
  }
  if(band.shape==='disk'){
    if(!inSweep(band,p)) return p;
    const r=diskRadius+.64;
    const dx=Math.sqrt(r*r-(p.y-band.centerY)**2);
    const dy=Math.sqrt(r*r-(p.x-band.center)**2);
    const x=exitOnAxis(p.x,band.center,dx,0,8);
    const y=exitOnAxis(p.y,band.centerY,dy,7,5);
    return Math.abs(x-p.x)<=Math.abs(y-p.y)?{x,y:p.y}:{x:p.x,y};
  }
  const r=sweepRadius+1.05;
  return band.vertical?{x:exitOnAxis(p.x,band.center,r,0,8),y:p.y}
    :{x:p.x,y:exitOnAxis(p.y,band.center,r,7,5)};
}

function exitOnAxis(current:number,center:number,r:number,home:number,range:number){
  const sign=Math.sign(current-center)||Math.sign(home-center)||1;
  const nearest=center+sign*r;
  return Math.abs(nearest-home)<=range?nearest:center-sign*r;
}

// The safe lane can always be reached before ignition, even from a corner.
export function fieldAttack(field:Field,phase:number,index:number,time:number,ace:boolean,
  predicted:{x:number;y:number},pilot:{x:number;y:number}):Sweep{
  const vertical=(phase+index)%2===0;
  const delay=ace?.97:1.22;
  const base={vertical,fireAt:time+delay,fired:false};
  if(field==='polar' && index%2===0){
    const center=vertical?Math.max(-3,Math.min(3,predicted.x)):Math.max(5,Math.min(9,predicted.y));
    return {...base,shape:'passage',center,fireAt:time+delay+.21};
  }
  if(field==='moon' && index%2===0){
    return {...base,shape:'disk',center:pilot.x,centerY:pilot.y};
  }
  return {...base,center:vertical?predicted.x:predicted.y};
}
