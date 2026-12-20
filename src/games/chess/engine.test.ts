import { describe, expect, it } from 'vitest';
import {
  agreeDraw, colorName, initialPosition, isInCheck, isInsufficientMaterial, isSquareAttacked, legalMoves,
  makeMove, newGame, other, pieceName, playMove, positionKey, resign, squareName, undoMove,
  type CastlingRights, type Cell, type Color, type Game, type Move, type Piece, type PieceKind, type Position, type PromotionKind,
} from './engine';

const sq = (name: string): number => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name.charAt(0));
const mv = (from: string, to: string, promotion?: PromotionKind): Move => {
  const move: Move = { from: sq(from), to: sq(to) };
  return promotion ? { ...move, promotion } : move;
};
const W = (kind: PieceKind): Piece => ({ color: 'white', kind });
const B = (kind: PieceKind): Piece => ({ color: 'black', kind });
const NO_CASTLING: CastlingRights = { whiteKing: false, whiteQueen: false, blackKing: false, blackQueen: false };
const castling = (rights: Partial<CastlingRights>): CastlingRights => ({ ...NO_CASTLING, ...rights });

function boardWith(pieces: Record<string, Piece>): Cell[] {
  const board: Cell[] = Array(64).fill(null);
  for (const [name, piece] of Object.entries(pieces)) board[sq(name)] = piece;
  return board;
}
function pos(board: Cell[], turn: Color = 'white', options: Partial<Omit<Position, 'board' | 'turn'>> = {}): Position {
  return {
    board, turn,
    castling: options.castling ?? NO_CASTLING,
    enPassant: options.enPassant ?? null,
    halfmoveClock: options.halfmoveClock ?? 0,
    fullmoveNumber: options.fullmoveNumber ?? 1,
  };
}
function gameFrom(position: Position, result: Game['result'] = null): Game {
  return { position, history: [], positionCounts: { [positionKey(position)]: 1 }, result };
}
const hasMove = (moves: readonly Move[], from: string, to: string, promotion?: PromotionKind) =>
  moves.some(m => m.from === sq(from) && m.to === sq(to) && m.promotion === promotion);

function playSequence(moves: readonly Move[]): Game {
  return moves.reduce((game, move) => makeMove(game, move), newGame());
}

describe('chess setup and helpers', () => {
  it('builds the standard starting position and names', () => {
    const position = initialPosition();
    expect(position.turn).toBe('white');
    expect(position.board.filter(Boolean)).toHaveLength(32);
    expect(position.board[sq('a8')]).toEqual(B('R'));
    expect(position.board[sq('e8')]).toEqual(B('K'));
    expect(position.board[sq('d8')]).toEqual(B('Q'));
    expect(position.board[sq('d1')]).toEqual(W('Q'));
    expect(position.board[sq('e1')]).toEqual(W('K'));
    expect(position.board[sq('h1')]).toEqual(W('R'));
    expect(position.board[sq('e2')]).toEqual(W('P'));
    expect(position.board[sq('e4')]).toBeNull();
    expect(legalMoves(position)).toHaveLength(20);
    expect(hasMove(legalMoves(position), 'e2', 'e4')).toBe(true);
    expect(hasMove(legalMoves(position), 'g1', 'f3')).toBe(true);
    expect(squareName(0)).toBe('a8');
    expect(squareName(sq('e8'))).toBe('e8');
    expect(squareName(sq('e1'))).toBe('e1');
    expect(squareName(63)).toBe('h1');
    expect(other('white')).toBe('black');
    expect(colorName('white')).toBe('白');
    expect(colorName('black')).toBe('黒');
    expect(pieceName('K')).toBe('キング');
    expect(pieceName('Q')).toBe('クイーン');
    expect(pieceName('R')).toBe('ルーク');
    expect(pieceName('B')).toBe('ビショップ');
    expect(pieceName('N')).toBe('ナイト');
    expect(pieceName('P')).toBe('ポーン');
  });

  it('rejects illegal moves, wrong promotions and moves after the game ended', () => {
    const game = newGame();
    expect(() => makeMove(game, mv('e2', 'e5'))).toThrow();
    expect(() => makeMove(game, mv('e7', 'e5'))).toThrow();
    expect(() => makeMove(game, mv('e2', 'e4', 'Q'))).toThrow();
    expect(() => playMove(initialPosition(), mv('e2', 'e5'))).toThrow();
    const ended = resign(game, 'white');
    expect(() => makeMove(ended, mv('e2', 'e4'))).toThrow();
    expect(() => resign(ended, 'black')).toThrow();
    expect(() => agreeDraw(ended)).toThrow();
  });

  it('keeps previous game objects immutable', () => {
    const game = newGame();
    const snapshot = JSON.stringify(game);
    const next = makeMove(game, mv('e2', 'e4'));
    expect(JSON.stringify(game)).toBe(snapshot);
    expect(next.position).not.toEqual(game.position);
    expect(next.history).toHaveLength(1);
    expect(next.position.enPassant).toBe(sq('e3'));
    expect(next.position.halfmoveClock).toBe(0);
    expect(next.position.fullmoveNumber).toBe(1);
    const afterBlack = makeMove(next, mv('e7', 'e5'));
    expect(afterBlack.position.enPassant).toBe(sq('e6'));
    expect(afterBlack.position.fullmoveNumber).toBe(2);
    const afterKnight = makeMove(afterBlack, mv('g1', 'f3'));
    expect(afterKnight.position.enPassant).toBeNull();
    expect(afterKnight.position.halfmoveClock).toBe(1);
  });
});

