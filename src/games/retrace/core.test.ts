import {expect,it} from 'vitest';
import * as T from 'three';
import { avoidance, coreStart, coreTick, orbitalSpeed, orbitPoint, wrap, dangerAt, coreAim, wingPosition, altitudeLimit,
  coreMax, evadePrompt, orbitCooldown, orbitRoll, outpostFloor, portRadius, sightAngle, vents, shieldFloor, chaseFloor, transitTime, shutdownTime, skipCoreIntro, type Hazard } from './core';
import { showAimGuide } from './coreHud';
import { aimCamera } from './coreView';
import { createMission, advance, tickRate, hull } from './mission';
import { demonstration } from './demo';
const idle={dx:0,dy:0,fire:false,roll:false};
it('円周の継ぎ目でカメラと機体の位置は連続し、中央と手前の装置が視界内に入る',()=>{
  const camera=new T.PerspectiveCamera(56,16/9,.05,500);
  for(const angle of [-Math.PI,0,Math.PI,20]){
    const c=coreStart(); c.angle=angle;
    const p=orbitPoint(angle,0),q=orbitPoint(wrap(angle+.001),0);
    expect(Math.hypot(p.x-q.x,p.z-q.z)).toBeLessThan(.07);
    aimCamera(camera,c,false);
    expect(new T.Vector3().project(camera).x).toBeCloseTo(0);
    expect(Math.abs(new T.Vector3().copy(p).project(camera).y)).toBeLessThan(1);
    const aim=coreAim(c);
    if(aim.lock)expect(Math.abs(new T.Vector3().copy(aim.target).project(camera).x)).toBeLessThan(1);
  }
});
it('装置破壊まではコア無傷、レーザーの角度は±πでつながる',()=>{
  const c=coreStart();
  for(let i=0;i<600;i++)coreTick(c,{...idle,dx:i%3===0?-1:0,fire:true},1/60,false,[]);
  expect(c.devices[0]!.hp).toBe(0);
  expect(c.hp).toBe(c.checkpoint.hp);
  expect(dangerAt({kind:'beam',angle:3.14,y:0,born:0,impact:2,spent:false},-3.14,0)).toBe(true);
});

const dt=1/tickRate;

it('キーを離した直後の慣性を含め、射線の外と表示したときは実際に当たらない',()=>{
  let safeCount=0;
  for(const start of [0,Math.PI-.04,-Math.PI+.02]){
    for(const velocity of [-1,-.45,0,.45,1]){
      for(const offset of [-.4,-.25,-.08,.08,.25,.4]){
        const c=coreStart();
        c.phase='shield';c.angle=start;c.velocity=velocity;c.safeUntil=0;
        const h:Hazard={kind:'beam',angle:start+.5*orbitalSpeed-offset,y:0,born:-1,impact:.5,spent:false};
        c.threats.push(h);
        const hint=avoidance(c,h);
        let hit=false;
        for(let i=0;i<=30;i++)if(coreTick(c,idle,dt,false,[]).damage)hit=true;
        if(hint.safe){
          safeCount++;
          expect(hit).toBe(false);
        }
        if(Math.abs(offset)===.25 && velocity===-Math.sign(offset)){
          expect(hint.safe).toBe(false);
          expect(hit).toBe(true);
        }
      }
    }
  }
  expect(safeCount).toBeGreaterThan(30);
});

it('自動旋回中のレーザー予告は入力がなければ同じ側を指し、逆側へ操舵した時だけ追従する',()=>{
  for(const start of [0,-1,Math.PI-.03,-Math.PI+.03]){
    const c=coreStart();
    c.phase='shield';c.angle=start;c.pattern=1;c.nextThreat=0;
    coreTick(c,idle,dt,false,[]);
    const beam=c.threats[0]!;
    expect(beam.kind).toBe('beam');
    const initial=avoidance(c,beam).direction;
    for(let i=0;i<35;i++){
      coreTick(c,idle,dt,false,[]);
      expect(avoidance(c,beam).direction).toBe(initial);
    }
    for(let i=0;i<10;i++)coreTick(c,{...idle,dx:-initial},dt,false,[]);
    expect(avoidance(c,beam)).toMatchObject({safe:false,direction:-initial});
  }
});

