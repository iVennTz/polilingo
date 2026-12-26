import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../engine/rng';
import { hasValidMove, newBoard, trySwap, type Board, type Cell, type Level, type Pos, type Special } from './board';
import { activate, specialFor } from './specials';
import {
  ALL_PIECES,
  applyStep,
  cellAt,
  checkGame,
  scriptedRng,
  stuckBoard,
  swapped,
  validMoves,
  withCells,
} from './testing';

const at = (col: number, row: number): Pos => ({ col, row });
const shell: Cell = { piece: 'shell' };
const shells = (board: Board, ...positions: [number, number][]) =>
  withCells(
    board,
    positions.map(([col, row]) => [col, row, shell]),
  );
/** La misma casilla, convertida en especial. */
const special = (board: Board, col: number, row: number, kind: Special): [number, number, Cell] => [
  col,
  row,
  { ...cellAt(board, at(col, row))!, special: kind },
];
const sorted = (positions: Pos[]) => positions.toSorted((a, b) => a.row - b.row || a.col - b.col);
const row = (y: number, length = 7) => Array.from({ length }, (_, col) => at(col, y));
const column = (x: number, length = 7) => Array.from({ length }, (_, y) => at(x, y));
const stuck = stuckBoard(7, 7);

const firstStep = (board: Board, a: Pos, b: Pos) => {
  const result = trySwap(board, a, b, makeRng(1));
  expect(result.valid).toBe(true);
  return result.steps[0];
};

describe('specialFor', () => {
  it('tres no dan nada', () => {
    expect(specialFor(row(0, 3), 'h')).toBeNull();
    expect(specialFor(column(0, 3), 'v')).toBeNull();
  });

  it('cuatro en horizontal limpian columna y cuatro en vertical, fila', () => {
    expect(specialFor(row(0, 4), 'h')).toBe('lineV');
    expect(specialFor(column(0, 4), 'v')).toBe('lineH');
  });

  it('una L o una T dan ráfaga', () => {
    expect(specialFor([...row(0, 3), at(0, 1), at(0, 2)], 'both')).toBe('burst');
    expect(specialFor([...row(0, 3), at(1, 1), at(1, 2)], 'both')).toBe('burst');
  });

  it('cinco en línea dan comodín, aunque además crucen con otra', () => {
    expect(specialFor(row(0, 5), 'h')).toBe('wild');
    expect(specialFor(column(0, 6), 'v')).toBe('wild');
    expect(specialFor([...row(0, 5), at(2, 1), at(2, 2)], 'both')).toBe('wild');
  });
});

const withSpecial = (col: number, y: number, kind: Special) => withCells(stuck, [special(stuck, col, y, kind)]);

describe('activate', () => {
  it('lineH limpia su fila y lineV su columna', () => {
    expect(sorted(activate(withSpecial(2, 3, 'lineH'), at(2, 3)))).toEqual(row(3));
    expect(sorted(activate(withSpecial(2, 3, 'lineV'), at(2, 3)))).toEqual(column(2));
  });

  it('burst limpia sus vecinas sin salirse del borde', () => {
    expect(activate(withSpecial(3, 3, 'burst'), at(3, 3))).toHaveLength(9);
    expect(activate(withSpecial(3, 0, 'burst'), at(3, 0))).toHaveLength(6);
    expect(sorted(activate(withSpecial(6, 6, 'burst'), at(6, 6)))).toEqual([at(5, 5), at(6, 5), at(5, 6), at(6, 6)]);
  });

  it('wild limpia todas las de la pieza pedida, y sin pedirla las de la suya', () => {
    const board = withSpecial(0, 0, 'wild');
    const all = (piece: string) =>
      stuck.cells.flatMap((cell, i) => (cell!.piece === piece ? [at(i % 7, Math.floor(i / 7))] : []));
    expect(sorted(activate(board, at(0, 0), 'olive'))).toEqual([at(0, 0), ...all('olive')]);
    expect(sorted(activate(board, at(0, 0)))).toEqual(all('basil'));
  });

  it('una casilla sin especial solo se limpia a sí misma', () => {
    expect(activate(stuck, at(2, 2))).toEqual([at(2, 2)]);
  });
});

