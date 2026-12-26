// Las piezas especiales: cuándo nace cada una y qué limpia al activarse.
import type { Board, Piece, Pos, Special } from './board';

/** El largo de la línea seguida más larga dentro de un grupo de casillas. */
function longestLine(group: Pos[]): number {
  const taken = new Set(group.map(({ col, row }) => `${col},${row}`));
  const length = ({ col, row }: Pos, right: number, down: number) => {
    let n = 1;
    while (taken.has(`${col + n * right},${row + n * down}`)) n += 1;
    return n;
  };
  return Math.max(...group.map((from) => Math.max(length(from, 1, 0), length(from, 0, 1))));
}

/**
 * La especial que nace de un grupo de piezas iguales. `direction` es la de sus líneas, y `both` la de las que se
 * cruzan en L o en T.
 */
export function specialFor(group: Pos[], direction: 'h' | 'v' | 'both'): Special | null {
  if (longestLine(group) >= 5) return 'wild';
  if (direction === 'both') return 'burst';
  if (group.length < 4) return null;
  // Cuatro acostadas limpian la columna; cuatro paradas, la fila.
  return direction === 'h' ? 'lineV' : 'lineH';
}

/**
 * Las casillas que limpia la especial de `at`, incluida la propia. A una comodín se le puede decir qué pieza limpiar;
 * sin eso (cuando la alcanza otra especial) limpia las de la suya.
 */
export function activate(board: Board, at: Pos, target?: Piece): Pos[] {
  const all = board.cells.map((cell, i) => ({ cell, col: i % board.cols, row: Math.floor(i / board.cols) }));
  const cell = board.cells[at.row * board.cols + at.col];
  const own = (p: Pos) => p.col === at.col && p.row === at.row;
  const reached: Record<Special, (p: (typeof all)[number]) => boolean> = {
    lineH: (p) => p.row === at.row,
    lineV: (p) => p.col === at.col,
    burst: (p) => Math.abs(p.col - at.col) <= 1 && Math.abs(p.row - at.row) <= 1,
    wild: (p) => own(p) || p.cell?.piece === (target ?? cell?.piece),
  };
  if (!cell?.special) return [at];
  return all.filter(reached[cell.special]).map(({ col, row }) => ({ col, row }));
}
