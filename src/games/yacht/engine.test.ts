import { describe, expect, it } from 'vitest';
import {
  ALL_CATEGORIES, BONUS_POINTS, BONUS_THRESHOLD, CATEGORY_LABELS, DIE_BOX_FACE_ORDER, DIE_FACE_NORMALS,
  LOWER_CATEGORIES, UPPER_CATEGORIES, applyRolledDice, canUndo, categoryHint, chooseCategory, chooseCpuCategory, chooseCpuKeep,
  cpuNextAction, decideCpuStep, detectSpecialHand, faceUpQuaternion, newGame, openCategories,
  rollDice, scoreCategory, setHeld, toggleHold, topFaceFromQuaternion, totalScore, undoChoice, upperBonus, upperSubtotal,
  winnerIndex,
  type Category, type Dice, type Die, type Game, type Held, type Mode, type ScoreSheet,
} from './engine';

const dice = (...values: Die[]): Dice => values as unknown as Dice;
const held = (...values: boolean[]): Held => values as unknown as Held;
const constantRng = (value: Die) => () => (value - 0.5) / 6;
const sequenceRng = (values: Die[]) => {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 1;
    index += 1;
    return (value - 0.5) / 6;
  };
};

function sheetOf(entries: Partial<Record<Category, number>>): ScoreSheet {
  return entries;
}

function filledSheet(value: number): ScoreSheet {
  return Object.fromEntries(ALL_CATEGORIES.map(category => [category, value])) as ScoreSheet;
}

function playTurn(game: Game, strength: 'normal' | 'strong', rng: () => number): Game {
  let next = rollDice(game, rng);
  for (let reroll = 0; reroll < 2; reroll++) {
    const player = next.players[next.activePlayer];
    if (!player) break;
    const keep = chooseCpuKeep(next.dice, player.sheet, (3 - reroll) as 1 | 2, strength);
    next = setHeld(next, keep);
    if (keep.every(Boolean)) break;
    next = rollDice(next, rng);
  }
  const player = next.players[next.activePlayer];
  if (!player) return next;
  const category = chooseCpuCategory(next.dice, player.sheet, strength);
  return chooseCategory(next, category);
}

