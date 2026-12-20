export type Color = 'white' | 'black';
export type PieceKind = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';
export type PromotionKind = 'Q' | 'R' | 'B' | 'N';

export interface Piece { readonly color: Color; readonly kind: PieceKind }
export type Cell = Piece | null;

export interface CastlingRights {
  readonly whiteKing: boolean;
  readonly whiteQueen: boolean;
  readonly blackKing: boolean;
  readonly blackQueen: boolean;
}

export interface Position {
  readonly board: readonly Cell[];
  readonly turn: Color;
  readonly castling: CastlingRights;
  readonly enPassant: number | null;
  readonly halfmoveClock: number;
  readonly fullmoveNumber: number;
}

export interface Move { readonly from: number; readonly to: number; readonly promotion?: PromotionKind }
export type ResultReason = 'checkmate' | 'stalemate' | 'threefold' | 'fifty-move' | 'insufficient' | 'resign' | 'draw-agreement';
export interface Result { readonly winner: Color | null; readonly reason: ResultReason }

export interface HistoryEntry {
  readonly move: Move;
  readonly notation: string;
  readonly mover: Color;
  readonly check: boolean;
  readonly captured?: PieceKind;
  readonly before: Position;
  readonly beforeCounts: Readonly<Record<string, number>>;
}

export interface Game {
  readonly position: Position;
  readonly history: readonly HistoryEntry[];
  readonly positionCounts: Readonly<Record<string, number>>;
  readonly result: Result | null;
}

export const other = (color: Color): Color => color === 'white' ? 'black' : 'white';
export const colorName = (color: Color): string => color === 'white' ? '白' : '黒';
const PIECE_NAMES: Record<PieceKind, string> = {
  K: 'キング', Q: 'クイーン', R: 'ルーク', B: 'ビショップ', N: 'ナイト', P: 'ポーン',
};
export const pieceName = (kind: PieceKind): string => PIECE_NAMES[kind];
const FILES = 'abcdefgh';
export function squareName(sq: number): string {
  return `${FILES[sq % 8]}${8 - Math.floor(sq / 8)}`;
}

const BACK_RANK: readonly PieceKind[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
const PROMOTIONS: readonly PromotionKind[] = ['Q', 'R', 'B', 'N'];
const KNIGHT_DELTAS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]] as const;
const KING_DELTAS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

export function initialPosition(): Position {
  const board: Cell[] = Array(64).fill(null);
  for (let col = 0; col < 8; col++) {
    board[col] = { color: 'black', kind: BACK_RANK[col]! };
    board[8 + col] = { color: 'black', kind: 'P' };
    board[48 + col] = { color: 'white', kind: 'P' };
    board[56 + col] = { color: 'white', kind: BACK_RANK[col]! };
  }
  return {
    board,
    turn: 'white',
    castling: { whiteKing: true, whiteQueen: true, blackKing: true, blackQueen: true },
    enPassant: null,
    halfmoveClock: 0,
    fullmoveNumber: 1,
  };
}

const inside = (row: number, col: number) => row >= 0 && row < 8 && col >= 0 && col < 8;

export function isSquareAttacked(board: readonly Cell[], square: number, byColor: Color): boolean {
  const row = Math.floor(square / 8), col = square % 8;
  const pawnRow = row + (byColor === 'white' ? 1 : -1);
  if (pawnRow >= 0 && pawnRow < 8) {
    for (const dc of [-1, 1]) {
      const c = col + dc;
      if (c < 0 || c > 7) continue;
      const p = board[pawnRow * 8 + c];
      if (p && p.color === byColor && p.kind === 'P') return true;
    }
  }
  for (const [dr, dc] of KNIGHT_DELTAS) {
    const r = row + dr, c = col + dc;
    if (!inside(r, c)) continue;
    const p = board[r * 8 + c];
    if (p && p.color === byColor && p.kind === 'N') return true;
  }
  for (const [dr, dc] of KING_DELTAS) {
    const r = row + dr, c = col + dc;
    if (!inside(r, c)) continue;
    const p = board[r * 8 + c];
    if (p && p.color === byColor && p.kind === 'K') return true;
  }
  for (const [dr, dc] of ROOK_DIRS) {
    let r = row + dr, c = col + dc;
    while (inside(r, c)) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.color === byColor && (p.kind === 'R' || p.kind === 'Q')) return true;
        break;
      }
      r += dr; c += dc;
    }
  }
  for (const [dr, dc] of BISHOP_DIRS) {
    let r = row + dr, c = col + dc;
    while (inside(r, c)) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.color === byColor && (p.kind === 'B' || p.kind === 'Q')) return true;
        break;
      }
      r += dr; c += dc;
    }
  }
  return false;
}