describe('piece movement, pins and checks', () => {
  it('moves pawns one or two squares from the start and captures diagonally', () => {
    const start = initialPosition();
    expect(hasMove(legalMoves(start), 'e2', 'e3')).toBe(true);
    expect(hasMove(legalMoves(start), 'e2', 'e4')).toBe(true);
    expect(hasMove(legalMoves(start), 'a2', 'a4')).toBe(true);
    const afterE4 = playMove(start, mv('e2', 'e4'));
    expect(afterE4.turn).toBe('black');
    const afterBlackReply = playMove(afterE4, mv('a7', 'a6'));
    expect(hasMove(legalMoves(afterBlackReply), 'e4', 'e5')).toBe(true);
    expect(hasMove(legalMoves(afterBlackReply), 'e4', 'e6')).toBe(false);
    const blocked = pos(boardWith({ e1: W('K'), e4: W('P'), e5: B('P'), e8: B('K') }));
    const pawnMoves = legalMoves(blocked).filter(m => m.from === sq('e4'));
    expect(pawnMoves).toEqual([]);
    const capture = pos(boardWith({ e1: W('K'), e4: W('P'), d5: B('P'), f5: B('N'), e5: B('N'), e8: B('K') }));
    const capturing = legalMoves(capture).filter(m => m.from === sq('e4'));
    expect(capturing.map(m => squareName(m.to)).sort()).toEqual(['d5', 'f5']);
  });

  it('moves knights, bishops, rooks, queens and kings on their lines', () => {
    const board = boardWith({
      e1: W('K'), d4: W('Q'), a1: W('R'), c1: W('B'), g1: W('N'),
      e8: B('K'), d7: B('P'),
    });
    const position = pos(board);
    const fromD4 = legalMoves(position).filter(m => m.from === sq('d4')).map(m => squareName(m.to));
    expect(fromD4).toContain('d5');
    expect(fromD4).toContain('d6');
    expect(fromD4).toContain('d7');
    expect(fromD4).not.toContain('d8');
    expect(fromD4).toContain('a4');
    expect(fromD4).toContain('h4');
    expect(fromD4).toContain('e5');
    expect(fromD4).toContain('h8');
    expect(fromD4).toContain('a7');
    expect(fromD4).toContain('f2');
    expect(fromD4).not.toContain('g1');
    expect(legalMoves(position).filter(m => m.from === sq('g1')).map(m => squareName(m.to)).sort()).toEqual(['e2', 'f3', 'h3']);
    expect(legalMoves(position).filter(m => m.from === sq('c1')).map(m => squareName(m.to)).sort()).toEqual(['a3', 'b2', 'd2', 'e3', 'f4', 'g5', 'h6']);
    expect(legalMoves(position).filter(m => m.from === sq('a1')).map(m => squareName(m.to)).sort()).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1']);
  });

  it('filters pinned pieces and moves that leave the king in check', () => {
    const pinned = pos(boardWith({ e1: W('K'), e2: W('N'), e8: B('R'), a8: B('K') }));
    expect(legalMoves(pinned).filter(m => m.from === sq('e2'))).toEqual([]);
    expect(hasMove(legalMoves(pinned), 'e1', 'e2')).toBe(false);
    expect(hasMove(legalMoves(pinned), 'e1', 'd1')).toBe(true);
    const checked = pos(boardWith({ e1: W('K'), a1: B('R'), a8: B('K'), h1: W('R') }));
    expect(isInCheck(checked)).toBe(true);
    expect(isInCheck(checked, 'black')).toBe(false);
    const replies = legalMoves(checked);
    expect(hasMove(replies, 'e1', 'e2')).toBe(true);
    expect(hasMove(replies, 'e1', 'd1')).toBe(false);
    expect(hasMove(replies, 'e1', 'f1')).toBe(false);
    expect(hasMove(replies, 'e1', 'd2')).toBe(true);
    expect(hasMove(replies, 'e1', 'f2')).toBe(true);
    expect(isSquareAttacked(initialPosition().board, sq('e4'), 'white')).toBe(false);
    expect(isSquareAttacked(initialPosition().board, sq('f3'), 'white')).toBe(true);
    expect(isSquareAttacked(initialPosition().board, sq('f6'), 'black')).toBe(true);
  });
});

