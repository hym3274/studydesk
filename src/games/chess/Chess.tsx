import { useEffect, useMemo, useRef, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { ExperimentUI } from '../../ui/ExperimentUI';
import { APP_NAME } from '../../config';
import { Modal } from '../../components/Modal';
import { registerStudySaveGuard } from '../../study-shortcut';
import { Board, PieceIcon } from './Board';
import {
  agreeDraw, colorName, isInCheck, legalMoves, makeMove, newGame, other, pieceName, resign, undoMove,
  type Color, type Game, type Move, type PromotionKind, type Result,
} from './engine';
import { browserStorage, load, save, serialize, type Session } from './persistence';
import titleImg from './assets/title.webp';
import './chess.css';

function resultReasonText(result: Result): string {
  switch (result.reason) {
    case 'checkmate': return 'チェックメイト';
    case 'stalemate': return 'ステイルメイト（指せる手がありません）';
    case 'threefold': return '同一局面が3回現れたため引き分けです';
    case 'fifty-move': return '50手ルールにより引き分けです';
    case 'insufficient': return '詰みに必要な駒が残っていないため引き分けです';
    case 'resign': return `${colorName(other(result.winner!))}が投了しました`;
    case 'draw-agreement': return '双方の合意により引き分けになりました';
  }
}

export default function Chess() {
  const [start, setStart] = useState<Session>();
  return <Routes>
    <Route index element={<Home onStart={setStart} />} />
    <Route path="match" element={<Match initial={start} />} />
    <Route path="*" element={<ExperimentUI><Button href="/tools/04" label="Chessへ" /></ExperimentUI>} />
  </Routes>;
}

function Home({ onStart }: { onStart: (value: Session | undefined) => void }) {
  const [session] = useState(() => load(browserStorage()));
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();
  const resumable = session.game.history.length > 0 && !session.game.result;
  const background = resumable ? session.game.position : newGame().position;
  function fresh() { onStart({ game: newGame(), preferences: session.preferences }); }
  return <ExperimentUI><main className="experiment-home ch-home">
    <VStack className="experiment-backdrop ch-backdrop" aria-hidden="true" inert>
      <Board position={background} flipped={resumable && session.preferences.flipped} decorative />
    </VStack>
    <Button href="/" className="experiment-back" label="一覧へ" variant="ghost" />
    <VStack className="experiment-home-content" gap={10}>
      <h1 className="ch-title"><img src={titleImg} alt="Chess" width={640} height={281} /></h1>
      <nav aria-label="Chessのメニュー"><VStack gap={3}>
        <Button href="/tools/04/match" label={resumable ? '対人対戦 / 続きから' : '対人対戦'}
          onClick={() => resumable ? onStart(undefined) : fresh()} variant="primary" size="lg" width="100%" />
        {resumable && <Button label="対人対戦 / はじめから" onClick={() => setConfirm(true)} size="lg" width="100%" />}
      </VStack></nav>
    </VStack>
    {confirm && <Modal title="はじめから始めますか" onClose={() => setConfirm(false)}>
      <VStack gap={5}>
        <Text>保存されている対局を新しい対局に置き換えます</Text>
        <HStack gap={3}>
          <Button label="戻る" onClick={() => setConfirm(false)} />
          <Button label="はじめから始める" variant="primary" onClick={() => { fresh(); navigate('/tools/04/match'); }} />
        </HStack>
      </VStack>
    </Modal>}
  </main></ExperimentUI>;
}

type Panel = 'menu' | 'restart' | 'resign' | 'draw' | 'history' | 'rules' | null;

function Match({ initial }: { initial?: Session }) {
  const [loaded] = useState(() => load(browserStorage()));
  const [game, setGame] = useState(initial?.game ?? loaded.game);
  const [preferences, setPreferences] = useState(initial?.preferences ?? loaded.preferences);
  const [selection, setSelection] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<Move[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [hideResult, setHideResult] = useState(false);
  const [agreement, setAgreement] = useState({ white: false, black: false });
  const [saved, setSaved] = useState(loaded.status !== 'unavailable');
  const [notice, setNotice] = useState(loaded.status === 'invalid' ? '保存データを読み込めなかったため、新しい対局を表示しています' : '');
  const lastSerialized = useRef<string | null>(loaded.status === 'invalid' ? null : serialize({ game: loaded.game, preferences: loaded.preferences }));
  const previousTitle = useRef(document.title);

  useEffect(() => { document.title = APP_NAME; return () => { document.title = previousTitle.current; }; }, []);
  useEffect(() => {
    const value = serialize({ game, preferences });
    if (lastSerialized.current === value) return;
    lastSerialized.current = value;
    setSaved(save(browserStorage(), { game, preferences }));
  }, [game, preferences]);
  useEffect(() => registerStudySaveGuard(window, () => save(browserStorage(), { game, preferences }), () => {
    setSaved(false);
    setNotice('対局を保存できないため、検索画面への移動を中止しました');
  }), [game, preferences]);

  const playable = !game.result;
  const moves = useMemo(() => playable ? legalMoves(game.position) : [], [game.position, playable]);
  const selectedMoves = useMemo(() => selection === null ? [] : moves.filter(move => move.from === selection), [moves, selection]);
  const check = useMemo(() => isInCheck(game.position), [game.position]);
  const checkedKing = check ? game.position.board.findIndex(piece => piece?.kind === 'K' && piece.color === game.position.turn) : null;
  const top: Color = preferences.flipped ? 'white' : 'black';
  const bottom = other(top);
  const facing = preferences.faceToFace && game.position.turn === top && !game.result;
  const last = game.history.at(-1);
  const result = game.result;
  const resultTitle = result ? result.winner ? `${colorName(result.winner)}の勝ち` : '引き分け' : '';
  const turnText = result
    ? resultTitle
    : `${colorName(game.position.turn)}の番${check ? '・チェック' : ''}`;

  function clearInteraction() { setSelection(null); setPromotion(null); setNotice(''); }
  function updateGame(next: Game) { setGame(next); clearInteraction(); setPanel(null); setHideResult(false); }
  function commit(move: Move) {
    if (!playable) return;
    try { updateGame(makeMove(game, move)); }
    catch (error) { clearInteraction(); setNotice(error instanceof Error ? error.message : 'その手は指せません'); }
  }
  function onSquare(square: number) {
    if (!playable || promotion) return;
    const candidates = selectedMoves.filter(move => move.to === square);
    if (candidates.length === 1) { commit(candidates[0]!); return; }
    if (candidates.length > 1) { setPromotion(candidates); return; }
    const piece = game.position.board[square];
    if (piece?.color === game.position.turn) setSelection(current => current === square ? null : square);
    else setSelection(null);
    setNotice('');
  }
  function startOver() { updateGame(newGame()); }
  function undo() { updateGame(undoMove(game)); }
  function resignGame() { if (!playable) return; updateGame(resign(game)); }
  function agreeDrawGame() { if (!playable) return; updateGame(agreeDraw(game)); }
  function openPanel(next: Panel) { setSelection(null); setPromotion(null); setPanel(next); }

  function promotionChoice(kind: PromotionKind) {
    const move = promotion?.find(candidate => candidate.promotion === kind);
    if (!move) return null;
    return <button key={kind} type="button" className="ch-promotion-choice" onClick={() => commit(move)}>
      <PieceIcon color={game.position.turn} kind={kind} />
      <Text>{pieceName(kind)}</Text>
    </button>;
  }

  return <ExperimentUI><main className="ch-match" onClick={event => {
    if (selection === null || promotion || panel) return;
    if (event.target instanceof Element && event.target.closest('.ch-square')) return;
    setSelection(null);
  }}>
    <header className="ch-toolbar">
      <Button label="メニューを開く" isIconOnly
        icon={<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>}
        variant="primary" size="lg" onClick={() => openPanel('menu')} />
      <Text className={facing ? 'ch-facing' : ''}>{turnText}</Text>
      <button type="button" className="ch-last-move" aria-label="棋譜を見る" onClick={() => openPanel('history')}>
        {last ? `${game.history.length}手目 ${last.notation}` : '0手'}
      </button>
    </header>
    <VStack className="ch-play">
      {(['top', 'bottom'] as const).map(side => {
        const color: Color = side === 'top' ? top : bottom;
        return <HStack key={side} gap={3}
          className={`ch-player ch-player-${side}${side === 'top' && preferences.faceToFace ? ' ch-facing' : ''}`}
          aria-label={colorName(color)}>
          <PieceIcon color={color} kind="K" /><Text>{colorName(color)}</Text>
        </HStack>;
      })}
      <Board position={game.position} flipped={preferences.flipped} selected={selection} legal={selectedMoves}
        last={last?.move ?? null} checkedKing={checkedKing} faceToFace={preferences.faceToFace}
        onSquare={onSquare} onCancel={() => setSelection(null)} />
    </VStack>
    {result && hideResult && !panel && <button type="button" className="ch-result-reopen" onClick={() => setHideResult(false)}>対局結果</button>}
    {(notice || !saved) && <VStack className={`ch-notices${facing ? ' ch-facing' : ''}`} gap={2} role="status">
      {notice && <Text>{notice}</Text>}
      {!saved && <Text type="supporting">自動保存を利用できません</Text>}
    </VStack>}

    {panel && <Modal
      title={panel === 'menu' ? 'Chess' : panel === 'restart' ? '最初から始めますか'
        : panel === 'resign' ? `${colorName(game.position.turn)}が投了しますか`
        : panel === 'draw' ? '引き分けの合意' : panel === 'history' ? '棋譜' : '操作とルール'}
      onClose={() => setPanel(null)} className={facing ? 'ch-facing' : ''}>
      {panel === 'menu' ? <VStack gap={3}>
        <Button label="待った" isDisabled={!game.history.length && !game.result} onClick={undo} size="lg" />
        <Button label="投了" isDisabled={!!game.result} onClick={() => setPanel('resign')} size="lg" />
        <Button label="引き分けの合意" isDisabled={!!game.result}
          onClick={() => { setAgreement({ white: false, black: false }); setPanel('draw'); }} size="lg" />
        <Button label="盤面を反転" onClick={() => { setPreferences(p => ({ ...p, flipped: !p.flipped })); setPanel(null); }} size="lg" />
        <Button label="棋譜" onClick={() => setPanel('history')} size="lg" />
        <Button label="操作とルール" onClick={() => setPanel('rules')} size="lg" />
        <Button label="最初から" onClick={() => setPanel('restart')} size="lg" />
        <Button href="/tools/04" label="Chessのメニューへ" size="lg" />
        <VStack hAlign="end">
          <CheckboxInput width="fit-content" label="対面モード" value={preferences.faceToFace}
            onChange={checked => setPreferences(p => ({ ...p, faceToFace: checked }))} />
        </VStack>
      </VStack>
        : panel === 'restart' ? <VStack gap={5}>
          <Text>現在の対局を新しい対局に置き換えます</Text>
          <HStack gap={3}>
            <Button label="戻る" onClick={() => setPanel('menu')} />
            <Button label="はじめから始める" variant="primary" onClick={startOver} />
          </HStack>
        </VStack>
          : panel === 'resign' ? <VStack gap={5}>
            <Text>投了すると、{colorName(other(game.position.turn))}の勝ちになります</Text>
            <HStack gap={3}>
              <Button label="戻る" onClick={() => setPanel('menu')} />
              <Button label="投了する" variant="primary" onClick={resignGame} />
            </HStack>
          </VStack>
            : panel === 'draw' ? <VStack gap={5}>
              <Text>両者が合意すると引き分けで終局します</Text>
              <VStack gap={2}>
                <CheckboxInput label={`${colorName('white')}が合意する`} value={agreement.white}
                  onChange={checked => setAgreement(a => ({ ...a, white: checked }))} />
                <CheckboxInput label={`${colorName('black')}が合意する`} value={agreement.black}
                  onChange={checked => setAgreement(a => ({ ...a, black: checked }))} />
              </VStack>
              <HStack gap={3}>
                <Button label="戻る" onClick={() => setPanel('menu')} />
                <Button label="引き分けにする" variant="primary" isDisabled={!agreement.white || !agreement.black}
                  onClick={agreeDrawGame} />
              </HStack>
            </VStack>
              : panel === 'history' ? (!game.history.length ? <Text>まだ指されていません</Text>
                : <ol className="ch-history">{game.history.map((entry, index) => (
                  <li key={index}>
                    <i className="ch-history-no">{index + 1}</i>
                    <i>{colorName(entry.mover)}</i>
                    <i className="ch-history-san">{entry.notation}</i>
                    <i className="ch-history-capture">{entry.captured ? `${pieceName(entry.captured)}を取る` : ''}</i>
                  </li>
                ))}</ol>)
                : <VStack gap={4}>
                  <Text>自分の駒を選び、点または枠の付いた移動先をタップします。枠は選択中の駒、黄色い印は直前の手、赤い枠と「チェック」は王手を受けたキングを示します</Text>
                  <Text>ポーンは最終段に進むとクイーン・ルーク・ビショップ・ナイトのいずれかに昇格します。キャスリング、アンパッサン、プロモーションにも対応しています</Text>
                  <Text>対面モードでは、向かい側の駒・手番・メニュー・昇格の選択を180度回転します。机に端末を置いて遊ぶときに使ってください</Text>
                  <Text>キーボードでは矢印キーでマスを移動し、EnterまたはSpaceで選択・移動、Escapeで選択を解除します</Text>
                  <Text>チェックメイト、ステイルメイト、同一局面3回、50手ルール、駒不足、投了、引き分けの合意で終局します。待ったは直前の1手を戻し、投了・引き分けの合意後は終局だけを取り消します</Text>
                </VStack>}
    </Modal>}

    {promotion && playable && <Modal title="昇格する駒を選んでください" onClose={() => { setPromotion(null); setSelection(null); }} className={facing ? 'ch-facing' : ''}>
      <VStack gap={3}>
        <HStack gap={3}>
          {promotionChoice('Q')}
          {promotionChoice('R')}
        </HStack>
        <HStack gap={3}>
          {promotionChoice('B')}
          {promotionChoice('N')}
        </HStack>
      </VStack>
    </Modal>}

    {result && !hideResult && !panel && <Modal title={resultTitle} onClose={() => setHideResult(true)}>
      <VStack gap={5}>
        <Text>{resultReasonText(result)}</Text>
        <Text>{game.history.length}手で終局</Text>
        <HStack gap={3}>
          <Button label="盤面を見る" onClick={() => setHideResult(true)} />
          <Button label="もう一局" variant="primary" onClick={startOver} />
        </HStack>
      </VStack>
    </Modal>}
  </main></ExperimentUI>;
}
