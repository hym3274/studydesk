import { bossTime, distanceAt, forkX, relayPosition, safe, sectorTime,
  type Pattern, type Point, type Route, type Wall, type Wave } from './course';
import { eraAt, levels, type Difficulty, type Level, type StageId } from './levels';
import { fireAt, fireStraight, flyShot, type Pulse } from './trajectory';
import { initial, radius, steer, years, type Flight } from './flight';

export const hull = 8;
// The chase camera trails the pilot by up to 13 units. Allow for bank and yaw.
export const behindCamera=-24;
export const farShot=240;
export const sweepDuration=.31;
export const sweepRadius=2.25;
const escapeDuration=2;
export const rollDuration = .63;
export const rollCooldown = 2;
export const tickRate = 60;
const dt = 1/tickRate;
export type Controls = { dx:number; dy:number; fire:boolean; roll:boolean };
export type Cue = 'fire'|'pulse'|'hit'|'break'|'hurt'|'roll'|'repair'|'escape'|'warp'|'warn'|'blast'|'gate'|'clear'|'lost';
type BurstKind = 'sparks'|'explosion'|'shield'|'wreck';
type Burst = Point & { at:number; kind:BurstKind };
export type Hostile = Point & {
  id:number; pattern:Pattern|'boss'; hp:number; slot:number; born:number;
  originX:number; originY:number; bank:number; flash:number; volley:number;
  charge:number; coreX:number; coreY:number;
};
type Sweep = { vertical:boolean; center:number; fireAt:number; fired:boolean };
type Checkpoint = { stage:StageId; difficulty:Difficulty; sector:number; era?:number; points:number; kills:number; hits:number; route:Route; rocks:number; relays:number; fired:number; landed:number };
type Message = { text:string; until:number };
export type Mission = {
  level:Level; difficulty:Difficulty; relayHp:number; relayFlash:number;
  rocks:number; relays:number; fired:number; landed:number;
  pilot:Flight; ticks:number; distance:number; sector:number; route:Route; health:number;
  enemies:Hostile[]; shots:Pulse[]; bursts:Burst[]; nextId:number;
  // Render-only objects. Never used for collisions, warnings or demo steering.
  passingShots:Pulse[]; passingEnemies:Hostile[]; passedWall?:Wall;
  nextWave:number; nextWall:number; hitAt:number; nextShot:number;
  rollAt:number; rollSign:number; hurtAt:number; invincibleUntil:number;
  points:number; kills:number; gateHits:number; checkpoint:Checkpoint;
  phase:number; phaseAt:number; warpAt:number; sweep?:Sweep; nextSweep:number;
  lastWarp:number; lastGateX:number; lastGateY:number; lastGateAt:number;
  message:Message; cues:Cue[]; state:'running'|'victory'|'defeat'|'finishing';
  finishAt:number;
};

const beginning:Checkpoint={stage:0,difficulty:'standard',rocks:0,relays:0,fired:0,landed:0,sector:0,points:0,kills:0,hits:0,route:'coast'};
export function createMission(start:Partial<Checkpoint>={}):Mission {
  const checkpoint={...beginning,...start};
  const {sector,route,points,kills,hits,stage,difficulty,rocks,relays,fired,landed}=checkpoint;
  const level=levels[stage];
  const elapsed=sector*sectorTime;
  const m:Mission={
    level,difficulty,relayHp:2,relayFlash:-10,rocks,relays,fired,landed,
    pilot:{...initial(),elapsed,era:checkpoint.era??eraAt(level,sector)},
    ticks:elapsed*tickRate, distance:distanceAt(elapsed), sector,route,health:hull,points,kills,
    gateHits:hits,checkpoint,enemies:[],shots:[],bursts:[],nextId:1,
    passingShots:[],passingEnemies:[],
    nextWave:level.waves[route].filter(w=>w.at<elapsed).length,
    nextWall:level.walls[route].filter(w=>w.time<elapsed).length,
    hitAt:-10,nextShot:0,rollAt:-10,rollSign:1,hurtAt:-10,invincibleUntil:0,
    phase:0,phaseAt:bossTime,warpAt:Infinity,nextSweep:Infinity,lastWarp:-10,
    lastGateX:0,lastGateY:0,lastGateAt:-10,
    message:{text:'',until:0},cues:[],state:'running',finishAt:Infinity
  };
  introduce(m);
  return m;
}