describe('castling', () => {
  it('castles kingside and queenside for white and moves the rook', () => {
    const kingside = pos(boardWith({ e1: W('K'), h1: W('R'), e8: B('K') }), 'white', { castling: castling({ whiteKing: true }) });
    expect(hasMove(legalMoves(kingside), 'e1', 'g1')).toBe(true);
    const after = playMove(kingside, mv('e1', 'g1'));
    expect(after.board[sq('g1')]).toEqual(W('K'));
    expect(after.board[sq('f1')]).toEqual(W('R'));
    expect(after.board[sq('h1')]).toBeNull();
    expect(after.castling.whiteKing).toBe(false);
    const queenside = pos(boardWith({ e1: W('K'), a1: W('R'), b8: B('R'), e8: B('K') }), 'white', { castling: castling({ whiteQueen: true }) });
    expect(isSquareAttacked(queenside.board, sq('b1'), 'black')).toBe(true);
    expect(hasMove(legalMoves(queenside), 'e1', 'c1')).toBe(true);
    const afterQueen = playMove(queenside, mv('e1', 'c1'));
    expect(afterQueen.board[sq('c1')]).toEqual(W('K'));
    expect(afterQueen.board[sq('d1')]).toEqual(W('R'));
    expect(afterQueen.board[sq('a1')]).toBeNull();
    expect(afterQueen.castling.whiteQueen).toBe(false);
  });

  it('castles for black on both sides', () => {
    const kingside = pos(boardWith({ e8: B('K'), h8: B('R'), e1: W('K') }), 'black', { castling: castling({ blackKing: true }) });
    const after = playMove(kingside, mv('e8', 'g8'));
    expect(after.board[sq('g8')]).toEqual(B('K'));
    expect(after.board[sq('f8')]).toEqual(B('R'));
    expect(after.castling.blackKing).toBe(false);
    const queenside = pos(boardWith({ e8: B('K'), a8: B('R'), e1: W('K') }), 'black', { castling: castling({ blackQueen: true }) });
    const afterQueen = playMove(queenside, mv('e8', 'c8'));
    expect(afterQueen.board[sq('c8')]).toEqual(B('K'));
    expect(afterQueen.board[sq('d8')]).toEqual(B('R'));
    expect(afterQueen.castling.blackQueen).toBe(false);
  });

  it('allows black queenside castling when b8 is attacked', () => {
    const position = pos(boardWith({ e8: B('K'), a8: B('R'), e1: W('K'), b1: W('R') }), 'black', { castling: castling({ blackQueen: true }) });
    expect(isSquareAttacked(position.board, sq('b8'), 'white')).toBe(true);
    expect(hasMove(legalMoves(position), 'e8', 'c8')).toBe(true);
    const after = playMove(position, mv('e8', 'c8'));
    expect(after.board[sq('c8')]).toEqual(B('K'));
    expect(after.board[sq('d8')]).toEqual(B('R'));
  });

  it('writes castling SAN with check and checkmate suffixes', () => {
    const quietKingside = pos(boardWith({ e1: W('K'), h1: W('R'), e8: B('K'), a8: B('N') }), 'white', { castling: castling({ whiteKing: true }) });
    expect(makeMove(gameFrom(quietKingside), mv('e1', 'g1')).history[0]!.notation).toBe('O-O');
    const quietQueenside = pos(boardWith({ e1: W('K'), a1: W('R'), e8: B('K'), h8: B('N') }), 'white', { castling: castling({ whiteQueen: true }) });
    expect(makeMove(gameFrom(quietQueenside), mv('e1', 'c1')).history[0]!.notation).toBe('O-O-O');

    const checkKingside = pos(boardWith({ e1: W('K'), h1: W('R'), f8: B('K') }), 'white', { castling: castling({ whiteKing: true }) });
    expect(makeMove(gameFrom(checkKingside), mv('e1', 'g1')).history[0]!.notation).toBe('O-O+');
    const checkQueenside = pos(boardWith({ e1: W('K'), a1: W('R'), d8: B('K') }), 'white', { castling: castling({ whiteQueen: true }) });
    expect(makeMove(gameFrom(checkQueenside), mv('e1', 'c1')).history[0]!.notation).toBe('O-O-O+');

    const mateKingside = pos(boardWith({
      e1: W('K'), h1: W('R'),
      f8: B('K'), e8: B('R'), g8: B('R'), e7: B('P'), g7: B('P'),
    }), 'white', { castling: castling({ whiteKing: true }) });
    const mateK = makeMove(gameFrom(mateKingside), mv('e1', 'g1'));
    expect(mateK.history[0]!.notation).toBe('O-O#');
    expect(mateK.result).toEqual({ winner: 'white', reason: 'checkmate' });

    const mateQueenside = pos(boardWith({
      e1: W('K'), a1: W('R'),
      d8: B('K'), c8: B('R'), e8: B('R'), c7: B('P'), e7: B('P'),
    }), 'white', { castling: castling({ whiteQueen: true }) });
    const mateQ = makeMove(gameFrom(mateQueenside), mv('e1', 'c1'));
    expect(mateQ.history[0]!.notation).toBe('O-O-O#');
    expect(mateQ.result).toEqual({ winner: 'white', reason: 'checkmate' });
  });

  it('blocks castling through check, out of check, when occupied, or without a rook', () => {
    const throughKing = pos(boardWith({ e1: W('K'), h1: W('R'), f8: B('R'), a7: B('K') }), 'white', { castling: castling({ whiteKing: true }) });
    expect(hasMove(legalMoves(throughKing), 'e1', 'g1')).toBe(false);
    const throughQueen = pos(boardWith({ e1: W('K'), a1: W('R'), d8: B('R'), h8: B('K') }), 'white', { castling: castling({ whiteQueen: true }) });
    expect(hasMove(legalMoves(throughQueen), 'e1', 'c1')).toBe(false);
    const inCheck = pos(boardWith({ e1: W('K'), a1: W('R'), h1: W('R'), e8: B('R'), b7: B('K') }), 'white', { castling: castling({ whiteKing: true, whiteQueen: true }) });
    expect(isInCheck(inCheck)).toBe(true);
    expect(hasMove(legalMoves(inCheck), 'e1', 'g1')).toBe(false);
    expect(hasMove(legalMoves(inCheck), 'e1', 'c1')).toBe(false);
    const blocked = pos(boardWith({ e1: W('K'), a1: W('R'), b1: W('N'), e8: B('K') }), 'white', { castling: castling({ whiteQueen: true }) });
    expect(hasMove(legalMoves(blocked), 'e1', 'c1')).toBe(false);
    const noRook = pos(boardWith({ e1: W('K'), e8: B('K') }), 'white', { castling: castling({ whiteKing: true }) });
    expect(hasMove(legalMoves(noRook), 'e1', 'g1')).toBe(false);
  });

  it('revokes castling rights when the king or rook moves', () => {
    const kingMove = pos(boardWith({ e1: W('K'), a1: W('R'), h1: W('R'), e8: B('K') }), 'white', { castling: castling({ whiteKing: true, whiteQueen: true }) });
    const afterKing = playMove(kingMove, mv('e1', 'd1'));
    expect(afterKing.castling.whiteKing).toBe(false);
    expect(afterKing.castling.whiteQueen).toBe(false);
    const rookMove = pos(boardWith({ e1: W('K'), h1: W('R'), e8: B('K') }), 'white', { castling: castling({ whiteKing: true }) });
    const afterRook = playMove(rookMove, mv('h1', 'h2'));
    expect(afterRook.castling.whiteKing).toBe(false);
  });

  it.each([
    ['h1', 'g2', 'black', 'whiteKing', 'white'],
    ['a1', 'b2', 'black', 'whiteQueen', 'white'],
    ['h8', 'g7', 'white', 'blackKing', 'black'],
    ['a8', 'b7', 'white', 'blackQueen', 'black'],
  ] as const)('revokes castling when a rook on %s is captured', (corner, attacker, turn, flag, rookColor) => {
    const kingSquare = rookColor === 'white' ? 'e1' : 'e8';
    const enemyKing = rookColor === 'white' ? 'a7' : 'h1';
    const board = boardWith({
      [kingSquare]: rookColor === 'white' ? W('K') : B('K'),
      [corner]: rookColor === 'white' ? W('R') : B('R'),
      [attacker]: turn === 'white' ? W('B') : B('B'),
      [enemyKing]: turn === 'white' ? W('K') : B('K'),
    });
    const position = pos(board, turn, { castling: castling({ [flag]: true } as Partial<CastlingRights>) });
    const game = makeMove(gameFrom(position), mv(attacker, corner));
    expect(game.position.castling[flag]).toBe(false);
    expect(game.position.board[sq(corner)]).toEqual(turn === 'white' ? W('B') : B('B'));
    expect(game.history[0]!.captured).toBe('R');
  });
});

