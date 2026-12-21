import { useEffect, useRef, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@astryxdesign/core/Button';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { ExperimentUI } from '../../ui/ExperimentUI';
import { APP_NAME } from '../../config';
import { Modal } from '../../components/Modal';
import { registerStudySaveGuard } from '../../study-shortcut';
import DiceStage, { type DiceStageHandle } from './DiceStage';
import YachtThumbnail from './Thumbnail';
import {
  CATEGORY_LABELS, LOWER_CATEGORIES, UPPER_CATEGORIES, applyRolledDice, canUndo, categoryHint, chooseCategory,
  chooseCpuCategory, chooseCpuKeep, decideCpuStep, detectSpecialHand, newGame, openCategories,
  scoreCategory, toggleHold, totalScore, undoChoice, upperBonus, upperSubtotal, winnerIndex,
  type Category, type CategoryHint, type Dice, type Game, type Mode,
} from './engine';
import { browserStorage, load, save, serialize, type Preferences, type Session } from './persistence';
import { playBounce, playCupPour, playCupShake, playFinish, playHold, playScore, playSpecial, setMuted } from './sound';
import './yacht.css';

const PLAY_PATH = '/tools/05/play';
const MENU_PATH = '/tools/05';
const UPPER_FACE: Readonly<Record<string, number>> = { aces: 1, deuces: 2, threes: 3, fours: 4, fives: 5, sixes: 6 };

interface LowerExample {
  readonly category: Category;
  readonly dice: readonly [number, number, number, number, number];
  readonly active: readonly [boolean, boolean, boolean, boolean, boolean];
  readonly note: string;
  readonly score: string;
}

const LOWER_EXAMPLES: readonly LowerExample[] = [
  { category: 'choice', dice: [6, 5, 4, 2, 1], active: [true, true, true, true, true], note: '5個の目の合計（どんな目でもOK）', score: '例: 18点' },
  { category: 'fourOfAKind', dice: [4, 4, 4, 4, 2], active: [true, true, true, true, false], note: '同じ目が4個以上で5個の合計', score: '例: 18点' },
  { category: 'fullHouse', dice: [5, 5, 5, 3, 3], active: [true, true, true, true, true], note: '3個＋2個（5個同じも可）で合計', score: '例: 21点' },
  { category: 'smallStraight', dice: [1, 2, 3, 4, 6], active: [true, true, true, true, false], note: '4つの目が連続（1-4 / 2-5 / 3-6）', score: '15点' },
  { category: 'largeStraight', dice: [2, 3, 4, 5, 6], active: [true, true, true, true, true], note: '5つの目が連続（1-5 / 2-6）', score: '30点' },
  { category: 'yacht', dice: [6, 6, 6, 6, 6], active: [true, true, true, true, true], note: '5個すべて同じ目', score: '50点' },
];

function StepIllustration({ step }: { step: 1 | 2 | 3 }) {
  if (step === 1) {
    return <svg viewBox="0 0 96 64" className="yt-step-art" aria-hidden="true">
      <rect x="6" y="42" width="84" height="16" rx="4" fill="#1F4E3D" stroke="#6b4729" strokeWidth="2.5" />
      <g transform="translate(26 26) rotate(-32)">
        <path d="M-12 -14 L12 -14 L9 12 L-9 12 Z" fill="#463326" stroke="#2a1d15" strokeWidth="1.5" />
        <ellipse cx="0" cy="-14" rx="12" ry="3.2" fill="#2f251f" stroke="#8a5c34" strokeWidth="1.8" />
      </g>
      <path d="M40 16 Q52 10 60 18" fill="none" stroke="#1D1C1A" strokeWidth="1.4" strokeDasharray="3 2.5" />
      <rect x="52" y="28" width="14" height="14" rx="3.2" fill="#FAF6EE" stroke="#9d8f79" strokeWidth="1.2" transform="rotate(14 59 35)" />
      <circle cx="59" cy="35" r="2.1" fill="#C6372E" />
      <rect x="68" y="34" width="13" height="13" rx="3" fill="#FAF6EE" stroke="#9d8f79" strokeWidth="1.2" transform="rotate(-12 74 40)" />
      <circle cx="71.5" cy="38" r="1.4" fill="#1D1C1A" />
      <circle cx="76.5" cy="42.5" r="1.4" fill="#1D1C1A" />
    </svg>;
  }
  if (step === 2) {
    return <svg viewBox="0 0 96 64" className="yt-step-art" aria-hidden="true">
      <rect x="6" y="8" width="84" height="50" rx="4" fill="#1F4E3D" stroke="#6b4729" strokeWidth="2.5" />
      <rect x="14" y="13" width="68" height="15" rx="2.5" fill="#6b4729" />
      <rect x="18" y="15.5" width="10" height="10" rx="2.2" fill="#FAF6EE" />
      <circle cx="23" cy="20.5" r="1.7" fill="#C6372E" />
      <rect x="31" y="15.5" width="10" height="10" rx="2.2" fill="#FAF6EE" />
      <circle cx="36" cy="20.5" r="1.7" fill="#C6372E" />
      <rect x="44" y="15.5" width="10" height="10" rx="2.2" fill="#173b2e" />
      <rect x="57" y="15.5" width="10" height="10" rx="2.2" fill="#173b2e" />
      <rect x="70" y="15.5" width="10" height="10" rx="2.2" fill="#173b2e" />
      <path d="M49 38 L49 30 M46 33 L49 29 L52 33" fill="none" stroke="#FAF6EE" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="26" y="40" width="12" height="12" rx="2.6" fill="#FAF6EE" stroke="#9d8f79" />
      <circle cx="30" cy="44" r="1.3" fill="#1D1C1A" /><circle cx="34" cy="48" r="1.3" fill="#1D1C1A" />
      <rect x="43" y="40" width="12" height="12" rx="2.6" fill="#FAF6EE" stroke="#9d8f79" />
      <circle cx="49" cy="46" r="1.8" fill="#C6372E" />
      <rect x="60" y="40" width="12" height="12" rx="2.6" fill="#FAF6EE" stroke="#9d8f79" />
      <circle cx="64" cy="44" r="1.2" fill="#1D1C1A" /><circle cx="68" cy="44" r="1.2" fill="#1D1C1A" />
      <circle cx="64" cy="48" r="1.2" fill="#1D1C1A" /><circle cx="68" cy="48" r="1.2" fill="#1D1C1A" />
    </svg>;
  }
  return <svg viewBox="0 0 96 64" className="yt-step-art" aria-hidden="true">
    <rect x="16" y="7" width="64" height="50" rx="4" fill="#fff" stroke="#d4d4d4" strokeWidth="1.5" />
    <line x1="22" y1="20" x2="74" y2="20" stroke="#e5e5e5" strokeWidth="1" />
    <line x1="22" y1="32" x2="74" y2="32" stroke="#e5e5e5" strokeWidth="1" />
    <line x1="22" y1="44" x2="74" y2="44" stroke="#e5e5e5" strokeWidth="1" />
    <rect x="22" y="12" width="22" height="4" rx="2" fill="#a3a3a3" />
    <rect x="60" y="12" width="12" height="4" rx="2" fill="#525252" />
    <rect x="22" y="23" width="52" height="7" rx="2" fill="#171717" />
    <rect x="26" y="25.5" width="20" height="2.4" rx="1.2" fill="#fff" />
    <rect x="59" y="25.5" width="11" height="2.4" rx="1.2" fill="#fff" />
    <rect x="22" y="36" width="26" height="4" rx="2" fill="#d4d4d4" />
    <rect x="22" y="48" width="18" height="4" rx="2" fill="#525252" />
    <rect x="58" y="48" width="14" height="4" rx="2" fill="#171717" />
  </svg>;
}

function RulesContent() {
  return <VStack gap={5} className="yt-rules-visual">
    <section className="yt-rules-steps" aria-label="遊び方の流れ">
      <VStack gap={2} className="yt-rule-step">
        <StepIllustration step={1} />
        <Text weight="medium">1. サイコロを振る</Text>
        <Text type="supporting">カップを長押し・ドラッグして投げます（1ターン最大3回）</Text>
      </VStack>
      <VStack gap={2} className="yt-rule-step">
        <StepIllustration step={2} />
        <Text weight="medium">2. キープして振り直す</Text>
        <Text type="supporting">残したいサイコロをタップすると上のレールに移動します</Text>
      </VStack>
      <VStack gap={2} className="yt-rule-step">
        <StepIllustration step={3} />
        <Text weight="medium">3. 役を選んで記入</Text>
        <Text type="supporting">12ターンで全12役を1回ずつ埋め、合計点で競います</Text>
      </VStack>
    </section>

    <VStack gap={2}>
      <Text weight="medium">上段の役とボーナス</Text>
      <HStack gap={2} className="yt-upper-strip">
        {[1, 2, 3, 4, 5, 6].map(face => <PipIcon key={face} value={face} size={22} />)}
      </HStack>
      <Text type="supporting">エース（1）〜シックス（6）は、出た該当の目の合計が得点になります。</Text>
      <VStack gap={1} className="yt-bonus-callout">
        <Text weight="medium">ボーナス：上段の合計 63点以上 で ＋35点</Text>
        <Text type="supporting">目安は 1〜6 の目をそれぞれ 3個ずつ揃えるペースです</Text>
      </VStack>
    </VStack>

    <VStack gap={2}>
      <Text weight="medium">下段の役（出目の例）</Text>
      <VStack gap={2} className="yt-hand-list">
        {LOWER_EXAMPLES.map(item => (
          <VStack key={item.category} gap={2} className="yt-hand-row">
            <HStack gap={2} className="yt-hand-head">
              <Text weight="medium">{CATEGORY_LABELS[item.category]}</Text>
              <Text type="supporting">{item.score}</Text>
            </HStack>
            <HStack gap={2} className="yt-hand-body">
              <HStack gap={1} className="yt-hand-dice" aria-hidden="true">
                {item.dice.map((value, index) => (
                  <i key={index} className={item.active[index] ? 'yt-ex-die' : 'yt-ex-die yt-ex-dim'}>
                    <PipIcon value={value} size={22} />
                  </i>
                ))}
              </HStack>
              <Text type="supporting">{item.note}</Text>
            </HStack>
          </VStack>
        ))}
      </VStack>
    </VStack>

    <Text type="supporting">
      役は1回タップで選択、もう1回タップ（またはEnter）で確定します。キーボードではSpace長押しで振る、1〜5でキープ、上下キー＋Enterで役選択、Escapeで解除、Mで効果音を切り替えられます。
    </Text>
  </VStack>;
}

function strengthOf(mode: Mode): 'normal' | 'strong' {
  return mode === 'cpu-strong' ? 'strong' : 'normal';
}

function PipIcon({ value, size = 18 }: { value: number; size?: number }) {
  const layout: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
    1: [[0.5, 0.5]],
    2: [[0.3, 0.3], [0.7, 0.7]],
    3: [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7]],
    4: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]],
    5: [[0.3, 0.3], [0.7, 0.3], [0.5, 0.5], [0.3, 0.7], [0.7, 0.7]],
    6: [[0.3, 0.26], [0.3, 0.5], [0.3, 0.74], [0.7, 0.26], [0.7, 0.5], [0.7, 0.74]],
  };
  return <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="yt-pip-icon">
    <rect x="0.5" y="0.5" width="19" height="19" rx="5" fill="#FAF6EE" stroke="#c9bda8" />
    {layout[value]?.map(([x, y], index) => (
      <circle key={index} cx={2 + x * 16} cy={2 + y * 16} r={value === 1 ? 2.4 : 1.7}
        fill={value === 1 ? '#C6372E' : '#1D1C1A'} />
    ))}
  </svg>;
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8h2.6L10.5 5v10L6.6 12H4z" />
    {muted
      ? <path d="M13.5 8l4 4M17.5 8l-4 4" />
      : <><path d="M13.2 7.2a4 4 0 0 1 0 5.6" /><path d="M15.6 5a7 7 0 0 1 0 10" /></>}
  </svg>;
}

