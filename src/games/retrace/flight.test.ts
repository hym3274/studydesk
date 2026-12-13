import { expect, it } from 'vitest';
import { initial, step, target, radius, motion, speed } from './flight';

it('ゲートの内側だけ時代が進む',()=>{
  const f = initial();
  f.x = radius;
  step(f,5,0,0);
  expect(f.era).toBe(1);
  step(f,5,0,0);
  expect(f).toMatchObject({hits:1,passed:2,era:1,lastHit:false});
});
it('全ゲート通過後は結果を保持する',()=>{
  const f = initial();
  for (let i=0;i<6;i++) {
    const {x,y}=target(f)!;
    Object.assign(f,{x,y});
    step(f,5,0,0);
    expect(f.era).toBe((i+1)%3);
  }
  step(f,1,1,1);
  expect(target(f)).toBeUndefined();
  expect(f).toMatchObject({hits:6,elapsed:30});
});
it('斜めでも同じ速さで移動し飛行範囲に収まる',()=>{
  const f=initial();
  step(f,.5,1,1);
  expect(Math.hypot(f.x,f.y-7)).toBeCloseTo(4);
  step(f,2,1,1);
  expect(f).toMatchObject({x:8,y:12});
});

it('加速中も地面とゲートの相対位置は変わらない',()=>{
  const f=initial();
  const gate=motion(f).toGate;
  for(let i=0;i<25;i++){
    step(f,.17,0,0);
    expect(motion(f).distance+target(f)!.distance).toBeCloseTo(gate);
  }
  step(f,5-f.elapsed,0,0);
  expect(motion(f).distance).toBeCloseTo(gate);
  expect(motion(f).boost).toBe(1);
  step(f,5,0,0);
  expect(motion(f).distance).toBeCloseTo(2*gate);
  expect(motion(f).boost).toBe(0);
  expect(motion(f).toGate).toBe(5*speed);
});
