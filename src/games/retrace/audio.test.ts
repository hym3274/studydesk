import { afterEach, expect, it, vi } from 'vitest';
import { score, type Masters } from './audio';
import { coreStart, pulsePosition } from './core';
import { createMission } from './mission';
import { sequence } from './story';
import flight from './flight.mp3';
import pursuit from './pursuit.mp3';
import finale from './finale.mp3';
import home from './home.mp3';

afterEach(()=>vi.unstubAllGlobals());

// Record the actual tracks and seek offsets sent to Web Audio, excluding
// oscillator effects and engine noise. No browser audio device is needed.
function mixer(){
  const starts:{track:string;position:number}[]=[];
  const noop=()=>{};
  const param=()=>({value:0,setTargetAtTime:noop,setValueAtTime:noop,
    exponentialRampToValueAtTime:noop,linearRampToValueAtTime:noop});
  class Sound {
    gain=param();pan=param();frequency=param();Q=param();
    buffer?:string;
    connect(node:Sound){return node;}
    start(_time:number,position:number){if(typeof this.buffer==='string')starts.push({track:this.buffer,position});}
    stop(){}
  }
  const clock={time:0};
  class Context {
    sampleRate=200;
    get currentTime(){return clock.time;}
    createGain=()=>new Sound();
    createBiquadFilter=this.createGain;
    createStereoPanner=this.createGain;
    createBufferSource=this.createGain;
    createOscillator=this.createGain;
    createBuffer=()=>({getChannelData:()=>new Float32Array(2)});
    resume=async()=>{};
    suspend=async()=>{};
    close=async()=>{};
  }
  vi.stubGlobal('AudioContext',Context);
  const masters:Masters=new Map();
  for(const url of [flight,pursuit,finale,home])masters.set(url,Promise.resolve(url as unknown as AudioBuffer));
  return {masters,starts,clock};
}

it('援軍の後はコアの拍と専用曲が同時に始まり、停止後は居住区の映像で帰還曲に移る',async()=>{
  const {masters,starts,clock}=mixer();
  const m=createMission({stage:17});
  const audio=score(0,false,true,masters,true);
  await Promise.resolve();
  expect(starts).toHaveLength(0);
  audio.launch();
  await Promise.resolve();
  clock.time=m.pilot.elapsed=60;
  audio.update(m.pilot,m);
  await Promise.resolve();
  m.core=coreStart();
  m.core.phase='reinforcement';
  audio.update(m.pilot,m);
  await Promise.resolve();
  m.core.phase='heart';
  m.core.age=.625;
  expect(pulsePosition(m.core)).toBe(1);
  clock.time=m.pilot.elapsed=205;
  audio.update(m.pilot,m);
  await Promise.resolve();
  m.core.phase='shutdown';
  audio.update(m.pilot,m);
  audio.finish(true);
  audio.replay();
  const s=sequence(17,'return');
  audio.scene(s);
  await Promise.resolve();
  expect(starts).toEqual([{track:flight,position:0},{track:pursuit,position:0},{track:finale,position:.625}]);
  s.index=s.lines.findIndex(l=>l[2]==='power');
  audio.scene(s);
  await Promise.resolve();
  s.index=s.lines.findIndex(l=>l[2]==='sunset');
  audio.scene(s);
  await Promise.resolve();
  expect(starts.slice(3)).toEqual([{track:home,position:0}]);
  audio.dispose();
});

it('最終形態の途中で再開してもボスの曲に戻らず、音の同期を直す時も拍がずれない',async()=>{
  const {masters,starts,clock}=mixer();
  const m=createMission({stage:17});
  m.core=coreStart({phase:'heart',hp:200,angle:0,height:0,era:2});
  m.pilot.elapsed=240;
  m.core.age=32;
  const audio=score(m.pilot.elapsed,false,true,masters,false,m.core);
  await Promise.resolve();
  clock.time=6.5;
  m.pilot.elapsed+=6;
  m.core.age+=6;
  audio.update(m.pilot,m);
  await Promise.resolve();
  expect(starts).toEqual([{track:finale,position:2},{track:finale,position:8}]);
  audio.dispose();
});

it('帰投映像をすぐに閉じた場合、読み込み中の曲が後から鳴らない',async()=>{
  const {masters,starts}=mixer();
  const audio=score(0,false,true,masters,true);
  audio.scene(sequence(13,'return'));
  audio.dispose();
  await Promise.resolve();
  expect(starts).toHaveLength(0);
});
