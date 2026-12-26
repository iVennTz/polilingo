// Lo que se ve de una jugada: los cuadros por los que pasa el tablero hasta llegar al guardado. Aquí no se decide
// nada: la jugada ya la resolvió el motor y estos son sus pasos, uno tras otro.
import type { Board, CascadeStep, Cell, Pos, SwapResult } from './board';

export const CASCADE_MAX_MS = 2500;
const SWAP_MS = 160;
const CLEAR_MS = 180;
const FALL_MS = 300;

export interface Frame {
  kind: 'swap' | 'clear' | 'fall';
  cells: (Cell | null)[];
  /** Las casillas cuya pieza llega desde otra: a cuántas columnas y filas de distancia estaba. */
  from: Map<number, [cols: number, rows: number]>;
  /** Las que se van en este cuadro. */
  gone: Set<number>;
  /** Las especiales que aparecen en este cuadro. */
  born: Set<number>;
  ms: number;
}

const indexOf = (board: Board, { col, row }: Pos) => row * board.cols + col;
const still = { gone: new Set<number>(), born: new Set<number>() };

/** El tablero con `a` y `b` cambiadas, cada una llegando desde la casilla de la otra. */
function exchange(board: Board, cells: Frame['cells'], a: Pos, b: Pos, ms: number): Frame {
  const [i, j] = [indexOf(board, a), indexOf(board, b)];
  const next = [...cells];
  [next[i], next[j]] = [next[j], next[i]];
  return {
    ...still,
    kind: 'swap',
    cells: next,
    from: new Map([
      [i, [b.col - a.col, b.row - a.row]],
      [j, [a.col - b.col, a.row - b.row]],
    ]),
    ms,
  };
}

/** Una jugada que no junta nada: va y vuelve. */
export function backFrames(board: Board, a: Pos, b: Pos): Frame[] {
  const there = exchange(board, board.cells, a, b, SWAP_MS);
  return [there, exchange(board, there.cells, a, b, SWAP_MS)];
}

/** El tablero después de un paso: se limpian, nacen las especiales, caen las de arriba y entran las nuevas. */
function fall(board: Board, cells: Frame['cells'], step: CascadeStep, ms: number): Frame {
  const next = [...cells];
  const from: Frame['from'] = new Map();
  for (const at of step.cleared) next[indexOf(board, at)] = null;
  const born = new Set<number>();
  // La especial nace con la pieza que había en su casilla.
  for (const { at, special } of step.created) {
    const i = indexOf(board, at);
    next[i] = { piece: cells[i]!.piece, special };
    born.add(i);
  }
  // Vienen de abajo hacia arriba, así que moverlas en orden no pisa ninguna.
  for (const move of step.fallen) {
    const [i, j] = [indexOf(board, move.from), indexOf(board, move.to)];
    next[j] = next[i];
    next[i] = null;
    from.set(j, [0, move.from.row - move.to.row]);
    // Una especial recién nacida puede caer en el mismo paso: se mueve, no aparece.
    born.delete(i);
  }
  for (const { at, cell } of step.spawned) {
    next[indexOf(board, at)] = cell;
    // Las nuevas de una columna bajan juntas desde arriba del tablero.
    from.set(indexOf(board, at), [0, -step.spawned.filter((other) => other.at.col === at.col).length]);
  }
  return { kind: 'fall', cells: next, from, gone: still.gone, born, ms };
}

/** Los cuadros de una jugada válida. Toda la cascada cabe en `CASCADE_MAX_MS`: con muchos pasos, cada uno dura menos. */
export function swapFrames(board: Board, a: Pos, b: Pos, result: SwapResult): Frame[] {
  const pace = Math.min(1, (CASCADE_MAX_MS - SWAP_MS) / (result.steps.length * (CLEAR_MS + FALL_MS)));
  const frames = [exchange(board, board.cells, a, b, SWAP_MS)];
  let cells = frames[0].cells;
  for (const step of result.steps) {
    const gone = new Set(step.cleared.map((at) => indexOf(board, at)));
    frames.push({ kind: 'clear', cells, from: new Map(), gone, born: still.born, ms: Math.floor(CLEAR_MS * pace) });
    const landed = fall(board, cells, step, Math.floor(FALL_MS * pace));
    frames.push(landed);
    cells = landed.cells;
  }
  return frames;
}
