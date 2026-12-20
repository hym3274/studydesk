import { chapters, type Line } from './dialogue';
import type { StageId } from './levels';
export { chapters, type Speaker } from './dialogue';

export type SequenceKind='launch'|'return';
export type Sequence={
  kind:SequenceKind; stage:StageId; origin:number; elapsed:number; duration:number; log:boolean;
  lines:readonly Line[]; ends:number[]; index:number; paused:boolean;
};

export function sequence(stage:StageId,kind:SequenceKind,origin=stage<8?1:2):Sequence{
  const chapter=chapters[stage][kind];
  // Classic bosses follow the pilot's actual route. An optional ring can
  // leave the team in another year, so cross back *after* the battle.
  const bridge=kind==='return' && (stage===1 && origin!==1 || stage===8 && origin!==2);
  const lines:readonly Line[]=bridge?[['','','returnGate',2.8],...chapter]:chapter;
  let duration=.35;
  const ends=lines.map(([,text,,seconds])=>duration+=seconds??Math.max(2.6,.94+text.length*.13));
  return {stage,origin,kind,lines,ends,duration:duration+.42,index:0,elapsed:0,paused:false,log:false};
}

export function stepSequence(scene:Sequence,dt:number){
  if(!scene.paused && !scene.log){
    scene.elapsed=Math.min(scene.duration,scene.elapsed+dt);
    while(scene.index<scene.lines.length-1 && scene.elapsed>=scene.ends[scene.index]!) scene.index++;
  }
  return scene.elapsed>=scene.duration;
}

export function seekLine(scene:Sequence,delta:-1|1){
  const index=scene.index+delta;
  if(index>=scene.lines.length){
    if(!scene.log)scene.elapsed=scene.duration;
    return;
  }
  scene.index=Math.max(0,index);
  scene.elapsed=lineStart(scene);
}

export function lineStart(scene:Sequence){
  return scene.index===0?.35:scene.ends[scene.index-1]!;
}

export const revealTime=5.8;
export function eventEra(scene:Sequence){
  const cut=shotOf(scene);
  if(cut==='returnGate' && (scene.stage===1||scene.stage===8))return scene.origin;
  if(cut==='comparison')return shotTime(scene)<2.1?0:2;
  if(cut==='empty'||cut==='flooded')return 2;
  if(cut==='observatory'||cut==='sea'||cut==='lift'||cut==='pursuit'||cut==='returnGate')return 0;
  if(cut==='home'||cut==='credits')return 1;
  if(scene.stage<8)return 1;
  return 2;
}

// The same diagram appears during the plan, each changeover and the release.
// Its status is derived from the current shot so rewind and archive playback
// have no dependencies on mutable progress or the player's optional gates.
export function lifeSupport(s:Sequence){
  const cut=shotOf(s);
  if(cut==='networkSafe')return 'released';
  if(s.stage===15 && cut==='network')return 'local';
  if(s.stage===14 && cut==='power' && s.lines[s.index-1]?.[2]!=='power')return 'power';
  if(s.stage===14 && cut==='network')return 'plan';
}

export const pilotId='RN-017';
export const shotOf=(s:Sequence)=>s.lines[s.index]![2];
export function shotTime(scene:Sequence){
  let first=scene.index;
  while(first>0 && scene.lines[first-1]![2]===shotOf(scene))first--;
  return Math.max(0,scene.elapsed-(scene.ends[first-1]??.35));
}

export function shotLength(s:Sequence){
  let end=s.index;
  while(end+1<s.lines.length && s.lines[end+1]![2]===shotOf(s))end++;
  let first=s.index;
  while(first>0 && s.lines[first-1]![2]===shotOf(s))first--;
  return s.ends[end]!-(s.ends[first-1]??.35);
}

// Continuity across the last two sorties: the approach starts with a closed
// bulkhead, the boss releases it, and Ren proceeds through that same opening.
// A value of 0 is the start of the playable approach and 1 is its boss.
export function exterior(s:Sequence,reduce:boolean){
  if(s.stage!==16 && (s.stage!==17||s.kind!=='launch'))return;
  const p=reduce?.5:Math.min(1,shotTime(s)/shotLength(s));
  const through=(start:number,end:number)=>({travel:start+(end-start)*p,open:1});
  switch(shotOf(s)){
    case 'citadel':return {travel:-.19*(1-p),open:0};
    case 'lost':return {travel:1+.03*p,open:reduce?1:Math.min(1,shotTime(s)/7)};
    case 'detour':return through(1.03,1.06);
    case 'alone':return s.stage===16?through(1.06,1.09):through(1.09,1.17);
    case 'ingress':return through(1.17,1.25);
    case 'refusal':return through(1.25,1.45);
  }
}

export function transportAge(s:Sequence,reduce:boolean){
  const cut=shotOf(s);
  if(cut==='earthTransfer')return reduce?28:s.elapsed-.35;
  return cut==='transport'?(reduce?6:shotTime(s)):0;
}

// A replay can show a recording from another mission. Actors on the runway,
// trains near the camera and moving gates are scoped to those shots.
export function filmSetting(s:Sequence,reduce:boolean){
  const cut=shotOf(s),age=shotTime(s);
  const approach=exterior(s,reduce);
  const street=cut==='traffic'||cut==='empty'||cut==='logistics';
  let location=s.stage;
  if(['home','lastGate','jumpHome','credits','farewell'].includes(cut))location=0;
  if(cut==='lunarGate')location=8;
  if(cut==='logistics')location=5;
  if(cut==='farSide'||cut==='operations'||cut==='plan')location=9;
  if(cut==='empty'&&s.stage===11||cut==='daysLater'||cut==='seedling'||cut==='power')location=12;
  if(cut==='power' && s.stage===17 && age>=11)location=15;
  if(approach)location=16;
  const orbital=location===7&&s.kind==='return';
  let time=orbital?55:age;
  if(location===14)time=cut==='switchyard'?(reduce?4:age):0;
  if(location===10)time=transportAge(s,reduce);
  return {location,time,sector:orbital?3:0,approach,street};
}

export function signalLayout(aspect:number){
  const narrow=aspect<1.1;
  return {narrow,x:narrow?.5:.666,y:narrow?.551:.456};
}
export function signalAge(scene:Sequence){
  if(shotOf(scene)==='number'||shotOf(scene)==='identity')return shotTime(scene);
}