describe('en passant', () => {
  it('captures en passant after a double advance and clears the target', () => {
    const game = playSequence([mv('e2', 'e4'), mv('a7', 'a6'), mv('e4', 'e5'), mv('d7', 'd5')]);
    expect(game.position.enPassant).toBe(sq('d6'));
    expect(hasMove(legalMoves(game.position), 'e5', 'd6')).toBe(true);
    const next = makeMove(game, mv('e5', 'd6'));
    expect(next.position.board[sq('d6')]).toEqual(W('P'));
    expect(next.position.board[sq('d5')]).toBeNull();
    expect(next.position.board[sq('e5')]).toBeNull();
    expect(next.position.enPassant).toBeNull();
    expect(next.history.at(-1)!.captured).toBe('P');
    expect(next.history.at(-1)!.notation).toBe('exd6');
  });

  it('captures en passant for black', () => {
    const game = playSequence([
      mv('h2', 'h3'), mv('b7', 'b5'), mv('h3', 'h4'), mv('b5', 'b4'), mv('a2', 'a4'),
    ]);
    expect(game.position.enPassant).toBe(sq('a3'));
    const next = makeMove(game, mv('b4', 'a3'));
    expect(next.position.board[sq('a3')]).toEqual(B('P'));
    expect(next.position.board[sq('a4')]).toBeNull();
    expect(next.history.at(-1)!.captured).toBe('P');
    expect(next.history.at(-1)!.notation).toBe('bxa3');
  });

  it('rejects en passant that exposes the king along the rank', () => {
    const position = pos(boardWith({
      a5: W('K'), b5: W('P'), c5: B('P'), h5: B('R'), e8: B('K'),
    }), 'white', { enPassant: sq('c6') });
    expect(hasMove(legalMoves(position), 'b5', 'c6')).toBe(false);
    expect(positionKey(position)).toBe(positionKey({ ...position, enPassant: null }));
    const withLegal = pos(boardWith({
      a1: W('K'), e5: W('P'), d5: B('P'), h8: B('K'),
    }), 'white', { enPassant: sq('d6') });
    expect(hasMove(legalMoves(withLegal), 'e5', 'd6')).toBe(true);
    expect(positionKey(withLegal)).not.toBe(positionKey({ ...withLegal, enPassant: null }));
  });
});

