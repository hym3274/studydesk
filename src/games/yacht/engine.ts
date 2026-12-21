// Pure Yacht (ヨット) rules engine. No React, DOM or Three.js imports.

export type Die = 1 | 2 | 3 | 4 | 5 | 6;
export type Dice = readonly [Die, Die, Die, Die, Die];
export type Held = readonly [boolean, boolean, boolean, boolean, boolean];
export type UpperCategory = 'aces' | 'deuces' | 'threes' | 'fours' | 'fives' | 'sixes';
export type LowerCategory = 'choice' | 'fourOfAKind' | 'fullHouse' | 'smallStraight' | 'largeStraight' | 'yacht';
export type Category = UpperCategory | LowerCategory;
export type Mode = 'solo' | 'cpu-normal' | 'cpu-strong' | 'versus';
export type ScoreSheet = Readonly<Partial<Record<Category, number>>>;

export interface PlayerState {
  readonly name: string;
  readonly isCpu: boolean;
  readonly sheet: ScoreSheet;
}

export interface UndoSnapshot {
  readonly players: readonly PlayerState[];
  readonly activePlayer: 0 | 1;
  readonly round: number;
  readonly dice: Dice;
  readonly held: Held;
  readonly rollsLeft: 0 | 1 | 2;
  readonly ended: boolean;
}

export interface Game {
  readonly mode: Mode;
  readonly players: readonly PlayerState[];
  readonly activePlayer: 0 | 1;
  readonly round: number;
  readonly dice: Dice;
  readonly held: Held;
  readonly rollsLeft: 0 | 1 | 2 | 3;
  readonly ended: boolean;
  readonly lastUndo: UndoSnapshot | null;
}

export const UPPER_CATEGORIES: readonly UpperCategory[] = ['aces', 'deuces', 'threes', 'fours', 'fives', 'sixes'];
export const LOWER_CATEGORIES: readonly LowerCategory[] = ['choice', 'fourOfAKind', 'fullHouse', 'smallStraight', 'largeStraight', 'yacht'];
export const ALL_CATEGORIES: readonly Category[] = [...UPPER_CATEGORIES, ...LOWER_CATEGORIES];
export const BONUS_THRESHOLD = 63;
export const BONUS_POINTS = 35;

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  aces: 'エース', deuces: 'デュース', threes: 'トレイ', fours: 'フォー', fives: 'ファイブ', sixes: 'シックス',
  choice: 'チョイス', fourOfAKind: 'フォーダイス', fullHouse: 'フルハウス',
  smallStraight: 'S.ストレート', largeStraight: 'B.ストレート', yacht: 'ヨット',
};

const UPPER_FACE: Readonly<Record<UpperCategory, Die>> = {
  aces: 1, deuces: 2, threes: 3, fours: 4, fives: 5, sixes: 6,
};

const EMPTY_HELD: Held = [false, false, false, false, false];

/** Local face normal for each die value. Used to align the 3D dice. */
export const DIE_FACE_NORMALS: Readonly<Record<Die, readonly [number, number, number]>> = {
  1: [0, 1, 0], 6: [0, -1, 0],
  3: [1, 0, 0], 4: [-1, 0, 0],
  2: [0, 0, 1], 5: [0, 0, -1],
};

/**
 * Die value for each BoxGeometry material slot, in Three.js order
 * `[+X, -X, +Y, -Y, +Z, -Z]`. Single source of truth for the 3D dice faces.
 */
export const DIE_BOX_FACE_ORDER: readonly [Die, Die, Die, Die, Die, Die] = [3, 4, 1, 6, 2, 5];

export function isUpperCategory(category: Category): category is UpperCategory {
  return UPPER_CATEGORIES.includes(category as UpperCategory);
}

function countDice(dice: Dice): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const die of dice) counts[die] = (counts[die] ?? 0) + 1;
  return counts;
}

function diceSum(dice: Dice): number {
  return dice[0] + dice[1] + dice[2] + dice[3] + dice[4];
}

