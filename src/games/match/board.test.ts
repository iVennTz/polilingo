import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../engine/rng';
import { hasValidMove, newBoard, trySwap, type Board, type Level, type Piece, type Pos } from './board';
import {
  ALL_PIECES,
  applyStep,
  boardOf,
  checkGame,
  cellAt,
  hasLine,
  scriptedRng,
  stuckBoard,
  swapped,
  validMoves,
  withCells,
} from './testing';

const level: Level = { id: 1, cols: 7, rows: 8, moves: 20, pieces: ALL_PIECES.slice(0, 5), goals: [] };
const SEEDS = Array.from({ length: 200 }, (_, i) => i);

const contents = (board: Board) => board.cells.map((cell) => `${cell?.piece}:${cell?.special ?? ''}`).toSorted();

/** Las tres primeras conchas de la fila de arriba quedan a un intercambio; después de limpiarlas y rellenar, nada. */
function oneMoveFromStuck() {
  const stuck = stuckBoard(5, 5);
  const board = withCells(stuck, [
    [0, 0, { piece: 'shell' }],
    [1, 0, { piece: 'shell' }],
    [2, 0, cellAt(stuck, { col: 2, row: 1 })!],
    [2, 1, { piece: 'shell' }],
  ]);
  return { board, a: { col: 2, row: 1 }, b: { col: 2, row: 0 } };
}

/** Diez turnos desde una semilla. */
const play = () => {
  const rng = makeRng(11);
  let board = newBoard(level, rng);
  const turns = [];
  for (let turn = 0; turn < 10; turn += 1) {
    const [a, b] = validMoves(board)[0];
    const result = trySwap(board, a, b, rng);
    turns.push(result);
    board = result.board;
  }
  return turns;
};

describe('newBoard', () => {
  it('llena el tablero sin tres en línea y con al menos una jugada', () => {
    for (const seed of SEEDS) {
      const board = newBoard(level, makeRng(seed));
      expect(board.cells).toHaveLength(56);
      expect(board.cells.every((cell) => cell !== null && level.pieces.includes(cell.piece))).toBe(true);
      expect(hasLine(board)).toBe(false);
      expect(hasValidMove(board)).toBe(true);
    }
  });

  it('con la misma semilla da el mismo tablero', () => {
    expect(newBoard(level, makeRng(7))).toEqual(newBoard(level, makeRng(7)));
    expect(newBoard(level, makeRng(7))).not.toEqual(newBoard(level, makeRng(8)));
  });
});

describe('hasValidMove', () => {
  it('es falso en un tablero sin salida', () => {
    expect(hasValidMove(stuckBoard(7, 8))).toBe(false);
  });

  it('encuentra una jugada de lado y una hacia abajo', () => {
    expect(hasValidMove(boardOf(['BBLB', 'FOTS']))).toBe(true);
    expect(hasValidMove(boardOf(['BF', 'BO', 'LT', 'BS']))).toBe(true);
  });
});