it('両側に逃げられる時は直前の照準と同じ方向を案内し、照準先が変わっても反転しない',()=>{
  for(const [pattern,angle,height,side] of [[1,.51,0,-1],[1,-.51,0,1],[0,1,1,1],[0,2,-1,-1]] as const){
    const c=coreStart();
    c.phase='shield';c.angle=angle;c.height=height;c.pattern=pattern;c.nextThreat=0;
    coreTick(c,idle,dt,false,[]);
    const h=c.threats[0]!;
    const a=coreAim(c);
    expect(Math.sign(pattern===1?a.delta:a.y-height)).toBe(side);
    expect(avoidance(c,h)).toMatchObject({safe:false,direction:side});
    a.device!.hp=0;
    expect(avoidance(c,h).direction).toBe(side);
  }
});

it('衝撃波は近い側でも高度の限界を越えない方向へ誘導する',()=>{
  const c=coreStart();
  const wave:Hazard={kind:'wave',angle:0,y:2,born:0,impact:1,spent:false};
  c.height=5;
  expect(avoidance(c,wave)).toMatchObject({safe:false,direction:1});
  c.height=11;
  expect(avoidance(c,{...wave,y:9})).toMatchObject({safe:false,direction:-1});
  c.height=-11;
  expect(avoidance(c,{...wave,y:-9})).toMatchObject({safe:false,direction:1});
});

it('同じ方向の操作を求める予告が出たら回避を優先し、照準の矢印を隠す',()=>{
  const h:Hazard={kind:'iris',angle:0,y:3,born:0,impact:2,spent:false};
  const lift={delta:0,lock:false},turn={delta:-1,lock:false};
  expect(showAimGuide(lift,[h],0)).toBe(false);
  expect(showAimGuide(turn,[h],0)).toBe(true);
  const beam:Hazard={...h,kind:'beam'};
  expect(showAimGuide(turn,[beam],0)).toBe(false);
  expect(showAimGuide(lift,[beam],0)).toBe(true);
  expect(showAimGuide(lift,[h,beam],0)).toBe(false);
  expect(showAimGuide(turn,[h,beam],0)).toBe(false);
  expect(showAimGuide(lift,[beam],1)).toBe(false);
  expect(showAimGuide(lift,[],2)).toBe(true);
});

it('追尾弾は最終進路が決まるまで安全表示を出さず、回転の終了時刻も判定する',()=>{
  const c=coreStart();
  const h:Hazard={kind:'missile',angle:1,y:0,born:0,impact:1,spent:false};
  expect(avoidance(c,h).safe).toBe(false);
  c.time=.5;
  expect(avoidance(c,h)).toMatchObject({safe:true,rolling:false});
  h.angle=.5*orbitalSpeed;
  c.roll=h.impact-orbitRoll-.02;
  expect(avoidance(c,h).safe).toBe(false);
  c.roll=h.impact-evadePrompt;
  expect(avoidance(c,h)).toMatchObject({safe:true,rolling:true});
});

it('実際の旋回カメラで上下限・一周境界でも手前の機体と照準を画面内に保つ',()=>{
  const c=coreStart({phase:'shield',era:2,hp:coreMax,angle:0,height:0});
  const project=new T.Vector3();
  for(const aspect of [9/16,4/3,16/9,21/9]){
    const camera=new T.PerspectiveCamera(52,aspect,.06,600);
    for(const angle of [-Math.PI,-2,0,1,Math.PI])for(const height of [-altitudeLimit,0,altitudeLimit]){
      Object.assign(c,{angle,height});
      aimCamera(camera,c,false);
      const plane=project.copy(orbitPoint(angle,height)).project(camera);
      expect(Math.abs(plane.x)).toBeLessThan(.001);
      expect(plane.y).toBeGreaterThan(-.76);expect(plane.y).toBeLessThan(-.12);
      expect(Math.abs(project.set(0,0,0).project(camera).y)).toBeLessThan(.24);
      const aim=project.copy(coreAim(c).target).project(camera);
      expect(Math.max(Math.abs(aim.x),Math.abs(aim.y))).toBeLessThan(.9);
      for(const t of [1.5,4.5,7.5]){
        c.phase='reinforcement';c.time=t;c.age=t;
        aimCamera(camera,c,false);
        const wing=project.copy(wingPosition(c).position).project(camera);
        expect(Math.abs(wing.x)).toBeLessThan(1);
      }
      c.phase='shield';
    }
  }
});