describe('yacht scoring', () => {
  it('scores the six upper categories by matching face', () => {
    expect(scoreCategory(dice(1, 1, 1, 4, 6), 'aces')).toBe(3);
    expect(scoreCategory(dice(2, 2, 2, 2, 2), 'deuces')).toBe(10);
    expect(scoreCategory(dice(3, 3, 4, 4, 6), 'threes')).toBe(6);
    expect(scoreCategory(dice(3, 4, 4, 4, 6), 'fours')).toBe(12);
    expect(scoreCategory(dice(5, 5, 5, 5, 5), 'fives')).toBe(25);
    expect(scoreCategory(dice(6, 6, 1, 1, 1), 'sixes')).toBe(12);
    expect(scoreCategory(dice(1, 2, 3, 4, 5), 'sixes')).toBe(0);
  });

  it('scores choice, four of a kind and full house', () => {
    expect(scoreCategory(dice(1, 2, 3, 4, 6), 'choice')).toBe(16);
    expect(scoreCategory(dice(6, 6, 6, 6, 2), 'fourOfAKind')).toBe(26);
    expect(scoreCategory(dice(6, 6, 6, 2, 2), 'fourOfAKind')).toBe(0);
    expect(scoreCategory(dice(3, 3, 3, 5, 5), 'fullHouse')).toBe(19);
    expect(scoreCategory(dice(3, 3, 3, 3, 5), 'fullHouse')).toBe(0);
    expect(scoreCategory(dice(4, 4, 4, 4, 4), 'fullHouse')).toBe(20);
  });

  it('scores straights and yacht', () => {
    expect(scoreCategory(dice(1, 2, 3, 4, 6), 'smallStraight')).toBe(15);
    expect(scoreCategory(dice(2, 3, 4, 5, 5), 'smallStraight')).toBe(15);
    expect(scoreCategory(dice(3, 4, 5, 6, 6), 'smallStraight')).toBe(15);
    expect(scoreCategory(dice(1, 2, 3, 4, 5), 'smallStraight')).toBe(15);
    expect(scoreCategory(dice(1, 3, 4, 5, 5), 'smallStraight')).toBe(0);
    expect(scoreCategory(dice(1, 2, 3, 4, 5), 'largeStraight')).toBe(30);
    expect(scoreCategory(dice(2, 3, 4, 5, 6), 'largeStraight')).toBe(30);
    expect(scoreCategory(dice(1, 2, 3, 4, 6), 'largeStraight')).toBe(0);
    expect(scoreCategory(dice(2, 2, 3, 4, 5), 'largeStraight')).toBe(0);
    expect(scoreCategory(dice(5, 5, 5, 5, 5), 'yacht')).toBe(50);
    expect(scoreCategory(dice(5, 5, 5, 5, 4), 'yacht')).toBe(0);
  });

  it('computes upper subtotal, 63 bonus and total', () => {
    const sheet = sheetOf({ aces: 3, deuces: 6, threes: 9, fours: 12, fives: 15, sixes: 18 });
    expect(upperSubtotal(sheet)).toBe(63);
    expect(upperBonus(sheet)).toBe(BONUS_POINTS);
    expect(totalScore({ ...sheet, choice: 20, yacht: 50 })).toBe(63 + 35 + 70);
    expect(upperBonus(sheetOf({ aces: 3, deuces: 6, threes: 9, fours: 12, fives: 15, sixes: 17 }))).toBe(0);
    expect(upperSubtotal({})).toBe(0);
    expect(totalScore({})).toBe(0);
    expect(BONUS_THRESHOLD).toBe(63);
  });

  it('lists open categories and detects special hands in priority order', () => {
    const sheet = sheetOf({ aces: 1, yacht: 0 });
    expect(openCategories(sheet)).toEqual(ALL_CATEGORIES.filter(category => category !== 'aces' && category !== 'yacht'));
    expect(detectSpecialHand(dice(6, 6, 6, 6, 6))).toBe('yacht');
    expect(detectSpecialHand(dice(2, 3, 4, 5, 6))).toBe('largeStraight');
    expect(detectSpecialHand(dice(1, 2, 3, 4, 4))).toBe('smallStraight');
    expect(detectSpecialHand(dice(5, 5, 5, 5, 2))).toBe('fourOfAKind');
    expect(detectSpecialHand(dice(5, 5, 5, 2, 2))).toBe('fullHouse');
    expect(detectSpecialHand(dice(6, 6, 6, 2, 2))).toBe('fullHouse');
    expect(detectSpecialHand(dice(1, 3, 5, 2, 6))).toBeNull();
  });

  it('exposes labels for every category', () => {
    for (const category of ALL_CATEGORIES) expect(CATEGORY_LABELS[category].length).toBeGreaterThan(0);
    expect(UPPER_CATEGORIES).toHaveLength(6);
    expect(LOWER_CATEGORIES).toHaveLength(6);
  });
});