function radio(m:Mission,text:string,duration=2.6) {
  m.message={text,until:m.pilot.elapsed+duration};
}

function introduce(m:Mission) {
  if(m.sector===4){ startPhase(m); return; }
  const low=m.route==='coast';
  if(m.pilot.era!==eraAt(m.level,m.sector)){
    radio(m,m.sector===1?(low?'低いルートに入るよ。高度を下げて！':'上のルートに入るよ。高度を上げて！'):
      m.sector===2?'前方に敵機を確認したよ。':'この先で上昇するよ。',3.1);
    return;
  }
  const text=[
    ['前方に敵機が3機。少し先を狙って！',
      low?'海上トンネルに入るよ。高度を下げて！':'風車の上を抜けるよ。高度を上げて！',
      '港に着いたよ。右の建物から敵機が来る！','港ができる前の海岸だ。敵機を追って上昇するよ。'],
    ['黄色い装置に2発当てれば壁が消えるよ。',low?'氷洞に入るよ。天井に気をつけて！':'発電所ができる前だ。尾根を越えるよ。',
      '氷が溶けて発電所が水没してる。橋の残骸に注意して！','発電所が稼働してる。防衛機が出てきたよ。'],
    ['前方に岩が3つ。撃ち砕くか避けて！',low?'調査基地が見えた。谷底を抜けよう。':'採掘母船を追って軌道に出るよ。',
      '基地ができる前の月面だ。敵機も来てる！','採掘区に戻ったよ。上空の母船を追おう！']
  ][m.level.id]![m.sector]!;
  radio(m,text,3.1);
}

export function missionGate(m:Mission) {
  const gate=m.level.gates[m.sector];
  if(!gate) return undefined;
  const depth=distanceAt((m.sector+1)*sectorTime)-m.distance;
  return {x:m.sector===0 && m.pilot.x<0 ? -forkX : gate.x, y:gate.y,depth};
}

// Each stage cycles through the same three eras on the approach and in pursuit.
export function nextEra(m:Mission) {
  const cycle=m.level.boss.eras;
  return cycle[(cycle.indexOf(m.pilot.era)+1)%cycle.length]!;
}

function enterSector(m:Mission) {
  const gate=missionGate(m)!;
  const f=m.pilot;
  if(m.sector===0) m.route=f.x<0?'coast':'ridge';
  const hit=Math.hypot(gate.x-f.x,gate.y-f.y)<=radius;
  if(hit) {
    m.gateHits++;
    m.health=Math.min(hull,m.health+1);
    m.points+=500;
    m.cues.push('repair');
    f.era=nextEra(m);
    m.lastWarp=f.elapsed;
    m.cues.push('gate');
  }
  m.lastGateX=gate.x;
  m.lastGateY=gate.y;
  m.lastGateAt=f.elapsed;
  m.sector++;
  if(hit){
    m.passingShots.length=m.passingEnemies.length=m.bursts.length=0;
    m.passedWall=undefined;
  }else{
    m.passingShots.push(...m.shots);
  }
  m.enemies.length=m.shots.length=0;
  m.relayHp=2;
  m.checkpoint={stage:m.level.id,difficulty:m.difficulty,sector:m.sector,era:f.era,points:m.points,
    kills:m.kills,hits:m.gateHits,route:m.route,rocks:m.rocks,relays:m.relays,fired:m.fired,landed:m.landed};
  introduce(m);
}