it('上下左右は機体の位置を変え、狙いがずれた照射は装置に当たらない',()=>{
  const c=coreStart();
  skipCoreIntro(c);coreTick(c,idle,dt,false,[]);
  for(let i=0;i<tickRate;i++)coreTick(c,{...idle,dy:1,dx:-1},dt,false,[]);
  expect(c.angle).toBeLessThan(0);expect(c.height).toBe(altitudeLimit);
  expect(coreTick(c,{...idle,fire:true},dt,false,[])).toMatchObject({fired:true,hit:false});
  for(let i=0;i<2*tickRate;i++)coreTick(c,{...idle,dy:-1,dx:1},dt,false,[]);
  expect(c.angle).toBeGreaterThan(.6);expect(c.height).toBe(-altitudeLimit);
  expect(c.threats).toHaveLength(0);
});

it('予告中は無傷で、発射時だけ位置と回避を判定する。回転は追尾弾にのみ有効',()=>{
  for(const kind of ['wave','beam','missile','iris'] as const){
    const c=coreStart({phase:'heart',era:2,hp:chaseFloor,angle:0,height:0});
    c.safeUntil=0;
    const hazard:Hazard={kind,angle:.19,y:kind==='iris'?7:0,born:0,impact:1,spent:false};
    c.threats.push(hazard);
    for(let i=0;i<tickRate-1;i++)expect(coreTick(c,idle,dt,false,[]).damage).toBeUndefined();
    const input={...idle,roll:true};
    const hit=coreTick(c,input,dt,false,[]).damage??coreTick(c,input,dt,false,[]).damage;
    expect(hit).toBe(kind==='missile'?undefined:kind);
    expect(hazard.spent).toBe(true);
    expect(coreTick(c,idle,dt,false,[]).damage).toBeUndefined();
    expect(dangerAt(hazard,2,kind==='iris'?7:10)).toBe(false);
  }
});

function flightAt(hp:number,era:number,phase:'shield'|'heart'|'chase'){
  return createMission({stage:17,sector:4,core:{phase,era,hp,height:0,angle:Math.PI-.001}});
}

it('転移の途中で高度・角度・機体とコアの耐久を維持し、到着後は安全な状態で再挑戦できる',()=>{
  for(const [era,to,hp] of [[2,0,shieldFloor],[0,1,375],[1,2,chaseFloor]] as const){
    const m=flightAt(hp+1,era,era===2?'shield':'chase'),c=m.core!;
    c.devices.forEach(d=>d.hp=0);m.health=hull-2;c.height=2;
    advance(m,1,{...idle,fire:true});
    expect(c.transit?.to).toBe(to);
    const expected={angle:c.angle,height:2,hp};
    advance(m,Math.floor(transitTime*tickRate*.75),{dx:1,dy:-1,roll:true,fire:true});
    expect(c).toMatchObject({...expected,era});expect(c.threats).toHaveLength(0);
    expect(m.fired).toBe(1);
    for(let i=0;i<tickRate*2&&c.transit;i++)advance(m,1,idle);
    expect(c.transit).toBeUndefined();expect(c).toMatchObject({...expected,era:to});
    expect(m.health).toBe(hull-2);
    expect(c.safeUntil).toBeGreaterThan(c.time);
    if(to===2){skipCoreIntro(c);advance(m,1,idle);}
    const retry=createMission(m.checkpoint);
    expect(retry.core).toMatchObject({...expected,era:to,phase:to===2?'heart':'chase',threats:[]});
    expect(retry.enemies).toHaveLength(0);
    expect(retry.pilot.era).toBe(to);
    expect(retry.health).toBe(hull);
  }
});