function MenuIcon() {
  return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M3 5h14M3 10h14M3 15h14" />
  </svg>;
}

function GuideArrow({ direction }: { direction: 'down' | 'up' }) {
  return <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`yt-guide-arrow yt-guide-arrow-${direction}`}>
    {direction === 'down'
      ? <path d="M7 2.5v8.5M3.5 7.5 7 11l3.5-3.5" />
      : <path d="M7 11.5V3M3.5 6.5 7 3l3.5 3.5" />}
  </svg>;
}

export default function Yacht() {
  const [start, setStart] = useState<Session>();
  return <Routes>
    <Route index element={<Home onStart={setStart} />} />
    <Route path="play" element={<Play initial={start} />} />
    <Route path="*" element={<ExperimentUI><Button href={MENU_PATH} label="ヨットへ" /></ExperimentUI>} />
  </Routes>;
}

function Home({ onStart }: { onStart: (session: Session) => void }) {
  const [session] = useState(() => load(browserStorage()));
  const [modal, setModal] = useState<'mode' | 'rules' | null>(null);
  const [confirm, setConfirm] = useState<Mode | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const resumable = session.game !== null && !session.game.ended;
  const best = session.bestSoloScore;

  function begin(mode: Mode) {
    onStart({ game: newGame(mode), bestSoloScore: session.bestSoloScore, preferences: session.preferences });
    navigate(PLAY_PATH, { state: location.state });
  }
  function choose(mode: Mode) {
    if (resumable) { setModal(null); setConfirm(mode); }
    else begin(mode);
  }

  return <ExperimentUI><main className="experiment-home yt-home">
    <VStack className="experiment-backdrop yt-backdrop" aria-hidden="true" inert>
      <YachtThumbnail label="革のカップから深緑のフェルトトレイへ5個のサイコロが転がり出る場面" />
    </VStack>
    <Button href="/" className="experiment-back" label="一覧へ" variant="ghost" />
    <VStack className="experiment-home-content" gap={10}>
      <h1 className="yt-title">ヨット</h1>
      <nav aria-label="ヨットのメニュー"><VStack gap={3}>
        {resumable && <Button label="続きから" variant="primary" size="lg" width="100%"
          onClick={() => { onStart(session); navigate(PLAY_PATH, { state: location.state }); }} />}
        <Button label="はじめから" variant={resumable ? undefined : 'primary'} size="lg" width="100%"
          onClick={() => setModal('mode')} />
        <Button label="ルール" size="lg" width="100%" onClick={() => setModal('rules')} />
      </VStack></nav>
      {best > 0 && <Text type="supporting">1人プレイ最高記録：{best}点</Text>}
    </VStack>
    {modal === 'mode' && <Modal title="はじめから" onClose={() => setModal(null)}>
      <VStack gap={3}>
        <Button label="CPU対戦（ふつう）" variant="primary" size="lg" width="100%" onClick={() => choose('cpu-normal')} />
        <Button label="CPU対戦（つよい）" size="lg" width="100%" onClick={() => choose('cpu-strong')} />
        <Button label="1人プレイ" size="lg" width="100%" onClick={() => choose('solo')} />
        <Button label="2人対戦" size="lg" width="100%" onClick={() => choose('versus')} />
      </VStack>
    </Modal>}
    {modal === 'rules' && <Modal title="ルール" onClose={() => setModal(null)} className="yt-rules-modal">
      <RulesContent />
    </Modal>}
    {confirm && <Modal title="ゲームを置き換えますか" onClose={() => setConfirm(null)}>
      <VStack gap={5}>
        <Text>保存されているゲームを新しいゲームに置き換えます</Text>
        <HStack gap={3}>
          <Button label="戻る" onClick={() => { setConfirm(null); setModal('mode'); }} />
          <Button label="新しいゲームを始める" variant="primary" onClick={() => { const mode = confirm; setConfirm(null); begin(mode); }} />
        </HStack>
      </VStack>
    </Modal>}
  </main></ExperimentUI>;
}