function addHostile(m:Mission, pattern:Hostile['pattern'],x:number,y:number,slot:number,hp:number) {
  m.enemies.push({
    pattern,id:m.nextId++,hp,x,y,originX:x,originY:y,depth:84,slot,
    born:m.pilot.elapsed,bank:0,flash:0,volley:0,charge:0,coreX:0,coreY:0
  });
}

function spawnWave(m:Mission,wave:Wave) {
  const group={vee:[3,3],sweep:[2,2],ambush:[2,3],pursuit:[1,5],sentry:[2,4],rock:[3,2]} as const;
  const [count,hp]=group[wave.pattern];
  for(let i=0;i<count;i++) addHostile(m,wave.pattern,wave.x,wave.y,i,hp);
}

function burst(m:Mission,p:Point,kind:BurstKind) {
  m.bursts.push({x:p.x,y:p.y,depth:p.depth,at:m.pilot.elapsed,kind});
}

function hurt(m:Mission,amount:number,ignoresRoll=false) {
  const t=m.pilot.elapsed;
  if(m.state!=='running' || t<m.invincibleUntil || (!ignoresRoll && t-m.rollAt<rollDuration)) return;
  m.hurtAt=t;
  m.invincibleUntil=t+(m.difficulty==='ace'?.66:.89);
  m.health=Math.max(0,m.health-amount);
  m.cues.push('hurt');
  burst(m,{x:m.pilot.x,y:m.pilot.y,depth:0},'shield');
  if(m.health===0) {
    m.state='defeat';
    m.cues.push('lost');
  } else if(m.health<=2) radio(m,m.sector<4?'損傷が大きい。次のリングで修復して！':'機体が持たないよ。回避を優先して！');
}

function volley(m:Mission,e:Hostile,spread:number,travel:number) {
  const f=m.pilot;
  for(let j=-spread;j<=spread;j++){
    const horizontal=e.volley%2===0;
    const dx=horizontal?j*3.8:0, dy=horizontal?0:j*3.1;
    m.shots.push(fireAt(m.level.paths[m.route],m.distance,f.elapsed,e,f.x+dx,f.y+dy,travel));
  }
  m.cues.push('pulse');
  e.volley++;
}

function flyDrone(m:Mission,e:Hostile) {
  const t=m.pilot.elapsed-e.born;
  const side=Math.sign(e.originX)||1;
  const slot=e.slot;
  const prevX=e.x;
  let attack=1.6;
  switch(e.pattern) {
    case 'vee': {
      const offset=slot===1?-1:slot===2?1:0;
      e.x=e.originX+offset*(5+.6*Math.sin(2*t));
      e.y=e.originY+(offset===0?0:1.8)+.6*Math.sin(2.1*t);
      e.depth=25+6*Math.abs(offset)+55*Math.exp(-3*t)-Math.max(0,t-3.18)*33;
      attack=1.65+slot*.29;
      break;
    }
    case 'sweep': {
      const u=t-slot*.58;
      e.x=side*(11-5.7*u);
      e.y=e.originY+2.3*Math.sin(u*1.95);
      e.depth=49-9*u;
      attack=1.42+slot*.65;
      break;
    }
    case 'pursuit':
      e.x+=(m.pilot.x-e.x)*dt*1.64;
      e.y+=(m.pilot.y-e.y)*dt*1.38;
      e.depth=14+63*Math.exp(-1.93*t)-Math.max(0,t-3.5)*19;
      attack=1.1;
      break;
    case 'rock': {
      const offset=slot===0?0:slot===1?-1:1;
      e.x=e.originX+offset*5.65+Math.sin(t*1.6+slot*3)*1.15;
      e.y=e.originY+offset*2.9+Math.cos(t*1.8+slot)*1.08;
      e.depth=120+slot*12-(m.distance-distanceAt(e.born));
      e.bank=t*.76+slot;
      if(e.depth<=0 && Math.hypot(m.pilot.x-e.x,m.pilot.y-e.y)<2.95) hurt(m,2,true);
      return;
    }
    case 'sentry':
      e.x=side*(slot===0?-4.9:4.9)+Math.cos(t*1.48)*1.36;
      e.y=e.originY+(slot===0?2.4:-2.4)+1.04*Math.sin(t*2.2);
      e.depth=29+60*Math.exp(-2.5*t)-Math.max(0,t-3.37)*29;
      attack=.96+slot*.55;
      break;
    case 'ambush':
      e.x=side*(14-12*Math.min(1,t*.89)-slot*5)+1.35*Math.sin(t*3);
      e.y=e.originY+(slot===0?1.9:-1.9)+Math.sin(t*3);
      e.depth=19+7*slot+21*Math.exp(-2*t)-Math.max(0,t-2.58)*32;
      attack=1.12+slot*.58;
      break;
  }
  e.bank+=(-Math.max(-.65,Math.min(.65,(e.x-prevX)*3))-e.bank)*.12;
  const ace=m.difficulty==='ace';
  const tough=e.pattern==='pursuit' || e.pattern==='sentry';
  const volleys=tough || ace?2:1;
  const until=attack-(ace?.4:.13)+e.volley*(ace?1.19:1.48)-t;
  e.charge=e.volley<volleys?Math.max(0,1-until/.57):0;
  if(until<=0 && e.volley<volleys && e.depth>9) {
    volley(m,e,tough || (ace && slot===0)?1:0,ace?1.01:e.pattern==='ambush'?1.17:1.33);
    e.charge=0;
  }
  if(e.depth<=0 && Math.hypot(m.pilot.x-e.x,m.pilot.y-e.y)<1.85) hurt(m,1);
}

