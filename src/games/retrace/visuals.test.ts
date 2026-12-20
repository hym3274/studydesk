import * as T from 'three';
import { describe,expect,it } from 'vitest';
import { transmission } from './transmission';
import { cinema } from './cinematics';
import { sequence, shotOf, stepSequence } from './story';
import { chart } from './navigation';
import { future } from './airframe';
import { landscape } from './landscape';
import { disposeTree, radialTexture, tileLength } from './geometry';
import { lunarDepot } from './depot';
import { orbitApproach } from './biomes';
import { orbitalStation } from './orbitalStation';
import { descentAge, reentryHeat } from './flight';
import { createMission } from './mission';
import { distanceAt } from './course';
import { arsenal, deckSection, launchDeck, relayHall, sectionAt } from './defenseBay';
import { carrier } from './orbiter';
import { District, energisedRows } from './sceneryTiles';
import { levels } from './levels';

describe('ステージマップ',()=>{
  it('地上の航路は地球上、月の裏側と撤退戦は月面に収め、降下までは未来の地球を伏せる',()=>{
    for(const w of [320,390,844,960,1366,1920]){
      for(const h of [372,540,768,1080]){
        for(let page=0;page<6;page++)for(const focus of [0,1,1.5,2]){
          const view=chart(w,h,focus,focus===1.5?1.062:1,page);
          const {nodes,moon,earth,moonRadius,radius,buttons}=view;
          expect(view.dry).toBe(page>=4);
          if(page===2)expect(nodes[2]!.distanceTo(moon)).toBe(0);
          else if(page===3){
            expect(nodes[0]!.distanceTo(moon)).toBeLessThan(moonRadius);
            expect(nodes[1]!.distanceTo(moon)).toBeLessThan(moonRadius);
          }else expect(nodes.every(p=>p.distanceTo(earth)<radius)).toBe(true);
          // The entire bounds must be disjoint, not just the centres.
          const overlaps=buttons.some((b,i)=>buttons.slice(i+1).some(t=>
            Math.abs(b.x-t.x)<(b.w+t.w)/2 && Math.abs(b.y-t.y)<(b.h+t.h)/2));
          expect(overlaps).toBe(false);
        }
      }
    }
  });
  it.each([[1366,768],[390,844],[768,1024],[1280,720],[844,390],[320,568],[960,800]])(
    '%i × %i で移動中も地点と操作ボタンが画面内に収まる',(w,h)=>{
      for(let page=0;page<6;page++)for(const focus of [0,.5,1,1.5,2]){
        const {nodes,buttons}=chart(w,h,focus,1+.062*Math.abs(Math.sin(focus*Math.PI)),page);
        for(const b of buttons){
          expect(b.x-b.w/2).toBeGreaterThanOrEqual(0);
          expect(b.y-b.h/2).toBeGreaterThanOrEqual(0);
          expect(b.x+b.w/2).toBeLessThanOrEqual(w);
          expect(b.y+b.h/2).toBeLessThanOrEqual(h);
          const point=typeof b.command==='number' && Math.floor(b.command/3)===page?nodes[b.command%3]!:b;
          const hits=buttons.filter(t=>Math.abs(t.x-point.x)<=t.w/2 && Math.abs(t.y-point.y)<=t.h/2);
          expect(hits.map(t=>t.command)).toEqual([b.command]);
        }
      }
    });
});

