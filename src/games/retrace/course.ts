import { speed } from './flight';

export type Route = 'coast' | 'ridge';
export type Point = { x: number; y: number; depth: number };
export const sectorTime = 15;
export const bossTime = 4 * sectorTime;
export const forkX = 5.2;
export const gateTargets = [
  { x: forkX, y: 7 }, { x: -4, y: 7 }, { x: 4, y: 10 }, { x: 0, y: 6 }
] as const;

// Course features are placed by musical time. The map and collision simulation
// share a distance axis; each 12-bar sector starts with the same acceleration.
export function distanceAt(t: number) {
  const sector = Math.min(4, Math.floor(t / sectorTime));
  const remaining = Math.max(0, 1 - (t - sector * sectorTime) / 1.35);
  return t * speed + 24 * (sector + 1 - remaining ** 3);
}

export type Knot = [seconds: number, x: number, height: number];
const canyon: Knot[] = [
  [0,0,0], [2,0,0], [4.8,43,4], [8.6,-34,0], [11.9,27,5], [14.4,0,0], [15,0,0]
];
const coast: Knot[] = [
  [18,-58,0], [20.4,-26,0], [23.3,-26,0], [26.8,-82,0], [29.9,0,0]
];
const ridge: Knot[] = [
  [18.4,77,34], [21.4,22,19], [24.5,90,31], [27.3,45,18], [29.9,0,0]
];
const port: Knot[] = [
  [30,0,0], [33,-48,0], [36.1,24,0], [39,24,0], [42,-42,0], [45,0,0],
  [49,66,80], [52.5,-15,106], [55.3,-58,84], [59.8,0,0], [60,0,0]
];

export function makePath(knots: Knot[]) {
  const points = knots.map(([time,x,h])=>({ d:distanceAt(time), x,h }));
  const end = distanceAt(bossTime);
  // Sample once per metre. Large scenery batches use this table too.
  const xs = new Float32Array(end+1), ys = new Float32Array(end+1);
  let i = 0;
  for (let d=0; d<=end; d++) {
    while (d > points[i+1]!.d) i++;
    const a=points[i]!, b=points[i+1]!;
    const u=(d-a.d)/(b.d-a.d);
    const ease=u*u*(3-2*u);
    xs[d]=a.x+(b.x-a.x)*ease;
    ys[d]=a.h+(b.h-a.h)*ease;
  }
  function sample(data: Float32Array, d: number) {
    if (d<=0 || d>=end) return 0;
    const n=Math.floor(d);
    return data[n]!+(d-n)*(data[n+1]!-data[n]!);
  }
  const x=(d:number)=>d>end ? 23*(1-Math.cos((d-end)*.008)) : sample(xs,d);
  const y=(d:number)=>sample(ys,d);
  const yaw=(d:number)=>Math.atan2(x(d-6)-x(d+6),12);
  const pitch=(d:number)=>Math.atan2(y(d+6)-y(d-6),12);
  return {x,y,yaw,pitch};
}
export const paths = {
  coast: makePath([...canyon,...coast,...port]),
  ridge: makePath([...canyon,...ridge,...port]),
};
export type Path = typeof paths.coast;

export type Restriction = 'left'|'right'|'up'|'down';
export type Wall = { time:number; direction:Restriction; limit:number; distance:number; relay:boolean };
export function wall(time:number,direction:Restriction,limit:number,relay=false):Wall {
  return {time,direction,limit,distance:distanceAt(time),relay};
}
export function relayPosition(w:Wall) {
  const side=Math.floor(w.time)%2===0?1:-1;
  switch(w.direction){
    case 'up': return {x:side*3,y:Math.max(3,w.limit-3.1)};
    case 'down': return {x:side*3,y:Math.min(11,w.limit+3.1)};
    case 'right': return {x:w.limit-3.4,y:7+side*2};
    case 'left': return {x:w.limit+3.4,y:7+side*2};
  }
}
const first = [wall(6.9,'right',-1), wall(11.8,'up',7.4)];
const shared = [
  wall(33.9,'left',-.6),wall(37.9,'down',6.3),wall(42.2,'right',1.4),
  wall(49.9,'up',8.7),wall(53.6,'left',-1.1),wall(57.4,'down',6.1)
];
export const walls = {
  coast:[...first,wall(18.9,'down',5.4),wall(22.65,'right',1),wall(26.7,'left',-1.4),...shared],
  ridge:[...first,wall(18.9,'up',9.2),wall(22.65,'left',-1),wall(26.7,'right',1.4),...shared]
};
export const directions = {
  left:'左に避けて！', right:'右に避けて！', up:'上を通って！', down:'下を通って！'
};

export function safe(w:Wall,x:number,y:number) {
  switch(w.direction){
    case 'left':return x<=w.limit;
    case 'right':return x>=w.limit;
    case 'up':return y>=w.limit;
    case 'down':return y<=w.limit;
  }
}

export function guidance(w:Wall) {
  const x = w.direction==='left' ? -5 : w.direction==='right' ? 5 : 0;
  const y = w.direction==='up' ? 10.6 : w.direction==='down' ? 3.5 : 7;
  return {x,y};
}

export type Pattern = 'vee'|'sweep'|'pursuit'|'ambush'|'sentry'|'rock';
export type Wave = { at:number; pattern:Pattern; x:number; y:number };
export const wave=(at:number,pattern:Pattern,x:number,y:number):Wave=>({at,pattern,x,y});
const opening = [wave(.2,'vee',0,7), wave(4.3,'sweep',-6,8), wave(8.3,'pursuit',4,8)];
const approach = [
  wave(30.2,'ambush',7,7),wave(34.3,'vee',0,6),wave(38.4,'pursuit',-4,6),
  wave(45.4,'sweep',6,5),wave(49.1,'pursuit',0,9),wave(52.9,'ambush',-6,7),
  wave(55.1,'sweep',6,5)
];
export const waves = {
  coast:[...opening,wave(15.4,'sweep',6,5),wave(19.2,'ambush',-8,6),wave(23.6,'vee',0,6),...approach],
  ridge:[...opening,wave(15.4,'pursuit',-6,9),wave(19.2,'vee',-2,9),wave(23.6,'ambush',8,6),...approach]
};
