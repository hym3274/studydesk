import { expect, it } from 'vitest';
import { adaptiveResolution } from './resolution';

it('一時的な遅延と停止では解像度を変えず、負荷が続く時だけ3Dを縮小する',()=>{
  const r=adaptiveResolution();
  for(let i=0;i<1000;i++)r.sample(.2,false);
  for(let i=0;i<300;i++)r.sample(i%60===0?.19:1/60,true);
  expect(r.size(1366,768)).toEqual({width:1366,height:768});
  for(let i=0;i<270;i++)r.sample(1/30,true);
  const {width,height}=r.size(1366,768);
  expect(width).toBeLessThan(1000);
  expect(height).toBe(512);
  expect(width/height).toBeCloseTo(1366/768,2);
  expect(r.size(800,450)).toEqual({width:800,height:450});
  for(let i=0;i<3000;i++)r.sample(1/60,true);
  expect(r.size(1366,768)).toEqual({width:1366,height:768});
});

it('高解像度に戻してすぐ処理落ちした場合は短時間に解像度を往復しない',()=>{
  const r=adaptiveResolution();
  for(let i=0;i<60;i++)r.sample(1/30,true);
  for(let i=0;i<900;i++)r.sample(1/60,true);
  expect(r.size(1920,1080).width).toBe(1920);
  for(let i=0;i<116;i++)r.sample(1/30,true);
  for(let i=0;i<1350;i++)r.sample(1/60,true);
  expect(r.size(1920,1080).width).toBeLessThan(1920);
});
