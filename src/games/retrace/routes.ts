import { makePath, wall, wave, type Knot, type Pattern, type Restriction, type Route } from './course';
import type { Level } from './levels';
import { squadronTiming } from './squadron';

// Four 15 s sectors. Each row of the score has four beats. In sector two the
// low and high routes have separate scores. Capitals on walls denote relays.
const waves:Record<string,Pattern>={v:'vee',s:'sweep',p:'pursuit',a:'ambush',t:'sentry',r:'rock'};
const sides:Record<string,Restriction>={l:'left',r:'right',u:'up',d:'down'};
const limits={left:-1.5,right:1.5,up:8.9,down:5.1};
type Score=readonly [string,string,string,string,string];
type RoutePlan={
  id:Level['id']; field:Level['field']; name:string;
  zones:[string,string,string,string,string];
  eras:Level['eras']; boss:Level['boss'];
  // x and altitude along the entry, fork, and the two final sectors.
  track:[number,number][]; climb:[number,number][];
  gates:[number,number,number,number,number,number,number];
  walls:Score; enemies:Score;
};
function score(parts:Score,route:Route){
  return [parts[0],parts[route==='coast'?1:2],parts[3],parts[4]];
}
function makeCourse(p:RoutePlan,route:Route){
  const alt=route==='ridge';
  const times=[0,3.5,7.6,11.4,14.7,15,18,21,24,27,29.7,30,33.5,37.2,41,44.7,45,48,51,54.3,57.4,60];
  const points=[[0,0],...p.track.slice(0,4),p.track[3]!,
    ...(alt?p.climb:p.track.slice(4,8)),p.track[8]!,...p.track.slice(8,13),...p.track.slice(12),[0,0]];
  const knots=times.map((t,i):Knot=>[t,points[i]![0]!,points[i]![1]!]);
  const walls=score(p.walls,route).flatMap((bar,k)=>[...bar].flatMap((token,i)=>{
    const direction=sides[token.toLowerCase()];
    if(!direction) return [];
    return [wall(k*15+[3.2,6.5,9.6,12.3][i]!,direction,limits[direction],token!==token.toLowerCase())];
  }));
  const formations=score(p.enemies,route).flatMap((bar,k)=>[...bar].flatMap((token,i)=>{
    const pattern=waves[token];
    if(!pattern) return [];
    const sign=(i+k+p.id)%2?1:-1;
    const x=sign*(pattern==='ambush'?7:pattern==='vee'?1:pattern==='rock'?2:5);
    const y=(k===1?(alt?9:5):7)+sign;
    return [wave(k*15+squadronTiming(p.id,k,alt)[i]!,pattern,x,y)];
  }));
  return {path:makePath(knots),walls,waves:formations};
}
export function route(p:RoutePlan):Level{
  const coast=makeCourse(p,'coast'),ridge=makeCourse(p,'ridge');
  const [start,low,high,middle,approach]=p.zones;
  const branches={coast:low,ridge:high};
  const [y,a,b,c,d,e,f]=p.gates;
  return {
    id:p.id,field:p.field,name:p.name,eras:p.eras,boss:p.boss,branches,
    sectors:[start,branches,middle,approach,p.boss.name],
    gates:[{x:5.2,y},{x:a,y:b},{x:c,y:d},{x:e,y:f}],
    paths:{coast:coast.path,ridge:ridge.path},walls:{coast:coast.walls,ridge:ridge.walls},
    waves:{coast:coast.waves,ridge:ridge.waves}
  };
}