function findKing(board: readonly Cell[], color: Color): number {
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && p.color === color && p.kind === 'K') return sq;
  }
  return -1;
}

export function isInCheck(position: Position, color: Color = position.turn): boolean {
  const king = findKing(position.board, color);
  return king >= 0 && isSquareAttacked(position.board, king, other(color));
}

function pseudoMoves(position: Position): Move[] {
  const moves: Move[] = [];
  const { board, turn } = position;
  const add = (from: number, to: number, promotion?: PromotionKind) => {
    moves.push(promotion ? { from, to, promotion } : { from, to });
  };
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || piece.color !== turn) continue;
    const row = Math.floor(from / 8), col = from % 8;
    if (piece.kind === 'P') {
      const dir = turn === 'white' ? -1 : 1;
      const startRow = turn === 'white' ? 6 : 1;
      const promoRow = turn === 'white' ? 0 : 7;
      const nr = row + dir;
      if (nr >= 0 && nr < 8) {
        const one = nr * 8 + col;
        if (board[one] === null) {
          if (nr === promoRow) for (const k of PROMOTIONS) add(from, one, k);
          else {
            add(from, one);
            if (row === startRow) {
              const two = (row + 2 * dir) * 8 + col;
              if (board[two] === null) add(from, two);
            }
          }
        }
        for (const dc of [-1, 1]) {
          const nc = col + dc;
          if (nc < 0 || nc > 7) continue;
          const to = nr * 8 + nc;
          const target = board[to];
          if (target && target.color !== turn) {
            if (nr === promoRow) for (const k of PROMOTIONS) add(from, to, k);
            else add(from, to);
          } else if (target === null && position.enPassant === to) {
            add(from, to);
          }
        }
      }
    } else if (piece.kind === 'N') {
      for (const [dr, dc] of KNIGHT_DELTAS) {
        const r = row + dr, c = col + dc;
        if (!inside(r, c)) continue;
        const to = r * 8 + c, target = board[to];
        if (!target || target.color !== turn) add(from, to);
      }
    } else if (piece.kind === 'K') {
      for (const [dr, dc] of KING_DELTAS) {
        const r = row + dr, c = col + dc;
        if (!inside(r, c)) continue;
        const to = r * 8 + c, target = board[to];
        if (!target || target.color !== turn) add(from, to);
      }
      const enemy = other(turn);
      if (turn === 'white' && from === 60) {
        if (position.castling.whiteKing && board[61] === null && board[62] === null
          && board[63]?.color === 'white' && board[63]?.kind === 'R'
          && !isSquareAttacked(board, 60, enemy) && !isSquareAttacked(board, 61, enemy) && !isSquareAttacked(board, 62, enemy)) add(60, 62);
        if (position.castling.whiteQueen && board[59] === null && board[58] === null && board[57] === null
          && board[56]?.color === 'white' && board[56]?.kind === 'R'
          && !isSquareAttacked(board, 60, enemy) && !isSquareAttacked(board, 59, enemy) && !isSquareAttacked(board, 58, enemy)) add(60, 58);
      } else if (turn === 'black' && from === 4) {
        if (position.castling.blackKing && board[5] === null && board[6] === null
          && board[7]?.color === 'black' && board[7]?.kind === 'R'
          && !isSquareAttacked(board, 4, enemy) && !isSquareAttacked(board, 5, enemy) && !isSquareAttacked(board, 6, enemy)) add(4, 6);
        if (position.castling.blackQueen && board[3] === null && board[2] === null && board[1] === null
          && board[0]?.color === 'black' && board[0]?.kind === 'R'
          && !isSquareAttacked(board, 4, enemy) && !isSquareAttacked(board, 3, enemy) && !isSquareAttacked(board, 2, enemy)) add(4, 2);
      }
    } else {
      const dirs = piece.kind === 'R' ? ROOK_DIRS : piece.kind === 'B' ? BISHOP_DIRS : [...ROOK_DIRS, ...BISHOP_DIRS];
      for (const [dr, dc] of dirs) {
        let r = row + dr, c = col + dc;
        while (inside(r, c)) {
          const to = r * 8 + c, target = board[to];
          if (!target) add(from, to);
          else {
            if (target.color !== turn) add(from, to);
            break;
          }
          r += dr; c += dc;
        }
      }
    }
  }
  return moves;
}