describe('trySwap', () => {
  const rows = ['BBLF', 'OTBS', 'FSTO'];

  it('formar tres limpia, hace caer y rellena', () => {
    const board = boardOf(rows);
    const result = trySwap(board, { col: 2, row: 1 }, { col: 2, row: 0 }, makeRng(3));
    expect(result.valid).toBe(true);
    const [first] = result.steps;
    expect(first.cleared).toEqual([
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 2, row: 0 },
    ]);
    expect(first.spawned.map(({ at }) => at)).toEqual(first.cleared);
    expect(result.cleared.basil).toBeGreaterThanOrEqual(3);
    expect(hasLine(result.board)).toBe(false);
  });

  it('las piezas de arriba caen a los huecos', () => {
    const board = boardOf(['LFOT', 'BBLS', 'OTBS']);
    const result = trySwap(board, { col: 2, row: 2 }, { col: 2, row: 1 }, makeRng(3));
    expect(result.steps[0].fallen).toEqual([
      { from: { col: 0, row: 0 }, to: { col: 0, row: 1 } },
      { from: { col: 1, row: 0 }, to: { col: 1, row: 1 } },
      { from: { col: 2, row: 0 }, to: { col: 2, row: 1 } },
    ]);
  });

  const invalid: [string, Pos, Pos][] = [
    ['no forma nada', { col: 0, row: 1 }, { col: 1, row: 1 }],
    ['no son vecinas', { col: 0, row: 0 }, { col: 3, row: 0 }],
    ['van en diagonal', { col: 0, row: 0 }, { col: 1, row: 1 }],
    ['es la misma casilla', { col: 0, row: 0 }, { col: 0, row: 0 }],
    ['sale del tablero por un lado', { col: 3, row: 0 }, { col: 4, row: 0 }],
    ['sale del tablero por arriba', { col: 0, row: 0 }, { col: 0, row: -1 }],
  ];
  it.each(invalid)('una jugada que %s no cambia nada ni gasta azar', (_, a, b) => {
    const board = boardOf(rows);
    const rng = makeRng(5);
    const before = rng.state();
    const result = trySwap(board, a, b, rng);
    expect(result).toEqual({ valid: false, board, steps: [], cleared: {}, score: 0, reshuffled: false });
    expect(result.board).toBe(board);
    expect(rng.state()).toBe(before);
  });

  it('las cascadas siguen hasta asentarse y cada paso vale más', () => {
    const { board, a, b } = oneMoveFromStuck();
    // El primer relleno trae otras tres conchas; el segundo, las piezas del tablero sin salida.
    const result = trySwap(board, a, b, scriptedRng([5, 5, 5, 0, 1, 2]));
    expect(result.steps).toHaveLength(2);
    expect(result.cleared).toEqual({ shell: 6 });
    expect(result.score).toBe(3 * 10 + 3 * 10 * 2);
  });

  it('un tablero que queda sin salida vuelve mezclado, con las mismas piezas y especiales', () => {
    const { board, a, b } = oneMoveFromStuck();
    const special = { ...cellAt(board, { col: 4, row: 4 })!, special: 'lineH' as const };
    const result = trySwap(withCells(board, [[4, 4, special]]), a, b, scriptedRng([0, 1, 2]));
    expect(result.reshuffled).toBe(true);
    expect(result.steps).toHaveLength(1);
    expect(hasValidMove(result.board)).toBe(true);
    expect(hasLine(result.board)).toBe(false);
    expect(contents(result.board)).toEqual(contents(withCells(stuckBoard(5, 5), [[4, 4, special]])));
  });

  it('con la misma semilla y las mismas jugadas da lo mismo', () => {
    expect(play()).toEqual(play());
  });

  it('los pasos, aplicados uno a uno sobre el tablero intercambiado, llegan al final', { timeout: 60_000 }, () => {
    let cascades = 0;
    for (const seed of SEEDS) {
      const rng = makeRng(seed);
      const board = newBoard(level, rng);
      const moves = validMoves(board);
      const [a, b] = moves[rng.int(moves.length)];
      const result = trySwap(board, a, b, rng);
      if (result.reshuffled) continue;
      expect(result.steps.reduce(applyStep, swapped(board, a, b))).toEqual(result.board);
      if (result.steps.length > 1) cascades += 1;
    }
    expect(cascades).toBeGreaterThan(0);
  });
});

// Simulan muchas partidas: con el computador ocupado pasan de los 5 s por defecto.
describe('propiedades del tablero', { timeout: 60_000 }, () => {
  const pieces = fc.constantFrom<Piece[]>(ALL_PIECES.slice(0, 5), ALL_PIECES);

  it('siempre queda lleno, sin tríos, con jugada y con las cuentas cuadradas', async () => {
    await fc.assert(
      fc.property(fc.integer(), pieces, fc.array(fc.nat(), { maxLength: 12 }), (seed, used, picks) => {
        checkGame(newBoard({ ...level, pieces: used }, makeRng(seed)), seed, picks);
      }),
      { numRuns: 60 },
    );
  });
});