describe('yacht game flow', () => {
  it('creates players for every mode', () => {
    const solo = newGame('solo');
    expect(solo.players).toEqual([{ name: 'あなた', isCpu: false, sheet: {} }]);
    expect(solo).toMatchObject({ activePlayer: 0, round: 1, rollsLeft: 3, ended: false, lastUndo: null });
    expect(solo.dice).toEqual([1, 2, 3, 4, 5]);
    expect(solo.held).toEqual([false, false, false, false, false]);

    const normal = newGame('cpu-normal');
    expect(normal.players.map(player => [player.name, player.isCpu])).toEqual([['あなた', false], ['CPU', true]]);
    expect(newGame('cpu-strong').players[1]?.isCpu).toBe(true);
    expect(newGame('versus').players.map(player => player.name)).toEqual(['プレイヤー1', 'プレイヤー2']);
    expect(newGame('versus').players.every(player => !player.isCpu)).toBe(true);
  });

  it('rolls all dice on the first roll and only unheld dice on rerolls', () => {
    const game = { ...newGame('solo'), held: held(true, false, true, false, true) };
    const first = rollDice(game, sequenceRng([6, 5, 4, 3, 2]));
    expect(first.dice).toEqual([6, 5, 4, 3, 2]);
    expect(first.held).toEqual([false, false, false, false, false]);
    expect(first.rollsLeft).toBe(2);

    const kept = setHeld(first, held(true, false, true, false, true));
    const reroll = rollDice(kept, sequenceRng([1, 2]));
    expect(reroll.dice).toEqual([6, 1, 4, 2, 2]);
    expect(reroll.rollsLeft).toBe(1);
    expect(reroll.held).toEqual([true, false, true, false, true]);
    const last = rollDice(reroll, sequenceRng([3]));
    expect(last.dice).toEqual([6, 3, 4, 3, 2]);
    expect(last.rollsLeft).toBe(0);
    expect(rollDice(last, constantRng(6))).toBe(last);
  });

  it('clamps a broken rng safely', () => {
    const game = rollDice(newGame('solo'), () => 1);
    expect(game.dice).toEqual([6, 6, 6, 6, 6]);
    const low = rollDice(newGame('solo'), () => -1);
    expect(low.dice).toEqual([1, 1, 1, 1, 1]);
  });

  it('only toggles holds after the first roll', () => {
    const fresh = newGame('solo');
    expect(toggleHold(fresh, 0)).toBe(fresh);
    const rolled = rollDice(fresh, constantRng(4));
    expect(toggleHold(rolled, 0).held).toEqual([true, false, false, false, false]);
    expect(toggleHold(toggleHold(rolled, 0), 0).held).toEqual([false, false, false, false, false]);
    expect(toggleHold(rolled, 5)).toBe(rolled);
    expect(toggleHold(rolled, -1)).toBe(rolled);
    const done = { ...rolled, rollsLeft: 0 as const };
    expect(toggleHold(done, 0)).toBe(done);
    expect(setHeld(rolled, held(true, true, false, false, false)).held).toEqual([true, true, false, false, false]);
  });

  it('requires a roll and an open category before scoring', () => {
    const fresh = newGame('solo');
    expect(chooseCategory(fresh, 'choice')).toBe(fresh);
    const rolled = rollDice(fresh, constantRng(4));
    const scored = chooseCategory(rolled, 'choice');
    expect(scored.players[0]?.sheet.choice).toBe(20);
    expect(chooseCategory(scored, 'choice')).toBe(scored);
  });

  it('advances a solo game through exactly 12 rounds', () => {
    let game: Game = rollDice(newGame('solo'), constantRng(3));
    for (let round = 1; round <= 12; round++) {
      expect(game.round).toBe(round);
      expect(game.activePlayer).toBe(0);
      expect(game.rollsLeft).toBe(2);
      const category = openCategories(game.players[0]!.sheet)[0]!;
      game = chooseCategory(game, category);
      if (round < 12) {
        expect(game.ended).toBe(false);
        expect(game.rollsLeft).toBe(3);
        game = rollDice(game, constantRng(3));
      }
    }
    expect(game.ended).toBe(true);
    expect(game.rollsLeft).toBe(0);
    expect(game.held).toEqual([false, false, false, false, false]);
    expect(openCategories(game.players[0]!.sheet)).toHaveLength(0);
    expect(totalScore(game.players[0]!.sheet)).toBe(110);
    expect(winnerIndex(game)).toBeNull();
  });

  it('alternates two players and compares totals', () => {
    let game = newGame('versus');
    for (let turn = 0; turn < 24; turn++) {
      game = rollDice(game, sequenceRng([6, 6, 6, 6, 6]));
      const category = openCategories(game.players[game.activePlayer]!.sheet)[0]!;
      game = chooseCategory(game, category);
    }
    expect(game.ended).toBe(true);
    expect(game.players.map(player => openCategories(player.sheet).length)).toEqual([0, 0]);
    expect(game.players[0]?.sheet.yacht).toBe(50);
    expect(winnerIndex(game)).toBeNull();
    expect(totalScore(game.players[0]!.sheet)).toBe(totalScore(game.players[1]!.sheet));
  });

  it('returns the higher total as the winner', () => {
    const base = newGame('versus');
    const ended: Game = {
      ...base, ended: true, rollsLeft: 0,
      players: [
        { name: 'プレイヤー1', isCpu: false, sheet: filledSheet(3) },
        { name: 'プレイヤー2', isCpu: false, sheet: filledSheet(1) },
      ],
    };
    expect(winnerIndex(ended)).toBe(0);
    expect(winnerIndex({ ...ended, players: [...ended.players].reverse() })).toBe(1);
    expect(winnerIndex({ ...ended, players: [{ ...ended.players[0]!, sheet: filledSheet(2) }, { ...ended.players[1]!, sheet: filledSheet(2) }] })).toBeNull();
    expect(winnerIndex({ ...ended, ended: false })).toBeNull();
  });

  it('records undo only for human solo/versus moves and restores exact dice', () => {
    const soloRoll = rollDice(newGame('solo'), sequenceRng([1, 2, 3, 4, 6]));
    const scored = chooseCategory(soloRoll, 'choice');
    expect(canUndo(scored)).toBe(true);
    const undone = undoChoice(scored);
    expect(undone.dice).toEqual(soloRoll.dice);
    expect(undone.rollsLeft).toBe(soloRoll.rollsLeft);
    expect(undone.round).toBe(1);
    expect(undone.players[0]?.sheet).toEqual({});
    expect(undone.lastUndo).toBeNull();
    expect(undoChoice(undone)).toBe(undone);

    const versusRoll = rollDice(newGame('versus'), constantRng(2));
    const versusScored = chooseCategory(versusRoll, 'choice');
    expect(canUndo(versusScored)).toBe(true);
    expect(undoChoice(versusScored).activePlayer).toBe(0);

    const cpuRoll = rollDice(newGame('cpu-normal'), constantRng(2));
    const cpuScored = chooseCategory(cpuRoll, 'choice');
    expect(cpuScored.lastUndo).toBeNull();
    expect(canUndo(cpuScored)).toBe(false);
  });

  it('clears undo once the next roll happens', () => {
    const rolled = rollDice(newGame('solo'), constantRng(2));
    const scored = chooseCategory(rolled, 'choice');
    expect(canUndo(scored)).toBe(true);
    const next = rollDice(scored, constantRng(5));
    expect(next.lastUndo).toBeNull();
    expect(canUndo(next)).toBe(false);
  });

  it('allows correcting the final twelfth entry before a new roll', () => {
    let game = newGame('solo');
    for (let round = 1; round <= 12; round++) {
      game = rollDice(game, constantRng(4));
      game = chooseCategory(game, openCategories(game.players[0]!.sheet)[0]!);
    }
    expect(game.ended).toBe(true);
    expect(canUndo(game)).toBe(true);
    const undone = undoChoice(game);
    expect(undone.ended).toBe(false);
    expect(undone.round).toBe(12);
    expect(undone.rollsLeft).toBe(2);
    expect(openCategories(undone.players[0]!.sheet)).toHaveLength(1);
    expect(undone.dice).toEqual(game.dice);
  });
});

