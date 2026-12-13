import { guidance, relayPosition, type Route } from './course';
import { boss, missionGate, sweepRadius, type Controls, type Mission } from './mission';

// Fly the demonstration with the same directional and action buttons as a player.
// This function cannot move the plane, change hit points or skip encounters.
export function demonstration(route:Route) {
  let held:Controls|undefined;
  return (m:Mission):Controls=>{
    // Short key presses, not frame-perfect corrections.
    if(held && m.ticks%10!==0) return held;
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
    if(band && !band.fired && band.fireAt-f.elapsed<.64) {
      const current=band.vertical?f.x:f.y;
      const home=band.vertical?0:7;
      const side=Math.abs(current-band.center)<.8 ? Math.sign(home-band.center)||1 : Math.sign(current-band.center);
      const safe=band.center+side*(sweepRadius+1.65);
      // Steer away from the marked lane even if the core remains inside it.
      const target=Math.abs(safe-home)>(band.vertical?8:5)?band.center-side*(sweepRadius+1.65):safe;
      if(band.vertical) x=target;
      else y=target;
    }
    const risk=m.shots.some(s=>!s.friendly && s.arrival-f.elapsed<.23 && Math.hypot(s.endX-f.x,s.endY-f.y)<2.5);
    const axis=(v:number)=>Math.abs(v)<.19?0:Math.sign(v);
    held={dx:axis(x-f.x),dy:axis(y-f.y),fire:true,roll:risk};
    return held;
  };
}
