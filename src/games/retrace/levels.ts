import {
  gateTargets, makePath, paths, wall, walls, wave, waves,
  type Knot, type Path, type Route, type Wall, type Wave
} from './course';

import { route } from './routes';

export type StageId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17;
export const isClassic=(id:StageId)=>id===0 || id===1 || id===8;
export const stageNumber=(id:StageId)=>String(id+1).padStart(2,'0');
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

export const levels:readonly Level[] & Record<StageId,Level>=[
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
  route({
    id:2,field:'crossing',name:'眠らない都市',zones:['郊外環状道路','高架交通網','通信ビル','駅前大通り','中央管制区'],
    eras:[1,2,0,2],boss:{name:'管制襲撃機',eras:[1,2,1],hp:[19,22,28]},gates:[8,-5,6,4,8,-3,10],
    walls:['-lr-','ruld','-d-l','lu-r','-rdl'],enemies:['vstp','tv-a','spva','tsap','avps'],
    track:[[8,1],[34,9],[-16,3],[-20,2],[-47,0],[3,4],[43,0],[-22,2],[12,5],[35,19],[-41,26],[16,6],[12,3],[-36,3],[-7,5],[37,14],[5,2]],climb:[[32,42],[55,48],[-10,32],[39,54]]
  }),
  route({
    id:3,field:'crossing',name:'緑の境界線',zones:['密林上空','河川峡谷','掘削設備','鉱山道路','精製施設'],
    eras:[1,0,2,0],boss:{name:'重装輸送機',eras:[1,0,1],hp:[23,23,30]},gates:[6,3,5,-4,9,4,7],
    walls:['-dul','ulrd','-u-r','l-du','r-lu'],enemies:['svar','v-as','vpsp','tsvt','appv'],
    track:[[14,12],[-32,20],[-10,4],[19,6],[59,1],[-21,0],[-56,5],[9,2],[11,3],[55,28],[-7,33],[-52,26],[-25,12],[48,7],[15,4],[-30,8],[-12,3]],climb:[[65,36],[44,68],[-49,48],[63,24]]
  }),
  route({
    id:4,field:'polar',name:'太陽の砂海',zones:['砂丘','鏡面パネル','集光塔','蓄電区','広域送電区'],
    eras:[1,2,0,2],boss:{name:'環状制圧機',eras:[1,2,1],hp:[22,26,29]},gates:[4,-4,9,6,4,-2,8],
    walls:['-l-R','rDlU','-DR-','UL-r','d-LR'],enemies:['vstp','stva','tvpa','atsp','vtsa'],
    track:[[-13,2],[-41,6],[21,3],[35,1],[-36,3],[4,1],[41,3],[-34,0],[-12,1],[-35,6],[32,30],[-6,32],[-27,18],[-18,8],[52,4],[-28,2],[2,6]],climb:[[67,35],[8,63],[-37,55],[51,41]]
  }),
  route({
    id:5,field:'crossing',name:'水平線の街',zones:['沖合航路','水路','海上タワー','人工島群','通信中継塔'],
    eras:[1,2,0,2],boss:{name:'海上攻撃母機',eras:[1,2,1],hp:[23,26,32]},gates:[6,4,10,-6,8,3,5],
    walls:['-lu-','-urd','-l-d','u-rl','ru-l'],enemies:['apvs','-tvs','-pva','vsta','avpv'],
    track:[[-6,1],[12,4],[41,2],[0,1],[-42,1],[-42,2],[27,1],[49,0],[-12,2],[18,9],[-18,1],[-53,0],[0,4],[34,25],[-4,6],[39,4],[17,9]],climb:[[37,30],[71,49],[6,65],[-39,36]]
  }),
  route({
    id:6,field:'crossing',name:'知能の原点',zones:['研究都市','研究所構内','通信丘陵','演算センター','旧市街'],
    eras:[1,0,2,1],boss:{name:'時代間襲撃機',eras:[0,2,0],hp:[21,24,34]},gates:[7,-5,4,5,11,1,8],
    walls:['-DrL','l-rd','R-LU','ud-L','RL-d'],enemies:['vpst','tass','vppa','tvat','pasv'],
    track:[[24,7],[28,15],[-19,8],[-36,9],[-69,1],[-13,2],[18,4],[-23,1],[0,7],[15,42],[60,25],[-11,23],[-33,6],[44,3],[-38,8],[13,3],[14,0]],climb:[[2,22],[55,60],[-40,46],[-67,31]]
  }),
  route({
    id:7,field:'moon',name:'空の果て',zones:['宇宙港','成層圏','軌道エレベーター','衛星帯','中継軌道'],
    eras:[1,2,0,2],boss:{name:'軌道中継機',eras:[1,2,1],hp:[23,25,34]},gates:[10,4,9,-3,4,4,11],
    walls:['-du-','u-rd','-r-l','l-ud','-drl'],enemies:['vspt','svr-','appr','rvts','arpv'],
    track:[[-7,7],[15,27],[19,45],[5,64],[-34,42],[-41,25],[18,33],[60,58],[0,64],[43,82],[12,109],[-49,86],[-18,59],[5,48],[-36,40],[12,22],[38,13]],climb:[[58,108],[-15,135],[-52,125],[-25,92]]
  }),
  {
    id:8,field:'moon',name:'月面採掘区',branches:{coast:'谷底',ridge:'軌道'},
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
  },
  route({
    id:9,field:'moon',name:'月の裏側',zones:['月面山脈','影の谷','稜線','暗部クレーター','リング管制区'],
    eras:[2,1,0,1],boss:{name:'リング管制防衛機',eras:[2,0,2],hp:[26,24,35]},gates:[5,6,7,-3,8,0,6],
    walls:['-ru-','dlru','l-u-','-drl','r-ul'],enemies:['rpvt','rats','prva','rvsp','tarv'],
    track:[[-26,16],[-68,42],[-37,13],[19,5],[-40,-6],[24,-7],[51,4],[-18,-5],[-7,11],[-82,18],[-34,31],[49,4],[27,1],[-24,9],[5,27],[-39,19],[-13,3]],climb:[[72,52],[24,96],[-66,88],[39,53]]
  }),
  route({
    id:10,field:'moon',name:'月面撤退戦',zones:['基地外周','格納棟','アンテナ群','退避航路','輸送船発着場'],
    eras:[2,0,1,0],boss:{name:'自律回収母機',eras:[2,1,2],hp:[23,29,34]},gates:[8,-4,4,4,10,-4,7],
    walls:['--dr','l-ru','dr-l','u-lr','d-ru'],enemies:['-asp','rtap','svpa','rtvp','stvr'],
    track:[[17,1],[-26,6],[0,9],[29,11],[-32,4],[3,-2],[-25,1],[-69,5],[0,12],[72,15],[26,45],[39,60],[-20,17],[0,2],[-48,6],[20,9],[42,1]],climb:[[73,70],[-13,82],[41,43],[33,37]]
  }),
  route({
    id:11,field:'moon',name:'青くない地球',zones:['地球周回軌道','大気圏上層','衛星軌道','環境観測網','降下軌道'],
    eras:[2,0,1,0],boss:{name:'軌道監視機',eras:[2,0,2],hp:[25,28,35]},gates:[8,-4,10,4,5,-3,10],
    walls:['--rl','-lu-','dr-l','u-rd','l-ud'],enemies:['rsva','psrv','trpa','appv','rsav'],
    track:[[17,13],[-48,29],[5,43],[26,51],[31,1],[-40,-27],[1,-36],[38,0],[0,44],[-65,25],[-34,5],[12,0],[37,-6],[-31,-27],[-46,-32],[0,-26],[34,-17]],climb:[[-21,104],[55,91],[-17,80],[-55,66]]
  }),
  route({
    id:12,field:'crossing',name:'灯りの残る街',zones:['旧商業区','道路網','屋上航路','無人駅','地下入口'],
    eras:[2,1,0,1],boss:{name:'都市封鎖機',eras:[2,1,2],hp:[26,25,36]},gates:[5,4,4,-6,8,-3,6],
    walls:['-lru','ruld','d-r-','d-rd','url-'],enemies:['vtas','tpva','svaa','ptvs','astv'],
    track:[[2,2],[34,4],[-28,8],[-36,12],[-53,1],[0,2],[-19,3],[42,2],[0,4],[15,22],[-21,11],[-47,5],[1,4],[42,8],[-11,5],[23,3],[6,1]],climb:[[21,48],[61,36],[8,65],[-48,48]]
  }),
  route({
    id:13,field:'crossing',name:'消せない歴史',zones:['赤岩海岸','海上トンネル','風力発電所','旧観測所','沖合'],
    eras:[2,0,1,0],boss:{name:'時空追跡機',eras:[2,0,2],hp:[24,32,34]},gates:[7,-5,6,6,10,0,5],
    walls:['-rld','ul-r','dr-l','lur-','r-ud'],enemies:['psva','tpas','avsp','sapt','vsva'],
    track:[[29,5],[45,3],[-34,0],[0,0],[-60,0],[-11,0],[45,3],[-21,2],[0,1],[-25,4],[42,11],[-4,19],[-45,8],[10,17],[49,6],[-22,2],[-13,4]],climb:[[72,39],[32,56],[-71,61],[-28,45]]
  }),
  route({
    id:14,field:'polar',name:'最後の送電線',zones:['上流貯水域','送電峡谷','分水嶺','可動堰','独立電源'],
    eras:[2,0,1,0],boss:{name:'電力網監視機',eras:[2,1,2],hp:[26,29,36]},gates:[7,4,9,-5,6,4,10],
    walls:['-RuL','drUD','RU-L','R-lD','uDLR'],enemies:['-svp','tpas','vtsp','tvav','ptas'],
    track:[[-26,5],[32,31],[55,9],[21,12],[-40,5],[-58,7],[4,2],[49,6],[12,22],[-11,8],[-61,13],[-33,43],[11,24],[6,12],[-26,25],[42,5],[38,3]],climb:[[80,49],[0,83],[54,56],[-19,68]]
  }),
  route({
    id:15,field:'crossing',name:'地球のために',zones:['再生林','河川','気象観測塔','散水区','地域制御施設'],
    eras:[2,1,0,1],boss:{name:'環境保全執行機',eras:[2,0,2],hp:[27,29,37]},gates:[9,6,5,-3,10,4,5],
    walls:['--dl','lurd','-rdl','u-ld','lrdu'],enemies:['-svp','avst','tvap','apvs','tsvv'],
    track:[[22,9],[21,23],[-38,5],[-11,2],[-45,3],[21,1],[-30,2],[-17,0],[23,2],[5,7],[53,30],[-7,29],[-30,17],[38,11],[30,3],[-47,4],[0,12]],climb:[[26,35],[-15,65],[-48,46],[52,38]]
  }),
  route({
    id:16,field:'crossing',name:'境界の向こう',zones:['太平洋沿岸','防衛壁','アンテナ列','外周通信区','中枢隔壁'],
    eras:[2,0,1,0],boss:{name:'中枢防衛母機',eras:[2,1,2],hp:[30,32,41]},gates:[5,4,10,-6,8,-1,9],
    walls:['-luR','DRlu','LUrD','UL-r','lDRU'],enemies:['apsv','tpvt','spva','vpat','savp'],
    track:[[8,2],[21,10],[-31,3],[5,4],[-69,3],[23,2],[57,9],[-4,3],[-29,13],[46,19],[-29,32],[-53,9],[1,12],[48,34],[-10,8],[-42,5],[14,12]],climb:[[27,46],[-51,98],[38,81],[54,54]]
  }),
  route({
    id:17,field:'crossing',name:'RE:TRACE',zones:['中枢内部','隔壁下層','艦隊上空','艦隊整備区','主通信塔'],
    eras:[2,2,2,2],boss:{name:'GAIA GUARDIAN',eras:[2,2,2],hp:[31,35,44]},gates:[7,-5,6,4,9,0,6],
    walls:['-LrU','uLdR','d-Ru','RdUL','ulDR'],enemies:['vpta','tsav','avpt','vasp','pvta'],
    track:[[-15,12],[-58,26],[-22,10],[16,18],[-34,4],[30,10],[-39,2],[9,8],[32,15],[62,12],[-25,7],[-59,40],[7,25],[59,12],[33,4],[-16,10],[0,0]],climb:[[77,86],[18,112],[-56,70],[16,48]]
  })
] as const;

