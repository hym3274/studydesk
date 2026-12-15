import {
  gateTargets, makePath, paths, wall, walls, wave, waves,
  type Knot, type Path, type Route, type Wall, type Wave
} from './course';

export type StageId = 0 | 1 | 2;
export type Field = 'crossing'|'polar'|'moon';
export type Difficulty = 'standard'|'ace';
type Trio = readonly [number,number,number];
export type Level = {
  id:StageId;
  field:Field;
  name:string;
  branches:Record<Route,string>;
  sectors:readonly [string,Record<Route,string>,string,string,string];
  eras:readonly [number,number,number,number];
  gates:readonly {x:number;y:number}[];
  paths:Record<Route,Path>;
  walls:Record<Route,Wall[]>;
  waves:Record<Route,Wave[]>;
  boss:{name:string;eras:Trio;hp:Trio};
};

// Branches have identical positions and tangents where they split and reunite.
function split(intro:Knot[],low:Knot[],high:Knot[],exit:Knot[]) {
  return {
    coast:makePath([...intro,...low,...exit]),
    ridge:makePath([...intro,...high,...exit])
  };
}

const icePaths=split(
  [[0,0,0],[2,-4,2],[5.2,-36,16],[7.8,33,4],[11,5,0],[14.6,-24,2],[15,-24,2]],
  [[17.8,-61,0],[19.7,-21,0],[23.7,-21,0],[26.2,-54,3],[29.7,0,0]],
  [[18.1,38,52],[21.2,-17,31],[24.2,61,48],[27.2,70,7],[29.7,0,0]],
  [[30,0,0],[32.7,30,6],[35.6,-28,17],[39.1,-9,0],[41.8,51,4],[44.6,0,14],[45,0,14],
    [48.6,-64,32],[51.5,-64,18],[54.2,16,4],[57.2,0,0],[60,0,0]]
);
const iceStart=[
  wall(5.2,'left',-.9,true), wall(9.1,'down',5.6,true), wall(12.4,'right',1.8)
];
const iceEnd=[
  wall(33.2,'up',9.3,true),wall(36.5,'left',-2.3,true),wall(39.4,'down',4.5,true),
  wall(42.6,'right',2,true),wall(48.4,'down',5.3,true),wall(51.5,'up',9.4),
  wall(54.2,'right',2.4,true),wall(57.1,'left',-3,true)
];
const iceOpening=[
  wave(.5,'sweep',-6,7), wave(3.8,'ambush',8,8), wave(7.1,'sentry',-4,7), wave(10.4,'pursuit',6,5)
];
const iceApproach=[
  wave(30.1,'sentry',5,6),wave(33.4,'sweep',-6,7),wave(36.2,'ambush',7,8),
  wave(39.7,'vee',2,8),wave(42.5,'pursuit',-4,8),wave(45.3,'sentry',-5,7),
  wave(48.3,'sweep',6,8),wave(51.7,'vee',-2,6),wave(54.8,'ambush',-6,8)
];

const lunarPaths=split(
  [[0,0,0],[2,6,2],[5.8,69,34],[9.6,-8,18],[12.5,-36,4],[14.7,0,0],[15,0,0]],
  [[17.5,-38,-6],[20.5,-38,-6],[23.4,6,15],[26.2,-33,24],[29.8,0,0]],
  [[18.5,91,80],[22.1,28,111],[24.4,-9,79],[27.8,39,35],[29.8,0,0]],
  [[30,0,0],[33.7,74,-7],[36.6,35,9],[40,-47,11],[42.3,-60,31],[45,2,45],
    [48,0,100],[51.6,83,64],[54.5,0,32],[57.3,-44,5],[60,0,0]]
);
const moonIntro=[wall(7.4,'up',8.6),wall(12.1,'right',1.3)];
const moonEnd=[
  wall(34.7,'right',2),wall(38.2,'down',5),wall(41.8,'left',-2.2),
  wall(48.8,'up',8.9),wall(52.2,'right',3),wall(56.1,'down',5.6)
];
const moonOpening=[
  wave(.4,'rock',0,7),wave(2.3,'vee',0,6),wave(4.4,'rock',-2,9),wave(7.1,'pursuit',-4,8),
  wave(8.2,'rock',2,5),wave(10.4,'sentry',-4,7),wave(11.2,'rock',-1,8)
];
const moonApproach=[
  wave(30.3,'sentry',5,7),wave(31.2,'rock',1,6),wave(33.9,'ambush',-7,7),wave(35.2,'rock',-1,9),
  wave(36.9,'pursuit',5,6),wave(38.8,'sweep',-7,7),wave(39.8,'rock',2,8),wave(42,'vee',0,7),
  wave(45.3,'rock',1,6),wave(46.7,'sentry',-5,7),wave(48.1,'rock',-2,8),wave(49.7,'ambush',7,7),
  wave(51.9,'rock',1,6),wave(53.1,'sweep',6,8),wave(54.8,'pursuit',-3,7),wave(55.3,'rock',0,9)
];

