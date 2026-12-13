import { describe, expect, it } from 'vitest';
import { distanceAt, paths } from './course';
import { fireAt, fireStraight, flyShot, sightDepth } from './trajectory';
import { advance, createMission } from './mission';

describe('直進弾と照準',()=>{
  it.each([0,2.8,6.8,13.85,16.2,24.1,44.65,51.5,64])('カーブ・上昇中も発射後の弾は直線を飛ぶ (%s秒)',start=>{
    const path=paths.ridge, d=distanceAt(start);
    const p=fireStraight(path,d,start,3,8);
    const points=[];
    for(let k=0;k<8;k++){
      const t=start+k*.05, at=distanceAt(t);
      flyShot(p,path,at,t);
      points.push([p.x+path.x(at+p.depth),p.y+path.y(at+p.depth),at+p.depth]);
    }
    for(let k=2;k<points.length;k++){
      for(let j=0;j<3;j++) expect(points[k]![j]!-points[k-1]![j]!)
        .toBeCloseTo(points[1]![j]!-points[0]![j]!,7);
    }
    const t=start+sightDepth/p.vz;
    flyShot(p,path,distanceAt(t),t);
    expect(p.x).toBeCloseTo(3);
    expect(p.y).toBeCloseTo(8);
  });

  it('撃った後に操縦しても弾が曲がらない',()=>{
    const left=createMission(),right=createMission();
    const fire={dx:0,dy:0,fire:true,roll:false};
    for(const m of [left,right]) advance(m,1,fire);
    advance(left,19,{...fire,fire:false,dx:-1,dy:1});
    advance(right,19,{...fire,fire:false,dx:1,dy:-1});
    expect(left.pilot.x).toBeLessThan(right.pilot.x);
    expect(left.shots).toHaveLength(1);
    expect(left.shots[0]).toEqual(right.shots[0]);
  });
  it('敵弾は発射前に決めた位置を通過する',()=>{
    const t=22.11, path=paths.ridge;
    const shot=fireAt(path,distanceAt(t),t,{x:6,y:5,depth:36},-4,10,1.25);
    flyShot(shot,path,distanceAt(shot.arrival),shot.arrival);
    expect(shot.depth).toBeCloseTo(0);
    expect(shot.x).toBeCloseTo(-4);
    expect(shot.y).toBeCloseTo(10);
  });
});