it('再戦時も援軍だけでは停止しない。最後の一発で警告が消え、停止演出後にのみ勝利する',()=>{
  const m=flightAt(1,2,'heart'),c=m.core!;
  advance(m,2*tickRate,idle);
  expect(m.state).toBe('running');expect(c.hp).toBe(1);
  c.height=coreAim(c).y;
  c.threats.push({kind:'wave',impact:c.time+1,y:c.height,angle:c.angle,born:c.time,spent:false});
  advance(m,1,{...idle,fire:true});
  expect(c.phase).toBe('shutdown');expect(c.hp).toBe(0);expect(c.threats).toHaveLength(0);
  expect(m.state).toBe('running');
  skipCoreIntro(c);
  advance(m,Math.floor((shutdownTime-.15)*tickRate),{...idle,fire:true});
  expect(m.state).toBe('running');expect(m.health).toBe(hull);expect(m.fired).toBe(1);
  advance(m,tickRate,idle);
  expect(m.state).toBe('victory');expect(c.phase).toBe('clear');
  const total=m.points;
  advance(m,tickRate,idle);expect(m.points).toBe(total);
});

it('外郭の防衛機撃破で円形戦に入り、三時代を通過後、最終弾まで操作が必要',()=>{
  const m=createMission({stage:17,sector:4});
  const fly=demonstration('ridge'),phases=new Set<string>(),eras=new Set<number>();
  const legs:number[]=[];
  for(let i=0;i<900*tickRate && m.state!=='victory' && m.state!=='defeat';i+=2){
    advance(m,2,fly);
    if(!m.core)continue;
    if(!phases.has(m.core.phase))legs.push(Math.round(m.pilot.elapsed));
    phases.add(m.core.phase);eras.add(m.pilot.era);
    if(m.core.phase==='entry'){
      expect(m.state).toBe('running');
      expect(m.checkpoint.core?.phase).toBe('shield');
    }
    if(m.core.phase!=='clear')expect(m.state).not.toBe('victory');
  }
  expect([...phases]).toEqual(['entry','shield','chase','reinforcement','heart','shutdown','clear']);
  expect([...eras]).toEqual([2,0,1]);
  expect(legs[5]).toBeGreaterThan(legs[4]!);
  expect(m.core!.era).toBe(2);expect(m.state).toBe('victory');
});

it('コア戦で撃墜されても直前の段階から復帰し、他のステージに操作状態を残さない',()=>{
  const m=flightAt(375,1,'chase');
  advance(m,100*tickRate,idle);
  expect(m.state).toBe('defeat');
  const retry=createMission(m.checkpoint);
  expect(retry.core?.phase).toBe('chase');
  expect(retry.health).toBe(hull);expect(retry.core?.threats).toHaveLength(0);
  expect(createMission({stage:0}).core).toBeUndefined();
});

it('致命傷と射撃が同じフレームなら撃墜が確定し、リトライ前に勝利演出へ進まない',()=>{
  const m=createMission({stage:17,core:{phase:'heart',hp:1,angle:0,height:0,era:2}});
  const c=m.core!;
  c.safeUntil=0;
  m.health=2;
  c.threats.push({kind:'beam',angle:0,impact:dt,born:-1,y:0,spent:false});
  advance(m,1,{...idle,fire:true});
  expect(m.state).toBe('defeat');
  expect(m.cues).not.toContain('fire');
  expect(c).toMatchObject({phase:'heart',hp:1});
  expect(createMission(m.checkpoint).core).toMatchObject({phase:'heart',hp:1,threats:[]});
});