export const levels:readonly [Level,Level,Level]=[
  {
    id:0,field:'crossing',name:'時代間航路',branches:{coast:'海面',ridge:'山越え'},
    sectors:['赤岩海岸',{coast:'海上トンネル',ridge:'風力発電所'},'港湾都市','海岸上空','未来機の追跡'],
    gates:gateTargets,eras:[0,1,2,0],paths,walls,waves,
    boss:{name:'未来機',eras:[1,2,0],hp:[24,28,34]}
  },
  {
    id:1,field:'polar',name:'氷河発電所',branches:{coast:'氷洞',ridge:'山頂'},
    sectors:['送電施設',{coast:'氷の洞窟',ridge:'氷河の尾根'},'水没した発電所','発電所上空','防衛機の迎撃'],
    gates:[{x:5.2,y:6},{x:4,y:10},{x:-5,y:6},{x:3,y:9}],
    eras:[1,0,2,1],paths:icePaths,
    walls:{
      coast:[...iceStart,wall(18.5,'down',5.1,true),wall(21.4,'right',2),wall(24.1,'left',-2.4,true),wall(27.4,'up',9),...iceEnd],
      ridge:[...iceStart,wall(18.5,'up',9.3,true),wall(21.4,'left',-2),wall(24.1,'right',2.4,true),wall(27.4,'down',5),...iceEnd]
    },
    waves:{
      coast:[...iceOpening,wave(15.6,'vee',-1,5),wave(18.9,'ambush',-5,6),wave(21.5,'sentry',4,7),wave(25,'pursuit',6,9),...iceApproach],
      ridge:[...iceOpening,wave(15.4,'pursuit',5,10),wave(18.5,'sentry',5,8),wave(22,'vee',-1,9),wave(25,'ambush',-7,7),...iceApproach]
    },
    boss:{name:'発電所の防衛機',eras:[0,2,1],hp:[17,18,27]}
  },
  {
    id:2,field:'moon',name:'月面採掘区',branches:{coast:'谷底',ridge:'軌道'},
    sectors:['月面採掘区',{coast:'月面調査基地',ridge:'月周回軌道'},'クレーター','衛星軌道','採掘母船の追跡'],
    gates:[{x:5.2,y:8},{x:-5,y:4},{x:5,y:11},{x:-3,y:9}],
    eras:[2,1,0,2],paths:lunarPaths,
    walls:{
      coast:[...moonIntro,wall(18.4,'down',4.7),wall(22.5,'right',1.6),wall(26.3,'up',9.4),...moonEnd],
      ridge:[...moonIntro,wall(18.4,'left',-2),wall(22.5,'up',9.3),wall(26.3,'right',2.3),...moonEnd]
    },
    waves:{
      coast:[...moonOpening,wave(15.1,'rock',-1,7),wave(16.4,'ambush',-7,6),wave(18.5,'rock',0,5),
        wave(20.6,'vee',0,6),wave(22.8,'rock',-1,9),wave(24.4,'pursuit',4,6),wave(26,'rock',2,8),...moonApproach],
      ridge:[...moonOpening,wave(15.4,'sweep',6,9),wave(16.2,'rock',1,6),wave(19,'sentry',5,8),
        wave(20.4,'rock',2,8),wave(22.8,'ambush',-6,7),wave(24.2,'rock',-1,9),wave(25.8,'vee',0,8),...moonApproach]
    },
    boss:{name:'採掘母船',eras:[1,0,2],hp:[23,23,31]}
  }
];

export function eraAt(level:Level,sector:number,phase=0) {
  return sector===4 ? level.boss.eras[phase]! : level.eras[sector]!;
}

export function area(level:Level,sector:number,route:Route,era=eraAt(level,sector)) {
  if(sector<4 && era!==level.eras[sector]){
    if(sector===1) return level.branches[route];
    return [['赤岩海岸','海岸線','港湾都市'],['氷河の谷','発電所','水没した発電所'],
      ['クレーター','月面調査基地','月面採掘区']][level.id]![era]!;
  }
  const name=level.sectors[sector]!;
  return typeof name==='string'?name:name[route];
}
export function nextStage(stage:StageId,delta=1):StageId {
  return ((stage+delta+levels.length)%levels.length) as StageId;
}
