import { afterEach, describe, expect, it, vi } from 'vitest';
import { run } from './Retrace';
import { demonstration } from './demo';
import type { Mission } from './mission';
import { levels } from './levels';
import { scoreSlot } from './progress';
import { chapters, sequence, signalAge, stepSequence, type Sequence } from './story';
import { cinemaButtons, nextBox, reportButtons, skipBox } from './radio';

// Drive the actual input handlers and fixed-tick campaign with an in-memory
// display. Only drawing is replaced: the shots, collisions and saves are real.
const display:{reveals?:number;mission?:Mission; shot?:Sequence; stage?:number}={};
const noop=()=>{};
vi.mock('./world',()=>({
  world:()=>({
    reduced:{matches:false},resize:noop,dispose:noop,
    navigation:()=>({draw:noop,select:(id:number)=>{display.stage=id;}}),
    render(_flight:unknown,_time:number,_title:boolean,_era:number,m:Mission){
      display.mission=m;
      return {project:()=>({x:0,y:0,visible:true})};
    },
    panorama(t:number){if(t===0)display.reveals=(display.reveals??0)+1;},
    coreProject:()=>({x:0,y:0}),
    sequence(s:Sequence){display.shot=s;}
  })
}));

function theater(cleared=0){
  let time=0,draw:FrameRequestCallback;
  const screen=new EventTarget(),keys=new EventTarget();
  const lines:string[]=[];
  const scores=new Map<string,string>();
  for(const level of levels.slice(0,cleared))scores.set('retrace:best:'+scoreSlot(level.id)+':ace','1200');
  const gradient=()=>({addColorStop:noop});
  const pen=new Proxy({
    canvas:screen,createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:(s:string)=>({width:s.length*10}),
    fillText:(s:string)=>{lines.push(s);}
  },{get:(target,k)=>Reflect.get(target,k)??noop});
  const canvas=Object.assign(screen,{width:960,height:540,style:{},getContext:()=>pen,
    getBoundingClientRect:()=>({left:0,top:0,width:960,height:540})});
  vi.stubGlobal('window',keys);
  const gpu=Object.assign(new EventTarget(),{getContext:()=>pen});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>pen})});
  vi.stubGlobal('innerWidth',960);
  vi.stubGlobal('innerHeight',540);
  vi.stubGlobal('devicePixelRatio',1);
  vi.stubGlobal('requestAnimationFrame',(cb:FrameRequestCallback)=>{draw=cb;return 1;});
  vi.stubGlobal('cancelAnimationFrame',noop);
  vi.stubGlobal('performance',{now:()=>time});
  vi.stubGlobal('localStorage',{getItem:(k:string)=>scores.get(k),setItem:(k:string,v:string)=>scores.set(k,v)});
  display.reveals=0;
  display.mission=display.shot=display.stage=undefined;
  const stop=run(canvas as unknown as HTMLCanvasElement,noop,false,gpu as unknown as HTMLCanvasElement)!;
  const input=(code:string,on=true)=>keys.dispatchEvent(Object.assign(new Event(on?'keydown':'keyup'),{code}));
  function key(code:string){input(code);input(code,false);}
  function frame(ms=1000/60+.00001){lines.length=0;time+=ms;draw(time);}
  function click(rect:ReturnType<typeof skipBox>){
    screen.dispatchEvent(Object.assign(new Event('click'),{clientX:rect.x+rect.w/2,clientY:rect.y+rect.h/2}));
  }
  function fly(onReveal?:()=>void){
    const control=demonstration('coast');
    const m=display.mission!;
    for(let i=0;i<72000 && m.state!=='victory' && m.state!=='defeat';i++){
      const {dx,dy,fire,roll}=control(m);
      input('KeyA',dx<0);input('KeyD',dx>0);
      input('KeyW',dy>0);input('KeyS',dy<0);
      input('Space',fire);input('ShiftLeft',roll);
      frame();
      if(onReveal && display.reveals){
        onReveal();
        onReveal=undefined;
      }
    }
    expect(m.state,`${m.level.name} / ${m.pilot.elapsed.toFixed(2)}s / ${m.core?.phase??m.phase} / ${m.defeatedBy}`).toBe('victory');
  }
  return {key,frame,lines,click,fly,scores,stop,gpu};
}