describe('promotion', () => {
  it('offers four promotions on reaching the last rank and rejects other moves', () => {
    const white = pos(boardWith({ a7: W('P'), e1: W('K'), e8: B('K') }));
    const moves = legalMoves(white).filter(m => m.from === sq('a7'));
    expect(moves).toHaveLength(4);
    expect(moves.map(m => m.promotion).sort()).toEqual(['B', 'N', 'Q', 'R']);
    expect(hasMove(legalMoves(white), 'a7', 'a8')).toBe(false);
    const queenGame = makeMove(gameFrom(white), mv('a7', 'a8', 'Q'));
    expect(queenGame.position.board[sq('a8')]).toEqual(W('Q'));
    expect(queenGame.history[0]!.notation).toBe('a8=Q+');
    expect(queenGame.position.halfmoveClock).toBe(0);
    const knightGame = makeMove(gameFrom(white), mv('a7', 'a8', 'N'));
    expect(knightGame.position.board[sq('a8')]).toEqual(W('N'));
    expect(() => makeMove(gameFrom(white), mv('a7', 'a8'))).toThrow();
    const black = pos(boardWith({ a2: B('P'), e1: W('K'), e8: B('K') }), 'black');
    expect(legalMoves(black).filter(m => m.from === sq('a2'))).toHaveLength(4);
    const blackRook = makeMove(gameFrom(black), mv('a2', 'a1', 'R'));
    expect(blackRook.position.board[sq('a1')]).toEqual(B('R'));
    expect(blackRook.history[0]!.notation).toBe('a1=R+');
  });

  it('supports capture promotions with SAN', () => {
    const position = pos(boardWith({ b7: W('P'), a8: B('R'), e1: W('K'), h8: B('K') }));
    const game = makeMove(gameFrom(position), mv('b7', 'a8', 'Q'));
    expect(game.position.board[sq('a8')]).toEqual(W('Q'));
    expect(game.history[0]!.captured).toBe('R');
    expect(game.history[0]!.notation).toBe('bxa8=Q+');
  });
});

