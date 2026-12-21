import { describe, expect, it } from 'vitest';
import {
  ALL_CATEGORIES, chooseCategory, newGame, openCategories, rollDice, setHeld, type Game, type Mode,
} from './engine';
import {
  SAVE_KEY, browserStorage, defaults, deserialize, fallbackSession, load, save, serialize,
  type Session, type StoragePort,
} from './persistence';

function memoryStorage(initial: Record<string, string> = {}): StoragePort & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key]! : null),
    setItem: (key, value) => { data[key] = value; },
  };
}

function rolledSolo(): Game {
  let game = rollDice(newGame('solo'), () => 0.4);
  return game;
}

function sessionWith(game: Game | null, bestSoloScore = 0, faceToFace = true, muted = false): Session {
  return { game, bestSoloScore, preferences: { faceToFace, muted } };
}

function finishedSoloGame(): Game {
  let game = newGame('solo');
  for (let round = 1; round <= 12; round++) {
    game = rollDice(game, () => 0.75);
    game = chooseCategory(game, openCategories(game.players[0]!.sheet)[0]!);
  }
  return game;
}

function withGame(patch: Record<string, unknown>): string {
  const base = JSON.parse(serialize(sessionWith(rolledSolo())));
  return JSON.stringify({ ...base, game: { ...base.game, ...patch } });
}

function withSheet(sheet: Record<string, unknown>, gamePatch: Record<string, unknown> = {}): string {
  const base = JSON.parse(serialize(sessionWith(rolledSolo())));
  const filled = Object.keys(sheet).length;
  return JSON.stringify({
    ...base,
    game: {
      ...base.game,
      round: filled + 1,
      rollsLeft: 3,
      held: [false, false, false, false, false],
      dice: [1, 2, 3, 4, 5],
      ...gamePatch,
      players: [{ ...base.game.players[0], sheet }],
    },
  });
}

describe('yacht persistence', () => {
  it('round-trips a solo game and preferences', () => {
    const game = rolledSolo();
    const session = sessionWith(setHeld(game, [true, false, true, false, false]), 142, false, true);
    const parsed = deserialize(serialize(session));
    expect(parsed.preferences).toEqual({ faceToFace: false, muted: true });
    expect(parsed.bestSoloScore).toBe(142);
    expect(parsed.game).toEqual({ ...session.game!, lastUndo: null });
    expect(SAVE_KEY).toBe('desk.yacht.v1');
    expect(defaults).toEqual({ faceToFace: true, muted: false });
  });

  it('round-trips solo and versus games mid-round and after completion', () => {
    let versus = rollDice(newGame('versus'), () => 0.2);
    versus = chooseCategory(versus, 'choice');
    versus = rollDice(versus, () => 0.6);
    const parsedVersus = deserialize(serialize(sessionWith(versus)));
    expect(parsedVersus.game).toEqual({ ...versus, lastUndo: null });
    expect(parsedVersus.game?.activePlayer).toBe(1);
    expect(parsedVersus.game?.round).toBe(1);

    const finished = finishedSoloGame();
    expect(finished.ended).toBe(true);
    const parsedFinished = deserialize(serialize(sessionWith(finished)));
    expect(parsedFinished.game?.ended).toBe(true);
    expect(parsedFinished.game?.players[0]?.sheet).toEqual(finished.players[0]?.sheet);

    for (const mode of ['cpu-normal', 'cpu-strong', 'versus'] as Mode[]) {
      let game = rollDice(newGame(mode), () => 0.3);
      game = chooseCategory(game, 'aces');
      const parsed = deserialize(serialize(sessionWith(game)));
      expect(parsed.game?.mode).toBe(mode);
      expect(parsed.game?.activePlayer).toBe(1);
    }
  });

  it('serializes a null game', () => {
    expect(deserialize(serialize(sessionWith(null, 200)))).toEqual(sessionWith(null, 200));
  });

  it('rejects oversized, malformed and wrongly versioned saves', () => {
    expect(() => deserialize('x'.repeat(65_537))).toThrow();
    expect(() => deserialize('not json')).toThrow();
    expect(() => deserialize('[]')).toThrow();
    expect(() => deserialize(JSON.stringify({ version: 2 }))).toThrow();
    expect(() => deserialize(JSON.stringify({ version: 1, game: null, preferences: defaults }))).toThrow();
  });

  it('rejects invalid best scores and preferences', () => {
    for (const bestSoloScore of [-1, 1.5, 326, '10', null, Number.NaN]) {
      expect(() => deserialize(JSON.stringify({ ...JSON.parse(serialize(sessionWith(null))), bestSoloScore }))).toThrow();
    }
    for (const bestSoloScore of [0, 325]) {
      expect(() => deserialize(JSON.stringify({ ...JSON.parse(serialize(sessionWith(null))), bestSoloScore }))).not.toThrow();
    }
    for (const preferences of [null, {}, { faceToFace: true }, { faceToFace: 1, muted: false }, { faceToFace: true, muted: 'no' }]) {
      expect(() => deserialize(JSON.stringify({ ...JSON.parse(serialize(sessionWith(null))), preferences }))).toThrow();
    }
  });

  it('rejects corrupt game metadata', () => {
    expect(() => deserialize(withGame({ mode: 'arcade' }))).toThrow();
    expect(() => deserialize(withGame({ players: [] }))).toThrow();
    expect(() => deserialize(withGame({ activePlayer: 1 }))).toThrow();
    expect(() => deserialize(withGame({ activePlayer: -1 }))).toThrow();
    expect(() => deserialize(withGame({ round: 0 }))).toThrow();
    expect(() => deserialize(withGame({ round: 13 }))).toThrow();
    expect(() => deserialize(withGame({ round: 2 }))).toThrow();
    expect(() => deserialize(withGame({ dice: [1, 2, 3, 4] }))).toThrow();
    expect(() => deserialize(withGame({ dice: [1, 2, 3, 4, 7] }))).toThrow();
    expect(() => deserialize(withGame({ dice: [1, 2, 3, 4, 1.5] }))).toThrow();
    expect(() => deserialize(withGame({ held: [true, false, false, false] }))).toThrow();
    expect(() => deserialize(withGame({ held: [true, 1, false, false, false] }))).toThrow();
    expect(() => deserialize(withGame({ rollsLeft: 4 }))).toThrow();
    expect(() => deserialize(withGame({ rollsLeft: 1.5 }))).toThrow();
    expect(() => deserialize(withGame({ ended: 'no' }))).toThrow();
    expect(() => deserialize(withGame({ ended: true }))).toThrow();
    expect(() => deserialize(withGame({ rollsLeft: 3, held: [true, false, false, false, false] }))).toThrow();
    expect(() => deserialize(withGame({ players: [{ name: '', isCpu: false, sheet: {} }] }))).toThrow();
    expect(() => deserialize(withGame({ players: [{ name: 'あなた', isCpu: true, sheet: {} }] }))).toThrow();
  });

  it('rejects corrupt sheets and impossible category scores', () => {
    const badSheets: Record<string, unknown>[] = [
      { bogus: 1 },
      { aces: -1 },
      { aces: 6 },
      { aces: 1.5 },
      { aces: '3' },
      { sixes: 7 },
      { sixes: 36 },
      { choice: 3 },
      { choice: 31 },
      { fourOfAKind: 4 },
      { fullHouse: 6 },
      { fullHouse: 31 },
      { smallStraight: 10 },
      { smallStraight: 30 },
      { largeStraight: 15 },
      { largeStraight: 31 },
      { yacht: 40 },
      { yacht: 30 },
    ];
    for (const sheet of badSheets) expect(() => deserialize(withSheet(sheet))).toThrow();
    expect(() => deserialize(withSheet({ aces: 0, deuces: 0, threes: 15, fours: 0, fives: 0, sixes: 0 }))).not.toThrow();
    expect(() => deserialize(withSheet({ aces: 3, deuces: 6, threes: 9, fours: 12, fives: 15, sixes: 18 }))).not.toThrow();
    expect(() => deserialize(withSheet({ choice: 17, yacht: 50, smallStraight: 15, largeStraight: 30 }))).not.toThrow();
    expect(() => deserialize(withSheet({ fullHouse: 5 }))).not.toThrow();
    expect(() => deserialize(withSheet({ fullHouse: 7 }))).not.toThrow();
  });

  it('rejects ended games that are not complete and complete games that are not ended', () => {
    const finished = JSON.parse(serialize(sessionWith(finishedSoloGame())));
    expect(() => deserialize(JSON.stringify({ ...finished, game: { ...finished.game, ended: false, rollsLeft: 3 } }))).toThrow();
    expect(() => deserialize(JSON.stringify({ ...finished, game: { ...finished.game, rollsLeft: 2 } }))).toThrow();
    expect(() => deserialize(JSON.stringify({ ...finished, game: { ...finished.game, round: 11 } }))).toThrow();
    expect(() => deserialize(JSON.stringify({ ...finished, game: { ...finished.game, held: [true, false, false, false, false] } }))).toThrow();
    const mid = JSON.parse(serialize(sessionWith(rolledSolo())));
    expect(() => deserialize(JSON.stringify({ ...mid, game: { ...mid.game, ended: true, rollsLeft: 0 } }))).toThrow();
  });
});

