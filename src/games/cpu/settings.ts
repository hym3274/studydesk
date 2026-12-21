export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export const ONI = 11;
export const MAX_LEVEL = 10;
export type GameId = 'shogi' | 'reversi';
export interface Cpu { level: Level; humanFirst: boolean }
export const levelLabel = (level:Level) => level === ONI ? '鬼' : 'Lv.' + level;

export function parseCpu(value: unknown): Cpu | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || !('level' in value) || !('humanFirst' in value)
    || typeof value.level !== 'number' || !Number.isInteger(value.level)
    || value.level < 1 || value.level > ONI || typeof value.humanFirst !== 'boolean') {
    throw new Error('不正なCPU設定');
  }
  // Six meant Oni in the original five-level save format.
  const level = value.level===6 && !('scale' in value) ? ONI : value.level as Level;
  return {level, humanFirst:value.humanFirst};
}
export function storedCpu(cpu?:Cpu) {
  return cpu && {...cpu,scale:MAX_LEVEL};
}

const unlocked = new Set<GameId>();
const key = (id:GameId) => 'desk.cpu.oni.' + id;
export function hasOni(id:GameId) {
  if (unlocked.has(id)) return true;
  try { return localStorage.getItem(key(id)) === '1'; } catch { return false; }
}
export function unlockOni(id:GameId) {
  unlocked.add(id);
  try { localStorage.setItem(key(id),'1'); } catch { /* available for this session */ }
}
export function earnedOni(cpu:Cpu | undefined, humanWon:boolean) {
  return cpu?.level === MAX_LEVEL && humanWon;
}

export function chooseSide(side:'first'|'second'|'random') {
  return side === 'random' ? Math.random() < .5 : side === 'first';
}

// An automatic pass can give the CPU several consecutive turns.
export function undoToHuman<G extends {history:readonly unknown[];position:{turn:string}}>(
  game:G, human:string, undo:(value:G)=>G,
) {
  let current=game;
  while (current.history.length) {
    current=undo(current);
    if (current.position.turn === human) return current;
  }
  return game;
}