describe('yacht CPU AI', () => {
  it('takes an available yacht', () => {
    expect(chooseCpuCategory(dice(4, 4, 4, 4, 4), {}, 'strong')).toBe('yacht');
    expect(chooseCpuCategory(dice(4, 4, 4, 4, 4), {}, 'normal')).toBe('yacht');
  });

  it('prefers completing the upper bonus when strong', () => {
    const sheet = sheetOf({ aces: 3, deuces: 6, threes: 9, fours: 12, fives: 15 });
    const diceValues = dice(6, 6, 6, 1, 1);
    expect(chooseCpuCategory(diceValues, sheet, 'strong')).toBe('sixes');
    expect(chooseCpuCategory(diceValues, sheet, 'normal')).toBe('choice');
  });

  it('sacrifices a low upper slot instead of choice or yacht when forced to zero', () => {
    const open = sheetOf(Object.fromEntries(ALL_CATEGORIES.filter(category => category !== 'aces' && category !== 'yacht').map(category => [category, 0])));
    expect(chooseCpuCategory(dice(2, 2, 3, 4, 5), open, 'strong')).toBe('aces');
  });

  it('keeps all five dice for an excellent settled hand', () => {
    expect(chooseCpuKeep(dice(3, 3, 3, 3, 3), {}, 2, 'strong')).toEqual([true, true, true, true, true]);
    expect(chooseCpuKeep(dice(1, 2, 3, 4, 5), {}, 1, 'strong')).toEqual([true, true, true, true, true]);
    expect(chooseCpuKeep(dice(6, 6, 6, 6, 1), {}, 2, 'normal')).toEqual([true, true, true, true, true]);
    expect(chooseCpuKeep(dice(5, 5, 5, 6, 6), {}, 2, 'strong')).toEqual([true, true, true, true, true]);
  });

  it('returns deterministic five-die keep masks', () => {
    const values = dice(6, 6, 6, 2, 1);
    const first = chooseCpuKeep(values, {}, 2, 'strong');
    expect(first).toHaveLength(5);
    expect(first[0]).toBe(true);
    expect(first[1]).toBe(true);
    expect(first[2]).toBe(true);
    expect(chooseCpuKeep(values, {}, 2, 'strong')).toEqual(first);
    // Normal play keeps the largest group (three sixes) deterministically.
    expect(chooseCpuKeep(values, {}, 1, 'normal')).toEqual([true, true, true, false, false]);
  });

  it('commits all-kept targets, rerolls unchanged masks, and toggles changed ones first', () => {
    const none = held(false, false, false, false, false);
    const all = held(true, true, true, true, true);
    const partial = held(true, true, false, false, false);

    expect(cpuNextAction(none, all)).toBe('commit');
    expect(cpuNextAction(all, all)).toBe('commit');
    expect(cpuNextAction(partial, partial)).toBe('roll');
    expect(cpuNextAction(none, none)).toBe('roll');
    expect(cpuNextAction(none, partial)).toBe('roll');

    expect(decideCpuStep(none, all)).toEqual({ toggles: [0, 1, 2, 3, 4], action: 'commit' });
    expect(decideCpuStep(partial, partial)).toEqual({ toggles: [], action: 'roll' });
    expect(decideCpuStep(none, none)).toEqual({ toggles: [], action: 'roll' });
    expect(decideCpuStep(none, partial)).toEqual({ toggles: [0, 1], action: 'roll' });
  });

  it('keeps the largest group for normal play and straight runs when open', () => {
    const group = chooseCpuKeep(dice(3, 3, 4, 4, 6), {}, 2, 'normal');
    expect(group).toEqual([false, false, true, true, false]);
    const run = chooseCpuKeep(dice(1, 2, 3, 4, 6), {}, 2, 'normal');
    expect(run).toEqual([true, true, true, true, false]);
  });

  it('keeps sensible dice for strong play without wasting the choice slot', () => {
    const sheet = sheetOf({ choice: 20, yacht: 0 });
    const keep = chooseCpuKeep(dice(6, 6, 5, 2, 1), sheet, 2, 'strong');
    expect(keep.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    expect(keep[0]).toBe(true);
    expect(keep[1]).toBe(true);
  });

  it('completes full CPU playouts with valid scores', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const mode: Mode = seed % 2 === 0 ? 'cpu-strong' : 'cpu-normal';
      const strength = mode === 'cpu-strong' ? 'strong' : 'normal';
      let random = seed * 7919;
      const rng = () => {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        return random / 4294967296;
      };
      let game = newGame(mode);
      let turns = 0;
      while (!game.ended && turns < 40) {
        game = playTurn(game, strength, rng);
        turns += 1;
        for (const player of game.players) {
          for (const [category, value] of Object.entries(player.sheet)) {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(category === 'yacht' ? 50 : 30);
          }
        }
      }
      expect(game.ended).toBe(true);
      expect(turns).toBe(24);
      expect(game.players.map(player => openCategories(player.sheet).length)).toEqual([0, 0]);
      for (const player of game.players) {
        expect(totalScore(player.sheet)).toBeGreaterThan(0);
        expect(totalScore(player.sheet)).toBeLessThanOrEqual(325);
      }
      expect([0, 1, null]).toContain(winnerIndex(game));
    }
  });
});

