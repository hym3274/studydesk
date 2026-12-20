import type { StageId } from './levels';
import type { Pattern } from './course';
import type { Round } from './barrage';

// A phase describes an actual firing pattern, the heavy attack, and any
// escorts launched from the boss. The three classic battles keep their old AI.
type Salvo='fan'|'rail'|'cross'|'circle'|'spiral'|'triple'|'rake';
type Barrier='band'|'disk'|'passage';
type Attack=readonly [Salvo,Barrier,Pattern?];
type Encounter={
  speed:number;span:number;climb:number;
  phases:readonly [Attack,Attack,Attack];
};
function profile(speed:number,span:number,climb:number,a:Attack,b:Attack,c:Attack):Encounter{
  return {speed,span,climb,phases:[a,b,c]};
}
const profiles:Partial<Record<StageId,Encounter>>={
  2:profile(1.01,6,2,['fan','band','sweep'],['rake','passage'],['cross','band','ambush']),
  3:profile(.69,4,2,['rail','band','vee'],['fan','passage','sentry'],['cross','disk','vee']),
  4:profile(.81,5,2.45,['circle','band'],['spiral','passage'],['circle','band']),
  5:profile(.65,5.8,1.7,['fan','disk','sweep'],['circle','band','ambush'],['rake','passage','vee']),
  6:profile(.92,4.7,3.2,['cross','band','sentry'],['rake','disk','vee'],['rail','passage','sweep']),
  7:profile(1.07,6.4,2.96,['rake','band','sentry'],['fan','disk'],['spiral','passage','sentry']),
  9:profile(.89,5.8,2.78,['fan','disk','vee'],['rail','band','rock'],['circle','disk']),
  10:profile(.75,5.5,2.1,['rail','band','sentry'],['cross','passage'],['circle','disk']),
  11:profile(.98,5.19,3.3,['rake','band','sweep'],['fan','band'],['spiral','disk']),
  12:profile(1.18,6,1.92,['rake','passage'],['rail','band','pursuit'],['cross','disk','sentry']),
  13:profile(1.22,5.4,2.67,['rail','disk','pursuit'],['triple','band'],['circle','disk','ambush']),
  14:profile(.92,4.92,3.4,['rail','band','sentry'],['fan','passage'],['spiral','band']),
  15:profile(.88,5.8,3.25,['circle','disk','vee'],['fan','band'],['triple','passage','sweep']),
  16:profile(.97,5.3,2.93,['rail','band','vee'],['fan','passage','pursuit'],['spiral','disk','ambush']),
  17:profile(.76,4.74,2.82,['cross','passage','sentry'],['spiral','disk'],['triple','band','sweep'])
};

export function encounter(stage:StageId,phase:number){
  return profiles[stage]?.phases[phase];
}

// These flight lines are continuous in phase time. Lead indicators and the
// heavy attack predictor sample the same curve as the damageable centre.
function formation(stage:StageId,phase:number,a:number){
  const s=Math.sin(a),c=Math.cos(a);
  switch(stage){
    case 2: // Leave each city traffic lane only after a short hold.
      return {x:s*(1.32-.32*s*s),y:.52*Math.sin(a*1.6)+.38*s};
    case 3: // The loaded hauler sinks on each turn, then gains altitude.
      return {x:s,y:.61*Math.cos(2*a)-.31*Math.cos(a*.4)};
    case 4: // One wide orbit; the return pass banks the other way.
      return {x:s,y:phase===1?-c:c};
    case 5: // Stay close to the water and pop up to deploy escorts.
      return {x:.91*s,y:1.62*((1-c)*.5)**3-.84};
    case 6: // Cross the research district in a shallow figure eight.
      return {x:s,y:.82*Math.sin(2*a)};
    case 7: // Climb past each relay and keep turning around its axis.
      return {x:.83*s,y:.97*Math.sin(a*.68+phase*.6)};
    case 9: // A sentry scans from side to side without leaving its post.
      return {x:s*(.62+.38*Math.cos(.34*a)),y:.87*Math.sin(1.32*a)};
    case 10: // Hold high over the cargo lane, diving to recover a payload.
      return {x:.87*s,y:.75-1.65*((1-c)*.5)**2};
    case 11: // The last pass dives towards Earth and levels below the pilot.
      return {x:.93*s,y:phase===2?.45*Math.sin(1.55*a)+.51*Math.cos(Math.min(a*.59,Math.PI)):
        .88*Math.cos(.9*a)};
    case 12: // Close each approach in turn, then sweep the full street.
      return {x:.88*s*(1.35-.35*s*s),y:.78*Math.sin(a*.83+phase)};
    case 13: // Flank, then reverse across the pilot's previous flight line.
      return {x:.79*s+.21*Math.sin(1.92*a),y:.9*Math.sin(a*1.06+.92)};
    case 14: // Vertical climbs along the pylons alternate with low passes.
      return {x:.91*s,y:Math.sin(1.54*a+phase*.55)};
    case 15: // Gradually open and close the orbit over the forest canopy.
      return {x:s*(.74+.26*Math.cos(.47*a)),y:c*(.79+.21*Math.sin(.47*a))};
    case 16: // Reverse over the wall and slip back under the escort line.
      return {x:.9*s,y:.73*Math.sin(1.61*a)+.25*c};
    default: // The guardian protects a narrower opening with each retreat.
      return {x:s*(1-phase*.085),y:.79*Math.sin(1.72*a+phase*.85)+.18*c};
  }
}