export function escapeDepth(m:Mission) {
  return distanceAt(m.warpAt)-m.distance;
}

export function inSweep(band:Sweep,f:Flight) {
  return Math.abs((band.vertical?f.x:f.y)-band.center)<sweepRadius;
}

function startPhase(m:Mission,retreating?:Hostile) {
  const t=m.pilot.elapsed;
  m.phaseAt=t;
  if(retreating){
    m.pilot.era=nextEra(m);
    m.lastWarp=t;
  }
  m.warpAt=Infinity;
  m.nextSweep=t+(m.difficulty==='ace'?1.32:1.64);
  const hp=m.level.boss.hp[m.phase]!;
  if(retreating) {
    Object.assign(retreating,{hp,depth:74,x:0,y:7,bank:0,born:t,volley:0,charge:0,coreX:0,coreY:0});
  } else addHostile(m,'boss',0,7,0,hp);
  radio(m,[
    ['未来機を捕捉した。中央のコアを狙って！','追いついたよ。攻撃を続けて！','護衛機が来る！'],
    ['防衛機だ。左の発光部を狙って！','防衛機に追いついた。右側を狙って！','両側が停止した。中央のコアを狙って！'],
    ['採掘母船が岩を放出してる。中央を狙おう。','母船から岩が飛んでくるよ！','母船の動きが速くなった。進行方向を狙って！']
  ][m.level.id]![m.phase]!,3.1);
}

export function boss(m:Mission) {
  return m.enemies.find(e=>e.pattern==='boss');
}

function bossPosition(m:Mission,t:number) {
  const ace=m.difficulty==='ace';
  const frost=m.level.field==='polar', lunar=m.level.field==='moon';
  const rate=(.79+m.phase*.19)*(ace?1.14:1);
  // The ice guardian exposes an outboard power unit before its central core.
  const offset=frost && m.phase<2 ? (m.phase===0?-1:1) : 0;
  const coreX=offset*(3.58+.6*Math.sin(t*1.5));
  const coreY=offset*1.58*Math.sin(t*1.3);
  const glide=lunar?Math.sin(t*rate*.86)*Math.cos(t*.53):Math.sin(t*rate);
  const x=glide*(offset?3.3:lunar?7:4.9+m.phase*.52)+coreX;
  const y=7+Math.sin(t*rate*(lunar?1.23:1.67))*(offset?1.62:2.98)+coreY;
  return {x,y,coreX,coreY,bank:offset?0:-.22*Math.cos(t*rate)};
}

