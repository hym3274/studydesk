import { expect, it, vi } from 'vitest';
import { agreeDraw, makeMove, newGame, positionKey, resign, undoMove, type Move } from './engine';
import { browserStorage, defaults, deserialize, load, save, SAVE_KEY, serialize, type Session } from './persistence';

const sq = (name: string): number => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name.charAt(0));
const mv = (from: string, to: string, promotion?: Move['promotion']): Move => {
  const move: Move = { from: sq(from), to: sq(to) };
  return promotion ? { ...move, promotion } : move;
};
function play(moves: readonly Move[], session?: Partial<Session>): Session {
  const game = moves.reduce((current, move) => makeMove(current, move), newGame());
  return { game, preferences: session?.preferences ?? defaults };
}

it('round-trips a saved match, preferences and undo history', () => {
  const session = play([mv('e2', 'e4'), mv('e7', 'e5'), mv('g1', 'f3'), mv('b8', 'c6')], {
    preferences: { flipped: true, faceToFace: false },
  });
  const restored = deserialize(serialize(session));
  expect(restored).toEqual(session);
  expect(undoMove(restored.game)).toEqual(undoMove(session.game));
  expect(JSON.parse(serialize(session))).toMatchObject({
    version: 1,
    ending: null,
    key: positionKey(session.game.position),
    preferences: { flipped: true, faceToFace: false },
  });
});

it('round-trips promotions, en passant, castling and endings', () => {
  const castled = play([mv('e2', 'e4'), mv('e7', 'e5'), mv('g1', 'f3'), mv('b8', 'c6'), mv('f1', 'c4'), mv('g8', 'f6'), mv('e1', 'g1')]);
  expect(deserialize(serialize(castled))).toEqual(castled);
  const promoted = play([
    mv('e2', 'e4'), mv('a7', 'a6'), mv('e4', 'e5'), mv('d7', 'd5'), mv('e5', 'd6'),
    mv('a6', 'a5'), mv('d6', 'c7'), mv('a5', 'a4'), mv('c7', 'b8', 'Q'),
  ]);
  expect(promoted.game.position.board[sq('b8')]?.kind).toBe('Q');
  expect(deserialize(serialize(promoted))).toEqual(promoted);
  const resigned = { ...play([mv('e2', 'e4')]), game: resign(play([mv('e2', 'e4')]).game, 'white') };
  expect(JSON.parse(serialize(resigned)).ending).toEqual({ type: 'resign', loser: 'white' });
  expect(deserialize(serialize(resigned))).toEqual(resigned);
  const drawn = { ...play([mv('d2', 'd4')]), game: agreeDraw(play([mv('d2', 'd4')]).game) };
  expect(JSON.parse(serialize(drawn)).ending).toEqual({ type: 'draw' });
  expect(deserialize(serialize(drawn))).toEqual(drawn);
  const mate = play([mv('f2', 'f3'), mv('e7', 'e5'), mv('g2', 'g4'), mv('d8', 'h4')]);
  expect(mate.game.result?.reason).toBe('checkmate');
  expect(JSON.parse(serialize(mate)).ending).toBeNull();
  expect(deserialize(serialize(mate))).toEqual(mate);
});

it.each([
  '{broken',
  '{}',
  JSON.stringify({ version: 2, moves: [], ending: null, key: '', preferences: defaults }),
  JSON.stringify({ version: 1, moves: 'x', ending: null, key: '', preferences: defaults }),
  JSON.stringify({ version: 1, moves: [], ending: null, key: positionKey(newGame().position), preferences: { flipped: 0, faceToFace: true } }),
  JSON.stringify({ version: 1, moves: [], ending: 'resign', key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [], ending: { type: 'resign', loser: 'green' }, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [], ending: { type: 'draw' }, key: 'wrong', preferences: defaults }),
  JSON.stringify({ version: 1, moves: [], ending: null, key: 123, preferences: defaults }),
  JSON.stringify({ version: 1, moves: [null], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: -1, to: 0 }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: 0, to: 64 }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: 1.5, to: 2 }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: '1', to: 2 }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: 0, to: 1, promotion: 'K' }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: 0, to: 1, promotion: null }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [{ from: sq('e2'), to: sq('e5') }], ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: Array.from({ length: 12001 }, () => ({ from: 0, to: 0 })), ending: null, key: positionKey(newGame().position), preferences: defaults }),
  JSON.stringify({ version: 1, moves: [mv('f2', 'f3'), mv('e7', 'e5'), mv('g2', 'g4'), mv('d8', 'h4')], ending: { type: 'draw' }, key: 'x', preferences: defaults }),
  'x'.repeat(512_001),
])('rejects invalid saved data %#', raw => {
  expect(() => deserialize(raw)).toThrow();
});

it('rejects a mismatched position key', () => {
  const session = play([mv('e2', 'e4')]);
  const data = JSON.parse(serialize(session));
  data.key = 'tampered';
  expect(() => deserialize(JSON.stringify(data))).toThrow();
});

it('rejects endings attached to an already-ended move list', () => {
  const moves = [mv('f2', 'f3'), mv('e7', 'e5'), mv('g2', 'g4'), mv('d8', 'h4')];
  const game = moves.reduce((current, move) => makeMove(current, move), newGame());
  expect(game.result?.reason).toBe('checkmate');
  for (const ending of [{ type: 'resign', loser: 'white' }, { type: 'resign', loser: 'black' }, { type: 'draw' }]) {
    const raw = JSON.stringify({ version: 1, moves, ending, key: positionKey(game.position), preferences: defaults });
    expect(() => deserialize(raw)).toThrow();
  }
});

it('writes its own storage key and handles read/write restrictions', () => {
  const setItem = vi.fn();
  const session = { game: newGame(), preferences: defaults };
  expect(save({ getItem: () => null, setItem }, session)).toBe(true);
  expect(setItem).toHaveBeenCalledWith(SAVE_KEY, serialize(session));
  expect(SAVE_KEY).toBe('desk.chess.v1');
  expect(save(null, session)).toBe(false);
  expect(save({ getItem: () => null, setItem: () => { throw Error(); } }, session)).toBe(false);
  expect(load(null).status).toBe('unavailable');
  expect(load({ getItem: () => { throw Error(); }, setItem }).status).toBe('unavailable');
  expect(load({ getItem: () => '{broken', setItem }).status).toBe('invalid');
  expect(load({ getItem: () => null, setItem }).status).toBe('new');
  const stored = play([mv('e2', 'e4'), mv('c7', 'c5')], { preferences: { flipped: true, faceToFace: false } });
  const restored = load({ getItem: key => key === SAVE_KEY ? serialize(stored) : null, setItem });
  expect(restored.status).toBe('restored');
  expect(restored.game).toEqual(stored.game);
  expect(restored.preferences).toEqual(stored.preferences);
  const fallback = load({ getItem: () => '{broken', setItem });
  expect(fallback.game).toEqual(newGame());
  expect(fallback.preferences).toEqual({ flipped: false, faceToFace: true });
  expect(browserStorage()).toBeNull();
});
