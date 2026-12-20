import type { Controls, Cue } from './mission';

export const orbitRadius=66;
export const tau=Math.PI*2;
export const openingTime=7;
export const shutdownTime=8;
export const transitTime=3.6;
export const altitudeLimit=13;
export const beamWidth=.21;
export const waveHeight=4.8;
// Both the 3D aperture and the HUD use this half-height. A held direction
// can cross the gap in 0.79 s, leaving time to react to the safe indication.
export const irisGap=5.2;
const climbSpeed=13.2;
export const orbitRoll=.8;
export const orbitCooldown=2;
export const evadePrompt=orbitRoll-.05;
const missileLock=orbitRoll+.02;
export const orbitalSpeed=.19;
const turnSpeed=.56;
const turnDamping=9;
const missileRange=6.4;
export const wrap=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r));
export function orbitPoint(angle:number,height:number,radius=orbitRadius){
  return {x:radius*Math.sin(angle),y:height,z:radius*Math.cos(angle)};
}

// The same position is used for the actual escort, gun muzzle and HUD tag.
// Nagi enters from a side lock, then attacks on the far half of the orbit.
export function wingPosition(c:Core){
  const shutdown=c.phase==='shutdown'||c.phase==='clear';
  const arrival=c.phase==='reinforcement'?Math.min(1,c.age/4.6):1;
  const f=arrival*arrival*(3-2*arrival);
  const exit=shutdown?Math.min(1,c.age/5.7):0;
  const k=exit*exit*(3-2*exit);
  const opposite=Math.PI-1.07+.31*Math.sin((c.time-(shutdown?c.age:0))*.38);
  const angle=c.angle+(.37+(opposite-.37)*f)*(1-k)+.046*k;
  const height=(c.height+5+(18-c.height)*f)*(1-k)+(c.height+1.3)*k;
  const radius=(31+11*f)*(1-k)+(orbitRadius-.7)*k;
  return {position:orbitPoint(angle,height,radius),angle};
}

// Lead craft and their two staggered V formations share the same motion
// in the world and the ally markers. They stay outside the pilot's approach.
export function supportPosition(c:Core,i:number){
  const side=i%2?1:-1,row=i>>1;
  const ending=c.phase==='shutdown'||c.phase==='clear';
  const age=c.phase==='reinforcement'?c.age:8;
  const u=Math.max(0,Math.min(1,(age-2.54-.24*row)/2.52));
  const f=u*u*(3-2*u);
  const t=c.time-(ending?c.age:0);
  const a=side*(.45+(1.55+.26*Math.sin(t*.54+side)-row*.14)*f);
  const y=(i%4<2?-1:1)*(14+row*2.1)+(1-f)*36;
  const angle=c.angle+a;
  // Peel away in pairs as the chamber loses power. Move them out of frame
  // before hiding the formation so they don't vanish during the pullback.
  const departure=ending?Math.max(0,Math.min(1,(c.age-1-.29*row)/3.2)):0;
  const lift=departure*departure*(3-2*departure);
  const position=orbitPoint(angle,y+lift*(y<0?-74:62),46-2.5*row+3*Math.sin(t+i)+20*lift);
  return {angle,position,visible:u>0 && departure<1};
}