export function eraAt(level:Level,sector:number,phase=0) {
  return sector===4 ? level.boss.eras[phase]! : level.eras[sector]!;
}

// The flight path is fixed but the installations on it are not. Labels
// must describe the year actually reached, even on a missed tracking gate.
const previousSites:Partial<Record<StageId,readonly [string,string?]>>={
  2:['郊外市街'],3:['河川上空'],4:['砂漠の街道'],5:['外洋'],
  6:['旧研究所'],7:['発射場'],9:['月面山脈','月面観測区'],
  10:['月面の谷','月面観測区'],11:['地球周回軌道'],
  12:['旧市街','商業地区'],13:['赤岩海岸'],14:['氷河上流'],
  15:['森林河川','採掘区'],16:['太平洋沿岸','沖合通信網']
};
export function area(level:Level,sector:number,route:Route,era=eraAt(level,sector)) {
  const id=level.id;
  if(!isClassic(id) && sector<4){
    if(id===7 && sector>=2)return era===0?'地球上空':'衛星軌道';
    if(id===11 && sector===3)return '大気圏上層';
    if(id===3 && era===2)return '廃鉱跡';
    if(id===15 && era===2 && sector===1)return level.branches[route];
    if(id===14 && era===2 && sector===2)return '上流貯水域';
    if(id===13 && era===2)return '未来の海岸';
    if(id===12 && era===1 && sector!==3)return sector===1?'高架交通網':'商業地区';
    if(id===14 && era===1 && sector===1)return level.branches[route];
    const site=previousSites[id]?.[era];
    if(site)return site;
  }
  if(isClassic(level.id) && sector<4 && era!==level.eras[sector]){
    if(sector===1) return level.branches[route];
    return [['赤岩海岸','海岸線','港湾都市'],['氷河の谷','発電所','水没した発電所'],
      ['クレーター','月面調査基地','月面採掘区']][level.id===8?2:level.id]![era]!;
  }
  const name=level.sectors[sector]!;
  return typeof name==='string'?name:name[route];
}
export function nextStage(stage:StageId,delta=1):StageId {
  return ((stage+delta+levels.length)%levels.length) as StageId;
}