describe('especiales en el tablero', () => {
  const births: [string, Board, Pos, Pos, Pos[], Pos, Special][] = [
    [
      'cuatro en horizontal crean lineV',
      shells(stuck, [0, 3], [1, 3], [3, 3], [2, 4]),
      at(2, 4),
      at(2, 3),
      row(3, 4),
      at(2, 3),
      'lineV',
    ],
    [
      'cuatro en vertical crean lineH',
      shells(stuck, [3, 0], [3, 1], [3, 3], [4, 2]),
      at(4, 2),
      at(3, 2),
      column(3, 4),
      at(3, 2),
      'lineH',
    ],
    [
      'una T crea burst',
      shells(stuck, [1, 2], [3, 2], [2, 3], [2, 4], [2, 1]),
      at(2, 1),
      at(2, 2),
      [at(1, 2), at(2, 2), at(3, 2), at(2, 3), at(2, 4)],
      at(2, 2),
      'burst',
    ],
    [
      'cinco en línea crean wild',
      shells(stuck, [0, 3], [1, 3], [3, 3], [4, 3], [2, 4]),
      at(2, 4),
      at(2, 3),
      row(3, 5),
      at(2, 3),
      'wild',
    ],
  ];

  it.each(births)('%s en la casilla movida', (_, board, a, b, cleared, born, kind) => {
    for (const step of [firstStep(board, a, b), firstStep(board, b, a)]) {
      expect(step.cleared).toEqual(cleared);
      expect(step.created).toEqual([{ at: born, special: kind }]);
    }
  });

  it('en una cascada nace en la del medio del grupo', () => {
    const board = stuckBoard(5, 5);
    const start = shells(board, [0, 0], [1, 0], [2, 1]);
    const ready = withCells(start, [[2, 0, cellAt(board, at(2, 1))!]]);
    // El primer relleno cierra cuatro aceitunas en la fila de arriba, sin que nadie las haya movido.
    const result = trySwap(ready, at(2, 1), at(2, 0), scriptedRng([3, 3, 3, 0, 1, 3]));
    expect(result.steps).toHaveLength(2);
    expect(result.steps[1].cleared).toEqual(row(0, 4));
    expect(result.steps[1].created).toEqual([{ at: at(2, 0), special: 'lineV' }]);
  });

  it('cambiar una wild por una pieza limpia todas las de ese tipo', () => {
    const board = withCells(stuck, [[0, 0, { piece: 'shell', special: 'wild' }]]);
    const step = firstStep(board, at(0, 0), at(1, 0));
    const lemons = swapped(board, at(0, 0), at(1, 0)).cells.filter((cell) => cell!.piece === 'lemon').length;
    expect(step.cleared).toHaveLength(lemons + 1);
    expect(step.cleared).toContainEqual(at(1, 0));
  });

  it('cambiar una wild por una especial limpia las de su tipo y activa la especial', () => {
    const board = withCells(stuck, [[0, 0, { piece: 'shell', special: 'wild' }], special(stuck, 1, 0, 'lineH')]);
    const step = firstStep(board, at(0, 0), at(1, 0));
    // La especial, un limón, quedó en (0, 0): se lleva su fila además de los limones.
    expect(step.cleared).toEqual(expect.arrayContaining(row(0)));
    const lemons = swapped(board, at(0, 0), at(1, 0)).cells.flatMap((cell, i) =>
      cell!.piece === 'lemon' ? [at(i % 7, Math.floor(i / 7))] : [],
    );
    expect(step.cleared).toEqual(expect.arrayContaining(lemons));
    expect(step.cleared).toHaveLength(new Set([...row(0), ...lemons].map((p) => `${p.col},${p.row}`)).size);
  });

  it('cambiar dos wild limpia el tablero', () => {
    const board = withCells(stuck, [special(stuck, 0, 0, 'wild'), special(stuck, 1, 0, 'wild')]);
    expect(firstStep(board, at(0, 0), at(1, 0)).cleared).toHaveLength(49);
  });

  it('dos especiales cambiadas se activan juntas, cada una donde quedó', () => {
    const board = withCells(stuck, [special(stuck, 2, 2, 'lineH'), special(stuck, 3, 2, 'lineV')]);
    expect(firstStep(board, at(2, 2), at(3, 2)).cleared).toEqual(sorted([...column(2), ...row(2).toSpliced(2, 1)]));
  });

  it('una especial alcanzada por otra se activa en cadena, cada una una vez', () => {
    const base = shells(stuck, [0, 3], [1, 3], [2, 4]);
    const board = withCells(base, [
      special(base, 0, 3, 'lineH'),
      special(base, 5, 3, 'lineV'),
      special(base, 6, 3, 'lineH'),
    ]);
    const step = firstStep(board, at(2, 4), at(2, 3));
    expect(step.cleared).toEqual(sorted([...row(3), ...column(5).toSpliced(3, 1)]));
    expect(step.created).toEqual([]);
  });

  it('cambiar una wild, o dos especiales, es jugada aunque no forme línea', () => {
    expect(hasValidMove(withCells(stuck, [special(stuck, 3, 3, 'wild')]))).toBe(true);
    expect(hasValidMove(withCells(stuck, [special(stuck, 3, 3, 'burst'), special(stuck, 3, 4, 'burst')]))).toBe(true);
    expect(hasValidMove(withCells(stuck, [special(stuck, 3, 3, 'burst'), special(stuck, 5, 3, 'burst')]))).toBe(false);
  });

  it('una especial con una pieza cualquiera necesita formar línea', () => {
    const board = withCells(stuck, [special(stuck, 2, 2, 'lineH')]);
    expect(trySwap(board, at(2, 2), at(3, 2), makeRng(1)).valid).toBe(false);
  });

  it('una wild no tiene color: no completa una línea', () => {
    const base = shells(stuck, [0, 3], [1, 3], [2, 4]);
    const board = withCells(base, [special(base, 1, 3, 'wild')]);
    expect(trySwap(board, at(2, 4), at(2, 3), makeRng(1)).valid).toBe(false);
  });
});