export type Phase='entry'|'shield'|'chase'|'reinforcement'|'heart'|'shutdown'|'clear';
type HazardKind='beam'|'wave'|'missile'|'iris';
export type Hazard={kind:HazardKind;angle:number;y:number;born:number;impact:number;spent:boolean;preferred?:-1|1};
export type Device={angle:number;y:number;hp:number};
export type CoreCheckpoint={phase:'shield'|'chase'|'heart';era:number;hp:number;angle:number;height:number};
export type Core={
  phase:Phase;age:number;time:number;angle:number;height:number;velocity:number;
  era:number;hp:number;devices:Device[];threats:Hazard[];nextThreat:number;pattern:number;
  transit?:{age:number;to:number};checkpoint:CoreCheckpoint;
  sealed?:{index:number;at:number};
  collapse?:{at:number;position:ReturnType<typeof orbitPoint>};
  nextShot:number;roll:number;sign:number;safeUntil:number;flash:number;
  beam?:{from:ReturnType<typeof orbitPoint>;to:ReturnType<typeof orbitPoint>;at:number;hit:boolean};
};
export const shieldHP=18;
export const coreMax=660;
export const shieldFloor=510;
export const outpostFloor=375;
export const chaseFloor=240;
export const deviceOrbit=19;
export const deviceAngles=[0,1,2,3,4,5].map(i=>tau*i/6);
export function coreStart(save?:CoreCheckpoint):Core{
  const checkpoint=save??{phase:'shield',era:2,hp:coreMax,angle:0,height:0};
  return {
    ...checkpoint,phase:save?checkpoint.phase:'entry',time:0,age:0,velocity:0,checkpoint,
    devices:checkpoint.phase==='shield'?deviceAngles.map((angle,i)=>({angle,y:[0,8,-7,6,-9,1][i]!,hp:shieldHP})):[],
    threats:[],pattern:0,nextThreat:5,nextShot:0,roll:-10,sign:1,safeUntil:2,flash:-10
  };
}

// The six detached guards stay destroyed. In the Pacific and the offshore
// facility, openings rotate with the armour on the same damaged core.
export const portRadius=10.22;
export const sightAngle=.48;
export function vents(c:Core){
  if(c.phase!=='chase')return [];
  const age=c.age-(c.transit?.age??0);
  const pacific=c.era===0;
  const spin=pacific?.39*age+.46*Math.sin(.67*age):.04*age+.94*Math.sin(age*.65);
  const angle=c.checkpoint.angle+spin;
  const count=pacific?2:3;
  const lift=pacific?.51:.77;
  return Array.from({length:count},(_,i)=>({
    index:i,sealed:i===c.sealed?.index,
    angle:angle+i*tau/count,
    y:6.5*Math.sin(age*lift+i*tau/count)
  }));
}

export function coreAim(c:Core){
  // The cannons point inward. Elevation moves the firing plane. The HUD and
  // hit test use the very same world target, independent of camera FOV.
  const ports=vents(c);
  const nearest=<P extends {angle:number}>(list:P[])=>list.reduce<P|undefined>(
    (best,d)=>!best||Math.abs(wrap(d.angle-c.angle))<Math.abs(wrap(best.angle-c.angle))?d:best,undefined);
  const device=nearest(c.devices.filter(d=>d.hp>0));
  const port=nearest(ports.filter(p=>!p.sealed));
  const focus=device??port;
  const delta=focus?wrap(focus.angle-c.angle):0;
  const y=focus?.y??(c.phase==='heart'?7*Math.sin(c.age*.55):4.7*Math.sin(c.age*.36));
  const lock=Math.abs(delta)<sightAngle && Math.abs(y-c.height)<(focus?3.5:4.2);
  const distance=device?deviceOrbit:port?portRadius:8;
  return {device,ports,port,delta,y,lock,target:orbitPoint(c.angle+delta,y*.55,distance)};
}

export function dangerAt(h:Hazard,angle:number,y:number){
  const da=Math.abs(wrap(angle-h.angle));
  const dy=Math.abs(y-h.y);
  switch(h.kind){
    case 'beam':return da<beamWidth;
    case 'wave':return dy<waveHeight;
    case 'iris':return dy>irisGap;
    case 'missile':return Math.hypot(da*orbitRadius,dy)<missileRange;
  }
}