describe('outcomes', () => {
  it("detects Fool's mate as checkmate", () => {
    const game = playSequence([mv('f2', 'f3'), mv('e7', 'e5'), mv('g2', 'g4'), mv('d8', 'h4')]);
    expect(game.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(game.history.at(-1)!.notation).toBe('Qh4#');
    expect(game.history.at(-1)!.check).toBe(true);
    expect(isInCheck(game.position)).toBe(true);
    expect(legalMoves(game.position)).toEqual([]);
    const undone = undoMove(game);
    expect(undone.result).toBeNull();
    expect(undone.history).toHaveLength(3);
  });

  it('marks a non-mating check with a plus sign', () => {
    const game = playSequence([mv('e2', 'e4'), mv('f7', 'f5'), mv('d1', 'h5')]);
    expect(game.result).toBeNull();
    expect(isInCheck(game.position)).toBe(true);
    expect(game.history.at(-1)!.notation).toBe('Qh5+');
    expect(game.history.at(-1)!.check).toBe(true);
  });

  it('detects stalemate', () => {
    const position = pos(boardWith({ a8: B('K'), c6: W('K'), b1: W('Q') }), 'white');
    const game = makeMove(gameFrom(position), mv('b1', 'b6'));
    expect(game.result).toEqual({ winner: null, reason: 'stalemate' });
    expect(game.history[0]!.notation).toBe('Qb6');
    expect(isInCheck(game.position)).toBe(false);
    expect(legalMoves(game.position)).toEqual([]);
  });

  it('detects threefold repetition', () => {
    const shuffle = [mv('g1', 'f3'), mv('g8', 'f6'), mv('f3', 'g1'), mv('f6', 'g8')];
    const once = playSequence(shuffle);
    expect(once.result).toBeNull();
    expect(once.positionCounts[positionKey(once.position)]).toBe(2);
    const twice = playSequence([...shuffle, ...shuffle]);
    expect(twice.result).toEqual({ winner: null, reason: 'threefold' });
    expect(twice.history.map(e => e.notation)).toEqual(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
  });

  it('includes castling rights in the position key', () => {
    const board = boardWith({ e1: W('K'), h1: W('R'), e8: B('K') });
    const withRights = pos(board, 'white', { castling: castling({ whiteKing: true }) });
    const withoutRights = pos(board, 'white');
    expect(positionKey(withRights)).not.toBe(positionKey(withoutRights));
  });

  it('applies the fifty-move rule and gives checkmate priority on the 100th halfmove', () => {
    const drawPosition = pos(boardWith({ a1: W('K'), h1: W('R'), a8: B('K') }), 'white', { halfmoveClock: 99 });
    const drawGame = makeMove(gameFrom(drawPosition), mv('h1', 'h2'));
    expect(drawGame.result).toEqual({ winner: null, reason: 'fifty-move' });
    const matePosition = pos(boardWith({ e1: W('K'), a1: W('R'), h8: B('K'), g7: B('P'), h7: B('P') }), 'white', { halfmoveClock: 99 });
    const mateGame = makeMove(gameFrom(matePosition), mv('a1', 'a8'));
    expect(mateGame.position.halfmoveClock).toBe(100);
    expect(mateGame.result).toEqual({ winner: 'white', reason: 'checkmate' });
    expect(mateGame.history[0]!.notation).toBe('Ra8#');
  });

  it('classifies insufficient material', () => {
    const empty = Array<Cell>(64).fill(null);
    const withPieces = (pieces: Record<string, Piece>) => boardWith(pieces);
    expect(isInsufficientMaterial(empty)).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), c1: W('N') }))).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), c1: W('B') }))).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), c8: B('B') }))).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), f8: B('B') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), c8: B('N') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('N'), c1: W('N') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), d1: W('B'), c8: B('B') }))).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), d1: W('B') }))).toBe(true);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), b1: W('B'), c1: W('B') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), a2: W('P') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), a1: W('R') }))).toBe(false);
    expect(isInsufficientMaterial(withPieces({ e1: W('K'), e8: B('K'), a1: W('Q') }))).toBe(false);
  });

  it('ends by insufficient material after a capture', () => {
    const position = pos(boardWith({ e1: W('K'), b5: W('B'), e8: B('K'), d7: B('B') }), 'white');
    const game = makeMove(gameFrom(position), mv('b5', 'd7'));
    expect(game.history[0]!.captured).toBe('B');
    expect(game.history[0]!.notation).toBe('Bxd7+');
    expect(game.result).toEqual({ winner: null, reason: 'insufficient' });
  });
});