function scoreFromCounts(counts: readonly number[], total: number, category: Category): number {
  if (isUpperCategory(category)) {
    const face = UPPER_FACE[category];
    return (counts[face] ?? 0) * face;
  }
  switch (category) {
    case 'choice':
      return total;
    case 'fourOfAKind':
      return counts.some(count => count >= 4) ? total : 0;
    case 'fullHouse': {
      const groups = counts.filter(count => count > 0).sort((a, b) => a - b);
      const full = groups.length === 2 && groups[0] === 2 && groups[1] === 3;
      const five = groups.length === 1 && groups[0] === 5;
      return full || five ? total : 0;
    }
    case 'smallStraight': {
      const has = (face: Die) => (counts[face] ?? 0) > 0;
      const run = (has(1) && has(2) && has(3) && has(4))
        || (has(2) && has(3) && has(4) && has(5))
        || (has(3) && has(4) && has(5) && has(6));
      return run ? 15 : 0;
    }
    case 'largeStraight': {
      const low = counts[1] === 1 && counts[2] === 1 && counts[3] === 1 && counts[4] === 1 && counts[5] === 1 && counts[6] === 0;
      const high = counts[1] === 0 && counts[2] === 1 && counts[3] === 1 && counts[4] === 1 && counts[5] === 1 && counts[6] === 1;
      return low || high ? 30 : 0;
    }
    case 'yacht':
      return counts.some(count => count === 5) ? 50 : 0;
  }
}

export function scoreCategory(dice: Dice, category: Category): number {
  return scoreFromCounts(countDice(dice), diceSum(dice), category);
}

export function upperSubtotal(sheet: ScoreSheet): number {
  let total = 0;
  for (const category of UPPER_CATEGORIES) total += sheet[category] ?? 0;
  return total;
}

export function upperBonus(sheet: ScoreSheet): number {
  return upperSubtotal(sheet) >= BONUS_THRESHOLD ? BONUS_POINTS : 0;
}

export function totalScore(sheet: ScoreSheet): number {
  let total = upperSubtotal(sheet) + upperBonus(sheet);
  for (const category of LOWER_CATEGORIES) total += sheet[category] ?? 0;
  return total;
}

export function openCategories(sheet: ScoreSheet): Category[] {
  return ALL_CATEGORIES.filter(category => sheet[category] === undefined);
}

export function detectSpecialHand(dice: Dice): 'yacht' | 'largeStraight' | 'smallStraight' | 'fourOfAKind' | 'fullHouse' | null {
  const counts = countDice(dice);
  if (counts.some(count => count === 5)) return 'yacht';
  if (scoreFromCounts(counts, 0, 'largeStraight') > 0) return 'largeStraight';
  if (scoreFromCounts(counts, 0, 'smallStraight') > 0) return 'smallStraight';
  if (counts.some(count => count >= 4)) return 'fourOfAKind';
  const groups = counts.filter(count => count > 0).sort((a, b) => a - b);
  if ((groups.length === 2 && groups[0] === 2 && groups[1] === 3) || (groups.length === 1 && groups[0] === 5)) return 'fullHouse';
  return null;
}

const PLAYER_NAMES: Readonly<Record<Mode, readonly string[]>> = {
  solo: ['あなた'],
  'cpu-normal': ['あなた', 'CPU'],
  'cpu-strong': ['あなた', 'CPU'],
  versus: ['プレイヤー1', 'プレイヤー2'],
};

export function newGame(mode: Mode): Game {
  const players = PLAYER_NAMES[mode].map((name, index): PlayerState => ({
    name, isCpu: mode !== 'solo' && mode !== 'versus' && index === 1, sheet: {},
  }));
  return {
    mode, players, activePlayer: 0, round: 1,
    dice: [1, 2, 3, 4, 5], held: EMPTY_HELD, rollsLeft: 3,
    ended: false, lastUndo: null,
  };
}

function rollDie(rng: () => number): Die {
  const value = Math.floor(rng() * 6) + 1;
  return (value < 1 ? 1 : value > 6 ? 6 : value) as Die;
}