describe('dice orientation math', () => {
  function rotate(q: { x: number; y: number; z: number; w: number }, v: readonly [number, number, number]): [number, number, number] {
    const [vx, vy, vz] = v;
    const tx = 2 * (q.y * vz - q.z * vy);
    const ty = 2 * (q.z * vx - q.x * vz);
    const tz = 2 * (q.x * vy - q.y * vx);
    return [
      vx + q.w * tx + (q.y * tz - q.z * ty),
      vy + q.w * ty + (q.z * tx - q.x * tz),
      vz + q.w * tz + (q.x * ty - q.y * tx),
    ];
  }

  it('maps every face normal to straight up', () => {
    for (const value of [1, 2, 3, 4, 5, 6] as const) {
      for (const yaw of [0, 0.4, -1.1, Math.PI]) {
        const q = faceUpQuaternion(value, yaw);
        const [x, y, z] = rotate(q, DIE_FACE_NORMALS[value]);
        expect(x).toBeCloseTo(0, 9);
        expect(y).toBeCloseTo(1, 9);
        expect(z).toBeCloseTo(0, 9);
      }
    }
  });

  it('orders box materials to match BoxGeometry [+X, -X, +Y, -Y, +Z, -Z]', () => {
    expect(DIE_BOX_FACE_ORDER).toEqual([3, 4, 1, 6, 2, 5]);
    const boxNormals: readonly (readonly [number, number, number])[] = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    ];
    DIE_BOX_FACE_ORDER.forEach((die, index) => {
      expect(DIE_FACE_NORMALS[die]).toEqual(boxNormals[index]);
      // The aligned die brings exactly that face to world +Y.
      const q = faceUpQuaternion(die, 0);
      const [x, y, z] = rotate(q, DIE_FACE_NORMALS[die]);
      expect([x, y, z]).toEqual([expect.closeTo(0, 9), expect.closeTo(1, 9), expect.closeTo(0, 9)]);
    });
  });

  it('uses the standard opposite-face sum of seven', () => {
    const pairs: [Die, Die][] = [[1, 6], [2, 5], [3, 4]];
    for (const [first, second] of pairs) {
      const a = DIE_FACE_NORMALS[first], b = DIE_FACE_NORMALS[second];
      expect(a[0] + b[0]).toBe(0);
      expect(a[1] + b[1]).toBe(0);
      expect(a[2] + b[2]).toBe(0);
    }
  });
});

