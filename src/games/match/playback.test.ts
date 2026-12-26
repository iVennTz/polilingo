import { describe, expect, it } from 'vitest';
import { makeRng } from '../../engine/rng';
import { newBoard, trySwap, type Board, type Pos } from './board';
import { levelFor } from './levels';
import { backFrames, CASCADE_MAX_MS, swapFrames } from './playback';
import { swapped, validMoves } from './testing';

const level = levelFor(12);
const total = (frames: { ms: number }[]) => frames.reduce((sum, frame) => sum + frame.ms, 0);

/** Muchas jugadas de verdad, cada una con su tablero de partida. */
function plays(count: number) {
  return Array.from({ length: count }, (_, seed) => {
    const rng = makeRng(seed + 1);
    const board: Board = newBoard(level, rng);
    const moves = validMoves(board);
    const [a, b]: [Pos, Pos] = moves[rng.int(moves.length)];
    return { board, a, b, result: trySwap(board, a, b, rng) };
  });
}

describe('los cuadros de una cascada', () => {
  it('terminan en el tablero que se guarda', { timeout: 60_000 }, () => {
    let settled = 0;
    for (const { board, a, b, result } of plays(200)) {
      if (result.reshuffled) continue;
      expect(swapFrames(board, a, b, result).at(-1)!.cells).toEqual(result.board.cells);
      settled += 1;
    }
    expect(settled).toBeGreaterThan(150);
  });

  it('empiezan con las dos piezas cambiadas, llegando cada una desde la casilla de la otra', () => {
    const [{ board, a, b, result }] = plays(1);
    const [first] = swapFrames(board, a, b, result);
    const index = ({ col, row }: Pos) => row * board.cols + col;
    expect(first.kind).toBe('swap');
    expect(first.cells).toEqual(swapped(board, a, b).cells);
    expect(first.from.get(index(a))).toEqual([b.col - a.col, b.row - a.row]);
    expect(first.from.get(index(b))).toEqual([a.col - b.col, a.row - b.row]);
  });

  it(
    'cada paso limpia y después hace caer, y toda la cascada dura 2,5 segundos como máximo',
    { timeout: 60_000 },
    () => {
      let longest = 0;
      for (const { board, a, b, result } of plays(300)) {
        const frames = swapFrames(board, a, b, result);
        expect(frames).toHaveLength(1 + 2 * result.steps.length);
        expect(total(frames)).toBeLessThanOrEqual(CASCADE_MAX_MS);
        longest = Math.max(longest, result.steps.length);
      }
      expect(longest).toBeGreaterThan(3); // que se haya medido una cascada larga de verdad
    },
  );

  it('aun con muchos pasos no pasa de 2,5 segundos', () => {
    const [{ board, a, b, result }] = plays(1);
    const long = { ...result, steps: Array.from({ length: 30 }, () => result.steps[0]) };
    expect(total(swapFrames(board, a, b, long))).toBeLessThanOrEqual(CASCADE_MAX_MS);
  });

  it('las que entran vienen desde arriba del tablero', () => {
    const [{ board, a, b, result }] = plays(1);
    const fall = swapFrames(board, a, b, result)[2];
    for (const { at } of result.steps[0].spawned) {
      const [, rows] = fall.from.get(at.row * board.cols + at.col)!;
      expect(at.row + rows).toBeLessThan(0);
    }
  });

  it('una jugada que no junta nada va y vuelve', () => {
    const [{ board, a, b }] = plays(1);
    const frames = backFrames(board, a, b);
    expect(frames.map((frame) => frame.cells)).toEqual([swapped(board, a, b).cells, board.cells]);
  });
});