export function rollDice(game: Game, rng: () => number = Math.random): Game {
  if (game.ended || game.rollsLeft <= 0) return game;
  const firstRoll = game.rollsLeft === 3;
  const dice = game.dice.map((die, index) => firstRoll || !game.held[index] ? rollDie(rng) : die) as unknown as Dice;
  return {
    ...game,
    dice,
    held: firstRoll ? EMPTY_HELD : game.held,
    rollsLeft: (game.rollsLeft - 1) as 0 | 1 | 2,
    lastUndo: null,
  };
}

/**
 * Applies the dice produced by the physical roll. Held dice can never change,
 * and the first roll of a turn always adopts all five dice.
 */
export function applyRolledDice(game: Game, rolled: Dice): Game {
  if (game.ended || game.rollsLeft <= 0) return game;
  for (const die of rolled) {
    if (!Number.isInteger(die) || die < 1 || die > 6) return game;
  }
  const firstRoll = game.rollsLeft === 3;
  const dice = game.dice.map((die, index) => (firstRoll || !game.held[index] ? rolled[index] : die)) as unknown as Dice;
  return {
    ...game,
    dice,
    held: firstRoll ? EMPTY_HELD : game.held,
    rollsLeft: (game.rollsLeft - 1) as 0 | 1 | 2,
    lastUndo: null,
  };
}

export function toggleHold(game: Game, index: number): Game {
  if (game.ended || game.rollsLeft >= 3 || game.rollsLeft <= 0 || index < 0 || index >= 5) return game;
  const held = game.held.map((value, position) => position === index ? !value : value) as unknown as Held;
  return { ...game, held };
}

export function setHeld(game: Game, held: Held): Game {
  if (game.ended || game.rollsLeft >= 3 || game.rollsLeft <= 0) return game;
  return { ...game, held: [...held] as unknown as Held };
}

export function chooseCategory(game: Game, category: Category): Game {
  if (game.ended || game.rollsLeft >= 3) return game;
  const player = game.players[game.activePlayer];
  if (!player || player.sheet[category] !== undefined) return game;
  const points = scoreCategory(game.dice, category);
  const players = game.players.map((entry, index) => index === game.activePlayer
    ? { ...entry, sheet: { ...entry.sheet, [category]: points } }
    : entry);
  const lastUndo: UndoSnapshot | null = game.mode === 'solo' || game.mode === 'versus'
    ? {
      players: game.players, activePlayer: game.activePlayer, round: game.round,
      dice: game.dice, held: game.held, rollsLeft: game.rollsLeft as 0 | 1 | 2, ended: game.ended,
    }
    : null;

  if (game.players.length === 2 && game.activePlayer === 0) {
    return { ...game, players, activePlayer: 1, held: EMPTY_HELD, rollsLeft: 3, lastUndo };
  }
  if (game.round < 12) {
    return {
      ...game, players, activePlayer: 0, round: game.round + 1,
      held: EMPTY_HELD, rollsLeft: 3, lastUndo,
    };
  }
  return {
    ...game, players, held: EMPTY_HELD, rollsLeft: 0, ended: true, lastUndo,
  };
}

export function canUndo(game: Game): boolean {
  return game.lastUndo !== null && (game.ended || game.rollsLeft === 3);
}

export function undoChoice(game: Game): Game {
  const snapshot = game.lastUndo;
  if (!snapshot || !canUndo(game)) return game;
  return {
    ...game,
    players: snapshot.players,
    activePlayer: snapshot.activePlayer,
    round: snapshot.round,
    dice: snapshot.dice,
    held: snapshot.held,
    rollsLeft: snapshot.rollsLeft,
    ended: false,
    lastUndo: null,
  };
}

export function winnerIndex(game: Game): 0 | 1 | null {
  if (!game.ended || game.players.length < 2) return null;
  const first = totalScore(game.players[0]?.sheet ?? {});
  const second = totalScore(game.players[1]?.sheet ?? {});
  return first === second ? null : first > second ? 0 : 1;
}

