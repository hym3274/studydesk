import { distanceAt, type Path, type Point } from './course';
import type { ShotStyle } from './barrage';

// Every projectile has one fixed world-space line. Rendering converts back to
// the curved course only after integrating the line. No target is stored.
export const sightDepth=32;
const speed=216;
export type Ray={
  from:Point; vx:number; vy:number; vz:number; born:number;
};
export type Pulse = Point & Ray & {
  style?:ShotStyle; friendly:boolean; arrival:number; endX:number; endY:number;
};

export function fireStraight(path:Path,d:number,t:number,x:number,y:number):Pulse {
  const sx=path.x(d), sy=path.y(d);
  const vx=(path.x(d+sightDepth)-sx)*speed/sightDepth;
  const vy=(path.y(d+sightDepth)-sy)*speed/sightDepth;
  return {
    from:{x:sx+x,y:sy+y,depth:d},born:t,vx,vy,vz:speed,
    x,y,depth:0,friendly:true,arrival:Infinity,endX:0,endY:0
  };
}

export function fireAt(path:Path,d:number,t:number,source:Point,x:number,y:number,travel:number):Pulse {
  const start=d+source.depth;
  const from={x:path.x(start)+source.x,y:path.y(start)+source.y,depth:start};
  const end=distanceAt(t+travel);
  return {
    from,born:t,vx:(path.x(end)+x-from.x)/travel,vy:(path.y(end)+y-from.y)/travel,
    vz:(end-start)/travel,x:source.x,y:source.y,depth:source.depth,
    friendly:false,arrival:t+travel,endX:x,endY:y
  };
}

export function flyShot(p:Pulse,path:Path,d:number,t:number) {
  const age=t-p.born;
  const at=p.from.depth+p.vz*age;
  p.depth=at-d;
  p.x=p.from.x+p.vx*age-path.x(at);
  p.y=p.from.y+p.vy*age-path.y(at);
}
