import { agreeDraw, makeMove, newGame, other, positionKey, resign, type Color, type Game, type Move, type PromotionKind } from './engine';

export const SAVE_KEY = 'desk.chess.v1';

export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
export interface Preferences { readonly flipped: boolean; readonly faceToFace: boolean }
export interface Session { readonly game: Game; readonly preferences: Preferences }
export const defaults: Preferences = { flipped: false, faceToFace: true };

type Ending = null | { readonly type: 'resign'; readonly loser: Color } | { readonly type: 'draw' };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function endingOf(game: Game): Ending {
  if (game.result?.reason === 'resign' && game.result.winner) {
    return { type: 'resign', loser: other(game.result.winner) };
  }
  if (game.result?.reason === 'draw-agreement') return { type: 'draw' };
  return null;
}

export function serialize(session: Session): string {
  return JSON.stringify({
    version: 1,
    moves: session.game.history.map(entry => entry.move),
    ending: endingOf(session.game),
    key: positionKey(session.game.position),
    preferences: session.preferences,
  });
}

function parseMove(value: unknown): Move {
  if (!isObject(value)) throw new Error('不正な指し手');
  const { from, to } = value;
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new Error('不正な指し手');
  if ((from as number) < 0 || (from as number) > 63 || (to as number) < 0 || (to as number) > 63) throw new Error('不正な指し手');
  if ('promotion' in value && value.promotion !== undefined) {
    const promotion = value.promotion;
    if (promotion !== 'Q' && promotion !== 'R' && promotion !== 'B' && promotion !== 'N') throw new Error('不正な昇格');
    return { from: from as number, to: to as number, promotion: promotion as PromotionKind };
  }
  return { from: from as number, to: to as number };
}

function parseEnding(value: unknown): Ending {
  if (value === null) return null;
  if (!isObject(value)) throw new Error('不正な終局情報');
  if (value.type === 'draw') return { type: 'draw' };
  if (value.type === 'resign' && (value.loser === 'white' || value.loser === 'black')) {
    return { type: 'resign', loser: value.loser };
  }
  throw new Error('不正な終局情報');
}

export function deserialize(raw: string): Session {
  if (raw.length > 512_000) throw new Error('保存データが大きすぎます');
  const data: unknown = JSON.parse(raw);
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.moves) || data.moves.length > 12000) {
    // 50-move rule caps a legal game well below 12000 plies; raw.length bounds payload size.
    throw new Error('未対応の保存データ');
  }
  if (!isObject(data.preferences) || typeof data.preferences.flipped !== 'boolean' || typeof data.preferences.faceToFace !== 'boolean') {
    throw new Error('不正な表示設定');
  }
  if (typeof data.key !== 'string') throw new Error('不正な局面情報');
  const ending = parseEnding(data.ending);
  let game = newGame();
  for (const value of data.moves) game = makeMove(game, parseMove(value));
  if (ending?.type === 'resign') game = resign(game, ending.loser);
  else if (ending?.type === 'draw') game = agreeDraw(game);
  if (data.key !== positionKey(game.position)) throw new Error('保存データの局面が一致しません');
  return {
    game,
    preferences: { flipped: data.preferences.flipped, faceToFace: data.preferences.faceToFace },
  };
}

export function load(storage: StoragePort | null): Session & { status: 'new' | 'restored' | 'invalid' | 'unavailable' } {
  const fallback: Session = { game: newGame(), preferences: defaults };
  let raw: string | null;
  try {
    if (!storage) return { ...fallback, status: 'unavailable' };
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { ...fallback, status: 'unavailable' };
  }
  if (raw === null) return { ...fallback, status: 'new' };
  try {
    return { ...deserialize(raw), status: 'restored' };
  } catch {
    return { ...fallback, status: 'invalid' };
  }
}

export function save(storage: StoragePort | null, session: Session): boolean {
  try {
    if (!storage) return false;
    storage.setItem(SAVE_KEY, serialize(session));
    return true;
  } catch {
    return false;
  }
}

export function browserStorage(): StoragePort | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