describe('SAN disambiguation', () => {
  it('uses file, rank, or both when same-type pieces can reach the same square', () => {
    const knights = pos(boardWith({ e1: W('K'), b1: W('N'), f1: W('N'), e8: B('K') }));
    expect(makeMove(gameFrom(knights), mv('b1', 'd2')).history[0]!.notation).toBe('Nbd2');
    expect(makeMove(gameFrom(knights), mv('f1', 'd2')).history[0]!.notation).toBe('Nfd2');
    const rooks = pos(boardWith({ h1: W('K'), a1: W('R'), a3: W('R'), e8: B('K') }));
    expect(makeMove(gameFrom(rooks), mv('a1', 'a2')).history[0]!.notation).toBe('R1a2');
    expect(makeMove(gameFrom(rooks), mv('a3', 'a2')).history[0]!.notation).toBe('R3a2');
    const three = pos(boardWith({ e1: W('K'), a4: W('Q'), a1: W('Q'), h4: W('Q'), b8: B('K') }));
    expect(makeMove(gameFrom(three), mv('a4', 'd4')).history[0]!.notation).toBe('Qa4d4');
    expect(makeMove(gameFrom(three), mv('h4', 'd4')).history[0]!.notation).toBe('Qhd4');
    expect(makeMove(gameFrom(three), mv('a1', 'd4')).history[0]!.notation).toBe('Q1d4');
  });

  it('ignores pinned same-type pieces when disambiguating SAN', () => {
    const position = pos(boardWith({ e1: W('K'), e2: W('N'), b1: W('N'), e8: B('R'), h8: B('K') }), 'white');
    expect(legalMoves(position).some(m => m.from === sq('e2'))).toBe(false);
    const game = makeMove(gameFrom(position), mv('b1', 'c3'));
    expect(game.history[0]!.notation).toBe('Nc3');
  });

  it('writes pawn captures and piece captures with x', () => {
    const position = pos(boardWith({ e1: W('K'), e4: W('P'), d5: B('P'), g1: W('N'), f3: B('P'), e8: B('K') }));
    expect(makeMove(gameFrom(position), mv('e4', 'd5')).history[0]!.notation).toBe('exd5');
    expect(makeMove(gameFrom(position), mv('g1', 'f3')).history[0]!.notation).toBe('Nxf3');
  });
});

