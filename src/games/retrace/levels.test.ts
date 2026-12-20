import { describe, expect, it } from 'vitest';
import { distanceAt, guidance, relayPosition, safe, type Route } from './course';
import { area, levels, nextStage, type Difficulty } from './levels';
import { advance, createMission, reportFor, tickRate } from './mission';
import { demonstration } from './demo';

const routes:Route[]=['coast','ridge'];
const difficulties:Difficulty[]=['standard','ace'];
const shoot={dx:0,dy:0,fire:true,roll:false};

it('ステージ選択をどちらからでも一周できる',()=>{
  expect(nextStage(0,-1)).toBe(17);
  expect(nextStage(17)).toBe(0);
});

for(const level of levels) describe(level.name,()=>{
  it('分岐の前後で地形がつながり、飛行範囲内に避けられる空間がある',()=>{
    for(const t of [0,15,30,45,60]){
      const d=distanceAt(t);
      for(const key of ['x','y','yaw','pitch'] as const){
        expect(level.paths.coast[key](d)).toBeCloseTo(level.paths.ridge[key](d),1);
      }
    }
    for(const route of routes) {
      const obstacles=level.walls[route];
      const waves=level.waves[route];
      expect(waves.map(w=>w.at)).toEqual(waves.map(w=>w.at).sort((a,b)=>a-b));
      let last=0;
      for(const wall of obstacles){
        expect(wall.time-last).toBeGreaterThan(2);
        last=wall.time;
        const p=guidance(wall);
        expect(safe(wall,p.x,p.y)).toBe(true);
        if(wall.relay){
          const q=relayPosition(wall);
          expect(safe(wall,q.x,q.y)).toBe(false);
          expect(Math.abs(q.x)).toBeLessThan(8);
          expect(Math.abs(q.y-7)).toBeLessThan(5);
        }
      }
    }
  });

  for(const difficulty of difficulties) for(const route of routes) {
    it(difficulty+' / '+level.branches[route]+' を操作入力だけで完走できる',()=>{
      const m=createMission({stage:level.id,difficulty});
      const fly=demonstration(route);
      const seen=new Set<number>();
      const sectors=new Set<number>();
      for(let i=0;i<(level.id===17?1500:170)*tickRate && m.state!=='victory' && m.state!=='defeat';i+=4) {
        advance(m,4,fly);
        sectors.add(m.sector);
        if(m.sector===4) seen.add(m.phase);
      }
      expect(m.state,`${m.pilot.elapsed.toFixed(2)}s / ${m.core?.phase??m.phase} / ${m.defeatedBy}`).toBe('victory');
      expect(m.route).toBe(route);
      expect([...sectors]).toEqual([0,1,2,3,4]);
      expect([...seen]).toEqual([0,1,2]);
      expect(m.gateHits).toBe(4);
      expect(m.fired).toBeGreaterThan(m.landed);
      if(level.id===1) expect(m.relays).toBeGreaterThan(1);
      if(level.id===8) expect(m.rocks).toBeGreaterThan(1);
      const resume=createMission(m.checkpoint);
      expect(resume.level).toBe(level);
      expect(resume.route).toBe(route);
      expect(resume.difficulty).toBe(difficulty);
      expect(resume.points).toBeLessThan(m.points);
      expect(resume.fired).toBe(m.checkpoint.fired);
    });
  }
  it('中央に固定しての連射ではボスを倒せない',()=>{
    const m=createMission({stage:level.id,sector:4});
    advance(m,90*tickRate,shoot);
    expect(m.state).toBe('defeat');
  });
});

it('上級では通常よりも早く最初の編隊が反撃する',()=>{
  function opening(difficulty:Difficulty) {
    const m=createMission({difficulty});
    while(m.shots.length===0 && m.ticks<240) advance(m,1,{...shoot,fire:false});
    return m.ticks;
  }
  expect(opening('ace')).toBeLessThan(opening('standard'));
});

it('実到着年代が1997年なら、月面に基地や格納庫、太平洋に人工都市や中枢はない',()=>{
  for(const id of [5,8,9,10,16] as const){
    const calls=[reportFor(id,0,'contact'),reportFor(id,0,'clue')];
    for(let sector=0;sector<4;sector++)for(const route of routes){
      calls.push(area(levels[id],sector,route,0));
    }
    expect(calls.join(' ')).not.toMatch(/基地|都市|管制塔|格納|外壁|通信塔|発着場|アンテナ|人工島|水路/);
  }
  expect(reportFor(10,2,'clue')).toContain('輸送機が離陸');
  expect(reportFor(10,1,'clue')).not.toContain('離陸');
  expect(reportFor(15,0,'clue')).not.toContain('散水');
  expect(reportFor(15,2,'clue')).toContain('散水');
});