function applyMove(position: Position, move: Move): Position {
  const board = position.board.slice();
  const piece = board[move.from]!;
  const color = piece.color;
  const captured = board[move.to];
  let capturedSquare: number | null = captured ? move.to : null;
  board[move.from] = null;
  if (piece.kind === 'P' && move.from % 8 !== move.to % 8 && board[move.to] === null) {
    capturedSquare = Math.floor(move.from / 8) * 8 + (move.to % 8);
    board[capturedSquare] = null;
  }
  board[move.to] = move.promotion ? { color, kind: move.promotion } : piece;
  if (piece.kind === 'K' && Math.abs(move.to - move.from) === 2) {
    if (move.to > move.from) {
      board[move.from + 1] = board[move.from + 3]!;
      board[move.from + 3] = null;
    } else {
      board[move.from - 1] = board[move.from - 4]!;
      board[move.from - 4] = null;
    }
  }
  const c = position.castling;
  let whiteKing = c.whiteKing, whiteQueen = c.whiteQueen, blackKing = c.blackKing, blackQueen = c.blackQueen;
  if (piece.kind === 'K') {
    if (color === 'white') { whiteKing = false; whiteQueen = false; }
    else { blackKing = false; blackQueen = false; }
  }
  const revoke = (sq: number) => {
    if (sq === 63) whiteKing = false;
    if (sq === 56) whiteQueen = false;
    if (sq === 7) blackKing = false;
    if (sq === 0) blackQueen = false;
  };
  revoke(move.from);
  revoke(move.to);
  if (capturedSquare !== null) revoke(capturedSquare);
  const enPassant = piece.kind === 'P' && Math.abs(move.to - move.from) === 16 ? (move.from + move.to) / 2 : null;
  const halfmoveClock = piece.kind === 'P' || capturedSquare !== null ? 0 : position.halfmoveClock + 1;
  const fullmoveNumber = color === 'black' ? position.fullmoveNumber + 1 : position.fullmoveNumber;
  return {
    board,
    turn: other(color),
    castling: { whiteKing, whiteQueen, blackKing, blackQueen },
    enPassant,
    halfmoveClock,
    fullmoveNumber,
  };
}

export function legalMoves(position: Position): Move[] {
  const color = position.turn;
  return pseudoMoves(position).filter(move => !isInCheck(applyMove(position, move), color));
}

export function playMove(position: Position, move: Move): Position {
  const legal = legalMoves(position).find(m => m.from === move.from && m.to === move.to && m.promotion === move.promotion);
  if (!legal) throw new Error('その手は指せません');
  return applyMove(position, legal);
}