function flyBoss(m:Mission,e:Hostile) {
  const t=m.pilot.elapsed-m.phaseAt;
  const ace=m.difficulty==='ace', lunar=m.level.field==='moon';
  if(Number.isFinite(m.warpAt)){
    // Accelerate through the centre of the same ring that the player follows.
    const u=1-(m.warpAt-m.pilot.elapsed)/escapeDuration;
    const approach=Math.min(1,u*2.1);
    const ease=1-approach*approach*(3-2*approach);
    e.x=e.originX*ease;
    e.y=7+(e.originY-7)*ease;
    e.depth+=dt*(14+102*u);
    e.bank*=.92;
    return;
  }
  Object.assign(e,bossPosition(m,t));
  e.depth=(lunar?29:23)+49*Math.exp(-2.32*t)+3*Math.sin(1.38*t);
  const period=(1.92-.21*m.phase)*(ace?.81:1);
  const until=1.45+e.volley*period-t;
  e.charge=Math.max(0,1-until/.67);
  if(until<=0){
    volley(m,e,(m.phase===2 || ace) && e.volley%2===1?2:1,(ace?1.1:1.26)-.09*m.phase);
    e.charge=0;
    if(lunar && e.volley%3===1) spawnWave(m,{pattern:'rock',x:0,y:6,at:m.pilot.elapsed});
  }
  if(m.pilot.elapsed>=m.nextSweep) {
    const vertical=(m.nextSweep-m.phaseAt)%7<3.5;
    const delay=ace?.92:1.22;
    // The boss lights the lane it will occupy, then fires on that fixed lane.
    // This lane cannot be crossed with roll invulnerability.
    const predicted=bossPosition(m,t+delay);
    const center=vertical?predicted.x:predicted.y;
    m.sweep={vertical,center,fireAt:m.pilot.elapsed+delay,fired:false};
    m.nextSweep+=ace?2.85:3.5;
    m.cues.push('warn');
  }
  const sweep=m.sweep;
  if(sweep && m.pilot.elapsed>=sweep.fireAt && !sweep.fired){
    sweep.fired=true;
    m.cues.push('blast');
    if(inSweep(sweep,m.pilot)) hurt(m,2,true);
  }
  if(sweep && m.pilot.elapsed>=sweep.fireAt+sweepDuration) m.sweep=undefined;
  if((m.phase===2 || m.difficulty==='ace') && m.ticks-Math.round(m.phaseAt*tickRate)===2*tickRate) {
    spawnWave(m,{pattern:'sweep',x:-6,y:8,at:m.pilot.elapsed});
  }
}

function damage(m:Mission,e:Hostile) {
  if(e.hp<=0) return;
  const t=m.pilot.elapsed;
  e.hp--;
  m.landed++;
  m.hitAt=t;
  e.flash=t+.074;
  m.points+=10;
  m.cues.push('hit');
  if(e.hp>0) {
    burst(m,e,'sparks');
    return;
  }
  if(e.pattern!=='boss'){
    m.cues.push('break');
    if(e.pattern==='rock') m.rocks++;
    else m.kills++;
    if(!(m.sector===4 && e.pattern==='rock')) m.points+=e.pattern==='pursuit'?350:e.pattern==='rock'?90:150;
    burst(m,e,'explosion');
    return;
  }
  m.points+=1200;
  m.sweep=undefined;
  m.passingShots.push(...m.shots);
  m.shots.length=0;
  m.enemies=m.enemies.filter(enemy=>enemy===e);
  if(m.phase+1<m.level.boss.hp.length){
    e.originX=e.x;
    e.originY=e.y;
    e.charge=0;
    m.warpAt=(m.ticks+escapeDuration*tickRate)/tickRate;
    burst(m,e,'sparks');
    m.cues.push('escape');
    radio(m,'敵が'+years[nextEra(m)]+'年に逃げる。追いかけよう！',escapeDuration);
  } else {
    burst(m,e,'wreck');
    m.cues.push('break');
    m.enemies.length=0;
    m.kills++;
    m.state='finishing';
    m.finishAt=t+1.6;
    m.points+=m.health*125;
    radio(m,'敵機の撃破を確認した。周囲に敵はいないよ。',2);
  }
}