// ---------------------------------------------------------------------------
// CPU AI
// ---------------------------------------------------------------------------

function choiceValue(category: Category, points: number, sheet: ScoreSheet, strength: 'normal' | 'strong'): number {
  if (strength === 'normal') {
    if (isUpperCategory(category)) {
      const face = UPPER_FACE[category];
      return points + (points >= face * 3 ? 1 : 0);
    }
    return points;
  }
  if (isUpperCategory(category)) {
    if (points <= 0) return -SACRIFICE[category];
    let value = points + points * 0.18;
    const subtotal = upperSubtotal(sheet);
    if (subtotal + points >= BONUS_THRESHOLD) value += BONUS_POINTS;
    else if (subtotal + points >= BONUS_THRESHOLD - 6) value += 6;
    if (points >= UPPER_FACE[category] * 3) value += 3;
    return value;
  }
  if (points > 0) return points + (points >= 25 ? 2 : 0);
  return -SACRIFICE[category];
}

const SACRIFICE: Readonly<Record<Category, number>> = {
  aces: 1, deuces: 1.2, threes: 1.4, fours: 1.6, fives: 1.8, sixes: 2,
  yacht: 2.5, smallStraight: 3, fourOfAKind: 3.2, fullHouse: 3.4, largeStraight: 3.6, choice: 6,
};

export function chooseCpuCategory(dice: Dice, sheet: ScoreSheet, strength: 'normal' | 'strong'): Category {
  const open = openCategories(sheet);
  if (open.length === 0) return ALL_CATEGORIES[0] ?? 'aces';
  const counts = countDice(dice);
  const total = diceSum(dice);
  let best = open[0] as Category;
  let bestValue = -Infinity;
  for (const category of open) {
    const points = scoreFromCounts(counts, total, category);
    const value = choiceValue(category, points, sheet, strength);
    if (value > bestValue + 1e-9) { best = category; bestValue = value; }
  }
  return best;
}

function evaluateDice(dice: Dice, sheet: ScoreSheet, open: readonly Category[], strength: 'normal' | 'strong'): number {
  const counts = countDice(dice);
  const total = diceSum(dice);
  let best = 0;
  for (const category of open) {
    const value = choiceValue(category, scoreFromCounts(counts, total, category), sheet, strength);
    if (value > best) best = value;
  }
  return best;
}

const STRAIGHT_RUNS: readonly (readonly Die[])[] = [
  [1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6],
];

function normalKeep(dice: Dice, sheet: ScoreSheet): Held {
  const open = new Set(openCategories(sheet));
  const counts = countDice(dice);
  const keep = [false, false, false, false, false];
  let groupFace: Die = 1;
  let groupCount = 0;
  for (let face = 6 as Die; face >= 1; face = (face - 1) as Die) {
    const count = counts[face] ?? 0;
    if (count > groupCount) { groupFace = face; groupCount = count; }
  }
  if (groupCount >= 2) {
    dice.forEach((die, index) => { if (die === groupFace) keep[index] = true; });
    return keep as unknown as Held;
  }
  if (open.has('largeStraight') || open.has('smallStraight')) {
    let bestRun: readonly Die[] | null = null;
    let bestPresent = 0;
    for (const run of STRAIGHT_RUNS) {
      const present = run.filter(face => (counts[face] ?? 0) > 0).length;
      if (present >= 3 && present > bestPresent) { bestRun = run; bestPresent = present; }
    }
    if (bestRun) {
      dice.forEach((die, index) => { if (bestRun.includes(die)) keep[index] = true; });
      if (keep.some(Boolean)) return keep as unknown as Held;
    }
  }
  const highOpen = (open.has('fives') ? 5 : 0) + (open.has('sixes') ? 6 : 0);
  if (highOpen > 0) {
    let kept = 0;
    for (let index = 0; index < 5 && kept < 2; index++) {
      if ((dice[index] ?? 0) >= 5) { keep[index] = true; kept += 1; }
    }
  }
  return keep as unknown as Held;
}

