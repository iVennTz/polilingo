// El jugador automático de las pruebas y de la simulación. De cada jugada mira solo el primer paso.
import { adjacentPairs, previewSwap, type Board, type CascadeStep, type Goal, type Pos } from './board';
import { goalTarget, playSwap, startLevel } from './levels';

const same = (p: Pos, q: Pos) => p.col === q.col && p.row === q.row;

/** Cuánto acerca a los objetivos el primer paso de una jugada; sin objetivos pendientes, cuánto limpia. */
type FirstStep = Pick<CascadeStep, 'cleared' | 'created'>;

function worth(board: Board, [a, b]: [Pos, Pos], step: FirstStep, goals: Goal[], progress: number[]): number {
  // El paso habla del tablero ya intercambiado.
  const pieces = step.cleared.map((p) => {
    const from = same(p, a) ? b : same(p, b) ? a : p;
    return board.cells[from.row * board.cols + from.col]!.piece;
  });
  let value = pieces.length + 4 * step.created.length;
  goals.forEach((goal, i) => {
    const left = goalTarget(goal) - progress[i];
    if (left <= 0) return;
    const gain = goal.kind === 'collect' ? pieces.filter((piece) => piece === goal.piece).length : pieces.length * 10;
    value += (1000 * Math.min(gain, left)) / goalTarget(goal);
  });
  return value;
}

/** La jugada que más acerca a los objetivos, o `null` si el tablero no tiene ninguna. */
export function bestMove(board: Board, goals: Goal[], progress: number[]): [Pos, Pos] | null {
  let best: [Pos, Pos] | null = null;
  let bestValue = 0;
  for (const move of adjacentPairs(board)) {
    const step = previewSwap(board, ...move);
    if (!step) continue;
    const value = worth(board, move, step, goals, progress);
    if (value > bestValue) [best, bestValue] = [move, value];
  }
  return best;
}

export function playLevel(n: number, seed: number): { won: boolean; movesUsed: number; progress: number[] } {
  let saved = startLevel(n, seed);
  for (;;) {
    const move = bestMove(saved.board, saved.level.goals, saved.progress);
    const turn = move && playSwap(saved, ...move);
    if (turn) saved = turn.saved;
    if (!turn || turn.outcome !== 'playing') {
      return { won: turn?.outcome === 'won', movesUsed: saved.level.moves - saved.movesLeft, progress: saved.progress };
    }
  }
}
