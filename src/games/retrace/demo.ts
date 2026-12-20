import { coreAim, orbitalSpeed, wrap, type Core } from './core';
import { escapeTarget, inSweep } from './barrage';
import { guidance, relayPosition, type Route } from './course';
import { boss, missionGate, rollCooldown, rollDuration, tickRate, type Controls, type Mission } from './mission';
import { isClassic } from './levels';
import { steer } from './flight';

function orbitControls(c:Core):Controls{
  const aim=coreAim(c);
  let dx=aim.delta<-.08?-1:aim.delta>.18?1:0;
  let height=aim.y,roll=false;
  for(const h of c.threats){
    if(h.spent)continue;
    const remaining=h.impact-c.time;
    if(h.kind==='beam' && remaining<1.05)dx=wrap(c.angle+orbitalSpeed*remaining-h.angle)<0?-1:1;
    if(h.kind==='wave' && remaining<1.1)height=h.y+(h.y>0?-8:8);
    if(h.kind==='iris' && remaining<1.24)height=h.y;
    roll=h.kind==='missile' && remaining<.45;
  }
  return {dx,dy:Math.abs(height-c.height)<1?0:Math.sign(height-c.height),fire:true,roll};
}

// While the roll is cooling down, predict the next short key press against
// the incoming straight lines. Keep following obstacle guidance when possible.
function avoidImpact(m:Mission,input:Controls):Controls{
  const f=m.pilot,age=f.elapsed-m.rollAt;
  const rolling=age<rollDuration || (input.roll && age>=rollCooldown);
  const duration=10/tickRate;
  const rounds=rolling?[]:m.shots.filter(s=>!s.friendly && s.arrival-f.elapsed<duration+.05);
  const rocks=m.enemies.filter(e=>e.pattern==='rock' && e.depth<24);
  if(!rocks.length && !rounds.length)return input;
  const best={...input},next={...f};
  let cost=Infinity;
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    let score=(dx-input.dx)**2+(dy-input.dy)**2;
    next.x=f.x;next.y=f.y;
    steer(next,duration,dx,dy,rolling?16:11.5);
    if(m.sweep && !m.sweep.fired && inSweep(m.sweep,next))score+=60;
    for(const target of rocks){
      const r=Math.hypot(target.x-next.x,target.y-next.y);
      if(r<3.7)score+=14*(4-r);
    }
    for(const p of rounds){
      const k=Math.min(1,(p.arrival-f.elapsed)/duration);
      const r=Math.hypot(p.endX-f.x-(next.x-f.x)*k,p.endY-f.y-(next.y-f.y)*k);
      if(r<1.59)score+=8*(1.88-r);
    }
    if(score<cost){cost=score;best.dx=dx;best.dy=dy;}
  }
  return best;
}

// Fly the demonstration with the same directional and action buttons as a player.
// This function cannot move the plane, change hit points or skip encounters.
export function demonstration(route:Route) {
  let held:Controls|undefined;
  return (m:Mission):Controls=>{
    // Short key presses, not frame-perfect corrections.
    if(held && m.ticks%10!==0) return held;
    if(m.core)return held=orbitControls(m.core);
    const f=m.pilot;
    const gate=missionGate(m), wall=m.level.walls[m.route][m.nextWall];
    const enemy=boss(m)??m.enemies.find(e=>e.hp>0);
    let x=enemy?.x??0, y=enemy?.y??7;
    if(wall && wall.time-f.elapsed<1.55) {
      const tryRelay=wall.relay && wall.time-f.elapsed>.55;
      ({x,y}=tryRelay?relayPosition(wall):guidance(wall));
    }
    if(gate && gate.depth<89){
      x=m.sector===0 ? (route==='coast'?-5:5) : gate.x;
      y=gate.y;
    }
    const band=m.sweep;
    if(band && !band.fired && band.fireAt-f.elapsed<(band.shape==='passage'?.94:.64)) {
      const safe=escapeTarget(band,f);
      // Prefer the marked lane over the weak point as ignition approaches.
      // A ten-tick key press can overshoot a perfectly safe margin. Hold
      // the safe axis until the blast has fired and track on the other.
      if(!inSweep(band,f)){
        if(band.shape==='disk'||band.vertical)x=f.x;
        if(band.shape==='disk'||!band.vertical)y=f.y;
      }else if(band.shape==='disk') {x=safe.x;y=safe.y;}
      else if(band.vertical) x=safe.x;
      else y=safe.y;
    }
    const risk=m.shots.some(s=>!s.friendly && s.arrival-f.elapsed<.23 && Math.hypot(s.endX-f.x,s.endY-f.y)<2.5);
    const axis=(v:number)=>Math.abs(v)<.19?0:Math.sign(v);
    held={dx:axis(x-f.x),dy:axis(y-f.y),fire:true,roll:risk};
    if(!isClassic(m.level.id))held=avoidImpact(m,held);
    return held;
  };
}
