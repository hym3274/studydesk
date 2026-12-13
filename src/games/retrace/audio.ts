import track from './flight.mp3';
import pursuit from './pursuit.mp3';
import { interval, motion, type Flight } from './flight';
import { bossTime, sectorTime } from './course';
import type { Cue, Mission } from './mission';
import { approaching, type Transit } from './transit';

// A mount owns the decoded masters. Pausing closes the live audio graph but
// resuming does not have to read and decode the same local MP3 again.
export type Masters=Map<string,Promise<AudioBuffer>>;
const loop=2*sectorTime;
export function score(start:number, muted:boolean, campaign:boolean, masters:Masters) {
  const ctx = new AudioContext();
  const effects = ctx.createGain();
  const music=ctx.createGain();
  music.connect(ctx.destination);
  effects.connect(ctx.destination);
  let source:AudioBufferSourceNode|undefined;
  let lastSeek=start;
  let sync=ctx.currentTime-start;
  let song=campaign && start>=bossTime ? pursuit : track;
  let running=true, crossing=false, elapsed=start;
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
  function startSong(url:string){
    song=url;
    void load(url).then(buffer=>{
      if(running && !crossing && song===url) play(buffer,campaign?elapsed%loop:elapsed,campaign);
    }).catch(()=>{ /* Engine and effects stay available if audio decoding failed. */ });
  }
  function mute(value:boolean) {
    muted=value;
    music.gain.setTargetAtTime(value || crossing ? 0 : .4,ctx.currentTime,.018);
    effects.gain.setTargetAtTime(value ? 0 : .64,ctx.currentTime,.018);
  }
  music.gain.value=muted?0:.4;
  effects.gain.value=muted?0:.64;
  mute(muted);
  startSong(song);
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
  return {
    gate, mute, events, transfer,
    arrive(f:Flight){
      elapsed=lastSeek=f.elapsed;
      crossing=false;
      mute(muted);
      startSong(campaign && elapsed>=bossTime?pursuit:track);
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
      const drive=boost+.43*turn+.32*near;
      turbine.frequency.setTargetAtTime(88+drive*66+6*f.era,t,.11);
      engine.gain.setTargetAtTime(.091+.044*drive,t,.09);
      rumble.gain.setTargetAtTime(.32+.42*drive,t,.08);
      air.gain.setTargetAtTime(.053+.09*drive+.11*near,t,.06);
      air.cutoff.setTargetAtTime(780+drive*860+near*1600,t,.08);
      air.pan.setTargetAtTime(-f.roll,t,.08);
      // Correct an exceptional stall once, away from ordinary frame jitter.
      if(campaign && elapsed>bossTime-sectorTime && !masters.has(pursuit)) void load(pursuit);
      if(campaign && elapsed>=bossTime && song!==pursuit) startSong(pursuit);
      else if(source && elapsed-lastSeek>interval/4 && Math.abs(t-sync-elapsed)>.24){
        startSong(song);
        lastSeek=elapsed;
      }
    },
    finish(victory?:boolean){
      running=false;
      if(campaign || victory){
        if(victory && source?.buffer) play(source.buffer,loop,false);
        else source?.stop();
      }
      const t=ctx.currentTime;
      for(const v of [air,rumble,engine,pressure]) v.gain.setTargetAtTime(0,t,.09);
      // Let the closing chord and final fly-by decay over the result.
      for(const v of [air,rumble,engine,pressure]) v.source.stop(t+.75);
    },
    dispose(){
      running=false;
      source?.stop();
      void ctx.close();
    }
  };
}