describe('resign, draw agreement and undo', () => {
  it('resigns, cancels only the result on undo, then undoes moves normally', () => {
    const game = makeMove(newGame(), mv('e2', 'e4'));
    const resigned = resign(game, 'white');
    expect(resigned.result).toEqual({ winner: 'black', reason: 'resign' });
    expect(resigned.position).toBe(game.position);
    expect(resigned.history).toBe(game.history);
    const cancelled = undoMove(resigned);
    expect(cancelled.result).toBeNull();
    expect(cancelled.position).toBe(game.position);
    expect(cancelled.history).toBe(game.history);
    const popped = undoMove(cancelled);
    expect(popped).toEqual(newGame());
    expect(undoMove(newGame())).toEqual(newGame());
    const defaultResigner = resign(game);
    expect(defaultResigner.result).toEqual({ winner: 'white', reason: 'resign' });
    const afterBlack = makeMove(game, mv('e7', 'e5'));
    expect(resign(afterBlack).result).toEqual({ winner: 'black', reason: 'resign' });
    expect(resign(afterBlack, 'black').result).toEqual({ winner: 'white', reason: 'resign' });
    const resignedOnStart = resign(newGame(), 'white');
    expect(undoMove(resignedOnStart).result).toBeNull();
    expect(undoMove(resignedOnStart).history).toEqual([]);
  });

  it('agrees a draw and cancels it on undo', () => {
    const game = makeMove(newGame(), mv('d2', 'd4'));
    const drawn = agreeDraw(game);
    expect(drawn.result).toEqual({ winner: null, reason: 'draw-agreement' });
    expect(drawn.position).toBe(game.position);
    const cancelled = undoMove(drawn);
    expect(cancelled.result).toBeNull();
    expect(cancelled.position).toBe(game.position);
    expect(cancelled.history).toHaveLength(1);
  });

  it('restores exact position, counts and turn through undo', () => {
    const first = makeMove(newGame(), mv('e2', 'e4'));
    const second = makeMove(first, mv('e7', 'e5'));
    expect(undoMove(second)).toEqual(first);
    expect(undoMove(undoMove(second))).toEqual(newGame());
  });
});

describe('random playouts', () => {
  it('keeps legal moves, undo and outcomes consistent', () => {
    for (let seed = 1; seed <= 8; seed++) {
      let game = newGame();
      let random = seed;
      for (let ply = 0; ply < 120 && !game.result; ply++) {
        const moves = legalMoves(game.position);
        expect(moves.length).toBeGreaterThan(0);
        random = (random * 1664525 + 1013904223) >>> 0;
        const move = moves[random % moves.length]!;
        const before = game;
        game = makeMove(game, move);
        expect(undoMove(game)).toEqual(before);
        expect(isInCheck(game.position, other(game.position.turn))).toBe(false);
        if (game.result) {
          expect(['checkmate', 'stalemate', 'threefold', 'fifty-move', 'insufficient']).toContain(game.result.reason);
        }
      }
    }
  });
});
