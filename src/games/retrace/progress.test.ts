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

it('保存できなくてもプレイ中は解放する',()=>{
  const fail=()=>{throw Error('storage disabled');};
  vi.stubGlobal('localStorage',{getItem:fail,setItem:fail});
  const p=createProgress();
  p.complete(0,'ace',900);
  expect(p.unlocked(1)).toBe(true);
});