describe('yacht storage', () => {
  it('reports new, restored, invalid and unavailable states', () => {
    const storage = memoryStorage();
    expect(load(storage)).toEqual({ ...fallbackSession, status: 'new' });
    expect(load(null)).toEqual({ ...fallbackSession, status: 'unavailable' });
    expect(load({ getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); } }))
      .toEqual({ ...fallbackSession, status: 'unavailable' });

    const session = sessionWith(rolledSolo(), 155, true, true);
    expect(save(storage, session)).toBe(true);
    expect(storage.data[SAVE_KEY]).toBe(serialize(session));
    expect(load(storage)).toEqual({ ...session, game: { ...session.game!, lastUndo: null }, status: 'restored' });

    storage.data[SAVE_KEY] = '{broken';
    expect(load(storage)).toEqual({ ...fallbackSession, status: 'invalid' });
    storage.data[SAVE_KEY] = JSON.stringify({ version: 1, game: { mode: 'solo' }, bestSoloScore: 10, preferences: defaults });
    expect(load(storage)).toEqual({ ...fallbackSession, status: 'invalid' });
  });

  it('returns false instead of throwing when saving fails', () => {
    expect(save(null, sessionWith(null))).toBe(false);
    expect(save({ getItem: () => null, setItem: () => { throw Error('quota'); } }, sessionWith(null))).toBe(false);
  });

  it('does not expose browser storage outside a browser', () => {
    expect(browserStorage()).toBeNull();
  });

  it('keeps all categories and round data intact after a real move', () => {
    let game = newGame('cpu-normal');
    game = rollDice(game, () => 0.9);
    game = setHeld(game, [true, true, true, true, true]);
    const scored = chooseCategory(game, 'fourOfAKind');
    const restored = deserialize(serialize(sessionWith(scored, 0)));
    expect(restored.game?.players[0]?.sheet.fourOfAKind).toBe(30);
    expect(restored.game?.activePlayer).toBe(1);
    expect(restored.game?.players[1]?.isCpu).toBe(true);
    expect(Object.keys(restored.game?.players[0]?.sheet ?? {})).toEqual(['fourOfAKind']);
    expect(ALL_CATEGORIES).toContain('fourOfAKind');
  });
});
