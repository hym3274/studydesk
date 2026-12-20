import { describe, expect, it } from 'vitest';
import {
  corridorHalfWidth, diskRadius, escapeTarget, fieldAttack, inSweep, roundsFor,
  sweepRadius, type Sweep
} from './barrage';
import { bossTime } from './course';
import { advance, boss, createMission, hull, tickRate } from './mission';
import { isClassic, levels } from './levels';
import { bossCall, bossManeuver, bossSalvo, encounter } from './encounters';

const idle={dx:0,dy:0,fire:false,roll:false};
const center={x:0,y:7};
const source={pattern:'boss' as const,slot:0,originX:3,volley:0};

describe('無人機の射撃',()=>{
  const salvo=(pattern:Parameters<typeof roundsFor>[0]['pattern'],slot=0,volley=0,ace=false)=>
    roundsFor({...source,pattern,slot,volley},'crossing',0,ace);
  it('編隊、追尾機、左右の奇襲機が異なる方向と間隔で撃つ',()=>{
    expect(salvo('vee')).toMatchObject([{dx:0,dy:0,delay:0}]);
    expect(salvo('pursuit').map(r=>r.delay)).toEqual([0,.155,.31]);
    expect(salvo('pursuit',0,0,true)).toHaveLength(4);
    const left=salvo('ambush'),right=salvo('ambush',1);
    for(let i=0;i<3;i++){
      expect(left[i]!.dx).toBe(right[i]!.dx);
      expect(left[i]!.dy).toBeCloseTo(-right[i]!.dy);
    }
    expect(salvo('rock')).toEqual([]);
  });
  it('横切る２機は逆から順に撃ち、固定砲台は縦横を交代する',()=>{
    expect(salvo('sweep')[0]!.dx).toBeGreaterThan(0);
    expect(salvo('sweep',1)[0]!.dx).toBeLessThan(0);
    expect(salvo('sentry').every(r=>r.dx===0)).toBe(true);
    expect(salvo('sentry',0,1).every(r=>r.dy===0)).toBe(true);
  });
  it('降下中の追跡弾は発射前だけ再照準し、発射後の全弾と自機の弾は直進する',()=>{
    for(const difficulty of ['standard','ace'] as const){
      const m=createMission({stage:11,sector:1,route:'coast',difficulty});
      const traces=()=>m.shots.filter(p=>p.style==='trace');
      for(let i=0;i<tickRate*3 && !traces().length;i++)advance(m,1,idle);
      const first=traces()[0]!;
      expect(first.endX).toBe(0);
      expect(m.message.text).toContain('一発ずつ');
      const velocity=[first.vx,first.vy,first.vz];
      advance(m,43,{...idle,dx:1});
      const emitted=traces();
      expect(emitted).toHaveLength(difficulty==='ace'?4:3);
      const targets=emitted.map(p=>p.endX);
      for(let k=1;k<targets.length;k++)expect(targets[k]).toBeGreaterThan(targets[k-1]!);
      advance(m,7,{...idle,dx:-1,fire:true});
      expect(traces().map(p=>p.endX)).toEqual(targets);
      expect([first.vx,first.vy,first.vz]).toEqual(velocity);
      const shot=m.shots.find(p=>p.friendly)!;
      expect(shot.style).toBeUndefined();
      const direction=[shot.vx,shot.vy,shot.vz];
      advance(m,3,{...idle,dy:1});
      expect([shot.vx,shot.vy,shot.vz]).toEqual(direction);
    }
  });
  it('連射の途中で移動しても初弾の速度と後続弾の狙いは変わらない',()=>{
    const m=createMission({stage:1,sector:4});
    advance(m,87,idle);
    const first=m.shots[0]!;
    const velocity=[first.vx,first.vy,first.vz];
    expect(boss(m)?.salvo?.rounds).toHaveLength(2);
    advance(m,23,{...idle,dx:1,dy:1});
    expect(m.pilot.x).toBeGreaterThan(2);
    expect(m.shots.map(r=>r.endX)).toEqual([-3.32,0,3.32]);
    expect(m.shots[1]!.endY).toBe(7);
    expect([first.vx,first.vy,first.vz]).toEqual(velocity);
    expect(boss(m)?.salvo).toBeUndefined();
  });
});

describe('各中ボスの３段階',()=>{
  it('海岸は扇形、氷河は対角線、月は中心が空いた輪の後に時間差攻撃を行う',()=>{
    const fan=roundsFor(source,'crossing',2,false);
    expect(fan.filter(r=>r.delay===0)).toHaveLength(5);
    expect(fan.filter(r=>r.delay>0)).toHaveLength(2);
    const diagonal=roundsFor(source,'polar',1,false);
    expect(diagonal.some(r=>r.dx*r.dy>0)).toBe(true);
    expect(diagonal.some(r=>r.dx*r.dy<0)).toBe(true);
    for(let phase=0;phase<3;phase++){
      const moon=roundsFor(source,'moon',phase,false);
      const orbit=moon.filter(r=>r.style==='orbit');
      expect(orbit).toHaveLength(6+2*phase);
      expect(orbit.every(r=>Math.hypot(r.dx,r.dy)>4)).toBe(true);
      if(phase){
        const tail=moon.at(-1)!;
        expect(tail).toMatchObject({dx:0,dy:0,style:'burst'});
        expect(tail.delay).toBeGreaterThan(orbit.at(-1)!.delay);
      }else expect(orbit).toEqual(moon);
    }
  });
  it('通常と上級で全弾が発射時刻順に並び、次の斉射より先に撃ち終わる',()=>{
    for(const {field} of levels) for(const phase of [0,1,2]) for(const ace of [false,true]){
      const rounds=roundsFor(source,field,phase,ace);
      expect(rounds.map(r=>r.delay)).toEqual(rounds.map(r=>r.delay).sort((a,b)=>a-b));
      expect(rounds.every(r=>r.delay>=0 && r.delay<1 && r.travel>.8)).toBe(true);
    }
  });
});

