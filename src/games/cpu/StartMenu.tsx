import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Modal } from '../../components/Modal';
import { LevelSlider } from './LevelSlider';
import { chooseSide, ONI, levelLabel, type GameId, type Cpu, type Level } from './settings';

interface Props {
  id:GameId;
  resumable:boolean;
  saved?:Cpu;
  onlineHref?:string;
  resume:()=>void;
  start:(cpu?:Cpu)=>void;
}

export function StartMenu({id,resumable,saved,onlineHref,resume,start}:Props) {
  const [page,setPage] = useState<'mode'|'setup'|'confirm'|null>(null);
  const [level,setLevel] = useState<Level>(3);
  const [side,setSide] = useState<'first'|'second'|'random'>('first');
  const [pending,setPending] = useState<Cpu>();
  const sides = id==='shogi' ? ['先手','後手','ランダム'] : ['黒','白','ランダム'];
  function request(cpu?:Cpu) {
    if (!resumable) return start(cpu);
    setPending(cpu);
    setPage('confirm');
  }
  return <>
    {resumable && <Button label={saved ? 'AI対戦 / 続きから' : '対人対戦 / 続きから'} onClick={resume} size="lg" width="100%" />}
    <Button label="はじめから" variant="primary" size="lg" width="100%" onClick={()=>setPage('mode')} />
    {page && <Modal key={page} title={page==='mode'?'はじめから':page==='setup'?'AI対戦':'新しい対局を始めますか'} onClose={()=>setPage(null)}>
      {page==='mode' ? <VStack gap={3}>
        <Button size="lg" label="対人対戦" onClick={()=>request()} />
        <Button size="lg" label="AI対戦" onClick={()=>setPage('setup')} />
        {onlineHref && <Button size="lg" label="通信対戦" href={onlineHref} variant="secondary" />}
      </VStack> : page==='setup' ? <VStack gap={5}>
        <LevelSlider id={id} value={level} change={setLevel} unlocked={saved?.level===ONI} />
        <VStack gap={3} hAlign="center">
          <Text>自分の手番</Text>
          <HStack gap={1}>
            {(['first','second','random'] as const).map((s,i)=><Button key={s} label={sides[i]!} aria-pressed={side===s}
              size="lg" variant={side===s?'primary':'secondary'} onClick={()=>setSide(s)} />)}
          </HStack>
        </VStack>
        <HStack gap={3}>
          <Button size="lg" style={{minWidth:'max-content',flex:1}} label="戻る" onClick={()=>setPage('mode')} />
          <Button size="lg" style={{minWidth:'max-content',flex:2}} variant="primary" label="対局開始" onClick={()=>request({level,humanFirst:chooseSide(side)})} />
        </HStack>
      </VStack> : <VStack gap={5}>
        <Text>保存中の対局を{pending?'AI対戦（'+levelLabel(pending.level)+'）':'対人対戦'}に置き換えます。</Text>
        <HStack gap={3} style={{flexWrap:'wrap'}}>
          <Button style={{minWidth:'max-content',flex:1}} label="戻る" onClick={()=>setPage(pending?'setup':'mode')} />
          <Button style={{minWidth:'max-content',flex:2}} label="はじめから始める" variant="primary" onClick={()=>start(pending)} />
        </HStack>
      </VStack>}
    </Modal>}
  </>;
}