type Panel = 'menu' | 'restart' | 'rules' | null;

function Play({ initial }: { initial?: Session }) {
  const location = useLocation();
  const [loaded] = useState(() => load(browserStorage()));
  const [game, setGame] = useState<Game>(() => initial?.game ?? loaded.game ?? newGame('solo'));
  const [bestSoloScore, setBestSoloScore] = useState(() => initial?.bestSoloScore ?? loaded.bestSoloScore);
  const [preferences, setPreferences] = useState<Preferences>(() => {
    const base = initial?.preferences ?? loaded.preferences;
    const sound = (location.state as { sound?: boolean } | null)?.sound;
    return { ...base, muted: typeof sound === 'boolean' ? !sound : base.muted };
  });
  const [panel, setPanel] = useState<Panel>(null);
  const [rolling, setRolling] = useState(false);
  const [holdingShake, setHoldingShake] = useState(false);
  const [resetSeq, setResetSeq] = useState(0);
  const stageRef = useRef<DiceStageHandle>(null);
  const holdSource = useRef<'button' | 'key' | null>(null);
  const [pendingCategory, setPendingCategory] = useState<Category | null>(null);
  const [cpuHighlight, setCpuHighlight] = useState<Category | null>(null);
  const [hideResult, setHideResult] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [saved, setSaved] = useState(loaded.status !== 'unavailable');
  const [notice, setNotice] = useState(loaded.status === 'invalid' ? '保存データを読み込めなかったため、新しいゲームを表示しています' : '');
  const lastSerialized = useRef<string | null>(loaded.status === 'invalid' ? null
    : serialize({ game: loaded.game, bestSoloScore: loaded.bestSoloScore, preferences: loaded.preferences }));
  const previousTitle = useRef(document.title);
  const gameRef = useRef(game);
  gameRef.current = game;
  const cpuRun = useRef(0);
  const finishRef = useRef(false);
  const rollingRef = useRef(false);

  const player = game.players[game.activePlayer] ?? game.players[0]!;
  const isCpuTurn = player.isCpu;
  const allHeld = game.rollsLeft < 3 && game.held.every(Boolean);
  const canRoll = !game.ended && !isCpuTurn && game.rollsLeft > 0 && !allHeld;
  const canHold = !game.ended && !rolling && !isCpuTurn && game.rollsLeft > 0 && game.rollsLeft < 3;
  const canScore = !game.ended && !rolling && !isCpuTurn && game.rollsLeft < 3;
  const facing = preferences.faceToFace && game.mode === 'versus' && game.activePlayer === 1 && !game.ended;
  const special = detectSpecialHand(game.dice);
  const finishTitle = game.mode === 'solo' ? '終了'
    : (() => { const winner = winnerIndex(game); return winner === null ? '引き分け' : `${game.players[winner]?.name}の勝ち`; })();

  useEffect(() => { document.title = APP_NAME; return () => { document.title = previousTitle.current; }; }, []);
  useEffect(() => { setMuted(preferences.muted); }, [preferences.muted]);
  useEffect(() => {
    const value = serialize({ game, bestSoloScore, preferences });
    if (lastSerialized.current === value) return;
    lastSerialized.current = value;
    setSaved(save(browserStorage(), { game, bestSoloScore, preferences }));
  }, [game, bestSoloScore, preferences]);
  useEffect(() => registerStudySaveGuard(window, () => save(browserStorage(), { game, bestSoloScore, preferences }), () => {
    setSaved(false);
    setNotice('ゲームを保存できないため、検索画面への移動を中止しました');
  }), [game, bestSoloScore, preferences]);
  useEffect(() => { setPendingCategory(null); }, [game.activePlayer, game.round, game.mode]);
  useEffect(() => () => { cpuRun.current += 1; }, []);

  useEffect(() => {
    if (!game.ended) { finishRef.current = false; return; }
    if (finishRef.current) return;
    finishRef.current = true;
    const winner = winnerIndex(game);
    playFinish(game.mode === 'solo' ? null : winner === 0);
    if (game.mode === 'solo') {
      const points = totalScore(game.players[0]!.sheet);
      if (points > bestSoloScore) { setNewBest(true); setBestSoloScore(points); }
      else setNewBest(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.ended]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      const target = event.target;
      const editing = target instanceof Element && (target.closest('input, textarea, select, [role="textbox"], [role="combobox"]') !== null
        || (target instanceof HTMLElement && target.isContentEditable));
      if (editing) return;
      const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
      if (plain && !event.repeat && (event.key === 'm' || event.key === 'M') && !panel) {
        event.preventDefault();
        setPreferences(current => ({ ...current, muted: !current.muted }));
        return;
      }
      if (panel) return;
      if (event.key === 'Escape') {
        if (pendingCategory) {
          event.preventDefault();
          setPendingCategory(null);
        }
        return;
      }
      if (game.ended || isCpuTurn) return;
      const interactive = target instanceof Element && target.closest('button, a, input, textarea, select, [role="button"]') !== null;
      const onScoreCell = target instanceof Element && target.closest('.yt-cell') !== null;
      if (plain && !event.repeat && event.key >= '1' && event.key <= '5') {
        if (!rolling && game.rollsLeft > 0 && game.rollsLeft < 3) {
          event.preventDefault();
          const index = Number(event.key) - 1;
          playHold(!game.held[index]);
          setGame(current => toggleHold(current, index));
        }
        return;
      }
      if (event.key === 'Enter' && pendingCategory && canScore && (!interactive || onScoreCell)) {
        event.preventDefault();
        commitCategory(pendingCategory);
        return;
      }
      if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && plain && !rolling && game.rollsLeft < 3) {
        const open = openCategories(player.sheet);
        if (open.length === 0) return;
        event.preventDefault();
        if (target instanceof HTMLElement && onScoreCell) target.blur();
        const current = pendingCategory === null ? -1 : open.indexOf(pendingCategory);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const next = current === -1
          ? (delta === 1 ? 0 : open.length - 1)
          : (current + delta + open.length) % open.length;
        setPendingCategory(open[next] ?? null);
        return;
      }
      if ((event.key === ' ' || event.key === 'Spacebar') && plain) {
        if (!interactive && !rolling && canRoll) {
          event.preventDefault();
          if (!event.repeat && holdSource.current === null) {
            holdSource.current = 'key';
            beginHumanShake();
          }
        }
        return;
      }
      if (event.key === 'Enter' && !pendingCategory && plain && !event.repeat && !interactive
        && !rolling && canRoll) {
        event.preventDefault();
        beginHumanShake();
        releaseHumanShake();
      }
    }
    function handleKeyUp(event: KeyboardEvent) {
      if ((event.key === ' ' || event.key === 'Spacebar') && holdSource.current === 'key') {
        holdSource.current = null;
        releaseHumanShake();
      }
    }
    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('keyup', handleKeyUp);
    };
  });

  useEffect(() => {
    const releaseButton = () => {
      if (holdSource.current !== 'button') return;
      holdSource.current = null;
      releaseHumanShake();
    };
    const releaseAll = () => {
      if (holdSource.current !== null) {
        holdSource.current = null;
        releaseHumanShake();
      }
      setHoldingShake(false);
    };
    const releasePointer = () => {
      if (holdSource.current === 'button') releaseButton();
      else if (holdSource.current === null) setHoldingShake(false);
    };
    const handleVisibility = () => {
      if (document.hidden) releaseAll();
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (game.ended || rolling) return;
    const cpu = game.players[game.activePlayer];
    if (!cpu?.isCpu) return;
    const run = ++cpuRun.current;
    const timers: number[] = [];
    const later = (delay: number, action: () => void) => {
      timers.push(window.setTimeout(() => { if (cpuRun.current === run) action(); }, delay));
    };
    const strength = strengthOf(game.mode);
    const startRoll = () => {
      if (rollingRef.current) return;
      rollingRef.current = true;
      setRolling(true);
      setPendingCategory(null);
      setHideResult(false);
      playCupShake(0.5);
      stageRef.current?.triggerCpuRoll();
    };
    const commit = () => {
      const chosen = chooseCpuCategory(game.dice, cpu.sheet, strength);
      setCpuHighlight(chosen);
      later(500, () => {
        setCpuHighlight(null);
        playScore(scoreCategory(game.dice, chosen));
        setGame(current => chooseCategory(current, chosen));
        setHideResult(false);
      });
    };
    if (game.rollsLeft === 3) {
      later(450, startRoll);
    } else if (game.rollsLeft > 0) {
      const target = chooseCpuKeep(game.dice, cpu.sheet, game.rollsLeft as 1 | 2, strength);
      const step = decideCpuStep(game.held, target);
      if (step.toggles.length === 0) {
        // Keep all five -> commit; otherwise spend the reroll even if the mask already matches.
        later(450, step.action === 'commit' ? commit : startRoll);
      } else {
        step.toggles.forEach((index, order) => later(140 + order * 140, () => {
          playHold(target[index] ?? false);
          setGame(current => toggleHold(current, index));
        }));
        later(140 * step.toggles.length + 450, step.action === 'commit' ? commit : startRoll);
      }
    } else {
      later(450, commit);
    }
    return () => { timers.forEach(timer => window.clearTimeout(timer)); };
  }, [game.activePlayer, game.round, game.mode, game.rollsLeft, rolling, game.ended]);

  function handleShakeStart() {
    if (rollingRef.current || gameRef.current.ended) return;
    rollingRef.current = true;
    setRolling(true);
    setHoldingShake(true);
    setPendingCategory(null);
    setHideResult(false);
  }

  function beginHumanShake() {
    const current = gameRef.current;
    const active = current.players[current.activePlayer];
    const heldAll = current.rollsLeft < 3 && current.held.every(Boolean);
    if (rollingRef.current || current.ended || active?.isCpu || current.rollsLeft <= 0 || heldAll) return;
    rollingRef.current = true;
    setRolling(true);
    setHoldingShake(true);
    setPendingCategory(null);
    setHideResult(false);
    playCupShake(0.6);
    stageRef.current?.startShake();
  }

  function releaseHumanShake() {
    setHoldingShake(false);
    stageRef.current?.releaseShake();
  }

  function handleRollComplete(resolvedDice: Dice) {
    if (!rollingRef.current) return;
    rollingRef.current = false;
    holdSource.current = null;
    setRolling(false);
    setHoldingShake(false);
    const current = gameRef.current;
    const next = applyRolledDice(current, resolvedDice);
    if (next === current) return;
    gameRef.current = next;
    const hand = detectSpecialHand(next.dice);
    if (hand) playSpecial(hand);
    setGame(next);
    setPendingCategory(null);
  }

  function toggle(index: number) {
    if (!canHold) return;
    playHold(!game.held[index]);
    setGame(current => toggleHold(current, index));
  }

  function selectCategory(category: Category) {
    if (!canScore) return;
    if (pendingCategory === category) commitCategory(category);
    else setPendingCategory(category);
  }

  function commitCategory(category: Category) {
    if (!canScore) return;
    playScore(scoreCategory(game.dice, category));
    setGame(current => chooseCategory(current, category));
    setPendingCategory(null);
    setHideResult(false);
  }

  function restart(mode: Mode) {
    cpuRun.current += 1;
    rollingRef.current = false;
    holdSource.current = null;
    setGame(newGame(mode));
    setRolling(false);
    setHoldingShake(false);
    setResetSeq(current => current + 1);
    setPendingCategory(null);
    setCpuHighlight(null);
    setHideResult(false);
    setNewBest(false);
    setPanel(null);
    setNotice('');
    finishRef.current = false;
  }

  const rollLabel = game.ended ? 'ゲーム終了'
    : isCpuTurn ? 'CPUの番'
      : game.rollsLeft === 0 || allHeld ? '役を選んでください'
        : holdingShake ? '離すと投げ出す'
          : rolling ? '振っています…'
            : game.rollsLeft === 3 ? 'サイコロを振る'
              : `振り直す（あと${game.rollsLeft}回）`;

  // Non-blocking turn guide: shown on human turns without blocking input so both new and experienced players stay oriented.
  const turnGuide = !game.ended && !isCpuTurn && !panel && !rolling;
  const guideStep: 'roll' | 'keep' | 'pick' | 'confirm' | null = !turnGuide ? null
    : game.rollsLeft === 3 ? 'roll'
      : pendingCategory !== null ? 'confirm'
        : game.rollsLeft === 0 || allHeld ? 'pick'
          : 'keep';
  const suggestedCategory: Category | null = (() => {
    if (guideStep !== 'pick') return null;
    const open = openCategories(player.sheet);
    if (open.length === 0) return null;
    if (open.length === 1) return open[0]!;
    const best = open.reduce<Category>((top, category) => (
      scoreCategory(game.dice, category) > scoreCategory(game.dice, top) ? category : top
    ), open[0]!);
    return scoreCategory(game.dice, best) > 0 ? best : null;
  })();

  return <ExperimentUI><main className="yt-match" onClick={event => {
    if (pendingCategory === null || panel) return;
    if (event.target instanceof Element && event.target.closest('.yt-cell')) return;
    setPendingCategory(null);
  }}>
    <header className="yt-toolbar">
      <Button label="メニューを開く" isIconOnly icon={<MenuIcon />} variant="primary" size="lg"
        onClick={() => setPanel('menu')} />
      <Text className={facing ? 'yt-facing' : ''}>{turnText(game)}</Text>
      <Button label={preferences.muted ? '効果音をオンにする' : '効果音をオフにする'} isIconOnly variant="ghost"
        icon={<SpeakerIcon muted={preferences.muted} />}
        onClick={() => setPreferences(current => ({ ...current, muted: !current.muted }))} />
    </header>

    <VStack className="yt-layout">
      <section className={`yt-sheet-panel${guideStep === 'pick' || guideStep === 'confirm' ? ' yt-guide-panel' : ''}`} aria-label="スコア表">
        {(guideStep === 'pick' || guideStep === 'confirm') && (
          <HStack gap={2} className="yt-guide-banner" role="status">
            <GuideArrow direction="down" />
            <Text>{guideStep === 'confirm' ? 'もう一度「決定」をタップで確定' : '得点を入れる役を2回タップして決定'}</Text>
          </HStack>
        )}
        <table className="yt-table">
          <thead>
            <tr>
              <th scope="col">役</th>
              {game.players.map((entry, index) => (
                <th key={index} scope="col" className={index === game.activePlayer && !game.ended ? 'yt-active-col' : ''}>
                  {game.players.length === 1 ? '得点' : game.mode === 'versus' ? `P${index + 1}` : entry.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {UPPER_CATEGORIES.map(category => <ScoreRow key={category} category={category} game={game}
              canScore={canScore} pendingCategory={pendingCategory} cpuHighlight={cpuHighlight}
              suggested={suggestedCategory === category} liveDice={canScore ? game.dice : null} onSelect={selectCategory} />)}
            <tr className="yt-subtotal">
              <th scope="row">小計</th>
              {game.players.map((entry, index) => <td key={index} className={index === game.activePlayer ? 'yt-active-col' : ''}>
                {upperSubtotal(entry.sheet)} / 63
              </td>)}
            </tr>
            <tr className="yt-bonus">
              <th scope="row">ボーナス (+35)</th>
              {game.players.map((entry, index) => <td key={index} className={index === game.activePlayer ? 'yt-active-col' : ''}>
                {upperBonus(entry.sheet) > 0 ? '+35' : '—'}
              </td>)}
            </tr>
            {LOWER_CATEGORIES.map(category => <ScoreRow key={category} category={category} game={game}
              canScore={canScore} pendingCategory={pendingCategory} cpuHighlight={cpuHighlight}
              suggested={suggestedCategory === category} liveDice={canScore ? game.dice : null} onSelect={selectCategory} />)}
            <tr className="yt-total">
              <th scope="row">合計</th>
              {game.players.map((entry, index) => <td key={index} className={index === game.activePlayer ? 'yt-active-col' : ''}>
                {totalScore(entry.sheet)}
              </td>)}
            </tr>
          </tbody>
        </table>
      </section>

      <VStack className="yt-tray-panel" gap={4}>
        <VStack className="yt-stage-wrap">
          <DiceStage ref={stageRef} dice={game.dice} held={game.held} rollsLeft={game.rollsLeft}
            resetSeq={resetSeq} rolling={rolling} canHold={canHold} canRoll={canRoll}
            onShakeStart={handleShakeStart} onToggleHold={toggle} onRollComplete={handleRollComplete}
            onBounce={playBounce} onCupShake={playCupShake} onCupPour={playCupPour} />
          {special && !rolling && !game.ended && game.rollsLeft < 3
            && <Text className="yt-callout" role="status">{CATEGORY_LABELS[special]}！</Text>}
          {(guideStep === 'roll' || guideStep === 'keep') && (
            <HStack gap={2} className="yt-guide-chip" role="status">
              <GuideArrow direction={guideStep === 'roll' ? 'down' : 'up'} />
              <Text>{guideStep === 'roll'
                ? 'カップを長押し・ドラッグ、または下のボタンで振る'
                : '残したいサイコロをタップでキープ → 振り直すか役を選ぶ'}</Text>
            </HStack>
          )}
        </VStack>
        <HStack className="yt-controls" gap={4}>
          <HStack className="yt-rolls" gap={2} aria-label={`残りロール ${game.rollsLeft}`}>
            {[0, 1, 2].map(index => <i key={index} className={`yt-dot${index < game.rollsLeft ? ' yt-dot-on' : ''}`} />)}
          </HStack>
          <VStack className={guideStep === 'roll' ? 'yt-guide-btn-wrap' : undefined}>
            <Button label={rollLabel} size="lg" variant="primary"
              isDisabled={isCpuTurn || game.ended || game.rollsLeft === 0 || allHeld || (rolling && !holdingShake)}
              onPointerDown={event => {
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                if (rollingRef.current || holdSource.current !== null) return;
                event.currentTarget.focus();
                event.preventDefault();
                holdSource.current = 'button';
                beginHumanShake();
              }}
              onClick={event => {
                if (event.detail !== 0) return;
                beginHumanShake();
                releaseHumanShake();
              }} />
          </VStack>
        </HStack>
      </VStack>
    </VStack>

    {(notice || !saved) && <VStack className={`yt-notices${facing ? ' yt-facing' : ''}`} gap={2} role="status">
      {notice && <Text>{notice}</Text>}
      {!saved && <Text type="supporting">自動保存を利用できません</Text>}
    </VStack>}

    {game.ended && hideResult && !panel && <button type="button" className="yt-result-reopen" onClick={() => setHideResult(false)}>結果を見る</button>}

    {panel && <Modal title={panel === 'menu' ? 'ヨット' : panel === 'restart' ? '最初から始めますか' : '操作とルール'}
      onClose={() => setPanel(null)} className={`${facing ? 'yt-facing' : ''}${panel === 'rules' ? ' yt-rules-modal' : ''}`.trim()}>
      {panel === 'menu' ? <VStack gap={3}>
        <Button label="直前の記入を取り消す" isDisabled={!canUndo(game) || rolling} size="lg"
          onClick={() => { setGame(current => undoChoice(current)); setPendingCategory(null); setHideResult(false); setPanel(null); }} />
        <Button label="操作とルール" onClick={() => setPanel('rules')} size="lg" />
        <Button label="最初から" onClick={() => setPanel('restart')} size="lg" />
        <Button href={MENU_PATH} label="ヨットのメニューへ" size="lg" />
        <VStack hAlign="end" gap={2}>
          <CheckboxInput width="fit-content" label="効果音" value={!preferences.muted}
            onChange={checked => setPreferences(current => ({ ...current, muted: !checked }))} />
          {game.mode === 'versus' && <CheckboxInput width="fit-content" label="対面モード" value={preferences.faceToFace}
            onChange={checked => setPreferences(current => ({ ...current, faceToFace: checked }))} />}
        </VStack>
      </VStack>
        : panel === 'restart' ? <VStack gap={5}>
          <Text>現在のゲームを新しいゲームに置き換えます</Text>
          <HStack gap={3}>
            <Button label="戻る" onClick={() => setPanel('menu')} />
            <Button label="最初から始める" variant="primary" onClick={() => restart(game.mode)} />
          </HStack>
        </VStack>
          : <RulesContent />}
    </Modal>}

    {game.ended && !hideResult && !panel && <Modal title={finishTitle} onClose={() => setHideResult(true)} className={facing ? 'yt-facing' : ''}>
      <VStack gap={5}>
        {newBest && game.mode === 'solo' && <Text>最高記録を更新！</Text>}
        <VStack gap={2}>
          {game.players.map((entry, index) => <Text key={index}>
            {entry.name} {totalScore(entry.sheet)}点（ボーナス {upperBonus(entry.sheet) > 0 ? '+35' : 'なし'}）
          </Text>)}
        </VStack>
        <HStack gap={3}>
          <Button label="スコア表を見る" onClick={() => setHideResult(true)} />
          <Button label="もう一局" variant="primary" onClick={() => restart(game.mode)} />
        </HStack>
      </VStack>
    </Modal>}
  </main></ExperimentUI>;
}

function turnText(game: Game): string {
  if (game.ended) {
    if (game.mode === 'solo') return '終了';
    const winner = winnerIndex(game);
    return winner === null ? '引き分け' : `${game.players[winner]?.name}の勝ち`;
  }
  const base = `ターン ${game.round} / 12`;
  const player = game.players[game.activePlayer];
  if (game.players.length === 1 || !player) return base;
  return `${base} ・ ${player.name}の番`;
}

function HintStrip({ hint }: { hint: CategoryHint }) {
  return <HStack gap={1} className="yt-hint" aria-hidden="true">
    {hint.dice.length > 0 && <HStack gap={1} className="yt-hint-dice">
      {hint.dice.map((item, index) => (
        <i key={index} className={`yt-hint-die yt-hint-${item.state}`}>
          <PipIcon value={item.value} size={15} />
        </i>
      ))}
    </HStack>}
    {hint.note && <Text className="yt-hint-note">{hint.note}</Text>}
  </HStack>;
}

function ScoreRow({ category, game, canScore, pendingCategory, cpuHighlight, suggested, liveDice, onSelect }: {
  category: Category; game: Game; canScore: boolean; pendingCategory: Category | null;
  cpuHighlight: Category | null; suggested?: boolean; liveDice: Dice | null; onSelect: (category: Category) => void;
}) {
  const face = UPPER_FACE[category];
  const selected = pendingCategory === category;
  const highlighted = cpuHighlight === category;
  const preview = scoreCategory(game.dice, category);
  const activePlayer = game.players[game.activePlayer];
  const showHint = !game.ended && activePlayer !== undefined && activePlayer.sheet[category] === undefined;
  const hint = showHint ? categoryHint(liveDice, category) : null;
  return <tr className={`${selected ? 'yt-pending' : ''}${highlighted ? ' yt-cpu-highlight' : ''}`}>
    <th scope="row">
      <HStack gap={2} className="yt-row-head">
        <HStack gap={2} className="yt-row-label">
          {face !== undefined && <PipIcon value={face} />}
          <Text>{CATEGORY_LABELS[category]}</Text>
        </HStack>
        {hint && <HintStrip hint={hint} />}
      </HStack>
    </th>
    {game.players.map((entry, index) => {
      const filled = entry.sheet[category];
      const activeColumn = index === game.activePlayer && !game.ended;
      const cellClass = activeColumn ? 'yt-active-col' : '';
      if (filled !== undefined) return <td key={index} className={cellClass}>{filled}</td>;
      if (activeColumn && canScore) return <td key={index} className={`yt-cell-wrap ${cellClass}`}>
        <button type="button" className={`yt-cell${selected ? ' yt-cell-pending' : ''}${suggested && !selected ? ' yt-cell-guide' : ''}${preview === 0 ? ' yt-zero' : ''}`}
          aria-pressed={selected} aria-label={`${CATEGORY_LABELS[category]}に${preview}点を記入`}
          onClick={event => { event.stopPropagation(); onSelect(category); }}>
          {selected ? '決定' : preview}
        </button>
      </td>;
      return <td key={index} className={`yt-empty ${cellClass}`} aria-label="未記入">—</td>;
    })}
  </tr>;
}