describe('2187年のモデル',()=>{
  it('区画を破棄すると複製した模型のバッファは一度だけ解放し、共用の光源テクスチャは残す',()=>{
    const parent=new T.Scene(),group=new T.Group();
    const geo=new T.BoxGeometry(),ramp=new T.Texture(),glow=new T.Texture();
    const paint=new T.MeshToonMaterial({gradientMap:ramp});
    const assembly=new T.Group();
    assembly.add(new T.Mesh(geo,paint),new T.Mesh(geo,[paint,new T.MeshToonMaterial({gradientMap:ramp})]),
      new T.Sprite(new T.SpriteMaterial({map:glow})));
    group.add(assembly,assembly.clone());parent.add(group);
    const calls=[geo,ramp,paint,glow].map(o=>{
      const counter={n:0};
      o.addEventListener('dispose',()=>counter.n++);
      return counter;
    });
    disposeTree(group);
    expect(parent.children).toHaveLength(0);
    expect(calls.map(c=>c.n)).toEqual([1,1,1,0]);
    glow.dispose();
  });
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
  it('見渡し中に開いた湾はコースへ戻ると両岸の港に戻る',()=>{
    const {root,update}=landscape(2,'crossing');
    const parts:T.BufferGeometry[]=[];
    update(1.8,106,true,true);
    root.children[1]!.traverse(obj=>{
      if(obj instanceof T.Mesh && Number.isFinite(obj.geometry.drawRange.count))parts.push(obj.geometry);
    });
    expect(parts).toHaveLength(3);
    for(const g of parts){
      expect(g.drawRange.count).toBeGreaterThan(0);
      expect(g.drawRange.count).toBeLessThan(g.getAttribute('position').count);
      expect(g.drawRange.count%3).toBe(0);
    }
    update(2,120);
    for(const g of parts)expect(g.drawRange.count).toBe(Infinity);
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

describe('軌道エレベーターと地球降下',()=>{
  it('軌道へ上がるときと帰るときに地球の見かけの大きさと大気が逆に変化する',()=>{
    const lift=orbitApproach(true,18),orbit=orbitApproach(true,55);
    expect(lift.size).toBeGreaterThan(orbit.size);
    expect(lift.haze).toBeGreaterThan(orbit.haze);
    const departure=orbitApproach(false,0),arrival=orbitApproach(false,60);
    expect(arrival.size).toBeGreaterThan(departure.size);
    expect(arrival.haze).toBeGreaterThan(departure.haze);
  });
  it('低空側が先に大気に触れ、合流時とゲート通過時の地表は両ルートで一致する',()=>{
    for(const t of [0,15,30,45,60]){
      expect(orbitApproach(false,t,false)).toEqual(orbitApproach(false,t,true));
    }
    const low=orbitApproach(false,22),high=orbitApproach(false,22,true);
    expect(low.size).toBeGreaterThan(high.size);
    expect(low.haze).toBeGreaterThan(high.haze);
  });
  it('軌道駅・輸送船・観測施設を実際の年代で出し分け、古い時代には建てない',()=>{
    const base={time:53,distance:distanceAt(53),sector:3,high:true,film:false,x:0,height:0};
    for(const ascent of [false,true])for(const era of [0,1,2]){
      const root=new T.Group();
      const update=orbitalStation(root,ascent,era);
      if(era===0){
        expect(update).toBeUndefined();
        expect(root.children).toHaveLength(0);
        continue;
      }
      update!(base);
      expect(root.children).toHaveLength(1);
      const model=root.children[0]!;
      expect(model.visible).toBe(true);
      const before=model.position.clone();
      // A moving landmark must not jump or spawn another copy on a tile boundary.
      update!({...base,distance:base.distance+tileLength});
      expect(model.position.equals(before)).toBe(true);
      expect(root.children).toHaveLength(1);
      if(!ascent && era===2){
        expect(before.x).toBeLessThan(0);
        update!({...base,dive:2});
        expect(model.position.y).toBeGreaterThan(before.y);
        update!({...base,dive:5});
        expect(model.visible).toBe(false);
      }else expect(before.x).toBeGreaterThan(0);
      update!(base);
      expect(model.visible && model.position.equals(before)).toBe(true);
      disposeTree(root);
    }
  });
  it('交戦が長引いても監視機を追って2187年へ戻るまで最終降下を開始しない',()=>{
    const m=createMission({stage:11,sector:4});
    const earth=()=>orbitApproach(false,m.pilot.elapsed,false,descentAge(m));
    const start=earth();
    m.pilot.elapsed=187;
    m.phase=1;
    m.pilot.era=0;
    expect(earth()).toEqual(start);
    expect(reentryHeat(m)).toBe(0);
    m.phase=2;
    m.pilot.era=2;
    m.phaseAt=m.pilot.elapsed;
    expect(earth()).toEqual(start);
    m.pilot.elapsed+=3;
    expect(earth().size).toBeGreaterThan(start.size);
    expect(reentryHeat(m)).toBe(1);
    m.pilot.elapsed+=3;
    expect(earth().haze).toBeCloseTo(1);
    expect(reentryHeat(m)).toBe(0);
    const retry=createMission(m.checkpoint);
    expect(descentAge(retry)).toBe(0);
    expect(orbitApproach(false,retry.pilot.elapsed)).toEqual(start);
  });
  for(const stage of [7,11] as const)for(const route of ['coast','ridge'] as const){
    it(`STAGE ${stage+1} ${route} の最低高度でも機体とカメラが雲の外側を保つ`,()=>{
      const path=levels[stage].paths[route];
      let clearance=Infinity;
      for(let tick=0;tick<=85*60;tick++){
        const time=tick/60,d=distanceAt(time);
        const earth=orbitApproach(stage===7,time,route==='ridge',Math.max(0,time-78));
        // Ignore lateral distance for a lower bound. Allow maximum downward
        // camera shake and pitch at both ends of the boost camera travel.
        const height=2,pitch=path.pitch(d);
        clearance=Math.min(clearance,Math.hypot(height-earth.y,earth.z)-earth.size);
        for(const back of [11.45,12.8]){
          const y=height*.94+4.09-Math.sin(pitch)*back-.5;
          const z=back*Math.cos(pitch)*Math.cos(path.yaw(d));
          clearance=Math.min(clearance,Math.hypot(y-earth.y,z-earth.z)-earth.size);
        }
      }
      expect(clearance).toBeGreaterThan(5);
    });
  }
});

describe('中枢施設と軌道輸送船',()=>{
  it('入口から艦隊、主通信塔、内側の隔壁へ進み、巻き戻しても甲板が同じ座標に残る',()=>{
    expect([7,20,37,49,59].map(t=>sectionAt(Math.floor(distanceAt(t)/tileLength))))
      .toEqual(['duct','dock','dock','relay','duct']);
    const dock=new District(17,2);
    launchDeck(dock);
    const view=dock.complete(deckSection);
    function starts(distance:number){
      view.update({time:18,distance,sector:1,high:false,film:false,x:0,height:0});
      return view.group.children.filter(t=>t.visible)
        .map(t=>distance-t.position.z-view.group.position.z).sort((a,b)=>a-b);
    }
    const edge=4*tileLength,expected=[edge,edge+tileLength];
    for(const d of [edge-.125,edge,edge+.125,edge+tileLength-.125])expect(starts(d)).toEqual(expected);
    expect(starts(distanceAt(46))).toEqual([]);
    expect(starts(edge)).toEqual(expected);
    disposeTree(view.group);
  });

  it('分岐中の高度を端まで使っても同じ甲板を上下に通過できる',()=>{
    const dock=new District(17,2);
    launchDeck(dock);
    const view=dock.complete(deckSection);
    // Include the wide slab itself even when all of its vertices are outside
    // the flight corridor. The sides and columns may extend further vertically.
    const deck=new T.Box3(),tri=new T.Box3(),p=new T.Vector3();
    dock.root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const points=o.geometry.getAttribute('position'),indices=o.geometry.index;
      for(let i=0;i<(indices?.count??points.count);i+=3){
        tri.makeEmpty();
        for(let k=i;k<i+3;k++)tri.expandByPoint(p.fromBufferAttribute(points,indices?.getX(k)??k));
        if(tri.min.x<=12 && tri.max.x>=-12)deck.union(tri);
      }
    });
    expect(deck.isEmpty()).toBe(false);
    const {coast,ridge}=levels[17].paths;
    let low=-Infinity,high=Infinity;
    for(let d=4*tileLength;d<=6*tileLength;d++){
      // Keep the pilot, wings and chase camera clear of the deck.
      low=Math.max(low,coast.y(d)+16);
      high=Math.min(high,ridge.y(d)-2);
    }
    expect(low).toBeLessThan(deck.min.y);
    expect(high).toBeGreaterThan(deck.max.y);
    disposeTree(view.group);
  });

  it('両年代の輸送船と艦隊区画の描画を少数のメッシュにまとめる',()=>{
    function count(root:T.Group){
      let meshes=0;
      root.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        meshes++;
        o.geometry.computeBoundingSphere();
        expect(Number.isFinite(o.geometry.boundingSphere?.radius)).toBe(true);
      });
      return meshes;
    }
    for(const era of [1,2] as const){
      const ship=carrier(era);
      expect(count(ship)).toBe(2);
      disposeTree(ship);
    }
    for(const build of [arsenal,relayHall]){
      const d=new District(17,2);
      build(d);
      const view=d.complete();
      const calls=count(d.root);
      expect(calls).toBeGreaterThan(0);
      expect(calls).toBeLessThanOrEqual(6);
      disposeTree(view.group);
    }
  });
});