function keepAllForSpecial(dice: Dice, sheet: ScoreSheet): boolean {
  const open = new Set(openCategories(sheet));
  const hand = detectSpecialHand(dice);
  if (hand === 'yacht') return open.has('yacht');
  if (hand === 'largeStraight') return open.has('largeStraight');
  const total = diceSum(dice);
  if (hand === 'fullHouse' && open.has('fullHouse') && total >= 22) return true;
  if (hand === 'fourOfAKind' && open.has('fourOfAKind') && total >= 20) return true;
  if (open.has('fives') || open.has('sixes')) {
    const high = dice.filter(die => die >= 5).length;
    if (high >= 4) return true;
  }
  return false;
}

function popcount(mask: number): number {
  let count = 0;
  for (let bits = mask; bits; bits >>= 1) count += bits & 1;
  return count;
}

function exactExpected(kept: readonly Die[], rerolled: number, sheet: ScoreSheet, open: readonly Category[], strength: 'normal' | 'strong'): number {
  const outcomes = 6 ** rerolled;
  const dice: Die[] = [1, 1, 1, 1, 1];
  kept.forEach((die, index) => { dice[index] = die; });
  let sum = 0;
  for (let code = 0; code < outcomes; code++) {
    let value = code;
    for (let index = 0; index < rerolled; index++) {
      dice[kept.length + index] = (value % 6 + 1) as Die;
      value = Math.floor(value / 6);
    }
    sum += evaluateDice(dice as unknown as Dice, sheet, open, strength);
  }
  return sum / outcomes;
}

function sampledExpected(kept: readonly Die[], rerolled: number, sheet: ScoreSheet, open: readonly Category[], strength: 'normal' | 'strong'): number {
  let seed = 0x9e3779b9;
  for (const die of kept) seed = Math.imul(seed ^ die, 16777619) >>> 0;
  const samples = rerolled >= 5 ? 96 : 128;
  const dice: Die[] = [1, 1, 1, 1, 1];
  kept.forEach((die, index) => { dice[index] = die; });
  let sum = 0;
  for (let sample = 0; sample < samples; sample++) {
    for (let index = 0; index < rerolled; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      dice[kept.length + index] = ((seed >>> 16) % 6 + 1) as Die;
    }
    sum += evaluateDice(dice as unknown as Dice, sheet, open, strength);
  }
  return sum / samples;
}

export interface CpuStep {
  /** Indices whose hold flag must be toggled before acting. */
  readonly toggles: readonly number[];
  /** What to do once the holds match the target mask. */
  readonly action: 'commit' | 'roll';
}

/** Plans the CPU's step from its current hold mask and the target keep mask. */
export function decideCpuStep(held: Held, target: Held): CpuStep {
  const toggles: number[] = [];
  target.forEach((value, index) => {
    if (value !== held[index]) toggles.push(index);
  });
  return { toggles, action: target.every(Boolean) ? 'commit' : 'roll' };
}

/** Action after the holds match `target`: keep all five, or spend a reroll. */
export function cpuNextAction(held: Held, target: Held): 'commit' | 'roll' {
  return decideCpuStep(held, target).action;
}

export function chooseCpuKeep(dice: Dice, sheet: ScoreSheet, _rollsLeft: 1 | 2, strength: 'normal' | 'strong'): Held {
  const open = openCategories(sheet);
  if (open.length === 0) return [true, true, true, true, true];
  if (keepAllForSpecial(dice, sheet)) return [true, true, true, true, true];
  if (strength === 'normal') return normalKeep(dice, sheet);

  let bestMask = 31;
  let bestValue = -Infinity;
  for (let mask = 0; mask < 32; mask++) {
    const kept: Die[] = [];
    for (let index = 0; index < 5; index++) {
      if (mask & (1 << index)) kept.push(dice[index] as Die);
    }
    const rerolled = 5 - kept.length;
    let value: number;
    if (rerolled === 0) value = evaluateDice(dice, sheet, open, strength);
    else if (rerolled <= 3) value = exactExpected(kept, rerolled, sheet, open, strength);
    else value = sampledExpected(kept, rerolled, sheet, open, strength);
    // Prefer keeping more dice when the expected values are effectively tied.
    value += popcount(mask) * 0.001;
    if (value > bestValue + 1e-9) { bestValue = value; bestMask = mask; }
  }
  return [0, 1, 2, 3, 4].map(index => (bestMask & (1 << index)) !== 0) as unknown as Held;
}

