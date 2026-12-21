import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { MAX_LEVEL, ONI, hasOni, levelLabel, unlockOni, type GameId, type Level } from './settings';

interface Props {
  id:GameId;
  value:Level;
  change?:(level:Level)=>void;
  victory?:boolean;
  unlocked?:boolean;
}

export function LevelSlider({id,value,change,victory=false,unlocked=false}:Props) {
  const [open,setOpen]=useState(()=>victory || unlocked || hasOni(id));
  const [phase,setPhase]=useState<'idle'|'windup'|'impact'>(victory?'windup':'idle');
  const [pull,setPull]=useState(0);
  const [number,setNumber]=useState<number>(value);
  const [dragging,setDragging]=useState(false);
  const taps=useRef(0);
  const rail=useRef<HTMLElement>(null);
  const drag=useRef<{id:number;start:number;offset:number}|null>(null);
  const animating=phase!=='idle';
  const current=phase==='windup'?number:phase==='impact'||victory?ONI:value;

  useEffect(()=>{
    if(phase==='idle')return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(phase==='impact'){
      const timer=window.setTimeout(()=>setPhase('idle'),reduced?650:1160);
      return ()=>window.clearTimeout(timer);
    }
    const start=performance.now();
    const from=victory?1:value;
    let frame:number;
    function step(now:number){
      const t=Math.max(0,now-start);
      if(reduced || t>=710){
        setPull(0);
        change?.(ONI);
        setPhase('impact');
        return;
      }
      setNumber(Math.round(from+(10-from)*Math.min(1,t/430)**2));
      setPull(Math.max(0,(t-430)/280));
      frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(frame);
  },[phase,value,victory,change]);

  function reveal(){
    if(open || ++taps.current<5)return;
    unlockOni(id);
    setOpen(true);
    setNumber(value);
    setPhase('windup');
  }
  function release(){
    drag.current=null;
    setDragging(false);
    setPull(0);
  }
  function burst(){
    release();
    change?.(ONI);
    setPhase('impact');
  }
  function move(e:PointerEvent<HTMLInputElement>){
    const held=drag.current;
    if(!held || held.id!==e.pointerId || !rail.current)return;
    const box=rail.current.getBoundingClientRect();
    const x=e.clientX-held.offset;
    const over=x-box.right;
    if(open && over>0){
      if(value===ONI)return;
      // A tap beyond 10 cannot bypass the spring. Require actual rightward travel.
      const travel=Math.min(over,e.clientX-held.start);
      const amount=Math.max(0,travel/Math.min(36,box.width*.18));
      if(amount>=1){burst();return;}
      setPull(amount);
    } else setPull(0);
    change?.(Math.round(1+9*Math.max(0,Math.min(1,(x-box.left)/box.width))) as Level);
  }
  const progress=(Math.min(current,10)-1)/9*100;
  const extra=current===ONI?'2.6rem':(1-Math.pow(1-pull,2))*.95+'rem';
  return <VStack gap={1} className="cpu-picker">
    {!victory && <Button variant="ghost" label="CPUレベル" onClick={reveal} />}
    <section className="cpu-scale" data-open={open} data-oni={current===ONI} data-drag={dragging || phase==='windup'}>
      <strong aria-hidden="true">{current===ONI?'鬼':current}</strong>
      <section className="cpu-rail" ref={rail} aria-hidden="true">
        <i className="cpu-track" />
        <i className="cpu-fill" style={{width:'calc('+progress+'% + '+extra+')'}}>
          <i className="cpu-thumb" style={{transform:'scale('+(1+pull*.25)+','+(1-pull*.23)+')'}} />
        </i>
        {Array.from({length:10},(_,i)=><small key={i} style={{left:i*100/9+'%'}}>{i===0||i===9?i+1:''}</small>)}
        {open && <small className="cpu-end">鬼</small>}
      </section>
      {!victory && <input type="range" min={1} max={open?ONI:MAX_LEVEL} value={value}
        aria-label="CPUレベル" aria-valuetext={levelLabel(value)}
        onChange={e=>{
          if(animating || drag.current)return;
          const n=Number(e.currentTarget.value) as Level;
          if(n===ONI && value!==ONI)burst();
          else change?.(n);
        }}
        onPointerDown={e=>{
          e.preventDefault();
          if(animating || !e.isPrimary || e.button!==0 || !rail.current)return;
          e.currentTarget.focus({preventScroll:true});
          e.currentTarget.setPointerCapture(e.pointerId);
          const box=rail.current.getBoundingClientRect();
          const delta=e.clientX-(box.left+box.width*progress/100);
          drag.current={id:e.pointerId,start:e.clientX,offset:value!==ONI && Math.abs(delta)<Math.min(12,box.width/20)?delta:0};
          setDragging(true);
          move(e);
        }}
        onPointerMove={move} onLostPointerCapture={release} onPointerCancel={release}
        onPointerUp={e=>{move(e);release();}} />}
    </section>
    {phase==='impact' && <aside role="status" className="cpu-impact"><b>鬼</b></aside>}
  </VStack>;
}
