import * as T from 'three';
import { describe,expect,it } from 'vitest';
import { chart } from './navigation';
import { future } from './airframe';
import { landscape } from './landscape';
import { tileLength } from './geometry';

describe('ステージマップ',()=>{
  it.each([[1366,768],[390,844],[768,1024],[1280,720],[844,390],[320,568],[960,800]])(
    '%i × %i で移動中も地点と操作ボタンが画面内に収まる',(w,h)=>{
      for(const focus of [0,.5,1,1.5,2]){
        const {nodes,buttons}=chart(w,h,focus,1+.062*Math.abs(Math.sin(focus*Math.PI)));
        for(const b of buttons){
          expect(b.x-b.w/2).toBeGreaterThanOrEqual(0);
          expect(b.y-b.h/2).toBeGreaterThanOrEqual(0);
          expect(b.x+b.w/2).toBeLessThanOrEqual(w);
          expect(b.y+b.h/2).toBeLessThanOrEqual(h);
          const point=typeof b.command==='number'?nodes[b.command]!:b;
          const hits=buttons.filter(t=>Math.abs(t.x-point.x)<=t.w/2 && Math.abs(t.y-point.y)<=t.h/2);
          expect(hits.map(t=>t.command)).toEqual([b.command]);
        }
      }
    });
});

describe('2187年のモデル',()=>{
  it('機体の頂点と法線は有限で細部をまとめて描画する',()=>{
    const glow=new T.Texture(),ship=future(glow);
    let meshes=0;
    ship.traverse(part=>{
      if(!(part instanceof T.Mesh)) return;
      meshes++;
      for(const name of ['position','normal']){
        const attribute=part.geometry.getAttribute(name);
        expect(attribute.count).toBeGreaterThan(0);
        expect(attribute.array.every(Number.isFinite)).toBe(true);
      }
    });
    expect(meshes).toBeGreaterThan(0);
    expect(meshes).toBeLessThan(20);
  });
  it('列車は港の周回境界で同期し上昇時は橋ごと非表示になる',()=>{
    const {root,update}=landscape(2,'crossing');
    const trains=root.children.map(tile=>tile.getObjectByName('commuter')!);
    update(0,tileLength-.1);
    const start=trains[0]!.position.x;
    update(.1,tileLength+.1);
    for(const train of trains){
      expect(train.position.x).toBeCloseTo(start-1.3);
      expect(train.parent!.visible).toBe(true);
    }
    update(.2,6,true);
    for(const train of trains) expect(train.parent!.visible).toBe(false);
  });
});