it('追跡先ごとに違う順で攻撃し、最終形態の複合攻撃には同時に抜けられる方向がある',()=>{
  for(const ace of [false,true]){
    const order:string[][]=[];
    for(const era of [0,1,2]){
      const c=coreStart({phase:era===2?'heart':'chase',hp:240,angle:3,height:7,era});
      const turns:string[]=[];
      for(let i=0;i<tickRate*30 && turns.length<8;i++){
        const n=c.pattern;
        coreTick(c,idle,dt,ace,[]);
        if(c.pattern===n)continue;
        const active=c.threats.filter(h=>!h.spent);
        turns.push(active.map(h=>h.kind).join('+'));
        const first=active[0]!;
        expect(first.impact-c.time).toBeGreaterThan(1.2);
        if(active.length<2)continue;
        expect(active).toHaveLength(2);
        const second=active[1]!;
        expect(second.impact).toEqual(first.impact);
        // Allow half a second to react. The turn and climb are physical
        // key presses, not teleportation into a known safe zone.
        while(c.time<first.born+.5)coreTick(c,idle,dt,ace,[]);
        const target=first.kind==='iris'?first.y:first.y+(first.y>0?-7:7);
        while(!first.spent){
          const dy=Math.abs(target-c.height)>.4?Math.sign(target-c.height):0;
          const outcome=coreTick(c,{...idle,dx:1,dy},dt,ace,[]);
          expect(outcome.damage).toBeUndefined();
        }
        for(const h of active)expect(dangerAt(h,c.angle,c.height)).toBe(false);
      }
      order.push(turns);
    }
    expect(order[0]).not.toEqual(order[1]);
    expect(order[2]).toContain('iris+beam');
    expect(order[2]).toContain('wave+beam');
  }
});

it('1997年の2か所と2047年の3か所の開口部は回転し、射線と照準が一致する',()=>{
  for(const era of [0,1]){
    const c=flightAt(era?375:shieldFloor,era,'chase').core!;
    const original=vents(c);
    expect(original).toHaveLength(era?3:2);
    expect(c.devices).toEqual([]);
    c.age=c.time=1.86;
    const focus=vents(c)[0]!;
    expect(Math.abs(wrap(focus.angle-original[0]!.angle))).toBeGreaterThan(.6);
    c.height=focus.y;
    c.angle=wrap(focus.angle+sightAngle+.08);
    expect(coreAim(c).lock).toBe(false);
    const hp=c.hp;
    expect(coreTick(c,{...idle,fire:true},dt,false,[]).hit).toBe(false);
    expect(c.hp).toBe(hp);
    for(let i=0;i<12;i++)coreTick(c,idle,dt,false,[]);
    const next=vents(c)[0]!;
    c.angle=wrap(next.angle);
    c.height=next.y;
    expect(coreTick(c,{...idle,fire:true},dt,false,[]).hit).toBe(true);
    expect(c.hp).toBe(hp-1);
    const aim=coreAim(c);
    expect(aim.port).toBeDefined();
    expect(c.beam!.to).toEqual(aim.target);
    expect(Math.hypot(aim.target.x,aim.target.z)).toBeCloseTo(portRadius);
    expect(aim.target.y).toBeCloseTo(aim.port!.y*.55);
  }
});

it('最終面の補給環は4つとも通過や見送りができ、年代も戦闘形式も変えない',()=>{
  for(let mask=0;mask<16;mask++){
    const m=createMission({stage:17});
    const fly=demonstration('ridge');
    let count=0;
    for(let i=0;i<4;i++){
      const hit=!!(mask&(1<<i)),gate=m.level.gates[i]!;
      // Run every preceding obstacle and volley before choosing the line
      // through this hoop. Jumping the clock would leave stale walls active.
      advance(m,15*tickRate-1,fly);
      expect(m.state).toBe('running');
      expect(m.ticks).toBe((i+1)*15*tickRate-1);
      m.pilot.x=hit?gate.x:0;
      m.pilot.y=hit?gate.y:gate.y<=7?12:2;
      m.health=5;
      advance(m,1,idle,true);
      expect(m.pilot.era).toBe(2);
      expect(m.core).toBeUndefined();
      if(hit)count++;
      expect(m.gateHits).toBe(count);
      expect(m.lastWarp).toBeLessThan(0);
      expect(m.health).toBe(hit?6:5);
      expect(m.checkpoint.era).toBe(2);
    }
    expect(m.enemies[0]!.pattern).toBe('boss');
  }
});

