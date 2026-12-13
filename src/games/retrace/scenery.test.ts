import * as T from 'three';
import { describe,expect,it } from 'vitest';
import { initial, motion, passedGate, step } from './flight';
import { relief } from './geology';
import { tileLength } from './geometry';
import { planet } from './skies';
import { portals } from './portals';
import { createMission } from './mission';
import { distanceAt } from './course';
import { Track } from './track';
import { destination } from './transit';

describe('リング越しの景色',()=>{
  it('低フレームレートでも練習の各ゲートの表示位置と通過位置が一致する',()=>{
    const f=initial();
    for(let n=0;n<6;n++){
      const view=destination(f);
      Object.assign(f,{x:view.x,y:view.y});
      step(f,4.985,0,0);
      step(f,.05,1,0);
      expect(f.era).toBe(view.era);
      expect(f.x-view.x).toBeCloseTo(.015*8);
      expect(motion(f).distance).toBeCloseTo(view.distance);
      expect(passedGate(f)?.z).toBeCloseTo(0);
    }
  });

  it('分岐では左右の正しい経路を別々の描画先に毎フレーム投影する',()=>{
    const glass=portals(), track=new Track(), m=createMission();
    for(const t of [11,14,14.98]){
      m.distance=distanceAt(t);
      m.pilot.elapsed=t;
      track.update(m,m.distance);
      const seen:string[]=[];
      glass.prepare(m.pilot,m,m.level.field,(view,target)=>{
        expect(target.texture).toBe(glass.images[seen.length]);
        seen.push(view.route);
      });
      glass.update(track,m.pilot,m);
      if(t===11){
        expect(seen).toEqual([]);
        expect(glass.count).toBe(0);
        continue;
      }
      expect(seen).toEqual(['coast','ridge']);
      expect(glass.count).toBe(2);
      for(const [i,pane] of glass.group.children.entries()){
        const spec=destination(m.pilot,m,i===0?'coast':'ridge');
        const center=track.position(new T.Vector3(),{x:spec.x,y:spec.y,depth:spec.distance-m.distance});
        expect(pane.position.distanceTo(center)).toBeCloseTo(0);
      }
    }
    glass.dispose();
    track.dispose();
  });
});

describe('地形と天体',()=>{
  it('地球の視直径は約1.9度で、時間経過で位置を変えない',()=>{
    const texture=new T.DataTexture();
    const {globe,update}=planet(texture);
    const start=globe.position.clone();
    const size=2*Math.asin(globe.geometry.parameters.radius/start.length());
    expect(T.MathUtils.radToDeg(size)).toBeCloseTo(1.9,2);
    update(70);
    expect(globe.position).toEqual(start);
    globe.geometry.dispose();
    globe.material.dispose();
    texture.dispose();
  });

  it.each([true,false])('地形の両岸にタイルの切れ目がない lunar=%s',lunar=>{
    const mountain=relief(lunar,[{x:42,z:-3,height:55},{x:-64,z:-225,height:43}]);
    const pos=mountain.geometry.getAttribute('position');
    const edge=(z:number)=>{
      const points=[];
      for(let i=0;i<pos.count;i++){
        if(pos.getZ(i)===z) points.push([pos.getX(i),pos.getY(i)]);
      }
      return points;
    };
    const start=edge(0);
    expect(start.length).toBeGreaterThan(2);
    expect(edge(-tileLength)).toEqual(start);
    expect(pos.array.every(Number.isFinite)).toBe(true);
    mountain.geometry.dispose();
    mountain.material.dispose();
  });
});
