import { useRef, useState, type KeyboardEvent } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { colorName, initialPosition, pieceName, squareName, type Color, type Move, type PieceKind, type Position } from './engine';
import boardImg from './assets/board.webp';
import wkImg from './assets/wk.webp';
import wqImg from './assets/wq.webp';
import wrImg from './assets/wr.webp';
import wbImg from './assets/wb.webp';
import wnImg from './assets/wn.webp';
import wpImg from './assets/wp.webp';
import bkImg from './assets/bk.webp';
import bqImg from './assets/bq.webp';
import brImg from './assets/br.webp';
import bbImg from './assets/bb.webp';
import bnImg from './assets/bn.webp';
import bpImg from './assets/bp.webp';
import './chess.css';

const initial = initialPosition();

const pieceImages: Record<Color, Record<PieceKind, string>> = {
  white: { K: wkImg, Q: wqImg, R: wrImg, B: wbImg, N: wnImg, P: wpImg },
  black: { K: bkImg, Q: bqImg, R: brImg, B: bbImg, N: bnImg, P: bpImg },
};

export function PieceIcon({ color, kind, rotated = false, className = '' }: {
  color: Color; kind: PieceKind; rotated?: boolean; className?: string;
}) {
  return <img className={`ch-piece${rotated ? ' ch-rotated' : ''}${className ? ` ${className}` : ''}`}
    src={pieceImages[color][kind]} alt="" draggable={false} />;
}

export function Board({
  position,
  flipped = false,
  selected = null,
  legal = [],
  last = null,
  checkedKing = null,
  faceToFace = false,
  onSquare,
  onCancel,
  decorative = false,
}: {
  position: Position;
  flipped?: boolean;
  selected?: number | null;
  legal?: readonly Move[];
  last?: Move | null;
  checkedKing?: number | null;
  faceToFace?: boolean;
  onSquare?: (square: number) => void;
  onCancel?: () => void;
  decorative?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const [focused, setFocused] = useState(60);
  const squares = Array.from({ length: 64 }, (_, i) => flipped ? 63 - i : i);
  const topColor: Color = flipped ? 'white' : 'black';
  const files = (flipped ? 'hgfedcba' : 'abcdefgh').split('');
  const ranks = Array.from({ length: 8 }, (_, i) => flipped ? i + 1 : 8 - i);

  const targets = new Map<number, boolean>();
  for (const move of legal) {
    const piece = position.board[move.from];
    const isEnPassant = piece?.kind === 'P' && move.from % 8 !== move.to % 8 && position.board[move.to] === null;
    const capture = position.board[move.to] !== null || isEnPassant;
    targets.set(move.to, (targets.get(move.to) ?? false) || capture);
  }

  function keydown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel?.();
      return;
    }
    const delta = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 } as Record<string, number>)[event.key];
    if (!delta) return;
    event.preventDefault();
    const visual = flipped ? 63 - focused : focused;
    const next = visual + delta;
    if (next < 0 || next > 63) return;
    if (event.key === 'ArrowLeft' && visual % 8 === 0) return;
    if (event.key === 'ArrowRight' && visual % 8 === 7) return;
    const target = flipped ? 63 - next : next;
    root.current?.querySelector<HTMLButtonElement>(`[data-square="${target}"]`)?.focus();
  }

  const className = `ch-board-shell${decorative ? ' ch-board-shell-decorative' : ''}`;
  return <VStack ref={root} className={className} role={decorative ? undefined : 'group'}
    aria-label={decorative ? undefined : 'チェス盤。矢印キーで移動、Enterで選択、Escapeで解除'}
    onKeyDown={decorative ? undefined : keydown}>
    {!decorative && <VStack className="ch-ranks" aria-hidden="true">
      {ranks.map(rank => <i key={rank}>{rank}</i>)}
    </VStack>}
    <VStack className="ch-board" style={{ backgroundImage: `url(${boardImg})` }}>
      {squares.map(square => {
        const piece = position.board[square];
        const target = targets.get(square);
        const isSelected = selected === square;
        const isLast = last !== null && (last.from === square || last.to === square);
        const isChecked = checkedKing === square;
        const rotated = faceToFace && piece?.color === topColor;
        const content = <>
          {piece && <PieceIcon color={piece.color} kind={piece.kind} rotated={rotated} />}
          {!decorative && target === false && <i className="ch-legal-dot" aria-hidden="true" />}
          {!decorative && target === true && <i className="ch-legal-capture" aria-hidden="true" />}
          {!decorative && isChecked && <i className="ch-check-badge" aria-hidden="true">チェック</i>}
        </>;
        const tileClass = `ch-square${!decorative && isSelected ? ' ch-selected' : ''}${!decorative && isLast ? ' ch-last' : ''}${!decorative && isChecked ? ' ch-checked' : ''}`;
        if (decorative) {
          return <i key={square} className={tileClass}>{content}</i>;
        }
        const label = `${squareName(square)} ${piece ? `${colorName(piece.color)}の${pieceName(piece.kind)}` : '空きマス'}${target === undefined ? '' : target ? ' 取れます' : ' 移動できます'}${isChecked ? ' チェック' : ''}`;
        return <button key={square} type="button" className={tileClass} data-square={square}
          aria-label={label} aria-pressed={isSelected} tabIndex={focused === square ? 0 : -1}
          onFocus={() => setFocused(square)} onClick={() => onSquare?.(square)}>{content}</button>;
      })}
    </VStack>
    {!decorative && <HStack className="ch-files" aria-hidden="true">
      {files.map(file => <i key={file}>{file}</i>)}
    </HStack>}
  </VStack>;
}

export default function Thumbnail({ label }: { label: string }) {
  return <section className="ch-thumbnail" role="img" aria-label={label}>
    <Board position={initial} decorative />
  </section>;
}
