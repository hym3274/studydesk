import type { Mission } from './mission';

export const years = ['1997','2047','2187'];
const course = [[0,7],[-5,10],[5,5],[3,11],[-6,4],[0,8]] as const;
export const radius = 3.25;
export const interval = 5;
// The final dive starts only when the surveillance craft emerges from the
// second chase gate, however long the player has spent on either shield.
export function descentAge(m?:Mission){
  return m?.level.id===11 && m.phase===2?Math.max(0,m.pilot.elapsed-m.phaseAt):0;
}

// Entry is a presentation cue only. The same envelope drives the exhaust,
// cockpit shake, lower edge of the HUD and the engine, with no heat penalty.
export function reentryHeat(m?:Mission){
  if(m?.level.id!==11)return 0;
  const heat=(age:number,width:number)=>Math.max(0,1-(age/width)**2)**2;
  const t=m.pilot.elapsed;
  return (m.route==='coast'?.55*heat(t-23,8):0)+.28*heat(t-54,10)+heat(descentAge(m)-3,3);
}
// Four bars per leg at 192 BPM. Integrate the launch impulse analytically so the
// world and the ring cover the same ground, including on slow frames.
export const speed = 54;
const impulseTime = 1.35;
const extra = 24;
export const initial = () => ({ x:0, y:7, roll:0, pitch:0, elapsed:0, passed:0, hits:0, era:0, lastHit:false });
export type Flight = ReturnType<typeof initial>;
export function motion(f:Flight) {
  const since = f.elapsed - f.passed * interval;
  const launched = f.lastHit || f.passed === 0;
  const remaining = launched ? Math.max(0,1-since/impulseTime) : 0;
  const pending = extra * remaining**3;
  return {
    distance: f.elapsed*speed + (f.hits+1)*extra - pending,
    boost: remaining**2,
    toGate: Math.max(0,(interval-since)*speed+pending)
  };
}
export function target(f: Flight) {
  const point = course[f.passed];
  return point && { x:point[0], y:point[1], distance:motion(f).toGate };
}

export function passedGate(f:Flight) {
  const point=course[f.passed-1];
  if(!point) return;
  const z=motion(f).distance - f.passed*interval*speed - (f.hits+Number(!f.lastHit))*extra;
  return z<15 ? {x:point[0],y:point[1],z} : undefined;
}
export function steer(f: Flight, dt: number, dx: number, dy: number, rate: number) {
  const movement = dt * rate / Math.max(1,Math.hypot(dx,dy));
  f.x = Math.min(8, Math.max(-8, f.x + dx*movement));
  f.y = Math.min(12, Math.max(2, f.y + dy*movement));
  const blend = 1-Math.exp(-9*dt);
  f.roll += (-dx*.62-f.roll)*blend;
  f.pitch += (dy*.26-f.pitch)*blend;
}

export function step(f: Flight, dt: number, dx: number, dy: number) {
  if (!target(f)) return;
  // Stop at the portal plane even if a slow frame straddles the crossing.
  const boundary=(f.passed+1)*interval;
  const end=Math.min(boundary,f.elapsed+dt);
  steer(f,end-f.elapsed,dx,dy,8);
  f.elapsed=end;
  const gate = target(f)!;
  if (gate.distance > 0) return;
  f.lastHit = Math.hypot(gate.x-f.x,gate.y-f.y) <= radius;
  f.passed++;
  if (f.lastHit) {
    f.hits++;
    f.era = (f.era+1)%years.length;
  }
}