describe('新規ステージの迎撃パターン',()=>{
  it('十字の5発が同時に出てから遅れて斜めの2発が来る',()=>{
    const volley=bossSalvo('cross',2,0,false);
    expect(volley.map(r=>r.delay)).toEqual([0,0,0,0,0,.39,.39]);
    expect(volley.slice(0,5).every(r=>r.dx*r.dy===0)).toBe(true);
    expect(volley.slice(5).every(r=>r.dx*r.dy!==0)).toBe(true);
  });
  it('各段階の発射順は前後せず、弾を撃ち終えてから次の斉射を始める',()=>{
    for(const {id} of levels)for(const phase of [0,1,2]){
      const attack=encounter(id,phase);
      if(isClassic(id)){
        expect(attack).toBeUndefined();
        expect(bossCall(id,phase)).toBeUndefined();
        continue;
      }
      expect(attack).toBeDefined();
      expect(bossCall(id,phase)).toBeTruthy();
      for(const ace of [false,true])for(const index of [0,1]){
        const rounds=bossSalvo(attack![0],phase,index,ace);
        const times=rounds.map(r=>r.delay);
        expect(times).toEqual(times.slice().sort((a,b)=>a-b));
        expect(times[0]).toBe(0);
        expect(times.at(-1)).toBeLessThan(1);
      }
    }
  });
  it('機体ごとに異なる飛行をし、出現時から弱点を通常速度で追える',()=>{
    const signatures=new Set<string>();
    for(const {id} of levels){
      if(isClassic(id)){
        expect(bossManeuver(id,0,0,false)).toBeUndefined();
        continue;
      }
      const path=[];
      let fastest=0;
      for(const ace of [false,true])for(const phase of [0,1,2]){
        let prev=bossManeuver(id,phase,0,ace)!;
        expect(prev.x).toBeCloseTo(0);
        expect(prev.y).toBeCloseTo(7);
        for(let tick=1;tick<=30*tickRate;tick++){
          const e=bossManeuver(id,phase,tick/tickRate,ace)!;
          fastest=Math.max(fastest,Math.hypot(e.x-prev.x,e.y-prev.y)*tickRate);
          if(Math.abs(e.x)>8||e.y<2||e.y>12)throw Error('弱点が飛行範囲外 '+id);
          if(tick%tickRate===0)path.push(Math.round(e.x),Math.round(e.y));
          prev=e;
        }
      }
      expect(fastest,levels[id].name).toBeLessThanOrEqual(11.5);
      signatures.add(path.join(','));
    }
    expect(signatures.size).toBe(levels.filter(l=>!isClassic(l.id)).length);
  });
});

describe('赤い予告範囲と退避方向',()=>{
  it('帯・通路・円の境界と内外を判別する',()=>{
    const band:Sweep={vertical:true,center:0,fireAt:1,fired:false};
    const gap:Sweep={...band,shape:'passage'};
    const disk:Sweep={...band,shape:'disk',centerY:7};
    for(const [field,r,inside] of [[band,sweepRadius,true],[gap,corridorHalfWidth,false],[disk,diskRadius,true]] as const){
      expect(inSweep(field,{x:r-.01,y:7})).toBe(inside);
      expect(inSweep(field,{x:r,y:7})).toBe(false);
      expect(inSweep(field,{x:r+.01,y:7})).toBe(!inside);
    }
    expect(inSweep(disk,{x:3,y:10})).toBe(false);
  });
  it('画面端からでも矢印が範囲外の到達可能な場所を指す',()=>{
    const A=[-8,-7,0,7,8],B=[2,3,7,11,12];
    for(const {field} of levels) for(const phase of [0,1]) for(const index of [0,1]){
      for(const x of A) for(const y of B) for(const predicted of [center,{x:7,y:3},{x:-7,y:11}]){
        const band=fieldAttack(field,phase,index,0,true,predicted,{x,y});
        if(!inSweep(band,{x,y})) continue;
        const p=escapeTarget(band,{x,y});
        expect(p.x>=-8 && p.x<=8 && p.y>=2 && p.y<=12).toBe(true);
        expect(inSweep(band,p)).toBe(false);
        expect(Math.hypot(p.x-x,p.y-y)/11.5).toBeLessThan(band.fireAt);
      }
    }
  });
  for(const shape of ['passage','disk'] as const) it(shape+' は回転だけで防げず、退避すれば避けられる',()=>{
    function play(dx:number){
      const m=createMission({sector:4});
      const base={vertical:true,fireAt:bossTime+.4,fired:false};
      m.sweep=shape==='passage'?{...base,shape,center:3}:{...base,shape,center:0,centerY:7};
      advance(m,.4*tickRate,{...idle,roll:true,dx});
      expect(m.cues).toContain('blast');
      return m.health;
    }
    expect(play(0)).toBe(hull-2);
    expect(play(1)).toBe(shape==='disk'?hull:hull-2);
    if(shape==='passage') {
      const m=createMission({sector:4});
      m.sweep={vertical:true,shape,center:3,fireAt:bossTime+.4,fired:false};
      advance(m,12,{...idle,dx:1});advance(m,12,idle);
      expect(m.health).toBe(hull);
    }
  });
});