function fire(m:Mission) {
  const f=m.pilot;
  m.fired++;
  m.nextShot=m.ticks+7;
  m.shots.push(fireStraight(m.level.paths[m.route],m.distance,f.elapsed,f.x,f.y));
  m.cues.push('fire');
}

function strikeRelay(m:Mission,p:Pulse){
  const wall=m.level.walls[m.route][m.nextWall];
  if(!wall?.relay) return false;
  const time=p.born+(wall.distance-p.from.depth)/p.vz;
  const delta=m.pilot.elapsed-time;
  if(delta<0 || delta>=dt) return false;
  const at=relayPosition(wall), path=m.level.paths[m.route];
  const x=p.from.x+(time-p.born)*p.vx-path.x(wall.distance);
  const y=p.from.y+(time-p.born)*p.vy-path.y(wall.distance);
  if(Math.hypot(x-at.x,y-at.y)>1.72) return false;
  m.hitAt=m.relayFlash=m.pilot.elapsed;
  m.relayHp--;
  m.landed++;
  m.points+=25;
  m.cues.push('hit');
  const point={...at,depth:wall.distance-m.distance};
  if(m.relayHp>0) burst(m,point,'sparks');
  else {
    m.cues.push('break');
    m.relays++;
    m.points+=300;
    m.relayHp=2;
    m.nextWall++;
    burst(m,point,'explosion');
  }
  return true;
}

function moveShots(m:Mission) {
  const t=m.pilot.elapsed;
  for(let i=m.shots.length-1;i>=0;i--){
    const p=m.shots[i]!;
    const before=p.depth, ax=p.x, ay=p.y;
    flyShot(p,m.level.paths[m.route],m.distance,t);
    if(p.friendly){
      if(!p.depth) continue;
      // Test at the depth crossed in this tick, not at the end of a fast bolt.
      const hit=m.enemies.find(e=>{
        if(e.hp<=0 || e.depth<before-1 || e.depth>p.depth+.65) return false;
        const u=Math.min(1,Math.max(0,(e.depth-before)/(p.depth-before)));
        const radius=e.pattern==='rock'?2.46:e.pattern==='boss'?1.83:e.pattern==='pursuit'?1.52:1.19;
        return Math.hypot(e.x-ax-(p.x-ax)*u,e.y-ay-(p.y-ay)*u)<radius;
      });
      if(hit || strikeRelay(m,p)) m.shots.splice(i,1);
      else if(p.depth>90){
        m.shots.splice(i,1);
        m.passingShots.push(p);
      }
      if(hit){
        damage(m,hit);
        if(!m.shots.length) break;
      }
    } else if(t+1e-8>=p.arrival){
      const contact=Math.hypot(p.endX-m.pilot.x,p.endY-m.pilot.y)<1.43;
      if(contact && t>=m.invincibleUntil && t-m.rollAt>=rollDuration) hurt(m,1);
      else m.passingShots.push(p);
      m.shots.splice(i,1);
      if(m.state!=='running') break;
    }
  }
}

function movePastPilot(m:Mission,travel:number){
  const time=m.pilot.elapsed;
  for(let i=m.passingShots.length-1;i>=0;i--){
    const p=m.passingShots[i]!;
    flyShot(p,m.level.paths[m.route],m.distance,time);
    if(p.depth<behindCamera || p.depth>farShot || time>p.arrival+2) m.passingShots.splice(i,1);
  }
  for(let i=m.passingEnemies.length-1;i>=0;i--){
    const e=m.passingEnemies[i]!;
    e.depth-=travel;
    if(e.depth<behindCamera) m.passingEnemies.splice(i,1);
  }
  if(m.passedWall && m.passedWall.distance-m.distance<behindCamera) m.passedWall=undefined;
}

