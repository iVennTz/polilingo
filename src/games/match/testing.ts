// Ayudas para las pruebas del tablero: armarlo a mano y comprobar lo que siempre debe cumplir.
import { expect } from 'vitest';
import { makeRng, type Rng } from '../../engine/rng';
import {
  adjacentPairs,
  hasValidMove,
  previewSwap,
  trySwap,
  type Board,
  type CascadeStep,
  type Cell,
  type Piece,
  type Pos,
} from './board';

export const ALL_PIECES: Piece[] = ['basil', 'lemon', 'focaccia', 'olive', 'tile', 'shell'];

const LETTERS: Record<string, Piece> = { B: 'basil', L: 'lemon', F: 'focaccia', O: 'olive', T: 'tile', S: 'shell' };

/** Un tablero escrito por filas, una letra por casilla. */
export function boardOf(rows: string[], pieces: Piece[] = ALL_PIECES): Board {
  return {
    cols: rows[0].length,
    rows: rows.length,
    pieces,
    cells: rows.flatMap((row) => Array.from(row, (letter): Cell => ({ piece: LETTERS[letter] }))),
  };
}

/**
 * Sin ninguna jugada posible: la casilla (col, fila) lleva la pieza `(col + 2 * fila) % 5`. Nunca usa la concha, que
 * queda libre para armar jugadas encima sin tríos de casualidad.
 */
export function stuckBoard(cols: number, rows: number): Board {
  const cells = Array.from({ length: cols * rows }, (_, i): Cell => {
    return { piece: ALL_PIECES[((i % cols) + 2 * Math.floor(i / cols)) % 5] };
  });
  return { cols, rows, pieces: ALL_PIECES, cells };
}

export function cellAt(board: Board, { col, row }: Pos): Cell | null {
  return board.cells[row * board.cols + col];
}

export function withCells(board: Board, changes: [col: number, row: number, cell: Cell][]): Board {
  const cells = [...board.cells];
  for (const [col, row, cell] of changes) cells[row * board.cols + col] = cell;
  return { ...board, cells };
}

export function swapped(board: Board, a: Pos, b: Pos): Board {
  const first = cellAt(board, a)!;
  const second = cellAt(board, b)!;
  return withCells(board, [
    [a.col, a.row, second],
    [b.col, b.row, first],
  ]);
}

/** El tablero después de un paso de cascada, hecho solo con lo que el paso dice. */
export function applyStep(board: Board, step: CascadeStep): Board {
  const index = ({ col, row }: Pos) => row * board.cols + col;
  const cells = [...board.cells];
  for (const at of step.cleared) cells[index(at)] = null;
  // La especial nace con la pieza que había en su casilla.
  for (const { at, special } of step.created) cells[index(at)] = { piece: cellAt(board, at)!.piece, special };
  for (const { from, to } of step.fallen) {
    cells[index(to)] = cells[index(from)];
    cells[index(from)] = null;
  }
  for (const { at, cell } of step.spawned) cells[index(at)] = cell;
  return { ...board, cells };
}

/** Hay tres piezas iguales en línea. Las comodín no tienen color y no forman líneas. */
export function hasLine(board: Board): boolean {
  const piece = (col: number, row: number) => {
    if (col >= board.cols || row >= board.rows) return null;
    const cell = board.cells[row * board.cols + col];
    return !cell || cell.special === 'wild' ? null : cell.piece;
  };
  return board.cells.some((_, i) => {
    const col = i % board.cols;
    const row = Math.floor(i / board.cols);
    const own = piece(col, row);
    if (own === null) return false;
    return (
      (own === piece(col + 1, row) && own === piece(col + 2, row)) ||
      (own === piece(col, row + 1) && own === piece(col, row + 2))
    );
  });
}

/** Un azar cuyos enteros están escritos de antemano; con ellos se rellena el tablero. */
export function scriptedRng(ints: number[]): Rng {
  const queue = [...ints];
  return {
    ...makeRng(1),
    int: () => {
      const next = queue.shift();
      if (next === undefined) throw new Error('Se acabaron los números escritos');
      return next;
    },
  };
}

export const validMoves = (board: Board) => adjacentPairs(board).filter(([a, b]) => previewSwap(board, a, b));

/** Las propiedades de una partida: cada `pick` elige una de las jugadas válidas del momento. */
export function checkGame(start: Board, seed: number, picks: number[]) {
  const rng = makeRng(seed);
  let board = start;
  for (const pick of picks) {
    const moves = validMoves(board);
    const [a, b] = moves[pick % moves.length];
    const result = trySwap(board, a, b, rng);
    board = result.board;
    expect(board.cells).toHaveLength(board.cols * board.rows);
    expect(board.cells.every((cell) => cell !== null)).toBe(true);
    expect(hasLine(board)).toBe(false);
    expect(hasValidMove(board)).toBe(true);
    const total = Object.values(result.cleared).reduce((sum, count) => sum + count, 0);
    expect(total).toBe(result.steps.reduce((sum, step) => sum + step.cleared.length, 0));
    expect(result.score).toBe(result.steps.reduce((sum, step, i) => sum + step.cleared.length * 10 * (i + 1), 0));
  }
}
