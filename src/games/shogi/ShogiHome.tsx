import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { ExperimentUI } from '../../ui/ExperimentUI';
import { Board } from './components/Board';
import { HandStand } from './components/HandStand';
import { newGame } from './engine/game';
import { browserStorage, type StoredSession } from './persistence';
import { loadHomeState } from './home-state';
import { StartMenu } from '../cpu/StartMenu';
import type { Cpu } from '../cpu/settings';
import './shogi.css';
import './study.css';
const Match = lazy(() => import('./ShogiGame'));
const Study = lazy(() => import('./Study'));
const Online = lazy(() => import('./online/OnlineShogi'));
const noDestinations = new Set<number>();
const ignoreBackdropInput = () => {};
function BoardBackdrop({ state }: { state: ReturnType<typeof loadHomeState> }) {
  const { background: position, lastMove, session: { preferences } } = state;
  const cpu = state.canResume ? state.session.cpu : undefined;
  const flipped = cpu ? !cpu.humanFirst : state.canResume && preferences.flipped;
  return <VStack className="experiment-backdrop" aria-hidden="true" inert>
    <VStack className="play-space experiment-backdrop-board">
      <Board position={position} flipped={flipped} selected={null} destinations={noDestinations} lastMove={lastMove}
        checkedKing={null} onSquare={ignoreBackdropInput} onCancel={ignoreBackdropInput} />
      <HandStand position={position} color={flipped ? 'sente' : 'gote'} top faceToFace={!cpu && preferences.faceToFace} selected={null} ended onSelect={ignoreBackdropInput} />
      <HandStand position={position} color={flipped ? 'gote' : 'sente'} top={false} faceToFace={!cpu && preferences.faceToFace} selected={null} ended onSelect={ignoreBackdropInput} />
    </VStack>
  </VStack>;
}
export default function ShogiHome() {
  const [initialSession, setInitialSession] = useState<StoredSession>();
  return <Suspense fallback={<main className="loading">読み込み中</main>}><Routes>
    <Route index element={<HomeMenu onNew={setInitialSession} />} />
    <Route path="match" element={<Match initialSession={initialSession} />} />
    <Route path="online" element={<Online />} />
    <Route path="puzzles" element={<Study mode="puzzles" />} />
    <Route path="lessons" element={<Study mode="lessons" />} />
    <Route path="lessons/editor" element={<Study mode="editor" />} />
    <Route path="*" element={<main className="not-found"><Link to="/tools/01">将棋へ</Link></main>} />
  </Routes></Suspense>;
}
function HomeMenu({ onNew }: { onNew: (session?: StoredSession) => void }) {
  useEffect(()=>onNew(undefined),[onNew]);
  const [state] = useState(() => loadHomeState(browserStorage()));
  const navigate = useNavigate();
  function startNew(cpu?:Cpu) {
    onNew({ game: newGame(), cpu, preferences: state.session.preferences });
    navigate('/tools/01/match');
  }
  return <ExperimentUI><main className="experiment-home">
      <BoardBackdrop state={state} />
      <Button className="experiment-back" href="/" label="一覧へ" variant="ghost" />
      <VStack className="experiment-home-content" gap={10}>
        <h1 className="experiment-title">将棋</h1><nav aria-label="将棋のメニュー"><VStack gap={3}>
          <StartMenu id="shogi" resumable={state.canResume} saved={state.session.cpu} start={startNew}
            onlineHref="/tools/01/online" resume={()=>navigate('/tools/01/match')} />
          <Button href="/tools/01/puzzles" label="詰将棋" variant="secondary" size="lg" width="100%" />
          <Button href="/tools/01/lessons" label="戦法解説" variant="secondary" size="lg" width="100%" />
        </VStack></nav>
      </VStack>
    </main></ExperimentUI>;
}