afterEach(()=>vi.unstubAllGlobals());

describe('追跡作戦',()=>{
  it('出撃前の一時停止とスキップは戦闘の時間やゲートに影響しない',()=>{
    const t=theater();
    t.key('Enter');t.key('Enter');t.frame(200);t.key('KeyP');t.frame(200);
    expect(display.shot?.paused).toBe(true);
    expect(display.shot?.elapsed).toBe(.2);
    expect(display.mission).toBeUndefined();
    t.click(skipBox(960,540));t.frame();
    expect(display.shot?.paused).toBe(false);
    expect(display.mission).toBeUndefined();
    t.click(skipBox(960,540));t.frame();
    expect(display.mission?.ticks).toBe(1);
    expect(display.mission?.gateHits).toBe(0);
    t.stop();
  });

  it('初めての未来を見渡す間は戦闘が止まり、停止・再開・スキップ後の入力は持ち越さない',()=>{
    const t=theater();
    t.key('Enter');t.key('Enter');t.key('Enter');t.frame();
    const m=display.mission!;
    const check=vi.fn(()=>{
      const {ticks,fired,gateHits}=m;
      expect(m.pilot.era).toBe(2);
      expect(t.scores.get('retrace:future')).toBe('seen');
      t.frame(200);t.key('KeyP');t.frame(200);
      expect(t.lines).toContain('一時停止');
      t.frame(8000);
      t.key('Enter');t.frame(200);
      t.key('Space');t.key('ShiftLeft');t.frame(200);
      expect(m).toMatchObject({ticks,fired,gateHits});
      t.key('Enter');t.frame();
      expect(m).toMatchObject({ticks:ticks+1,fired,gateHits});
    });
    t.fly(check);
    expect(check).toHaveBeenCalledOnce();
    expect(display.reveals).toBe(1);
    t.stop();
  });

  it('無操作で撃墜後は成績を保存せず、区間の再開と最初からの再挑戦は即時',()=>{
    const t=theater();
    t.key('Enter');t.key('Enter');t.key('Enter');t.frame();
    const lost=display.mission!;
    for(let i=0;i<600 && lost.state==='running';i++) t.frame(200);
    t.frame();
    expect(lost.defeatedBy).toBeDefined();
    expect(t.lines).toContain('この区間から再開');
    expect(t.scores.size).toBe(0);
    t.click(nextBox(960,540));t.frame();
    expect(display.mission?.checkpoint).toEqual(lost.checkpoint);
    expect(display.mission?.state).toBe('running');
    for(let i=0;i<600 && display.mission?.state==='running';i++) t.frame(200);
    t.key('KeyR');t.frame();
    expect(display.mission?.ticks).toBe(1);
    t.key('Escape');t.key('Enter');t.key('Enter');
    const duration=sequence(0,'launch').duration;
    for(let i=0;i<Math.ceil(duration/.2)+4;i++)t.frame(200);
    expect(display.mission?.pilot.elapsed).toBeGreaterThan(0);
    expect(display.mission?.pilot.elapsed).toBeLessThan(4);
    t.stop();
  });

  it('撃墜時のタイトルボタンは記録を残さずタイトルに戻す',()=>{
    const t=theater();
    t.key('Enter');t.key('Enter');t.key('Enter');t.frame();
    for(let i=0;i<700 && !t.lines.includes('撃墜されました');i++) t.frame(200);
    expect(t.lines).toContain('撃墜されました');
    const buttons=reportButtons(960,540,true);
    expect(buttons.map(b=>b.code)).toEqual(['Enter','KeyR','Escape']);
    t.click(buttons[2]!);t.frame();
    expect(t.lines).toContain('RE:TRACE');
    expect(t.scores.size).toBe(0);
    t.stop();
  });

  it('デモを完走しても記録や帰投時のネタバレを出さない',()=>{
    const t=theater();
    t.key('KeyV');
    for(let i=0;i<1000 && !t.lines.includes('デモ飛行終了');i++) t.frame(180);
    expect(display.mission?.state).toBe('victory');
    expect(t.lines).toContain('デモ飛行終了');
    expect(t.scores.size).toBe(0);
    expect(display.shot).toBeUndefined();
    t.stop();
  });

  it('全18面を順にクリアし、帰投の途中で保存済み。通信を再生しても成績を二重加算しない',()=>{
    const t=theater();
    t.key('Enter');
    for(const {id:stage} of levels){
      expect(display.stage).toBe(stage);
      t.key('Enter');t.frame(200);
      expect(display.shot?.kind).toBe('launch');
      expect(display.shot?.stage).toBe(stage);
      t.key('Enter');t.frame();t.fly();t.frame();
      const ending=display.shot!;
      expect(ending.kind).toBe('return');
      expect(t.scores.get('retrace:best:'+scoreSlot(stage)+':standard')).toBe(String(display.mission?.points));
      if(stage===7){
        for(let i=0;i<200 && signalAge(ending)===undefined;i++) t.frame(200);
        expect(signalAge(ending)).toBeDefined();
      }
      t.key('Enter');t.frame();
      expect(t.lines).toContain('任務完了');
      expect(signalAge(ending)).toBeUndefined();
      const saved=[...t.scores];
      if(stage===2) t.click(reportButtons(960,540,false).find(b=>b.code==='KeyV')!);
      else t.key('KeyV');
      t.frame();
      expect(display.shot?.index).toBe(0);
      for(let i=0;i<Math.ceil(ending.duration/.2)+3 && !t.lines.includes('任務完了');i++) t.frame(200);
      expect(t.lines).toContain('任務完了');
      expect([...t.scores]).toEqual(saved);
      t.click(nextBox(960,540));
    }
    expect(display.stage).toBe(17);
    expect(display.reveals).toBe(1);
    t.stop();
  },60000);
});