// Simulan muchas partidas: con el computador ocupado pasan de los 5 s por defecto.
describe('propiedades con especiales', { timeout: 60_000 }, () => {
  const level: Level = { id: 1, cols: 7, rows: 8, moves: 20, pieces: ALL_PIECES, goals: [] };
  const extras = fc.array(
    fc.record({ index: fc.nat(55), kind: fc.constantFrom<Special>('lineH', 'lineV', 'burst', 'wild') }),
    { maxLength: 8 },
  );
  const sprinkle = (seed: number, changes: { index: number; kind: Special }[]) => {
    const board = newBoard(level, makeRng(seed));
    return withCells(
      board,
      changes.map(({ index, kind }) => special(board, index % 7, Math.floor(index / 7), kind)),
    );
  };

  it('se mantienen con especiales repartidas por el tablero', async () => {
    await fc.assert(
      fc.property(fc.integer(), extras, fc.array(fc.nat(), { maxLength: 8 }), (seed, changes, picks) => {
        checkGame(sprinkle(seed, changes), seed, picks);
      }),
      { numRuns: 60 },
    );
  });

  it('los pasos siguen llegando al tablero final', async () => {
    await fc.assert(
      fc.property(fc.integer(), extras, fc.nat(), (seed, changes, pick) => {
        const board = sprinkle(seed, changes);
        const moves = validMoves(board);
        const [a, b] = moves[pick % moves.length];
        const result = trySwap(board, a, b, makeRng(seed));
        fc.pre(!result.reshuffled);
        expect(result.steps.reduce(applyStep, swapped(board, a, b))).toEqual(result.board);
      }),
      { numRuns: 100 },
    );
  });
});
