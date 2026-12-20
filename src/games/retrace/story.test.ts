import { describe, expect, it } from 'vitest';
import type { Cut } from './dialogue';
import { levels, type StageId } from './levels';
import { eventEra, exterior, filmSetting, shotLength, lifeSupport, revealTime, seekLine, sequence, shotOf, shotTime, stepSequence,
  type Sequence, type SequenceKind } from './story';

function at(id:StageId,kind:SequenceKind,cut:Cut,offset=0,origin?:number){
  const s=sequence(id,kind,origin);
  const first=s.lines.findIndex(line=>line[2]===cut);
  expect(first,levels[id].name+' / '+kind+' / '+cut).toBeGreaterThanOrEqual(0);
  stepSequence(s,(s.ends[first-1]??.35)+offset);
  return s;
}

function script(s:Sequence){
  return s.lines.map(line=>line[1]).join(' ');
}

describe('固定時間軸と飛行記録',()=>{
  it('出撃、初回の帰還と観測写真、最後の帰還を別の年代で混同しない',()=>{
    expect(eventEra(at(0,'launch','training'))).toBe(1);
    expect(eventEra(at(0,'launch','sea'))).toBe(0);
    expect(eventEra(at(0,'return','returnGate'))).toBe(0);
    expect(eventEra(at(0,'return','photo'))).toBe(1);
    expect(eventEra(at(12,'return','photo'))).toBe(2);
    expect(eventEra(at(13,'return','observatory'))).toBe(0);
    expect(eventEra(at(13,'return','archive'))).toBe(2);
    const ending=at(17,'return','sunset');
    expect(ending.lines[ending.index]![3]).toBe(revealTime);
    expect(eventEra(ending)).toBe(2);
    stepSequence(ending,revealTime+.05);
    expect(shotOf(ending)).toBe('sunset');
    expect(ending.lines[ending.index]![0]).toBe('ナギ');
    expect(eventEra(at(17,'return','jumpHome'))).toBe(2);
    expect(eventEra(at(17,'return','home'))).toBe(1);
    expect(eventEra(at(17,'return','credits'))).toBe(1);
    const seedling=at(17,'return','seedling');
    expect(eventEra(seedling)).toBe(2);
    expect(seedling.lines[seedling.index-1]![2]).toBe('credits');
    expect(seedling.lines.at(-1)?.[1]).toBe('');
  });

  it('氷河と月面は実際の撃破年からのみ帰還のカットを挟む',()=>{
    for(const [stage,year] of [[1,1],[8,2]] as const){
      for(const origin of [0,1,2]){
        const shot=sequence(stage,'return',origin);
        expect(eventEra(shot)).toBe(origin);
        expect(shotOf(shot)==='returnGate').toBe(origin!==year);
        if(origin!==year)seekLine(shot,1);
        expect(eventEra(shot)).toBe(year);
      }
    }
    expect(eventEra(at(1,'return','flooded'))).toBe(2);
    expect(eventEra(at(6,'return','returnGate'))).toBe(0);
    expect(eventEra(at(6,'return','formation'))).toBe(1);
  });

  it('輸送船で月へ向かってから時間移動し、撤退時は地球への航路を使う',()=>{
    const moon=at(7,'return','lunarTransfer');
    expect(moon.lines.slice(moon.index+1).map(l=>l[2])).toContain('lunarGate');
    expect(eventEra(at(7,'return','lunarGate'))).toBe(1);
    expect(eventEra(sequence(8,'launch'))).toBe(2);
    const contact=at(9,'return','reply');
    expect(contact.lines[contact.index-1]).toEqual(['','','silence',3.7]);
    expect(contact.lines[contact.index]![0]).toBe('通信者');
    const theft=at(10,'launch','theft');
    expect(theft.index).toBe(theft.lines.length-1);
    const launch=at(10,'return','transport');
    expect(launch.lines.at(-1)?.[2]).toBe('earthTransfer');
    expect(script(launch)).toContain('追跡網からは見えなくなる');
    expect(eventEra(at(11,'return','comparison',1))).toBe(0);
    expect(eventEra(at(11,'return','comparison',3))).toBe(2);
  });

  it('改変を疑う手掛かりと追跡対象の確定、派遣停止の順を守る',()=>{
    expect(script(sequence(6,'return'))).toContain('仮説');
    expect(script(sequence(7,'return'))).toContain('RN-017');
    expect(script(sequence(10,'launch'))).toContain('2108年');
    const id=script(at(12,'return','identity'));
    expect(id).toContain('命令を出した人の番号じゃない');
    expect(script(sequence(13,'launch'))).toContain('一度も別の歴史を生み出していない');
    expect(script(sequence(13,'return'))).toContain('もう無人機は送らない');
    expect(script(sequence(14,'launch'))).toContain('二人で戻る');
    expect(script(sequence(16,'return'))).toContain('中で合流する');
    expect(script(sequence(17,'return'))).toContain('二機とも無事です');
  });

  it('月面の格納庫と上流の送電塔は撃破した年代やリングの通過数に左右されない',()=>{
    for(const year of [0,1,2]){
      const depot=at(8,'return','match',1,year);
      expect(eventEra(depot)).toBe(2);
      expect(depot.lines[depot.index]![1]).toContain('赤岩海岸');
      const circuit=at(14,'return','switchyard',0,year);
      expect(eventEra(circuit)).toBe(2);
      expect(lifeSupport(circuit)).toBeUndefined();
      stepSequence(circuit,4.55);
      expect(shotOf(circuit)).toBe('power');
      expect(lifeSupport(circuit)).toBe('power');
      seekLine(circuit,-1);
      expect(shotOf(circuit)).toBe('switchyard');
      expect(lifeSupport(circuit)).toBeUndefined();
    }
  });

  it('初交信・洋上都市の記録・派遣停止の説明と二人の帰還の約束は別々のカットで再生する',()=>{
    const reply=at(9,'return','reply');
    expect(reply.lines[reply.index]![0]).toBe('通信者');
    seekLine(reply,-1);expect(shotOf(reply)).toBe('silence');
    seekLine(reply,1);expect(shotTime(reply)).toBe(0);
    const log=at(10,'launch','logistics');
    expect(eventEra(log)).toBe(2);
    expect(log.lines[log.index]![1]).toContain('列車');
    const coast=at(13,'return','resolve');
    expect(coast.lines[coast.index-1]![2]).toBe('archive');
    const promise=at(14,'launch','argument');
    expect(lifeSupport(promise)).toBeUndefined();
    seekLine(promise,-1);
    expect(lifeSupport(promise)).toBe('plan');
  });

  it('管制施設からの交信では列車は記録映像の時だけ映り、離陸後の輸送機は滑走路に戻らない',()=>{
    for(const s of [at(5,'return','formation'),at(12,'launch','formation'),at(10,'launch','operations')]){
      expect(filmSetting(s,false).street).toBe(false);
    }
    for(const s of [at(5,'return','empty'),at(10,'launch','logistics')]){
      expect(filmSetting(s,false)).toMatchObject({street:true,location:5});
      expect(eventEra(s)).toBe(2);
    }
    expect(filmSetting(at(10,'launch','alarm',12),false).time).toBe(0);
    const transport=at(10,'return','transport');
    const transfer=at(10,'return','earthTransfer');
    expect(filmSetting(transfer,false).time).toBeCloseTo(shotLength(transport));
    stepSequence(transfer,1);
    expect(filmSetting(transfer,false).time).toBeCloseTo(shotLength(transport)+1);
  });

  it('中枢隔壁が開くのは外壁戦後。単独侵入・巻き戻し・動きを減らす設定でも進入位置がつながる',()=>{
    const start=at(16,'launch','citadel');
    expect(exterior(start,false)!.open).toBe(0);
    expect(exterior(start,false)!.travel).toBeLessThan(0);
    const cuts=[at(16,'return','lost'),at(16,'return','detour'),at(16,'return','alone'),
      at(17,'launch','alone'),at(17,'launch','ingress'),at(17,'launch','refusal')];
    let depth=1;
    for(const cut of cuts){
      const begin=exterior(cut,false)!;
      expect(begin.travel).toBeCloseTo(depth,7);
      expect(begin.open).toBe(shotOf(cut)==='lost'?0:1);
      const still=exterior(cut,true)!;
      const nearEnd={...cut,elapsed:cut.elapsed+shotLength(cut)-.000001};
      expect(exterior(nearEnd,true)).toEqual(still);
      const finish=exterior(nearEnd,false)!;
      expect(finish.open).toBe(1);
      expect(finish.travel).toBeGreaterThan(depth);
      depth=finish.travel;
    }
    expect(depth).toBeGreaterThan(288/201);
    expect(exterior(at(17,'return','release'),false)).toBeUndefined();
    expect(exterior(at(10,'launch','operations'),false)).toBeUndefined();
  });

  it('電力、地域制御、軍事指令の順番を守り、ログで巻き戻しても表示を復元する',()=>{
    expect(lifeSupport(at(14,'launch','network'))).toBe('plan');
    expect(lifeSupport(at(14,'return','power'))).toBe('power');
    expect(lifeSupport(sequence(15,'return'))).toBe('local');
    const release=at(17,'return','networkSafe');
    expect(lifeSupport(release)).toBe('released');
    expect(script(release)).toContain('環境修復設備も止まっていない');
    release.log=true;
    seekLine(release,-1);expect(shotOf(release)).toBe('release');
    expect(lifeSupport(release)).toBeUndefined();
    seekLine(release,1);expect(lifeSupport(release)).toBe('released');
    expect(shotTime(release)).toBeCloseTo(0);
    expect(stepSequence(release,500)).toBe(false);
  });
});