it('通信の操作表示をクリックして戻る、ログを開く、停止する',()=>{
  const t=theater();
  t.key('Enter');t.key('Enter');t.frame(100);
  const event=display.shot!;
  const hit=(code:string)=>{
    t.click(cinemaButtons(960,540,event.log).find(b=>b.code===code)!);t.frame();
  };
  hit('next');expect(event.index).toBe(1);
  hit('prev');expect(event.index).toBe(0);
  hit('log');expect(event.log).toBe(true);
  hit('next');expect(event.index).toBe(1);
  hit('log');expect(event.log).toBe(false);
  hit('pause');expect(event.paused).toBe(true);
  const t0=event.elapsed;
  t.frame(200);expect(event.elapsed).toBe(t0);
  t.click(skipBox(960,540));t.frame();expect(event.paused).toBe(false);
  expect(display.mission).toBeUndefined();
  t.stop();
});

it('通信の巻き戻し、ログ閲覧、スキップは離陸前のまま進む',()=>{
  const t=theater();
  t.key('Enter');t.key('Enter');t.frame(100);
  t.key('Space');t.key('Space');t.key('KeyL');t.frame();
  const event=display.shot!;
  expect(event.log).toBe(true);
  expect(event.index).toBe(2);
  t.key('ArrowLeft');t.frame();
  expect(event.index).toBe(1);
  const time=event.elapsed;
  t.frame(200);expect(event.elapsed).toBe(time);
  expect(display.mission).toBeUndefined();
  t.key('Escape');t.key('Enter');t.frame();
  expect(display.mission?.ticks).toBe(1);
  t.stop();
});

it('再起動時に最初の未クリア面を選ぶ。出撃を決めるまで戦闘も会話も始めない',()=>{
  for(const count of [0,2,7,11,16,17,18]){
    const t=theater(count);
    const id=Math.min(count,17);
    t.frame();
    expect(t.lines.some(line=>line.includes(levels[id]!.name))).toBe(true);
    t.key('Enter');t.frame();
    expect(display.stage).toBe(id);
    expect(display.shot).toBeUndefined();
    expect(display.mission).toBeUndefined();
    t.key('ArrowRight');t.frame();
    expect(display.stage).toBe(0);
    t.key('ArrowLeft');t.frame();
    expect(display.stage).toBe(id);
    expect(t.scores.size).toBe(count);
    t.stop();
  }
});