describe('topFaceFromQuaternion (settled physics result)', () => {
  it('recovers every face for arbitrary yaw angles with near-perfect alignment', () => {
    for (const value of [1, 2, 3, 4, 5, 6] as const) {
      for (const yaw of [0, 0.3, 1.7, -2.4, Math.PI, 9.1]) {
        const q = faceUpQuaternion(value, yaw);
        const top = topFaceFromQuaternion([q.x, q.y, q.z, q.w]);
        expect(top.die).toBe(value);
        expect(top.alignment).toBeGreaterThan(0.9999);
        expect(top.alignment).toBeLessThanOrEqual(1);
      }
    }
  });

  it('normalizes unnormalized quaternions defensively', () => {
    const q = faceUpQuaternion(4, 0.7);
    const scaled = topFaceFromQuaternion([q.x * 5, q.y * 5, q.z * 5, q.w * 5]);
    expect(scaled.die).toBe(4);
    expect(scaled.alignment).toBeGreaterThan(0.9999);
  });

  it('reports a low alignment for a die balanced on its edge', () => {
    // 45 degree tilt around Z: no face points straight up.
    const half = Math.SQRT1_2;
    const q = { x: 0, y: 0, z: Math.sin(Math.PI / 8), w: Math.cos(Math.PI / 8) };
    expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1, 9);
    const top = topFaceFromQuaternion([q.x, q.y, q.z, q.w]);
    expect(top.alignment).toBeCloseTo(half, 6);
    // Flipping 180 degrees around Z swaps the top face to its opposite (sum 7).
    const flat = topFaceFromQuaternion([0, 0, 0, 1]);
    const flipped = topFaceFromQuaternion([0, 0, 1, 0]);
    expect(flat.die).toBe(1);
    expect(flat.alignment).toBeCloseTo(1, 9);
    expect(flipped.die).toBe(6);
    expect(flipped.alignment).toBeCloseTo(1, 9);
  });
});