// ---------------------------------------------------------------------------
// Quaternion helpers for the 3D dice (pure math, no Three.js dependency)
// ---------------------------------------------------------------------------

export interface QuaternionTuple { readonly x: number; readonly y: number; readonly z: number; readonly w: number }

function normalizeQuaternion(q: QuaternionTuple): QuaternionTuple {
  const length = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

function multiplyQuaternion(a: QuaternionTuple, b: QuaternionTuple): QuaternionTuple {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function rotateVector(q: QuaternionTuple, v: readonly [number, number, number]): [number, number, number] {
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

/**
 * Reads the face that actually points up for a settled rigid body.
 * `alignment` is the world +Y component of that face normal (1 = perfectly flat).
 */
export function topFaceFromQuaternion(q: readonly [number, number, number, number]): { readonly die: Die; readonly alignment: number } {
  const rotation = normalizeQuaternion({ x: q[0], y: q[1], z: q[2], w: q[3] });
  let die: Die = 1;
  let alignment = -Infinity;
  for (const value of [1, 2, 3, 4, 5, 6] as const) {
    const [, up] = rotateVector(rotation, DIE_FACE_NORMALS[value]);
    if (up > alignment) {
      alignment = up;
      die = value;
    }
  }
  return { die, alignment: alignment < -1 ? -1 : alignment > 1 ? 1 : alignment };
}

/** Rotation that brings the local face normal of `value` to world +Y, then yaws around +Y. */
export function faceUpQuaternion(value: Die, yaw = 0): QuaternionTuple {
  const [nx, ny, nz] = DIE_FACE_NORMALS[value];
  let base: QuaternionTuple;
  const dot = ny;
  if (dot < -1 + 1e-9) {
    base = normalizeQuaternion({ x: 0, y: 0, z: 1, w: 0 });
  } else {
    base = normalizeQuaternion({ x: -nz, y: 0, z: nx, w: dot + 1 });
  }
  const yawQuaternion = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  return normalizeQuaternion(multiplyQuaternion(yawQuaternion, base));
}

// ---------------------------------------------------------------------------
// Dynamic per-category dice hints for beginners
// ---------------------------------------------------------------------------

export interface HintDie {
  readonly value: Die;
  readonly state: 'matched' | 'needed' | 'example';
}

export interface CategoryHint {
  readonly dice: readonly HintDie[];
  readonly note?: string;
}

const UPPER_FACE_BY_CATEGORY: Readonly<Record<UpperCategory, Die>> = {
  aces: 1, deuces: 2, threes: 3, fours: 4, fives: 5, sixes: 6,
};

const SMALL_STRAIGHT_RUNS: readonly (readonly [Die, Die, Die, Die])[] = [
  [3, 4, 5, 6], [2, 3, 4, 5], [1, 2, 3, 4],
];

const LARGE_STRAIGHT_RUNS: readonly (readonly [Die, Die, Die, Die, Die])[] = [
  [2, 3, 4, 5, 6], [1, 2, 3, 4, 5],
];

function exampleDice(values: readonly Die[]): readonly HintDie[] {
  return values.map(value => ({ value, state: 'example' as const }));
}

function repeatedHint(face: Die, matched: number, total: number): readonly HintDie[] {
  const result: HintDie[] = [];
  const kept = Math.min(matched, total);
  for (let i = 0; i < kept; i++) result.push({ value: face, state: 'matched' });
  for (let i = kept; i < total; i++) result.push({ value: face, state: 'needed' });
  return result;
}

function sortedFaceCounts(dice: Dice): { face: Die; count: number }[] {
  const counts = countDice(dice);
  const entries: { face: Die; count: number }[] = [];
  for (const face of [6, 5, 4, 3, 2, 1] as const) {
    const count = counts[face] ?? 0;
    if (count > 0) entries.push({ face, count });
  }
  entries.sort((a, b) => (b.count - a.count) || (b.face - a.face));
  return entries;
}

/**
 * Returns a visual dice example for an unfilled category.
 * When `dice` is provided and close to forming the category, dynamically adapts
 * the hint to show matched dice vs. the specific dice needed to complete it.
 */
export function categoryHint(dice: Dice | null, category: Category): CategoryHint {
  if (category === 'choice') return { dice: [], note: '5個の合計' };

  if (category in UPPER_FACE_BY_CATEGORY) {
    const face = UPPER_FACE_BY_CATEGORY[category as UpperCategory];
    if (!dice) return { dice: exampleDice([face, face, face]) };
    const matched = countDice(dice)[face] ?? 0;
    if (matched === 0) return { dice: exampleDice([face, face, face]) };
    const total = Math.max(3, matched);
    return { dice: repeatedHint(face, matched, total) };
  }

  if (category === 'fourOfAKind') {
    if (!dice) return { dice: exampleDice([4, 4, 4, 4]) };
    const top = sortedFaceCounts(dice)[0]!;
    if (top.count < 2) return { dice: exampleDice([4, 4, 4, 4]) };
    return { dice: repeatedHint(top.face, top.count, 4) };
  }

  if (category === 'fullHouse') {
    if (!dice) return { dice: exampleDice([5, 5, 5, 3, 3]) };
    const entries = sortedFaceCounts(dice);
    const primary = entries[0]!;
    if (primary.count === 5) return { dice: repeatedHint(primary.face, 5, 5) };
    if (primary.count < 2) return { dice: exampleDice([5, 5, 5, 3, 3]) };
    const secondary = entries[1]!;
    return {
      dice: [
        ...repeatedHint(primary.face, primary.count, 3),
        ...repeatedHint(secondary.face, secondary.count, 2),
      ],
    };
  }

  if (category === 'smallStraight') {
    if (!dice) return { dice: exampleDice([1, 2, 3, 4]), note: '15' };
    const present = new Set<Die>(dice);
    let bestRun = SMALL_STRAIGHT_RUNS[0]!;
    let bestHits = -1;
    for (const run of SMALL_STRAIGHT_RUNS) {
      const hits = run.filter(value => present.has(value)).length;
      if (hits > bestHits) { bestHits = hits; bestRun = run; }
    }
    if (bestHits < 3) return { dice: exampleDice([1, 2, 3, 4]), note: '15' };
    return {
      dice: bestRun.map(value => ({ value, state: present.has(value) ? 'matched' : 'needed' })),
      note: '15',
    };
  }

  if (category === 'largeStraight') {
    if (!dice) return { dice: exampleDice([2, 3, 4, 5, 6]), note: '30' };
    const present = new Set<Die>(dice);
    let bestRun = LARGE_STRAIGHT_RUNS[0]!;
    let bestHits = -1;
    for (const run of LARGE_STRAIGHT_RUNS) {
      const hits = run.filter(value => present.has(value)).length;
      if (hits > bestHits) { bestHits = hits; bestRun = run; }
    }
    if (bestHits < 3) return { dice: exampleDice([2, 3, 4, 5, 6]), note: '30' };
    return {
      dice: bestRun.map(value => ({ value, state: present.has(value) ? 'matched' : 'needed' })),
      note: '30',
    };
  }

  // yacht
  if (!dice) return { dice: exampleDice([6, 6, 6, 6, 6]), note: '50' };
  const top = sortedFaceCounts(dice)[0]!;
  if (top.count < 2) return { dice: exampleDice([6, 6, 6, 6, 6]), note: '50' };
  return { dice: repeatedHint(top.face, top.count, 5), note: '50' };
}