it('ステージ選択画面の帰投映像はクリア済みの面に限り、再生後も記録は変更しない',()=>{
  const t=theater(1);
  const before=[...t.scores];
  t.key('Enter');expect(display.stage).toBe(1);
  t.key('KeyV');t.frame();
  expect(display.shot).toBeUndefined();
  t.key('ArrowLeft');t.key('KeyV');t.frame();
  expect(display.shot).toMatchObject({stage:0,kind:'return'});
  t.key('KeyL');t.frame();
  expect(display.shot?.log).toBe(true);
  t.key('Escape');t.key('Enter');t.frame();
  expect(display.mission).toBeUndefined();
  expect(display.stage).toBe(0);
  expect([...t.scores]).toEqual(before);
  t.key('KeyV');t.frame(150);
  expect(display.shot?.elapsed).toBeCloseTo(.15);
  t.key('Escape');t.key('ArrowRight');t.frame();
  expect(display.stage).toBe(1);
  t.stop();
});

it('クリア済みの出撃映像を見直せる。終了後は出撃せず同じマップに戻る',()=>{
  const t=theater(1);
  const before=[...t.scores];
  t.key('Enter');expect(display.stage).toBe(1);
  t.key('KeyB');t.frame();
  expect(display.shot).toBeUndefined();
  t.key('ArrowLeft');t.key('KeyB');t.frame();
  expect(display.shot).toMatchObject({stage:0,kind:'launch'});
  t.key('Space');t.key('KeyL');t.frame();
  expect(display.shot).toMatchObject({index:1,log:true});
  t.key('KeyL');t.key('Enter');t.frame();
  expect(display.mission).toBeUndefined();
  expect(display.stage).toBe(0);
  t.key('KeyV');t.frame();
  expect(display.shot).toMatchObject({stage:0,kind:'return'});
  expect([...t.scores]).toEqual(before);
  t.stop();
});

it('会話の再生順と開示時期が設計書と一致する',()=>{
  const play=(stage:Parameters<typeof sequence>[0],kind:'launch'|'return')=>{
    const s=sequence(stage,kind);
    const lines=new Set<number>();
    while(!stepSequence(s,.18))lines.add(s.index);
    expect(lines.size).toBe(s.lines.length);
    return s.lines.map(([who,line])=>who+line).join(' ');
  };
  expect(chapters).toHaveLength(18);
  expect(play(0,'return')).toContain('さっきめっちゃ未来に行かなかったか！？');
  for(const level of levels.slice(0,7)){
    expect(play(level.id,'launch')+play(level.id,'return')).not.toMatch(/RN-017|ガイア|ユイ/);
  }
  expect(play(7,'return')).toContain('用途はまだ不明');
  expect(play(8,'return')).toContain('人類の規格');
  expect(play(9,'return')).toContain('人類を生き残らせるためだ。');
  expect(play(9,'return')).not.toMatch(/ユイ|ガイア/);
  expect(play(10,'launch')).toContain('RE:TRACE');
  expect(play(12,'return')).toContain('追跡していた相手');
  expect(play(17,'return')).toContain('帰還を許可する。おかえり。');
});

it('描画の中断中は会話も機体も止まり、復旧後に明示的に再開できる',()=>{
  const t=theater();
  const lost=()=>t.gpu.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  const restored=()=>t.gpu.dispatchEvent(new Event('webglcontextrestored'));
  t.key('Enter');t.key('Enter');t.frame(140);
  const before=display.shot!.elapsed;
  expect(lost()).toBe(false);
  expect(t.lines).toContain('3D表示の復旧を待っています');
  t.key('Enter');t.frame(6000);restored();t.frame(120);
  expect(display.shot?.elapsed).toBe(before);
  expect(display.shot?.paused).toBe(true);
  t.key('Enter');t.key('Enter');t.frame(180);
  const m=display.mission!,ticks=m.ticks;
  lost();t.key('KeyP');t.key('Space');t.frame(10000);
  restored();t.frame(400);
  expect(t.lines).toContain('一時停止');
  expect(m.ticks).toBe(ticks);
  t.key('Enter');t.frame();
  expect(m.ticks).toBe(ticks+1);
  expect(m.fired).toBe(0);
  t.stop();
  expect(lost()).toBe(true);
});