// Predict where the craft will coast if the pilot releases the keys now.
// Integrate the same exponential damping as coreTick. The margin also
// covers one fixed-tick rounding error in the moment of impact.
export function avoidance(c:Core,h:Hazard){
  const left=Math.max(0,h.impact-c.time);
  const offset=c.height-h.y;
  if(h.kind==='wave'){
    const clearance=waveHeight+.4;
    const higher=h.y+clearance<altitudeLimit;
    const lower=h.y-clearance>-altitudeLimit;
    const preferred=h.preferred??(h.y<=0?1:-1);
    const up=higher && (!lower || (Math.abs(offset)>.5?offset>0:preferred>0));
    return {safe:Math.abs(offset)>clearance,direction:up?1:-1};
  }
  if(h.kind==='iris')return {safe:Math.abs(offset)<irisGap-.26,direction:offset>0?-1:1};
  const coast=c.velocity*turnSpeed*(1-Math.exp(-turnDamping*left))/turnDamping;
  const delta=wrap(c.angle+orbitalSpeed*left+coast-h.angle);
  // At the centre, rounding errors and tiny amounts of drift must not
  // reverse the arrow. Once the pilot turns, take the nearer exit.
  const direction=Math.abs(delta)<.02?h.preferred??1:delta<0?-1:1;
  if(h.kind==='beam')return {safe:Math.abs(delta)>beamWidth+.028,direction};
  // Allow for impact occurring one simulation tick after its target time.
  const clear=left<missileLock-.03 && Math.hypot(delta*orbitRadius,offset)>missileRange+.75;
  const rolling=h.impact-c.roll<orbitRoll-.02;
  return {safe:clear||rolling,direction,rolling};
}

// The visual pulse and the two low notes share one clock. At 192 BPM
// every other beat is accented in the finale. The last pulses slow down.
export function pulsePosition(c:Core){
  if(c.phase==='shutdown'||c.phase==='clear')return Math.log1p(c.age*.44)/.44;
  return c.phase==='heart'?c.age/.625:c.time/1.25;
}

