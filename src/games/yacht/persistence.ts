import {
  ALL_CATEGORIES, UPPER_CATEGORIES, type Category, type Dice, type Die, type Game, type Held,
  type Mode, type PlayerState, type ScoreSheet, type UpperCategory,
} from './engine';

export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }

export const SAVE_KEY = 'desk.yacht.v1';
export const MAX_SAVE_LENGTH = 65_536;
// Clubhouse Games Yacht maximum: upper 105 + bonus 35 + lower 185 = 325.
export const MAX_BEST_SCORE = 325;

export interface Preferences {
  readonly faceToFace: boolean;
  readonly muted: boolean;
}

export interface Session {
  readonly game: Game | null;
  readonly bestSoloScore: number;
  readonly preferences: Preferences;
}

export const defaults: Preferences = { faceToFace: true, muted: false };

export const fallbackSession: Session = { game: null, bestSoloScore: 0, preferences: defaults };

const MODES: readonly Mode[] = ['solo', 'cpu-normal', 'cpu-strong', 'versus'];
const UPPER_FACE: Readonly<Record<UpperCategory, Die>> = {
  aces: 1, deuces: 2, threes: 3, fours: 4, fives: 5, sixes: 6,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isCategory(value: string): value is Category {
  return (ALL_CATEGORIES as readonly string[]).includes(value);
}

function validCategoryScore(category: Category, value: unknown): value is number {
  if (!isInteger(value, 0, 50)) return false;
  if ((UPPER_CATEGORIES as readonly string[]).includes(category)) {
    const face = UPPER_FACE[category as UpperCategory];
    return value % face === 0 && value <= face * 5;
  }
  switch (category) {
    case 'choice':
    case 'fourOfAKind':
      return value === 0 || (value >= 5 && value <= 30);
    case 'fullHouse':
      // Minimum full house is 1,1,1,2,2 = 7; five of a kind can be 5 (five 1s).
      // Sum 6 is impossible, so only 0, 5 and 7..30 are valid.
      return value === 0 || value === 5 || (value >= 7 && value <= 30);
    case 'smallStraight':
      return value === 0 || value === 15;
    case 'largeStraight':
      return value === 0 || value === 30;
    case 'yacht':
      return value === 0 || value === 50;
    default:
      return false;
  }
}

function parseSheet(value: unknown): ScoreSheet {
  if (!isRecord(value)) throw Error('不正なスコア');
  const sheet: Partial<Record<Category, number>> = {};
  for (const [key, score] of Object.entries(value)) {
    if (!isCategory(key)) throw Error('不正な役');
    if (!validCategoryScore(key, score)) throw Error('不正な得点');
    sheet[key] = score;
  }
  return sheet;
}

function parsePlayer(value: unknown, index: number, mode: Mode): PlayerState {
  if (!isRecord(value)) throw Error('不正なプレイヤー');
  const { name, isCpu, sheet } = value;
  if (typeof name !== 'string' || name.length < 1 || name.length > 40) throw Error('不正な名前');
  if (typeof isCpu !== 'boolean') throw Error('不正なプレイヤー種別');
  const expectedCpu = index === 1 && (mode === 'cpu-normal' || mode === 'cpu-strong');
  if (isCpu !== expectedCpu) throw Error('不正なプレイヤー種別');
  return { name, isCpu, sheet: parseSheet(sheet) };
}

function filledCount(sheet: ScoreSheet): number {
  return ALL_CATEGORIES.filter(category => sheet[category] !== undefined).length;
}

function parseGame(value: unknown): Game {
  if (!isRecord(value)) throw Error('不正な対局');
  const { mode, players, activePlayer, round, dice, held, rollsLeft, ended } = value;
  if (typeof mode !== 'string' || !(MODES as readonly string[]).includes(mode)) throw Error('不正なモード');
  const typedMode = mode as Mode;
  if (!Array.isArray(players)) throw Error('不正なプレイヤー一覧');
  const expectedPlayers = typedMode === 'solo' ? 1 : 2;
  if (players.length !== expectedPlayers) throw Error('プレイヤー数が不正');
  const parsedPlayers = players.map((player, index) => parsePlayer(player, index, typedMode));
  if (!isInteger(activePlayer, 0, expectedPlayers - 1)) throw Error('不正な手番');
  if (!isInteger(round, 1, 12)) throw Error('不正なラウンド');
  if (!Array.isArray(dice) || dice.length !== 5 || !dice.every(die => isInteger(die, 1, 6))) throw Error('不正なサイコロ');
  if (!Array.isArray(held) || held.length !== 5 || !held.every(flag => typeof flag === 'boolean')) throw Error('不正なキープ');
  if (!isInteger(rollsLeft, 0, 3)) throw Error('不正な残りロール');
  if (typeof ended !== 'boolean') throw Error('不正な終局状態');

  const allFilled = parsedPlayers.every(player => filledCount(player.sheet) === 12);
  if (ended !== allFilled) throw Error('終局状態が一致しません');
  if (ended && round !== 12) throw Error('終局後のラウンドが不正');
  if (ended && rollsLeft !== 0) throw Error('終局後の残りロールが不正');
  if (ended && (held as boolean[]).some(Boolean)) throw Error('終局後のキープが不正');
  if (rollsLeft === 3 && (held as boolean[]).some(Boolean)) throw Error('ロール前のキープが不正');

  const active = parsedPlayers[activePlayer] as PlayerState;
  if (!ended && filledCount(active.sheet) !== round - 1) throw Error('ラウンドと得点が一致しません');
  if (!ended && typedMode !== 'solo') {
    const first = parsedPlayers[0] as PlayerState;
    const second = parsedPlayers[1] as PlayerState;
    const expectedFirst = round - 1 + (activePlayer === 1 ? 1 : 0);
    if (filledCount(first.sheet) !== expectedFirst || filledCount(second.sheet) !== round - 1) {
      throw Error('プレイヤーの得点進行が一致しません');
    }
  }

  return {
    mode: typedMode,
    players: parsedPlayers,
    activePlayer: activePlayer as 0 | 1,
    round,
    dice: dice as unknown as Dice,
    held: held as unknown as Held,
    rollsLeft: rollsLeft as 0 | 1 | 2 | 3,
    ended,
    lastUndo: null,
  };
}

function parsePreferences(value: unknown): Preferences {
  if (!isRecord(value)) throw Error('不正な設定');
  const { faceToFace, muted } = value;
  if (typeof faceToFace !== 'boolean' || typeof muted !== 'boolean') throw Error('不正な設定');
  return { faceToFace, muted };
}

export function serialize(session: Session): string {
  const game = session.game;
  return JSON.stringify({
    version: 1,
    game: game ? {
      mode: game.mode,
      players: game.players.map(({ name, isCpu, sheet }) => ({ name, isCpu, sheet })),
      activePlayer: game.activePlayer,
      round: game.round,
      dice: game.dice,
      held: game.held,
      rollsLeft: game.rollsLeft,
      ended: game.ended,
    } : null,
    bestSoloScore: session.bestSoloScore,
    preferences: session.preferences,
  });
}

export function deserialize(raw: string): Session {
  if (typeof raw !== 'string' || raw.length > MAX_SAVE_LENGTH) throw Error('保存データが大きすぎます');
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== 1) throw Error('不正な保存形式');
  if (!('game' in value) || !('bestSoloScore' in value) || !('preferences' in value)) throw Error('保存項目が不足しています');
  if (!isInteger(value.bestSoloScore, 0, MAX_BEST_SCORE)) throw Error('不正な最高記録');
  const preferences = parsePreferences(value.preferences);
  const game = value.game === null ? null : parseGame(value.game);
  return { game, bestSoloScore: value.bestSoloScore, preferences };
}

export function browserStorage(): StoragePort | null {
  try { return window.localStorage; } catch { return null; }
}

export function load(storage: StoragePort | null): Session & { status: 'new' | 'restored' | 'invalid' | 'unavailable' } {
  let raw: string | null;
  try {
    if (!storage) return { ...fallbackSession, status: 'unavailable' };
    raw = storage.getItem(SAVE_KEY);
  } catch { return { ...fallbackSession, status: 'unavailable' }; }
  if (raw === null) return { ...fallbackSession, status: 'new' };
  try { return { ...deserialize(raw), status: 'restored' }; }
  catch { return { ...fallbackSession, status: 'invalid' }; }
}

export function save(storage: StoragePort | null, session: Session): boolean {
  try {
    if (!storage) return false;
    storage.setItem(SAVE_KEY, serialize(session));
    return true;
  } catch { return false; }
}
