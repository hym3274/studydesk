import { useEffect, useMemo, useRef, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { ExperimentUI } from '../../ui/ExperimentUI';
import { Modal } from '../../components/Modal';
import { registerStudySaveGuard } from '../../study-shortcut';
import { StartMenu } from '../cpu/StartMenu';
import { LevelSlider } from '../cpu/LevelSlider';
import { useCpu } from '../cpu/useCpu';
import { earnedOni, hasOni, levelLabel, unlockOni, undoToHuman, type Cpu } from '../cpu/settings';
import { Board, Disc } from './Board';
import { colorName, legalMoves, makeMove, newGame, score, undo, winner, type Color } from './engine';
import { browserStorage, load, save, serialize, type Session } from './persistence';

export default function Reversi() {
  const [start,setStart] = useState<Session>();
  return <Routes><Route index element={<Home onStart={setStart} />} />
    <Route path="match" element={<Match initial={start} />} />
    <Route path="*" element={<ExperimentUI><Button href="/tools/02" label="オセロへ" /></ExperimentUI>} />
  </Routes>;
}
function Home({onStart}: {onStart: (value: Session | undefined) => void}) {
  useEffect(()=>onStart(undefined),[onStart]);
  const [session] = useState(() => load(browserStorage()));
  const navigate = useNavigate();
  const resumable = session.game.moves.length > 0 && !session.game.position.ended;
  const background = resumable ? session.game.position : newGame().position;
  function fresh(cpu?:Cpu) {
    onStart({game:newGame(),preferences:session.preferences,cpu});
    navigate('/tools/02/match');
  }
  return <ExperimentUI><main className="experiment-home rv-home">
    <VStack className="experiment-backdrop rv-backdrop" aria-hidden="true" inert>
      <Board position={background} flipped={resumable && (session.cpu ? !session.cpu.humanFirst : session.preferences.flipped)} decorative />
    </VStack>
    <Button href="/" className="experiment-back" label="一覧へ" variant="ghost" />
    <VStack className="experiment-home-content" gap={10}><h1 className="rv-title">オセロ</h1>
      <nav aria-label="オセロのメニュー"><VStack gap={3}>
        <StartMenu id="reversi" resumable={resumable} saved={session.cpu} start={fresh}
          resume={()=>{onStart(undefined);navigate('/tools/02/match');}} />
      </VStack></nav>
    </VStack>
  </main></ExperimentUI>;
}
function Match({initial}: {initial?: Session}) {
  const navigate = useNavigate();
  const [loaded] = useState(() => load(browserStorage()));
  const [game,setGame] = useState(initial?.game ?? loaded.game);
  const [localPreferences,setPreferences] = useState(initial?.preferences ?? loaded.preferences);
  const cpu = (initial ?? loaded).cpu;
  const human: Color = cpu?.humanFirst ? 'black' : 'white';
  const preferences = cpu ? {flipped:!cpu.humanFirst,faceToFace:false} : localPreferences;
  const thinking = !!cpu && game.position.turn !== human && !game.position.ended;
  const [unlocked,setUnlocked] = useState(false);
  const [panel,setPanel] = useState<'menu'|'restart'|'rules'|null>(null);
  const [hideResult,setHideResult] = useState(false);
  const [saved,setSaved] = useState(loaded.status !== 'unavailable');
  const [notice,setNotice] = useState(loaded.status === 'invalid' ? '保存データを読み込めなかったため、新しい対局を表示しています' : '');
  const last = useRef(serialize(loaded));
  useEffect(() => {
    const value = serialize({game,preferences:localPreferences,cpu});
    if (last.current === value) return;
    last.current = value; setSaved(save(browserStorage(),{game,preferences:localPreferences,cpu}));
  },[game,localPreferences,cpu]);
  useEffect(() => registerStudySaveGuard(window, () => save(browserStorage(),{game,preferences:localPreferences,cpu}), () => {
    setSaved(false);setNotice('対局を保存できないため、検索画面への移動を中止しました');
  }),[game,localPreferences,cpu]);
  const moves = useMemo(() => legalMoves(game.position),[game.position]);
  const counts = score(game.position), top: Color = preferences.flipped ? 'black' : 'white';
  const facing = preferences.faceToFace && game.position.turn === top && !game.position.ended;
  const outcome = winner(game.position), result = outcome ? `${colorName(outcome)}の勝ち` : '引き分け';
  useEffect(()=>{
    if (game.position.ended && earnedOni(cpu,outcome===human) && !hasOni('reversi')) {
      unlockOni('reversi');setUnlocked(true);
    }
  },[cpu,game.position.ended,human,outcome]);
  useCpu(thinking && cpu && !panel ? {id:'reversi',position:game.position,level:cpu.level} : null, square=>{
    if (typeof square==='number' && moves.includes(square)) move(square);
  });
  const canUndo = cpu ? game.history.some(p=>p.turn===human) : game.moves.length>0;
  function move(square: number) { setGame(current => makeMove(current,square));setNotice('');setHideResult(false); }
  function restart() {setUnlocked(false);setGame(newGame());setPanel(null);setHideResult(false);setNotice('');}
  return <ExperimentUI><main className="rv-match">
    <header className="rv-toolbar">
      <Button label="メニューを開く" isIconOnly icon={<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>} variant="primary" size="lg" onClick={() => setPanel('menu')} />
      <Text className={facing ? 'rv-facing' : ''}>{game.position.ended ? result : thinking ? 'AI思考中' : cpu ? 'あなたの番' : `${colorName(game.position.turn)}の番`}</Text>
      <Text type="supporting">{game.moves.length}手目</Text>
    </header>
    <VStack className="rv-play">
      {(['top','bottom'] as const).map(side => {
        const color: Color = side === 'top' ? top : top === 'white' ? 'black' : 'white';
        return <HStack key={side} gap={3} className={`rv-player rv-player-${side}${side === 'top' && preferences.faceToFace ? ' rv-facing' : ''}`} aria-label={colorName(color)}>
          <Disc color={color} /><Text>{cpu ? color===human?'あなた':'AI '+levelLabel(cpu.level) : colorName(color)}</Text>
        </HStack>;
      })}
      <Board position={game.position} legal={thinking?[]:moves} flipped={preferences.flipped} last={game.moves.at(-1)} onMove={thinking?undefined:move} />
    </VStack>
    <VStack className={`rv-notices${facing ? ' rv-facing' : ''}`} gap={2} role="status">
      {game.position.passed && !game.position.ended && <Text>{colorName(game.position.passed)}は置けないためパス。{colorName(game.position.turn)}の番です</Text>}
      {notice && <Text>{notice}</Text>}
      {!saved && <Text type="supporting">自動保存を利用できません</Text>}
    </VStack>
    {panel && <Modal title={panel === 'menu' ? 'オセロ' : panel === 'restart' ? '最初から始めますか' : '操作とルール'} onClose={() => setPanel(null)} className={facing ? 'rv-facing' : ''}>
      {panel === 'menu' ? <VStack gap={3}>
        <Button label="待った" isDisabled={!canUndo} onClick={() => {setGame(cpu ? undoToHuman(game,human,undo) : undo(game));setUnlocked(false);setHideResult(false);setPanel(null);}} size="lg" />
        {!cpu && <Button label="盤面を反転" onClick={() => {setPreferences(p => ({...p,flipped:!p.flipped}));setPanel(null);}} size="lg" />}
        <Button label="最初から" onClick={() => setPanel('restart')} size="lg" />
        <Button label="操作とルール" onClick={() => setPanel('rules')} size="lg" />
        <Button href="/tools/02" label="オセロのメニューへ" size="lg" />
        {!cpu && <VStack hAlign="end"><CheckboxInput width="fit-content" label="対面モード" value={preferences.faceToFace} onChange={checked => setPreferences(p => ({...p,faceToFace:checked}))} /></VStack>}
      </VStack> : panel === 'restart' ? <VStack gap={5}><Text>現在の対局を新しい対局に置き換えます</Text><HStack gap={3}><Button label="戻る" onClick={() => setPanel('menu')} /><Button label="はじめから始める" variant="primary" onClick={restart} /></HStack></VStack>
        : <VStack gap={4}><Text>黒が先手です。点のあるマスをタップすると、縦・横・斜めにはさんだ相手の石がすべて裏返ります</Text>
          <Text>置ける場所がないときだけ自動でパスします。両者とも置けなくなると終局し、盤上の石が多い側の勝ちです。同数は引き分けです</Text>
          <Text>矢印キーでマスを移動し、EnterまたはSpaceで石を置けます。枠は最後に置いた石を示します</Text></VStack>}
    </Modal>}
    {game.position.ended && !hideResult && !panel && <Modal title={result} onClose={() => setHideResult(true)}>
      <VStack gap={5}>{unlocked && <><LevelSlider id="reversi" victory value={10} /><Text>CPUレベル「鬼」を解放しました</Text></>}<Text>黒 {counts.black}枚 ／ 白 {counts.white}枚</Text><Text>両者とも置ける場所がなくなりました</Text>
        <VStack gap={3}>
          <HStack gap={3}><Button label="盤面を見る" onClick={() => setHideResult(true)} /><Button label="もう一局" variant="primary" onClick={restart} /></HStack>
          <Button label="メニューに戻る" width="100%" onClick={()=>navigate('/tools/02', { replace: true })} />
        </VStack>
      </VStack>
    </Modal>}
  </main></ExperimentUI>;
}