const PIECE_CHARS: Record<Color, Record<PieceKind, string>> = {
  white: { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N', P: 'P' },
  black: { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n', P: 'p' },
};

export function positionKey(position: Position): string {
  let boardKey = '';
  for (let sq = 0; sq < 64; sq++) {
    const p = position.board[sq];
    boardKey += p ? PIECE_CHARS[p.color][p.kind] : '.';
  }
  const c = position.castling;
  const castlingKey = `${c.whiteKing ? 'K' : ''}${c.whiteQueen ? 'Q' : ''}${c.blackKing ? 'k' : ''}${c.blackQueen ? 'q' : ''}` || '-';
  let epKey = '-';
  if (position.enPassant !== null) {
    const ep = position.enPassant;
    const legalEp = legalMoves(position).some(m => {
      const p = position.board[m.from];
      return p?.kind === 'P' && m.to === ep && m.from % 8 !== ep % 8 && position.board[ep] === null;
    });
    if (legalEp) epKey = squareName(ep);
  }
  return `${boardKey} ${position.turn} ${castlingKey} ${epKey}`;
}

export function isInsufficientMaterial(board: readonly Cell[]): boolean {
  const minors: { color: Color; kind: PieceKind; square: number }[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || p.kind === 'K') continue;
    if (p.kind === 'P' || p.kind === 'R' || p.kind === 'Q') return false;
    minors.push({ color: p.color, kind: p.kind, square: sq });
  }
  if (minors.length === 0) return true;
  if (minors.length === 1) return minors[0]!.kind === 'N' || minors[0]!.kind === 'B';
  if (minors.some(m => m.kind !== 'B')) return false;
  const parity = (sq: number) => (Math.floor(sq / 8) + (sq % 8)) % 2;
  const first = parity(minors[0]!.square);
  return minors.every(m => parity(m.square) === first);
}

function captureOf(position: Position, move: Move): PieceKind | undefined {
  const target = position.board[move.to];
  if (target) return target.kind;
  const piece = position.board[move.from];
  if (piece?.kind === 'P' && move.from % 8 !== move.to % 8 && position.board[move.to] === null) return 'P';
  return undefined;
}

function toSan(position: Position, move: Move, captured: PieceKind | undefined, check: boolean, mate: boolean, allMoves: readonly Move[]): string {
  const piece = position.board[move.from]!;
  const suffix = mate ? '#' : check ? '+' : '';
  if (piece.kind === 'K' && Math.abs(move.to - move.from) === 2) {
    return `${move.to > move.from ? 'O-O' : 'O-O-O'}${suffix}`;
  }
  const dest = squareName(move.to);
  const isCapture = captured !== undefined;
  if (piece.kind === 'P') {
    const base = isCapture ? `${FILES[move.from % 8]}x${dest}` : dest;
    return `${base}${move.promotion ? `=${move.promotion}` : ''}${suffix}`;
  }
  const rivals = allMoves.filter(m => m.from !== move.from && m.to === move.to && position.board[m.from]?.kind === piece.kind);
  let disambiguation = '';
  if (rivals.length > 0) {
    const sameFile = rivals.some(m => m.from % 8 === move.from % 8);
    const sameRank = rivals.some(m => Math.floor(m.from / 8) === Math.floor(move.from / 8));
    if (!sameFile) disambiguation = FILES[move.from % 8]!;
    else if (!sameRank) disambiguation = String(8 - Math.floor(move.from / 8));
    else disambiguation = `${FILES[move.from % 8]}${8 - Math.floor(move.from / 8)}`;
  }
  return `${piece.kind}${disambiguation}${isCapture ? 'x' : ''}${dest}${suffix}`;
}

export function makeMove(game: Game, move: Move): Game {
  if (game.result) throw new Error('対局は終了しています');
  const allMoves = legalMoves(game.position);
  const legal = allMoves.find(m => m.from === move.from && m.to === move.to && m.promotion === move.promotion);
  if (!legal) throw new Error('その手は指せません');
  const mover = game.position.turn;
  const captured = captureOf(game.position, legal);
  const nextPosition = applyMove(game.position, legal);
  const nextMoves = legalMoves(nextPosition);
  const check = isInCheck(nextPosition);
  const mate = check && nextMoves.length === 0;
  const notation = toSan(game.position, legal, captured, check, mate, allMoves);
  const key = positionKey(nextPosition);
  const positionCounts = { ...game.positionCounts, [key]: (game.positionCounts[key] ?? 0) + 1 };
  let result: Result | null = null;
  if (nextMoves.length === 0) {
    result = check ? { winner: mover, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  } else if (isInsufficientMaterial(nextPosition.board)) {
    result = { winner: null, reason: 'insufficient' };
  } else if ((positionCounts[key] ?? 0) >= 3) {
    result = { winner: null, reason: 'threefold' };
  } else if (nextPosition.halfmoveClock >= 100) {
    result = { winner: null, reason: 'fifty-move' };
  }
  const entry: HistoryEntry = {
    move: legal,
    notation,
    mover,
    check,
    ...(captured !== undefined ? { captured } : {}),
    before: game.position,
    beforeCounts: game.positionCounts,
  };
  return { position: nextPosition, history: [...game.history, entry], positionCounts, result };
}

export function undoMove(game: Game): Game {
  if (game.result?.reason === 'resign' || game.result?.reason === 'draw-agreement') {
    return { ...game, result: null };
  }
  const last = game.history.at(-1);
  if (!last) return game;
  return { position: last.before, history: game.history.slice(0, -1), positionCounts: last.beforeCounts, result: null };
}

export function resign(game: Game, color: Color = game.position.turn): Game {
  if (game.result) throw new Error('対局は終了しています');
  return { ...game, result: { winner: other(color), reason: 'resign' } };
}

export function agreeDraw(game: Game): Game {
  if (game.result) throw new Error('対局は終了しています');
  return { ...game, result: { winner: null, reason: 'draw-agreement' } };
}

export function newGame(): Game {
  const position = initialPosition();
  return { position, history: [], positionCounts: { [positionKey(position)]: 1 }, result: null };
}