// Keep combat calls short, actionable and independent of optional gates.
// Date-specific activity is reserved for the guaranteed final pursuit.
const calls:Partial<Record<StageId,readonly [string,string,string]>>={
  2:['止まったら中央を狙え！','横から順に撃ってくるぞ。','左右からも敵機！'],
  3:['輸送機の中央を狙え！','護衛が前に出てくるぞ。','交差する弾に注意！'],
  4:['旋回してる。少し先を狙え！','今度は逆回りだ。','輪のあとにもう一発来る！'],
  5:['海面すれすれまで下がるぞ。','両側から小型機！','母機の正面に護衛機！'],
  6:['交差する弾に注意！','横に撃ち分けてくるぞ。','研究所の上で食い止めるぞ！'],
  7:['中継機の中央を狙え！','扇状に広がるぞ。','渦のあとに直撃弾！'],
  9:['護衛の奥に防衛機！','岩が来る。撃ち砕け！','輪を抜けても次が来る！'],
  10:['回収母機が急降下するぞ。','赤い帯の隙間を抜けろ！','母機の中央を狙え！'],
  11:['横に撃ってくる。高度を変えろ！','弾が斜めに広がるぞ。','監視機が降下する。追うぞ！'],
  12:['封鎖機が横切るぞ！','追撃機が来るぞ。','入口の上に護衛機！'],
  13:['速いぞ。進路の先を狙え！','扇状の弾が三回続くぞ。','護衛が左右から来るぞ！'],
  14:['上下に動く。先を狙え！','扇状の弾に注意！','発射間隔が短くなった！'],
  15:['監視機が前に出たぞ。','斜めに撃ってくるぞ。','三回撃つまで気を抜くな！'],
  16:['護衛隊の奥を狙え！','追撃機が回り込むぞ。','左右からも来るぞ！'],
  17:['中央の発光部を狙って。','円の外に逃げて。','三回続けて撃ってくるわ。']
};
export function bossCall(stage:StageId,phase:number){
  return calls[stage]?.[phase];
}

export function bossManeuver(stage:StageId,phase:number,t:number,ace:boolean){
  const battle=profiles[stage];
  if(!battle)return;
  const speed=(battle.speed+.094*phase)*(ace?1.09:1);
  const a=t*speed,span=stage%2===0?-battle.span:battle.span;
  const p=formation(stage,phase,a);
  const x=span*p.x;
  const y=7+battle.climb*p.y*(1-Math.exp(-2.35*t));
  // Bank into the turn even when the path pauses or reverses early.
  const dx=span*(formation(stage,phase,a+speed*.02).x-p.x);
  return {x,y,coreX:0,coreY:0,bank:-.45*Math.atan(dx*6)};
}

export function bossSalvo(style:Salvo,phase:number,volley:number,ace:boolean):Round[]{
  const travel=(1.32-.07*phase)*(ace?.88:1);
  const side=volley%2===0?1:-1;
  const shots:Round[]=[];
  const shot=(dx:number,dy:number,delay=0,type:Round['style']='fan')=>{
    shots.push({style:type,dx,dy,travel,delay});
  };
  switch(style){
    case 'rail':
      for(let i=0;i<3+phase;i++)shot(0,0,i*.135,'burst');
      if(phase>0)for(const s of [-1,1])shot(s*4,0,.5);
      break;
    case 'rake':
      for(let i=-2;i<=2;i++)shot(i*3.2*side,0,.113*(i+2),'burst');
      if(phase>0)shot(0,side*3.55,.52);
      break;
    case 'fan':
      for(let i=-2;i<=2;i++)shot(i*3.18,i*side*1.39);
      if(phase>0)for(const s of [-1,1])shot(s*3.1,-s*side*2.73,.37);
      break;
    case 'triple':
      for(let i=0;i<3;i++){
        const a=(i-1)*side*.85;
        for(const j of [-1,0,1])shot(3.55*j*Math.cos(a),3.55*j*Math.sin(a),i*.32);
      }
      break;
    case 'cross':
      shot(0,0);
      for(const s of [-1,1]){
        shot(3.88*s,0);shot(0,3.66*s);
        if(phase>0)shot(s*2.91,side*s*2.91,.39);
      }
      break;
    case 'circle':case 'spiral':{
      const count=7+phase*2;
      for(let i=0;i<count;i++){
        const angle=(i+volley*.79)*Math.PI*2/count;
        const r=style==='circle'?4.33:2.64+i*.32;
        shot(r*Math.cos(angle),r*Math.sin(angle),style==='circle'?0:.052*i,'orbit');
      }
      if(phase===2)shot(0,0,.69,'burst');
      break;
    }
  }
  // emitRounds consumes the front of the queue. Never let a delayed side
  // shot block the rest of a simultaneous cross or the tail of a burst.
  return shots.sort((a,b)=>a.delay-b.delay);
}