describe('applyRolledDice (physics roll results)', () => {
  it('adopts all five dice on the first roll and clears hold flags', () => {
    const fresh = { ...newGame('solo'), held: held(true, true, false, false, true) };
    const rolled = applyRolledDice(fresh, dice(6, 5, 4, 3, 2));
    expect(rolled.dice).toEqual([6, 5, 4, 3, 2]);
    expect(rolled.held).toEqual([false, false, false, false, false]);
    expect(rolled.rollsLeft).toBe(2);
    expect(rolled.lastUndo).toBeNull();
  });

  it('never changes held dice on rerolls and decrements rollsLeft', () => {
    const first = applyRolledDice(newGame('solo'), dice(6, 5, 4, 3, 2));
    const kept = setHeld(first, held(true, false, true, false, true));
    const reroll = applyRolledDice(kept, dice(1, 2, 3, 4, 5));
    expect(reroll.dice).toEqual([6, 2, 4, 4, 2]);
    expect(reroll.held).toEqual([true, false, true, false, true]);
    expect(reroll.rollsLeft).toBe(1);
    const last = applyRolledDice(reroll, dice(6, 6, 6, 6, 6));
    expect(last.dice).toEqual([6, 6, 4, 6, 2]);
    expect(last.rollsLeft).toBe(0);
    expect(last.held).toEqual([true, false, true, false, true]);
  });

  it('returns the same state when ended, out of rolls, or given invalid faces', () => {
    const fresh = newGame('solo');
    const ended: Game = { ...fresh, ended: true, rollsLeft: 0 };
    expect(applyRolledDice(ended, dice(1, 1, 1, 1, 1))).toBe(ended);
    const spent: Game = { ...fresh, rollsLeft: 0 };
    expect(applyRolledDice(spent, dice(1, 1, 1, 1, 1))).toBe(spent);
    expect(applyRolledDice(fresh, [0, 1, 2, 3, 4] as unknown as Dice)).toBe(fresh);
    expect(applyRolledDice(fresh, [7, 1, 2, 3, 4] as unknown as Dice)).toBe(fresh);
    expect(applyRolledDice(fresh, [1.5, 1, 2, 3, 4] as unknown as Dice)).toBe(fresh);
  });
});

