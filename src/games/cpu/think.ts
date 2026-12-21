import type { Position as ShogiPosition } from '../shogi/engine/types';
import type { Position as ReversiPosition } from '../reversi/engine';
import { chooseShogi } from '../shogi/cpu';
import { chooseReversi } from '../reversi/cpu';
import type { Level } from './settings';

export type Request =
  | {id:'shogi';position:ShogiPosition;level:Level}
  | {id:'reversi';position:ReversiPosition;level:Level};

export function think(request:Request, budgetMs?:number) {
  return request.id==='shogi' ? chooseShogi(request.position,request.level,Math.random,budgetMs)
    : chooseReversi(request.position,request.level,Math.random,budgetMs);
}