for(const difficulty of ['standard','ace'] as const){
  for(const [step,delay,fromStart] of [[12,18,false],[18,18,false],[24,24,false],[24,24,true]] as const){
    const start=fromStart?'外郭から':'再開地点から';
    it(difficulty+' '+start+'の円形戦で指示を'+step+'フレームごとに読み、'+delay+'フレーム後に入力して突破できる',()=>{
      let m=createMission(fromStart?{stage:17,difficulty}:{stage:17,difficulty,sector:4,core:coreStart().checkpoint});
      if(fromStart){
        // An uninterrupted entry carries the original clock into the warning patterns.
        const fly=demonstration('coast');
        while(m.ticks<150*tickRate && (m.state==='running'||m.state==='finishing') && m.core?.phase!=='shield')advance(m,1,fly);
        expect(m.core?.phase).toBe('shield');
      }
      let attempts=1,attemptStart=0;
      // This pilot only sees the current arrow, elevation cue and warnings.
      // It cannot query the next attack, predicted damage or the demo pilot.
      const queue:typeof idle[]=[];
      let input=idle;
      for(let i=0;i<15*60*tickRate && m.state==='running';i++){
        const c=m.core!;
        if((i-attemptStart)%step===0){
          input={...idle,fire:true};
          const warnings=c.threats.filter(h=>!h.spent);
          const aim=coreAim(c);
          if(showAimGuide(aim,warnings,c.time)){
            if(Math.abs(aim.delta)>=sightAngle)input.dx=Math.sign(aim.delta);
            else if(!aim.lock)input.dy=Math.sign(aim.y-c.height);
          }
          for(const h of warnings){
            const {direction,safe}=avoidance(c,h);
            if(h.kind==='beam')input.dx=safe?0:direction;
            if(h.kind==='wave'||h.kind==='iris')input.dy=safe?0:direction;
            if(h.kind==='missile'&&!safe&&h.impact-c.time<evadePrompt){
              if(c.time-c.roll>=orbitCooldown)input.roll=true;
              else input.dx=direction;
            }
          }
        }
        queue.push(input);
        input={...input,roll:false};
        advance(m,1,queue.length>delay?queue.shift()!:idle);
        if(m.health===0 && step>12 && attempts<4){
          attempts++;
          if(fromStart)attemptStart=i+1;
          queue.length=0;
          input=idle;
          m=createMission(m.checkpoint);
        }
      }
      expect(m.state,m.core!.phase+' / '+m.core!.hp+' / '+m.defeatedBy).toBe('victory');
    });
  }
}

it('開口部を閉じた瞬間も別の射線が残り、閉じた場所への射撃は無効',()=>{
  for(const era of [0,1]){
    const damage=era?27:45;
    const hp=(era?outpostFloor:shieldFloor)-damage+1;
    const c=flightAt(hp,era,'chase').core!;
    const target=coreAim(c).port!;
    const shot={...idle,fire:true};
    expect(coreTick(c,shot,dt,false,[]).hit).toBe(true);
    expect(c.sealed?.index).toBe(target.index);
    expect(c.collapse?.position).toMatchObject(c.beam!.to);
    expect(coreAim(c).port!.index).not.toBe(target.index);
    expect(vents(c).filter(p=>!p.sealed)).toHaveLength(era?2:1);
    for(let i=0;i<12;i++)coreTick(c,idle,dt,false,[]);
    expect(coreTick(c,shot,dt,false,[])).toMatchObject({fired:true,hit:false});
    expect(c.hp).toBe(hp-1);
    // The pilot can reach the next opening without waiting for a timer.
    const fly=demonstration('coast');
    const m=flightAt(hp,era,'chase');
    m.core=c;
    advance(m,tickRate*14,fly);
    expect(c.hp).toBeLessThan(hp-1);
  }
});
