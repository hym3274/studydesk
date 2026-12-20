import { describe, expect, it } from 'vitest';
import { initial, years } from './flight';
import { isClassic, levels } from './levels';
import { advance, boss, createMission, tickRate } from './mission';
import { demonstration } from './demo';
import { distanceAt, sectorTime } from './course';
import { beginTransit, dateAt, destination } from './transit';

describe('時代転移',()=>{
  for(const level of levels.filter(l=>l.id!==17)) it(level.name+' の通常リングを通る・外す全16通りで時代と再開地点が一致する',()=>{
    for(let mask=0;mask<16;mask++){
      let m=createMission({stage:level.id});
      for(let sector=0;sector<4;sector++){
        const t=(sector+1)*sectorTime-1/tickRate;
        m.ticks=Math.round(t*tickRate);
        m.pilot.elapsed=t;
        m.distance=distanceAt(t);
        const hit=!!(mask & (1<<sector)),before=m.pilot.era;
        const preview=destination(m.pilot,m,'ridge');
        expect(preview.era).not.toBe(before);
        m.pilot.x=hit?preview.x:sector===0?0:preview.x>0?-7:7;
        m.pilot.y=preview.y;
        advance(m,1,{dx:0,dy:0,fire:false,roll:false});
        expect(m.sector).toBe(sector+1);
        expect(m.pilot.era).toBe(hit?preview.era:before);
        expect(m.cues.includes('gate')).toBe(hit);
        expect(m.lastWarp===m.pilot.elapsed).toBe(hit);
        const retry=createMission(m.checkpoint);
        expect(retry.pilot.era).toBe(m.pilot.era);
        m=retry;
      }
      expect(boss(m)).toBeDefined();
      const eras=new Set([m.pilot.era]);
      const fly=demonstration('ridge');
      for(let phase=1;phase<=2;phase++){
        const next=destination(m.pilot,m).era;
        expect(next).not.toBe(m.pilot.era);
        advance(m,60*tickRate,fly,true);
        expect(m.phase).toBe(phase);
        expect(m.pilot.era).toBe(next);
        eras.add(next);
      }
      if(isClassic(level.id))expect(eras.size).toBe(3);
      else {
        expect(m.pilot.era).toBe(level.boss.eras[2]);
        expect(eras.size).toBeGreaterThanOrEqual(2);
      }
      if(level.id===0){
        advance(m,60*tickRate,fly);
        expect(m.pilot.era).toBe(0);
        expect(m.state).toBe('victory');
      }
    }
  });
  for(const level of levels.filter(l=>l.id!==17)) it(level.name+' では全6回とも同じ場所で別の年代に移り、中ボスは2回逃げる',()=>{
    const m=createMission({stage:level.id});
    const fly=demonstration('coast');
    const timeline=[...level.eras,...level.boss.eras];
    expect(new Set(level.boss.eras).size).toBe(isClassic(level.id)?3:2);
    for(let i=1;i<timeline.length;i++){
      const before=m.pilot.era;
      const enemy=boss(m);
      if(enemy){
        for(let j=0;j<45*tickRate && !Number.isFinite(m.warpAt);j++) advance(m,1,fly);
        expect(m.cues).toContain('escape');
        expect(m.cues).not.toContain('break');
        expect(m.bursts.some(b=>b.kind==='wreck')).toBe(false);
        expect(enemy.hp).toBe(0);
        expect(m.sweep).toBeUndefined();
      }
      const preview=destination(m.pilot,m);
      advance(m,45*tickRate,fly,true);
      expect(m.pilot.era).toBe(timeline[i]);
      expect(m.pilot.era).not.toBe(before);
      expect(preview.era).toBe(m.pilot.era);
      expect(preview.field).toBe(m.level.field);
      expect(preview.distance).toBeCloseTo(m.distance,5);
      if(enemy) expect(boss(m)).toBe(enemy);
    }
    advance(m,45*tickRate,fly,true);
    expect(m.state).toBe('victory');
    expect(boss(m)).toBeUndefined();
    expect(m.cues).toContain('clear');
  });

  it('両方のゲートが違う分岐の風景を映す',()=>{
    const m=createMission();
    const left=destination(m.pilot,m,'coast'),right=destination(m.pilot,m,'ridge');
    expect(left.key).not.toEqual(right.key);
    expect([left.era,right.era]).toEqual([1,1]);
    expect(left.distance).toBe(right.distance);
    expect(left.x).toBeLessThan(right.x);
    expect(left.route).toBe('coast');
    expect(right.route).toBe('ridge');
  });

  it('練習ゲートは選択ステージの同じ地点を表示する',()=>{
    const f=initial();
    const first=destination(f,undefined,'coast','polar');
    f.elapsed+=3;
    const closer=destination(f,undefined,'coast','polar');
    expect(first.field).toBe('polar');
    expect(closer.distance).toBeCloseTo(first.distance);
    expect(closer.era).toBe(1);
    expect(destination(f,undefined,'coast','moon').field).toBe('moon');
  });

  it('長いフレームでもゲートに到達した時点で停止し、次の敵が動かない',()=>{
    const m=createMission();
    const fly=demonstration('coast');
    advance(m,15*tickRate-2,fly,true);
    const future=destination(m.pilot,m,'coast');
    const from=m.pilot.era;
    advance(m,12,fly,true);
    expect(m.pilot.elapsed).toBe(15);
    expect(m.pilot.era).toBe(future.era);
    expect(m.cues).toContain('gate');
    expect(m.shots).toHaveLength(0);
    expect(m.enemies).toHaveLength(0);
    const tr=beginTransit(from,m.pilot,0,true,false);
    const frozen=JSON.stringify(m);
    for(let i=0;i<160;i++){
      tr.elapsed=i/60;
      dateAt(tr,tr.elapsed/tr.duration);
    }
    expect(JSON.stringify(m)).toBe(frozen);
    advance(m,tickRate,fly,true);
    expect(m.pilot.elapsed).toBe(16);
    expect(m.enemies.length).toBeGreaterThan(0);
  });

  it('ボスが開く2つのゲートでも戦闘の進行が止まり、追跡を再開できる',()=>{
    const m=createMission({sector:4});
    const fly=demonstration('ridge');
    for(const phase of [1,2]){
      advance(m,60*tickRate,fly,true);
      expect(m.phase).toBe(phase);
      expect(m.pilot.elapsed).toBe(m.lastWarp);
      expect(m.cues).toContain('warp');
      expect(m.enemies[0]?.hp).toBe(m.level.boss.hp[phase]);
      expect(m.health).toBeGreaterThan(0);
    }
    advance(m,60*tickRate,fly,true);
    expect(m.state).toBe('victory');
  });

  it.each([[0,1],[1,2],[2,0],[2,1],[1,0]] as const)('%s→%s の年表示が一方向に進む',(from,to)=>{
    const f={...initial(),era:to};
    const tr=beginTransit(from,f,0,true,false);
    expect(dateAt(tr,0)).toBe(years[from]);
    expect(dateAt(tr,1)).toBe(years[to]);
    expect(tr.reverse).toBe(from>to);
    const stamps=Array.from({length:101},(_,i)=>Number(dateAt(tr,i/100).replace('X','0')));
    expect(stamps).toEqual([...stamps].sort((a,b)=>tr.reverse?b-a:a-b));
  });

  it('同じ時代への転移を禁止し、視覚効果を軽減すると演出が短くなる',()=>{
    const f={...initial(),era:2};
    const normal=beginTransit(1,f,1,true,false);
    expect(()=>beginTransit(2,f,2,true,false)).toThrow('同じ時代');
    const reduced=beginTransit(1,f,1,true,true);
    expect(reduced.duration).toBeLessThan(normal.duration);
  });
});
