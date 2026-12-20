import { afterEach, expect, it, vi } from 'vitest';
import { createProgress } from './progress';

afterEach(()=>vi.unstubAllGlobals());

it('初回は左右どちらからも飛び越せず、クリア順に両難易度で解放する',()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:data.get.bind(data),setItem:data.set.bind(data)});
  const p=createProgress();
  expect(p.move(0,-1)).toBe(0);
  expect(p.move(0,1)).toBe(0);
  p.complete(1,'ace',800);
  expect(p.cleared(1)).toBe(false);
  p.complete(0,'standard',500);
  expect(p.move(0,1)).toBe(1);
  expect(p.move(1,1)).toBe(0);
  expect(p.unlocked(2)).toBe(false);
  expect(p.best(0,'ace')).toBe(0);
  p.complete(1,'ace',900);
  p.complete(1,'ace',700);
  const restored=createProgress();
  expect(restored.unlocked(2)).toBe(true);
  expect(restored.latest()).toBe(2);
  expect(restored.best(1,'ace')).toBe(900);
  expect(restored.best(1,'standard')).toBe(0);
});

it('旧版で途中のステージだけクリア済みなら、抜けているステージのクリアを待つ',()=>{
  vi.stubGlobal('localStorage',{getItem:(key:string)=>key==='retrace:best:1:ace'?'750':'NaN',setItem:vi.fn()});
  const p=createProgress();
  expect(p.unlocked(2)).toBe(false);
  p.complete(0,'standard',300);
  expect(p.unlocked(2)).toBe(true);
});

it('旧月面の点数を別の面に流用せず、共通解放を守る',()=>{
  const scores=new Map([['retrace:best:2:ace','770']]);
  vi.stubGlobal('localStorage',{getItem:scores.get.bind(scores),setItem:scores.set.bind(scores)});
  const p=createProgress();
  expect(p.best(8,'ace')).toBe(770);
  expect(p.cleared(2)).toBe(false);
  expect(p.unlocked(8)).toBe(false);
  expect(p.latest()).toBe(0);
  for(const i of [0,1,2,3,4,5,6,7] as const)p.complete(i,'standard',1200);
  expect(p.unlocked(9)).toBe(true);
  expect(createProgress().latest()).toBe(9);
  expect(createProgress().best(8,'ace')).toBe(770);
});

it('実際に01で2187年に入った時だけ一度きり。デモ、他面、再読み込みは除外',()=>{
  const scores=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:scores.get.bind(scores),setItem:scores.set.bind(scores)});
  const p=createProgress();
  expect(p.firstArrival(0,2,true)).toBe(false);
  expect(p.firstArrival(1,2,false)).toBe(false);
  expect(p.firstArrival(0,1,false)).toBe(false);
  expect(p.firstArrival(0,2,false)).toBe(true);
  expect(p.firstArrival(0,2,false)).toBe(false);
  expect(createProgress().firstArrival(0,2,false)).toBe(false);
});

it('電力か地域制御のクリア記録が欠けていれば最終戦には入れない',()=>{
  for(const missing of [14,15] as const){
    const saved=new Map<string,string>();
    for(let i=0;i<17;i++)if(i!==missing)saved.set('retrace:best:'+i+':standard','1900');
    vi.stubGlobal('localStorage',{getItem:saved.get.bind(saved),setItem:saved.set.bind(saved)});
    const p=createProgress();
    expect(p.unlocked(17)).toBe(false);
    p.complete(17,'ace',5200);
    expect(p.cleared(17)).toBe(false);
    p.complete(missing,'ace',1000);
    expect(createProgress().unlocked(17)).toBe(true);
  }
});

it('保存できなくてもプレイ中は解放する',()=>{
  const fail=()=>{throw Error('storage disabled');};
  vi.stubGlobal('localStorage',{getItem:fail,setItem:fail});
  const p=createProgress();
  p.complete(0,'ace',900);
  expect(p.unlocked(1)).toBe(true);
});
