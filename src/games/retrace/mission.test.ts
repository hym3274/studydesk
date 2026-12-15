import { describe, expect, it } from 'vitest';
import { demonstration } from './demo';
import { advance, boss, createMission, hull, missionGate, rollCooldown, tickRate, type Mission } from './mission';
import { bossTime, distanceAt, guidance, paths, safe, sectorTime, walls, waves, type Route } from './course';

const idle={dx:0,dy:0,fire:false,roll:false};
const fire={...idle,fire:true};
const routes: Route[]=['coast','ridge'];
const fromSector=(sector:number,route:Route='coast')=>createMission({sector,route,points:0,kills:0,hits:0});

describe('ミッションの経路',()=>{
  it('分岐点と合流点で両ルートの位置と進行方向が一致する',()=>{
    for(const t of [0,15,30,45,60]){
      const d=distanceAt(t);
      expect(paths.ridge.x(d)).toBeCloseTo(paths.coast.x(d));
      expect(paths.ridge.y(d)).toBeCloseTo(paths.coast.y(d));
      expect(paths.ridge.yaw(d)).toBeCloseTo(paths.coast.yaw(d),1);
      expect(distanceAt(t+.0001)-distanceAt(t-.0001)).toBeLessThan(.03);
    }
    const d=distanceAt(19);
    expect(paths.coast.x(d)).toBeLessThan(0);
    expect(paths.ridge.x(d)).toBeGreaterThan(0);
    expect(paths.ridge.y(d)-paths.coast.y(d)).toBeGreaterThan(25);
    expect(paths.ridge.y(distanceAt(52))).toBeGreaterThan(95);
  });

  it.each(routes)('%s のすべての障害物を通常移動で通過できる',route=>{
    let prev={x:0,y:7,time:0};
    for(const wall of walls[route]){
      const p=guidance(wall);
      expect(safe(wall,p.x,p.y)).toBe(true);
      expect(Math.hypot(p.x-prev.x,p.y-prev.y)).toBeLessThan((wall.time-prev.time)*11.5);
      expect(wall.distance).toBe(distanceAt(wall.time));
      prev={...p,time:wall.time};
    }
    expect(waves[route].map(w=>w.pattern)).toContain('ambush');
  });

  it('ゲートを逃しても選んだ方向に分岐し、ステージが進む',()=>{
    const m=createMission();
    advance(m,15*tickRate,idle);
    expect(m.sector).toBe(1);
    expect(m.route).toBe('ridge');
    expect(m.gateHits).toBe(0);
    expect(m.pilot.era).toBe(m.level.eras[0]);
    expect(m.lastWarp).toBeLessThan(0);
    expect(m.cues).not.toContain('gate');
    expect(createMission(m.checkpoint).pilot.era).toBe(m.pilot.era);
  });

  it('ゲートで回復し、途中からの再挑戦で直前の分岐と点数を保持する',()=>{
    const m=createMission();
    advance(m,14*tickRate,fire);
    const before=m.health;
    advance(m,27,{...idle,dx:-1});
    advance(m,33,idle);
    expect(m.route).toBe('coast');
    expect(m.gateHits).toBe(1);
    expect(m.health).toBe(Math.min(hull,before+1));
    const retry=createMission(m.checkpoint);
    expect(retry.route).toBe('coast');
    expect(retry.points).toBe(m.points);
    expect(retry.pilot.elapsed).toBe(sectorTime);
    expect(retry.nextWave).toBe(m.nextWave);
    expect(retry.health).toBe(hull);
    expect(retry.shots).toHaveLength(0);
  });
});

describe('戦闘シミュレーション',()=>{
  it('中央をまっすぐ狙うと編隊の先頭だけ撃破できる',()=>{
    const m=createMission();
    advance(m,30,idle);
    expect(m.enemies).toHaveLength(3);
    advance(m,42,fire);
    expect(m.kills).toBe(1);
    expect(m.points).toBeGreaterThan(0);
    expect(m.enemies).toHaveLength(2);
  });
  it('同じ時間の入力なら画面の更新間隔に依存しない',()=>{
    const a=createMission(), b=createMission();
    advance(a,600,fire);
    for(let i=0;i<100;i++) advance(b,6,fire);
    expect({...a,cues:[]}).toEqual({...b,cues:[]});
  });
  it('回転中は敵弾を回避し、連続回転には待ち時間がある',()=>{
    const a=createMission(), b=createMission();
    for(const m of [a,b]) advance(m,3*tickRate,idle);
    advance(a,30,idle);
    advance(b,30,{...idle,roll:true});
    expect(a.health).toBeLessThan(hull);
    expect(b.health).toBe(hull);
    const first=b.rollAt;
    advance(b,tickRate,{...idle,roll:true});
    expect(b.rollAt).toBe(first);
    advance(b,tickRate,{...idle,roll:true});
    expect(b.rollAt-first).toBeCloseTo(rollCooldown);
  });
  it.each([true,false])('赤い範囲は回転中も被弾し、範囲外に移動すれば避けられる（縦=%s）',vertical=>{
    const lane=(move:boolean)=>{
      const m=fromSector(4);
      m.sweep={vertical,center:vertical?0:7,fireAt:bossTime+.4,fired:false};
      advance(m,24,{...idle,roll:true,dx:move && vertical?1:0,dy:move && !vertical?1:0});
      expect(m.cues).toContain('roll');
      expect(m.cues).toContain('blast');
      return m.health;
    };
    expect(lane(false)).toBe(hull-2);
    expect(lane(true)).toBe(hull);
  });

  it('操作しないと被弾し、撃墜後は進行しない',()=>{
    const m=createMission();
    advance(m,60*tickRate,idle);
    expect(m.state).toBe('defeat');
    expect(m.health).toBe(0);
    const stopped=m.ticks;
    advance(m,60,fire);
    expect(m.ticks).toBe(stopped);
  });
  it('ボスの弾幕を避けないと敗北する',()=>{
    const m=fromSector(4);
    expect(m.pilot.elapsed).toBe(bossTime);
    expect(missionGate(m)).toBeUndefined();
    expect(boss(m)).toBeDefined();
    advance(m,30*tickRate,idle);
    expect(m.state).toBe('defeat');
  });
});

// A deliberately basic keyboard pilot. Uses only directional input, fire and roll,
// without altering positions, enemy health, collision radii or encounter timing.
function play(m:Mission,route:Route) {
  const input=demonstration(route);
  const phases=new Set<number>();
  const sectors=new Set<number>();
  const seen=new Set<string>();
  for(let i=0;i<125*tickRate && m.state!=='defeat' && m.state!=='victory';i++){
    sectors.add(m.sector);
    if(m.sector===4) phases.add(m.phase);
    for(const e of m.enemies) seen.add(e.pattern);
    advance(m,1,input);
  }
  return {sectors:[...sectors],phases:[...phases],seen};
}
it.each(routes)('通常入力だけで %s を飛行し、全時代のボスを倒して帰還する',route=>{
  const m=createMission();
  const result=play(m,route);
  expect(m.route).toBe(route);
  expect(m.state).toBe('victory');
  expect(result.sectors).toEqual([0,1,2,3,4]);
  expect(result.phases).toEqual([0,1,2]);
  expect(result.seen).toEqual(new Set(['vee','sweep','pursuit','ambush','boss']));
  expect(m.gateHits).toBe(4);
  expect(m.kills).toBeGreaterThan(10);
  expect(m.pilot.elapsed).toBeGreaterThan(70);
});