describe('categoryHint (dynamic visual examples)', () => {
  it('returns default static examples when dice are not yet rolled', () => {
    expect(categoryHint(null, 'fours').dice).toEqual([
      { value: 4, state: 'example' }, { value: 4, state: 'example' }, { value: 4, state: 'example' },
    ]);
    expect(categoryHint(null, 'choice')).toEqual({ dice: [], note: '5個の合計' });
    expect(categoryHint(null, 'smallStraight').note).toBe('15');
    expect(categoryHint(null, 'largeStraight').note).toBe('30');
    expect(categoryHint(null, 'yacht').note).toBe('50');
    expect(categoryHint(null, 'fullHouse').dice.map(d => d.value)).toEqual([5, 5, 5, 3, 3]);
  });

  it('adapts straight hints to the nearest run when 3+ sequential dice are present', () => {
    const hand = dice(2, 3, 4, 6, 6);
    expect(categoryHint(hand, 'smallStraight').dice).toEqual([
      { value: 3, state: 'matched' },
      { value: 4, state: 'matched' },
      { value: 5, state: 'needed' },
      { value: 6, state: 'matched' },
    ]);
    expect(categoryHint(hand, 'largeStraight').dice).toEqual([
      { value: 2, state: 'matched' },
      { value: 3, state: 'matched' },
      { value: 4, state: 'matched' },
      { value: 5, state: 'needed' },
      { value: 6, state: 'matched' },
    ]);
  });

  it('adapts multiples, full house, yacht, and upper rows to current dice', () => {
    const hand = dice(3, 3, 3, 5, 1);
    expect(categoryHint(hand, 'threes').dice).toEqual([
      { value: 3, state: 'matched' }, { value: 3, state: 'matched' }, { value: 3, state: 'matched' },
    ]);
    expect(categoryHint(hand, 'fives').dice).toEqual([
      { value: 5, state: 'matched' }, { value: 5, state: 'needed' }, { value: 5, state: 'needed' },
    ]);
    expect(categoryHint(hand, 'fourOfAKind').dice).toEqual([
      { value: 3, state: 'matched' }, { value: 3, state: 'matched' }, { value: 3, state: 'matched' }, { value: 3, state: 'needed' },
    ]);
    expect(categoryHint(hand, 'fullHouse').dice).toEqual([
      { value: 3, state: 'matched' }, { value: 3, state: 'matched' }, { value: 3, state: 'matched' },
      { value: 5, state: 'matched' }, { value: 5, state: 'needed' },
    ]);
    expect(categoryHint(hand, 'yacht').dice).toEqual([
      { value: 3, state: 'matched' }, { value: 3, state: 'matched' }, { value: 3, state: 'matched' },
      { value: 3, state: 'needed' }, { value: 3, state: 'needed' },
    ]);

    const twoPair = dice(5, 5, 2, 2, 1);
    expect(categoryHint(twoPair, 'fullHouse').dice).toEqual([
      { value: 5, state: 'matched' }, { value: 5, state: 'matched' }, { value: 5, state: 'needed' },
      { value: 2, state: 'matched' }, { value: 2, state: 'matched' },
    ]);

    const fiveOfAKind = dice(4, 4, 4, 4, 4);
    expect(categoryHint(fiveOfAKind, 'fours').dice.every(d => d.value === 4 && d.state === 'matched')).toBe(true);
    expect(categoryHint(fiveOfAKind, 'fours').dice).toHaveLength(5);
    expect(categoryHint(fiveOfAKind, 'fullHouse').dice.every(d => d.value === 4 && d.state === 'matched')).toBe(true);
    expect(categoryHint(fiveOfAKind, 'yacht').dice.every(d => d.value === 4 && d.state === 'matched')).toBe(true);
  });

  it('falls back to static examples when current dice do not approach a category', () => {
    const scattered = dice(1, 2, 4, 5, 6);
    expect(categoryHint(scattered, 'fourOfAKind').dice.every(d => d.state === 'example')).toBe(true);
    expect(categoryHint(scattered, 'fullHouse').dice.every(d => d.state === 'example')).toBe(true);
    expect(categoryHint(scattered, 'yacht').dice.every(d => d.state === 'example')).toBe(true);
    expect(categoryHint(scattered, 'threes').dice.every(d => d.state === 'example')).toBe(true);
  });
});
