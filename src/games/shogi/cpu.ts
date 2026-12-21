import { initialPosition } from './engine/game';
import { search } from '../cpu/search';
import type { Level } from '../cpu/settings';
import { attacksFrom, hasLegalMove, isInCheck, legalBranches, positionKey } from './engine/rules';
import { col, row, HAND_KINDS, COLORS, type Piece, type Move, type Position } from './engine/types';

const values = {K:0,R:1000,B:900,G:560,S:480,N:320,L:290,P:100};
const value = (piece:Piece) => piece.promoted ?
  piece.kind==='R' ? 1350 : piece.kind==='B' ? 1180 : 570 : values[piece.kind];
const mate = 1000000;
type Branch = ReturnType<typeof legalBranches>[number];

function order(p:Position, {move}:Branch) {
  const target = p.board[move.to];
  const capture = target ? 2000 + value(target) - (move.type==='move' ? value(p.board[move.from]!)*.1 : 0) : 0;
  return capture + (move.type==='move' && move.promote ? 500 : 0);
}

// Only use book moves at exact positions. Never ignore a deviation or a check.
const openings = new Map<string,Move>();
function line(moves:number[][]) {
  let p = initialPosition();
  for (const [from,to] of moves) {
    const b = legalBranches(p).find(({move})=>move.type==='move' && move.from===from && move.to===to);
    if (!b) break;
    openings.set(positionKey(p),b.move);
    p=b.next;
  }
}
function openingMove(position:Position) {
  if(!openings.size) {
    line([[61,52],[19,28],[52,43],[28,37],[75,66],[5,14]]);
    line([[56,47],[24,33],[61,52],[19,28],[75,66],[5,14]]);
    line([[56,47],[19,28],[61,52],[24,33],[75,66],[5,14]]);
  }
  return openings.get(positionKey(position));
}

// Prove a forced mate: every legal defense must allow an immediate mate.
function mateInThree(branches:Branch[],deadline:number) {
  checks: for(const b of branches) {
    if(performance.now()>=deadline) return;
    if(!isInCheck(b.next)) continue;
    for(const defense of legalBranches(b.next)) {
      if(performance.now()>=deadline) return;
      if(!legalBranches(defense.next).some(reply=>isInCheck(reply.next) && !hasLegalMove(reply.next))) continue checks;
    }
    return b.move;
  }
}

export function chooseShogi(position:Position, level:Level, random=Math.random, budgetMs=Infinity):Move {
  const branches = legalBranches(position);
  if (!branches.length) throw new Error('合法手がありません');
  const pick = (items:Branch[]) => items[Math.floor(random()*items.length)]!.move;
  if (level===1) {
    // A novice occasionally spots an immediate gain, without looking at replies.
    const options = branches.filter(({move,next})=>{
      const piece = next.board[move.to]!;
      if (piece.kind!=='R' && piece.kind!=='B') return true;
      const target = position.board[move.to];
      if (target && value(target)>=values.B) return true;
      return !next.board.some((p,i)=>p?.color===next.turn && attacksFrom(next,i).includes(move.to));
    });
    const pool = options.length ? options : branches;
    const gains = pool.filter(b=>order(position,b)>0);
    return pick(gains.length && random()<.18 ? gains : pool);
  }
  if (level===2) {
    const ranked = branches.map(b=>({b,score:order(position,b)+random()*900}));
    return ranked.sort((a,b)=>b.score-a.score)[0]!.b.move;
  }
  // Check all immediate mates before spending the search budget on a deep line.
  for (const b of branches) if (isInCheck(b.next) && !hasLegalMove(b.next)) return b.move;
  const [depth,time] = ({
    3:[2,130],4:[2,210],5:[3,350],6:[4,550],7:[5,820],
    8:[6,1200],9:[7,1700],10:[8,2400],11:[12,4200],
  } as const)[level];
  const deadline=performance.now()+Math.min(time,budgetMs);
  if(level>=7) {
    const book=openingMove(position);
    if(book)return book;
    const forced=mateInThree(branches,performance.now()+Math.min(time,budgetMs)*.18);
    if(forced)return forced;
  }
  const sign = (p:Position) => p.turn===position.turn ? 1 : -1;
  function evaluate(p:Position) {
    let score = 0;
    const controls = new Int16Array(81);
    const cheapest = new Int16Array(81).fill(2000);
    p.board.forEach((piece,i)=>{
      if (!piece) return;
      const side = piece.color===position.turn ? 1 : -1;
      const advance = piece.color==='sente' ? 8-row(i) : row(i);
      const reach = attacksFrom(p,i);
      for (const square of reach) {
        controls[square] = controls[square]! + side;
        if (level>=6 && p.board[square] && p.board[square]!.color!==piece.color) {
          cheapest[square]=Math.min(cheapest[square]!,piece.kind==='K'?2000:value(piece));
        }
      }
      // Develop the bishop diagonal and rook pawn early on either side.
      const file = piece.color==='sente' ? col(i) : 8-col(i);
      if (piece.kind==='P' && advance>=3 && (file===2 || file===7)) score+=side*24;
      const activity = piece.kind==='K' ? -advance*10 : advance*4 + reach.length*3 - Math.abs(col(i)-4);
      score += side*(value(piece)+activity);
    });
    for (const color of COLORS) for (const kind of HAND_KINDS) {
      score += (color===position.turn?1:-1)*p.hands[color][kind]*values[kind]*1.04;
    }
    if (level>=4) p.board.forEach((piece,i)=>{
      if (!piece) return;
      const side = piece.color===position.turn ? 1 : -1;
      if (piece.kind==='K') {
        for (const s of attacksFrom(p,i)) {
          if (p.board[s]?.color===piece.color) score+=side*12;
          if (controls[s]!*side<0) score-=side*(level>=8?32:18);
          if (level>=8 && !p.board[s] && controls[s]!*side>=0) score+=side*5;
        }
      } else if (controls[i]!*side<0) {
        score-=side*value(piece)*(piece.color===p.turn?.1:.75);
      } else if(level>=6 && cheapest[i]!<value(piece)) {
        score-=side*(value(piece)-cheapest[i]!)*(piece.color===p.turn?.08:.65);
      }
    });
    return score - (isInCheck(p) ? sign(p)*32 : 0);
  }
  return search<Position,Branch>(position,{
    moves:p=>p===position?branches:legalBranches(p),
    play:(_,b)=>b.next, maximizing:p=>p.turn===position.turn,
    evaluate, priority:(p,b)=>order(p,b)+(level>=8 && isInCheck(b.next)?650:0), key:positionKey,
    terminal:p=>hasLegalMove(p)?undefined:-mate*sign(p),
  },depth,deadline-performance.now()).move;
}
