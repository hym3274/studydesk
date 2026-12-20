import track from './flight.mp3';
import pursuit from './pursuit.mp3';
import finale from './finale.mp3';
import home from './home.mp3';
import { pulsePosition, type Core } from './core';
import { interval, motion, reentryHeat, type Flight } from './flight';
import { bossTime, sectorTime } from './course';
import type { Cue, Mission } from './mission';
import { approaching, type Transit } from './transit';
import { shotOf, lineStart, type Sequence } from './story';

// A mount owns the decoded masters. Pausing closes the live audio graph but
// resuming does not have to read and decode the same local MP3 again.
export type Masters=Map<string,Promise<AudioBuffer>>;
const loop=2*sectorTime;
export function score(start:number, muted:boolean, campaign:boolean, masters:Masters, briefing=false, core?:Core) {
  const ctx = new AudioContext();
  const effects = ctx.createGain();
  const music=ctx.createGain();
  music.connect(ctx.destination);
  effects.connect(ctx.destination);
  let source:AudioBufferSourceNode|undefined;
  let lastSeek=start;
  let sync=ctx.currentTime-start;
  const closing=core?.phase==='shutdown'||core?.phase==='clear';
  let song=core?.phase==='heart'?finale:campaign && start>=bossTime ? pursuit : track;
  let songOrigin=core?.phase==='heart'?start-core.age:0;
  let homePlaying=false,disposed=false;
  let running=true, crossing=false, elapsed=start, musicalLevel=.4;
  function load(url:string){
    let pending=masters.get(url);
    if(!pending){
      pending=fetch(url).then(r=>r.arrayBuffer()).then(data=>ctx.decodeAudioData(data));
      masters.set(url,pending);
      void pending.catch(()=>masters.delete(url));
    }
    return pending;
  }
  function play(buffer:AudioBuffer,position:number,repeat:boolean){
    source?.stop();
    source=ctx.createBufferSource();
    source.buffer=buffer;
    source.loop=repeat;
    source.loopEnd=loop;
    source.connect(music);
    source.start(0,position);
    sync=ctx.currentTime-elapsed;
  }
  function startSong(url:string,origin=0){
    song=url;
    songOrigin=origin;
    void load(url).then(buffer=>{
      if(running && !crossing && song===url) play(buffer,campaign?(elapsed-songOrigin)%loop:elapsed,campaign);
    }).catch(()=>{ /* Engine and effects stay available if audio decoding failed. */ });
  }
  function mute(value:boolean) {
    muted=value;
    music.gain.setTargetAtTime(value || crossing ? 0 : musicalLevel,ctx.currentTime,.018);
    effects.gain.setTargetAtTime(value ? 0 : .64,ctx.currentTime,.018);
  }
  music.gain.value=muted?0:.4;
  effects.gain.value=muted?0:.64;
  mute(muted);
  if(briefing) void load(song).catch(()=>{});
  else if(!closing)startSong(song,songOrigin);
  void ctx.resume().catch(()=>{});

  const noise = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;

  function voice(source:AudioBufferSourceNode|OscillatorNode, hz:number, q:number) {
    const filter = ctx.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.value=hz;
    filter.Q.value=q;
    const volume=ctx.createGain();
    volume.gain.value=0;
    const stereo=ctx.createStereoPanner();
    source.connect(filter).connect(volume).connect(stereo).connect(effects);
    source.start();
    return {source,cutoff:filter.frequency,gain:volume.gain,pan:stereo.pan};
  }
  function wind(hz:number,q:number) {
    const player=ctx.createBufferSource();
    player.buffer=noise;
    player.loop=true;
    return voice(player,hz,q);
  }
  const air=wind(800,.58), rumble=wind(110,.74);
  const turbine=ctx.createOscillator();
  turbine.type='sawtooth';
  const engine=voice(turbine,240,1.25);
  const intake=ctx.createOscillator();
  intake.type='triangle';
  const pressure=voice(intake,152,.8);

  function gate(hit:boolean,side:number){
    const t=ctx.currentTime;
    const rush=wind(hit?3400:1200,.83);
    rush.pan.value=Math.max(-.95,Math.min(.95,side/6));
    rush.pan.linearRampToValueAtTime(0,t+.5);
    rush.cutoff.exponentialRampToValueAtTime(90,t+.65);
    rush.gain.linearRampToValueAtTime(hit?.42:.18,t+.045);
    rush.gain.exponentialRampToValueAtTime(.0001,t+.72);
    rush.source.stop(t+.75);
    if(!hit) return;
    const impact=ctx.createOscillator();
    const body=voice(impact,93,.64);
    impact.frequency.value=162;
    impact.frequency.exponentialRampToValueAtTime(45,t+.31);
    body.gain.linearRampToValueAtTime(.44,t+.012);
    body.gain.exponentialRampToValueAtTime(.0001,t+.48);
    impact.stop(t+.5);
  }

  function tone(from:number,to:number,duration:number,level:number,delay=0,shape:OscillatorType='sine'){
    const t=ctx.currentTime+delay;
    const osc=ctx.createOscillator();
    const levelNode=ctx.createGain();
    osc.type=shape;
    osc.frequency.setValueAtTime(from,t);
    osc.frequency.exponentialRampToValueAtTime(to,t+duration);
    levelNode.gain.setValueAtTime(0,t);
    levelNode.gain.linearRampToValueAtTime(level,t+.006);
    levelNode.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(levelNode).connect(effects);
    osc.start(t);
    osc.stop(t+duration);
  }
  function crackle(hz:number,duration:number,level:number){
    const v=wind(hz,.78);
    const t=ctx.currentTime;
    v.gain.linearRampToValueAtTime(level,t+.008);
    v.cutoff.exponentialRampToValueAtTime(92,t+duration);
    v.gain.exponentialRampToValueAtTime(.0001,t+duration);
    v.source.stop(t+duration);
  }
  function events(cues:Cue[]){
    // Several ticks may share an animation frame. Never stack identical sounds.
    for(const cue of new Set(cues)){
      switch(cue){
        case 'fire': tone(1020,188,.105,.071,0,'triangle'); break;
        case 'pulse': tone(410,161,.25,.09); break;
        case 'burst': tone(860,245,.108,.072,0,'triangle'); break;
        case 'trace': tone(1070,560,.115,.076,0,'triangle');tone(360,132,.19,.04,.05);break;
        case 'fan': tone(535,122,.32,.096); tone(704,161,.26,.04); break;
        case 'orbit': tone(294,494,.22,.073); tone(440,659,.31,.045,.045); break;
        case 'contact': tone(329,329,.27,.11); tone(247,247,.44,.13,.28); break;
        case 'hit': crackle(3000,.11,.13); break;
        case 'break': crackle(1700,.64,.42); tone(155,42,.45,.31); break;
        case 'hurt': crackle(2600,.42,.49); tone(212,62,.44,.15,0,'sawtooth'); break;
        case 'roll': gate(false,5); break;
        case 'repair': tone(659,659,.28,.11); tone(988,988,.32,.09,.12); break;
        case 'warn': tone(784,784,.2,.15); tone(784,784,.2,.15,.25); break;
        case 'escape': tone(156,810,.74,.15); tone(276,1390,1,.086,.21); break;
        case 'blast': crackle(2700,.54,.38); tone(410,42,.58,.22); break;
        case 'lost': tone(190,35,1.46,.26,0,'triangle'); break;
      }
    }
  }
  function transfer(tr:Transit){
    crossing=true;
    const t=ctx.currentTime;
    const left=tr.duration-tr.elapsed;
    music.gain.setTargetAtTime(0,t,.039);
    source?.stop(t+.17);
    pressure.gain.setTargetAtTime(0,t,.043);
    engine.gain.setTargetAtTime(.041,t,.13);
    air.gain.setTargetAtTime(.036,t,.19);
    rumble.gain.setTargetAtTime(.16,t,.21);
    turbine.frequency.setTargetAtTime(54,t,.14);
    const travel=wind(210,.84), whip=wind(3450,1.7);
    const dir=tr.reverse?-1:1;
    travel.gain.linearRampToValueAtTime(.31,t+.04);
    travel.cutoff.exponentialRampToValueAtTime(1760,t+left*.49);
    travel.cutoff.exponentialRampToValueAtTime(270,t+left);
    travel.gain.linearRampToValueAtTime(.17,t+left*.7);
    travel.gain.exponentialRampToValueAtTime(.0001,t+left+.19);
    whip.pan.value=-.9*dir;
    whip.pan.linearRampToValueAtTime(.9*dir,t+left*.62);
    whip.pan.linearRampToValueAtTime(0,t+left);
    whip.gain.linearRampToValueAtTime(.19,t+left*.48);
    whip.cutoff.exponentialRampToValueAtTime(190,t+left*.7);
    whip.cutoff.exponentialRampToValueAtTime(4900,t+left);
    whip.gain.exponentialRampToValueAtTime(.0001,t+left+.29);
    travel.source.stop(t+left+.2);
    whip.source.stop(t+left+.32);
    if(tr.elapsed===0) {
      tone(172,42,Math.min(1.19,left),.59,0,'triangle');
      tone(248,84,Math.min(.87,left),.27,.02);
      crackle(1300,.44,.24);
    }
    // A slowly sliding E chord, with harmonics audible on laptop speakers.
    for(const [i,hz] of [82.41,123.47,164.81,246.94].entries()){
      const oscillator=ctx.createOscillator();
      const envelope=ctx.createGain();
      const pan=ctx.createStereoPanner();
      oscillator.type=i<2?'triangle':'sine';
      pan.pan.value=dir*(i%2?-.48:.48);
      oscillator.frequency.setValueAtTime(hz*(tr.reverse?1.027:.97),t);
      oscillator.frequency.exponentialRampToValueAtTime(hz*(tr.reverse?.76:1.49),t+left);
      const gain=i===0?.21:i===1?.12:.059;
      envelope.gain.setValueAtTime(0,t);
      envelope.gain.linearRampToValueAtTime(gain,t+left*.19);
      envelope.gain.linearRampToValueAtTime(gain*.72,t+left*.6);
      envelope.gain.linearRampToValueAtTime(gain*1.1,t+left*.87);
      envelope.gain.exponentialRampToValueAtTime(.0001,t+left+.13);
      oscillator.connect(envelope).connect(pan).connect(effects);
      oscillator.start(t);
      oscillator.stop(t+left+.16);
    }
    const notes=[164.81,246.94,329.63,369.99,493.88,659.26,987.77];
    if(tr.reverse) notes.reverse();
    for(let i=0;i<notes.length;i++){
      const at=tr.duration*(.12+i*.095)-tr.elapsed;
      const hz=notes[i]!;
      if(at>0) {
        tone(hz,hz*1.004,.51,.075,at);
        tone(hz*2,hz*2.06,.063,.043,at,'triangle');
      }
    }
    const rise=Math.min(left,.51);
    const tail=wind(360,.63);
    tail.gain.setValueAtTime(.0001,t+left-rise);
    tail.gain.exponentialRampToValueAtTime(.42,t+left);
    tail.gain.exponentialRampToValueAtTime(.0001,t+left+.46);
    tail.cutoff.setValueAtTime(250,t+left-rise);
    tail.cutoff.exponentialRampToValueAtTime(2400,t+left);
    tail.source.stop(t+left+.5);
    tone(94,365,.68,.16,Math.max(0,left-.45),'triangle');
  }
  let line=-1,lastBeat='',ambientAt=-1,lastCut='',quiet=false;
  function duck(amount:number){
    if(amount===musicalLevel)return;
    musicalLevel=amount;
    music.gain.setTargetAtTime(muted||crossing?0:amount,ctx.currentTime,.23);
  }
  function birds(){
    for(const delay of [0,.25,.38,1.23]){
      tone(1730,3000,.17,.035,delay);
      tone(2980,1910,.12,.024,delay+.09);
    }
    tone(136,119,2.1,.11,0,'triangle');
  }
  function moving(amount:number){
    const t=ctx.currentTime;
    rumble.gain.setTargetAtTime(.24*amount,t,.2);
    air.gain.setTargetAtTime(.035*amount,t,.19);
    engine.gain.setTargetAtTime(.088*amount,t,.15);
    turbine.frequency.setTargetAtTime(94,t,.15);
    pressure.gain.setTargetAtTime(0,t,.13);
  }
  function scene(s:Sequence) {
    const cut=shotOf(s);
    if(lastCut!==cut){
      lastCut=cut;
      const reprise=s.kind==='return' && (s.stage===13 ||
        (s.stage===0 && cut!=='returnGate') ||
        (s.stage===17 && cut!=='release' && cut!=='networkSafe'));
      if(reprise!==homePlaying){
        homePlaying=reprise;
        if(reprise){
          duck(.32);
          void load(home).then(buffer=>{
            if(homePlaying && !disposed)play(buffer,0,true);
          }).catch(()=>{});
        }else{
          duck(0);source?.stop();
        }
      }
      const still=['photo','archive','stairwell','refuge','report','identity','networkSafe','network','silence','reply','contact','logistics','operations','switchyard','match','daysLater','seedling','release'].includes(cut);
      moving(still?0:cut==='storm'?1.8:.65);
      if(cut==='lost'||cut==='storm'||cut==='interference'){
        crackle(2400,1.34,.35);tone(66,41,1.7,.24,0,'triangle');
      }else if(cut==='jump'||cut==='jumpHome'||cut==='lunarGate'){
        gate(true,0);
        if(cut==='jump')crackle(920,1.22,.33);
      }else if(cut==='detour'){
        crackle(1640,.32,.15);
      }else if(cut==='sea'){
        crackle(520,2.3,.22);tone(65,182,1.68,.19);
      }
      else if(cut==='switchyard'){
        tone(49,99,2.6,.087,0,'triangle');
      }else if(cut==='match'){
        tone(381,387,.18,.052);tone(763,757,.16,.045,.13);
      }else if(cut==='forest')birds();
      else if(cut==='seedling'){
        for(const at of [2.7,3.29,4.54])tone(718,445,.13,.023,at);
      }
      else if(cut==='refuge'){
        for(const at of [.1,.42,1.35]){
          tone(971,967,.48,.045,at);tone(1990,1920,.31,.033,at+.06);
        }
      }else if(cut==='alarm'||cut==='theft'){
        for(const at of [0,.58])tone(480,760,.48,.12,at,'triangle');
      }
    }
    if(s.elapsed<lineStart(s) || s.index===line)return;
    line=s.index;
    const who=s.lines[line]![0];
    if(!who){
      if(cut==='silence'||cut==='lost')crackle(1160,.45,.16);
      return;
    }
    const incoming=who==='通信者'||who==='GAIA';
    const hz=who==='GAIA'?165:incoming?277:who==='ナギ'?660:who==='ユイ'?554:494;
    crackle(incoming?1060:2600,incoming?.19:.056,incoming?.089:.052);
    tone(hz,hz,.08,.052,.03);
    tone(hz*1.5,hz*1.5,.095,.04,.1);
  }
  function soundStage(m:Mission){
    if(m.level.id===15 && m.pilot.elapsed<3){
      duck(.055);
      if(ambientAt<0){birds();ambientAt=m.pilot.elapsed;}
    }else if(m.level.id===5 && m.pilot.era===2)duck(.125);
    else if(!m.core)duck(.4);
    if(!m.core)return;
    const c=m.core,ending=c.phase==='shutdown'||c.phase==='clear';
    const heart=c.phase==='heart';
    if(c.phase==='reinforcement' && !masters.has(finale))void load(finale).catch(()=>{});
    if(heart && song!==finale)startSong(finale,elapsed-c.age);
    if(ending || c.phase==='entry'||c.phase==='reinforcement'||c.transit){
      duck(ending?0:.085);
      moving(ending?0:.46);
    }else duck(.4);
    if(ending && c.age>4.65)return;
    const beat=(ending?'end':heart?'heart':'base')+Math.floor(pulsePosition(c));
    if(beat===lastBeat)return;
    lastBeat=beat;
    const gain=ending?Math.max(.04,.62-c.age*.125):.4;
    tone(97,35,.46,gain,0,'triangle');
    tone(76,39,.37,gain*.69,.193,'triangle');
    if(heart)tone(164.81,82.4,.31,.08,.224);
  }
  return {
    gate, mute, events, transfer, scene,
    panorama(){
      quiet=true;
      music.gain.setTargetAtTime(0,ctx.currentTime,.06);
      crossing=true;source?.stop();moving(.9);
    },
    hold(value:boolean){
      if(value) void ctx.suspend().catch(()=>{});
      else void ctx.resume().catch(()=>{});
    },
    launch(){
      line=-1;lastCut='';
      startSong(song);
    },
    replay(){line=-1;lastCut='';duck(0);},
    arrive(f:Flight){
      elapsed=lastSeek=f.elapsed;
      crossing=false;
      mute(muted);
      startSong(campaign && elapsed>=bossTime?pursuit:track);
      if(quiet){quiet=false;return;}
      gate(true,0);
      tone(164.81,55,.73,.37,0,'triangle');
    },
    update(f:Flight,m?:Mission){
      const t=ctx.currentTime;
      elapsed=f.elapsed;
      const {boost,toGate}=m?{
        boost:Math.max(0,1-(elapsed-Math.max(0,m.lastWarp))/1.35)**2,
        toGate:approaching(m)
      }:motion(f);
      const turn=Math.abs(f.roll)+Math.abs(f.pitch);
      const near=Math.max(0,1-toGate/39);
      const entering=Math.max(0,1-toGate/86);
      pressure.gain.setTargetAtTime(.22*entering**2,t,.05);
      intake.frequency.setTargetAtTime(64+136*entering**2,t,.05);
      const drive=boost+.43*turn+.32*near+.63*reentryHeat(m);
      turbine.frequency.setTargetAtTime(88+drive*66+6*f.era,t,.11);
      engine.gain.setTargetAtTime(.091+.044*drive,t,.09);
      rumble.gain.setTargetAtTime(.32+.42*drive,t,.08);
      air.gain.setTargetAtTime(.053+.09*drive+.11*near,t,.06);
      air.cutoff.setTargetAtTime(780+drive*860+near*1600,t,.08);
      air.pan.setTargetAtTime(-f.roll,t,.08);
      // Correct an exceptional stall once, away from ordinary frame jitter.
      if(campaign && elapsed>bossTime-sectorTime && !masters.has(pursuit)) void load(pursuit).catch(()=>{});
      if(m)soundStage(m);
      if(campaign && !m?.core && elapsed>=bossTime && song!==pursuit) startSong(pursuit);
      else if(source && elapsed-lastSeek>interval/4 && Math.abs(t-sync-elapsed)>.24){
        startSong(song,songOrigin);
        lastSeek=elapsed;
      }
    },
    finish(victory?:boolean){
      running=false;
      if(campaign || victory){
        if(victory && source?.buffer && musicalLevel>0) play(source.buffer,loop,false);
        else source?.stop();
      }
      const t=ctx.currentTime;
      for(const v of [air,rumble,engine,pressure]) v.gain.setTargetAtTime(0,t,.09);
      // Keep the engine nodes for the return film until the graph is disposed.
    },
    dispose(){
      running=false;disposed=true;
      source?.stop();
      void ctx.close();
    }
  };
}