export function phaseTime(c:Core){
  return c.phase==='entry'?openingTime:c.phase==='reinforcement'?8:c.phase==='shutdown'?shutdownTime:0;
}
export function skipCoreIntro(c:Core){
  if(c.phase==='entry'||c.phase==='reinforcement') c.age=phaseTime(c);
}
function setPhase(c:Core,phase:Phase){
  c.phase=phase;c.age=0;c.threats=[];c.nextThreat=phase==='shield'?6:3;
  c.pattern=0;c.safeUntil=c.time+2;
  c.sealed=undefined;
  c.collapse=undefined;
  if(phase!=='shutdown')c.beam=undefined;
  if(phase==='shield'||phase==='heart'||phase==='chase'){
    c.checkpoint={phase,angle:c.angle,height:c.height,era:c.era,hp:c.hp};
  }
}
// Plain attacks teach one axis at a time. After Nagi arrives, pairs share
// a deadline but never demand conflicting moves on the same axis.
const patterns={
  shield:['wave','beam','missile','iris','beam','wave'],
  pacific:['wave','beam','wave','missile','beam','iris'],
  outpost:['missile','iris','beam','iris','missile','wave'],
  heart:['iris','beam','missile','cross','beam','cage','missile','wave']
} as const;
function warn(c:Core,ace:boolean,cues:Cue[]){
  const list=c.phase==='heart'?patterns.heart:c.phase==='shield'?patterns.shield:
    c.era===0?patterns.pacific:patterns.outpost;
  const attack=list[c.pattern%list.length]!;
  const pair=attack==='cross'||attack==='cage';
  const lead=(pair?2.14:attack==='iris'?2.1:attack==='missile'?1.6:1.44)*(ace?.88:1);
  // Prefer the weak point's side when the two exits are equally close.
  // Freeze this choice before the target moves or a shutter closes.
  const aim=coreAim(c);
  function add(kind:HazardKind){
    const y=kind==='iris'?Math.sin(c.time*3.4)*7:c.height;
    const h:Hazard={kind,angle:c.angle+orbitalSpeed*lead,y,born:c.time,impact:c.time+lead,spent:false};
    if(kind==='beam')h.preferred=aim.delta<0?-1:1;
    if(kind==='wave')h.preferred=aim.y<c.height?-1:1;
    c.threats.push(h);
  }
  if(pair){
    add(attack==='cross'?'wave':'iris');
    add('beam');
  }else add(attack);
  c.pattern++;
  const spacing=c.phase==='heart'?1.87:c.phase==='chase'?2.42:3.15;
  c.nextThreat=c.age+Math.max(lead+.22,spacing*(ace?.86:1));
  cues.push('warn');
}
export type Strike=HazardKind;
export const strikeDamage=(kind:Strike)=>kind==='missile'?1:2;
// One fixed tick. Only an accepted trigger pull can remove a hit point.
export function coreTick(c:Core,input:Controls,dt:number,ace:boolean,cues:Cue[],hull=Infinity){
  const result={fired:false,hit:false,broken:false,damage:undefined as Strike|undefined};
  c.time+=dt;
  c.age+=dt;
  if(c.transit){
    c.transit.age+=dt;
    if(c.transit.age>=transitTime){
      c.era=c.transit.to;
      c.transit=undefined;
      setPhase(c,c.era===2?'reinforcement':'chase');
      cues.push('gate');
    }
    return result;
  }
  if(c.phase==='shutdown'||c.phase==='clear'){
    if(c.age>=shutdownTime)c.phase='clear';
    return result;
  }
  if(c.phase==='entry'||c.phase==='reinforcement'){
    if(c.age>=phaseTime(c)) setPhase(c,c.phase==='entry'?'shield':'heart');
    return result;
  }
  if(input.roll && c.time-c.roll>=orbitCooldown){
    c.sign=input.dx<0?-1:1;c.roll=c.time;cues.push('roll');
  }
  c.velocity+=(input.dx-c.velocity)*(1-Math.exp(-dt*turnDamping));
  c.angle=wrap(c.angle+dt*(orbitalSpeed+turnSpeed*c.velocity));
  c.height=Math.max(-altitudeLimit,Math.min(altitudeLimit,c.height+input.dy*dt*climbSpeed));
  if(c.age>=c.nextThreat)warn(c,ace,cues);
  for(const h of c.threats){
    if(h.kind==='missile' && h.impact-c.time>missileLock) {
      h.y+=(c.height-h.y)*dt*4;
      h.angle+=wrap(c.angle+orbitalSpeed*(h.impact-c.time)-h.angle)*dt*4;
    }
    if(c.time>=h.impact&&!h.spent){
      h.spent=true;cues.push('blast');
      if(c.time>=c.safeUntil && dangerAt(h,c.angle,c.height) && !(h.kind==='missile'&&c.time-c.roll<orbitRoll)){
        result.damage=h.kind;c.safeUntil=c.time+1.1;
      }
    }
  }
  if(c.threats.length && c.threats[0]!.impact<c.time-.38)c.threats.shift();
  // Resolve the incoming hit first. A destroyed fighter cannot fire, heal
  // from a device or trigger the victory sequence on the same tick.
  if(result.damage && hull<=strikeDamage(result.damage))return result;
  if(!input.fire||c.time<c.nextShot)return result;
  c.nextShot=c.time+.14;result.fired=true;cues.push('fire');
  const a=coreAim(c);
  c.beam={from:orbitPoint(c.angle,c.height),to:a.lock?a.target:orbitPoint(c.angle,c.height*.55,8),at:c.time,hit:a.lock};
  if(!a.lock)return result;
  result.hit=true;c.flash=c.time;cues.push('hit');
  if(a.device){
    if(--a.device.hp===0){
      c.collapse={at:c.time,position:a.target};
      result.broken=true;cues.push('break');
    }
    return result;
  }
  c.hp--;
  if(c.hp===0){
    setPhase(c,'shutdown');cues.push('break');
  }else{
    const to=c.hp===shieldFloor?0:c.hp===outpostFloor?1:c.hp===chaseFloor?2:undefined;
    if(to!==undefined){
      c.transit={age:0,to};c.threats=[];c.beam=undefined;cues.push('escape');
    }else if(a.port){
      // A damaged shutter closes. Only the last one locks, so there is
      // always another exposed flank and no wait for a timed opening.
      const damage=(c.era===0?shieldFloor:outpostFloor)-c.hp;
      if(damage%(c.era===0?45:27)===0){
        c.sealed={index:a.port.index,at:c.time};
        c.collapse={at:c.time,position:a.target};
        cues.push('break');
      }
    }
  }
  return result;
}