describe('戦闘の記録',()=>{
  it('月面格納庫で中央の大型機がカメラの視野内に収まり、巻き戻しても位置は変わらない',()=>{
    const glow=radialTexture(),hangar=lunarDepot(glow);
    const camera=new T.PerspectiveCamera();
    for(const aspect of [390/844,.6,1,1.15,16/9,2.4]){
      camera.aspect=aspect;
      for(const time of [0,.35,.6,1,0]){
        hangar.pose(camera,time);
        camera.updateMatrixWorld();camera.updateProjectionMatrix();
        for(const x of [-9,0,9]){
          const p=hangar.root.position.clone().add(new T.Vector3(x,4.13,-7)).project(camera);
          expect(Math.abs(p.x)).toBeLessThan(.99);
          expect(Math.abs(p.y)).toBeLessThan(.55);
          expect(Math.abs(p.z)).toBeLessThan(1);
        }
      }
    }
    disposeTree(hangar.root);glow.dispose();
  });

  it('月面の受信灯は返答後にだけ画角に入り、沈黙に戻すと消える',()=>{
    const glow=radialTexture(),site=transmission(glow);
    for(const aspect of [390/844,1,1.1,16/9,2.4]){
      const camera=new T.PerspectiveCamera(2*Math.atan(Math.max(.55,.64/aspect))*180/Math.PI,aspect,.1,640);
      for(const cut of ['reply','contact','silence'] as const)for(const p of [0,.5,1]){
        site.pose(camera,cut,p,1,aspect<1.05);
        camera.updateMatrixWorld();camera.updateProjectionMatrix();
        expect(site.light.visible).toBe(cut!=='silence');
        if(cut==='silence')continue;
        const beacon=site.light.position.clone().project(camera);
        expect(Math.abs(beacon.x)).toBeLessThan(.93);
        expect(beacon.y).toBeGreaterThan(-.42);
        expect(beacon.y).toBeLessThan(.86);
      }
    }
    disposeTree(site.root);glow.dispose();
  });

  it('再生位置を前後してもナギが分かれた後の映像で僚機が一瞬戻らない',()=>{
    const glow=radialTexture(),film=cinema(glow),ship=new T.Group();
    const camera=new T.PerspectiveCamera(58,16/9,.1,640);
    const together=sequence(16,'launch');
    const alone=sequence(17,'launch');
    film.pose(together,camera,ship,2,false,58);
    const wing=film.root.children.find(g=>g.visible && g.position.x< -4 && g.position.z===-4.5)!;
    expect(wing).toBeDefined();
    const lost=sequence(16,'return');
    stepSequence(lost,3.5);
    for(const reduce of [false,true]){
      for(const s of [lost,alone]){
        film.pose(together,camera,ship,2,reduce,58);
        expect(wing.visible).toBe(true);
        film.pose(s,camera,ship,2,reduce,58);
        expect(wing.visible,shotOf(s)).toBe(false);
        expect(ship.visible).toBe(true);
      }
    }
    disposeTree(film.root);glow.dispose();
  });

  it('最初の交戦前と制圧後の両方で奥から順に8列を点灯できる',()=>{
    const first=levels[14].waves.coast[0]!.at;
    for(const film of [false,true]){
      const duration=film?4.5:first;
      expect(energisedRows(0,film)).toBe(0);
      expect(energisedRows(duration-.1,film)).toBe(8);
      const sequence=new Set(Array.from({length:61},(_,i)=>energisedRows(i*duration/60,film)));
      expect([...sequence]).toEqual([0,1,2,3,4,5,6,7,8]);
    }
  });
});