function simulate(m:Mission,controls:Controls) {
  const f=m.pilot;
  const t=++m.ticks/tickRate;
  f.elapsed=t;
  const oldDistance=m.distance;
  m.distance=distanceAt(t);
  movePastPilot(m,m.distance-oldDistance);
  for(const b of m.bursts) b.depth-=(m.distance-oldDistance)*(b.kind==='wreck'?.14:.38);
  m.bursts=m.bursts.filter(b=>t-b.at<(b.kind==='wreck'?1.6:.64) && b.depth>behindCamera);
  if(m.state==='finishing'){
    if(t>=m.finishAt) {
      m.state='victory';
      m.cues.push('clear');
    }
    return;
  }
  if(controls.roll && t-m.rollAt>=rollCooldown){
    m.rollAt=t;
    m.rollSign=controls.dx<0?-1:1;
    m.cues.push('roll');
  }
  steer(f,dt,controls.dx,controls.dy,t-m.rollAt<rollDuration?16:11.5);

  if(m.sector<4 && t>=(m.sector+1)*sectorTime) enterSector(m);
  if(t>=m.warpAt){
    m.passingShots.length=m.passingEnemies.length=0;
    m.bursts.length=0;
    m.phase++;
    m.cues.push('warp');
    startPhase(m,boss(m));
    return;
  }
  const wave=m.level.waves[m.route][m.nextWave];
  if(wave && t>=wave.at) {
    spawnWave(m,wave);
    m.nextWave++;
  }
  const wall=m.level.walls[m.route][m.nextWall];
  if(wall && t>=wall.time) {
    m.passedWall=wall;
    if(!safe(wall,f.x,f.y)) hurt(m,2,true);
    else m.points+=100;
    m.nextWall++;
    m.relayHp=2;
    if(m.state!=='running') return;
  }

  if(m.ticks===Math.round(3.6*tickRate) && m.level.id===0) radio(m,'通常弾はShiftで回避できるよ。',1.65);
  if(m.ticks===Math.round(12.05*tickRate)) radio(m,'左は'+m.level.branches.coast+'。右は'+m.level.branches.ridge+'だよ。',2.95);
  if(m.ticks===Math.round(27.2*tickRate)) radio(m,'リングに入れば機体を修復できるよ。',2.8);
  if(m.ticks===Math.round(9*tickRate)) radio(m,'この時代に残るならリングの外を飛んで！',2.8);
  if(m.ticks===Math.round(57.7*tickRate)) radio(m,'この先に中ボスがいるよ。',2.25);

  for(const e of m.enemies){
    if(e.pattern==='boss') flyBoss(m,e);
    else flyDrone(m,e);
    if(m.state!=='running') return;
  }
  m.enemies=m.enemies.filter(e=>{
    if(e.hp<=0 && e.pattern!=='boss') return false;
    if(e.depth<=0) m.passingEnemies.push(e);
    return e.depth>0 && Math.abs(e.x)<17;
  });
  if(controls.fire && m.ticks>=m.nextShot && !Number.isFinite(m.warpAt)) fire(m);
  moveShots(m);
}

// One deterministic tick rate for collisions, repeat fire, replays and slow displays.
export function advance(m:Mission,ticks:number,controls:Controls|((m:Mission)=>Controls),stopAtGate=false) {
  m.cues.length=0;
  const warp=m.lastWarp;
  for(let i=0;i<ticks && (m.state==='running' || m.state==='finishing');i++){
    simulate(m,typeof controls==='function'?controls(m):controls);
    if(stopAtGate && m.lastWarp!==warp) break;
  }
}
