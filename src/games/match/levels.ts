// Los niveles de combinar tres: sus objetivos, la partida que se guarda y lo que paga.
import { BALANCE } from '../../engine/balance';
import { MATERIALS, type Cost } from '../../engine/materials';
import { makeRng } from '../../engine/rng';
import {
  newBoard,
  noSwap,
  PIECES,
  trySwap,
  type Board,
  type Goal,
  type Level,
  type Pos,
  type SwapResult,
} from './board';

/** Hasta este nivel el tablero usa cinco piezas; después, las seis. */
const LAST_FIVE_PIECE_LEVEL = 10;
/** Desde este nivel la dificultad no sube más. */
const HARDEST_LEVEL = 60;

/**
 * Las metas al empezar y al terminar cada tramo: niveles 1 a 10 (cinco piezas) y 11 a 60 (seis). Con ellas el jugador
 * automático gana cerca de 85 % al principio y 65 % al final; se comprueban con `npm run games:sim`.
 */
const TARGETS = {
  5: { one: [31, 34], two: [28, 30], score: [2200, 2400], mixCount: [27, 30], mixScore: [1880, 2060] },
  6: { one: [17, 20], two: [14, 16], score: [1200, 1400], mixCount: [15, 17], mixScore: [1090, 1240] },
} as const;
const KINDS = ['one', 'two', 'score', 'mix'] as const;

export interface SavedLevel {
  level: Level;
  board: Board;
  movesLeft: number;
  progress: number[];
  score: number;
  rngState: number;
}
type Outcome = 'playing' | 'won' | 'lost';

export const goalTarget = (goal: Goal) => (goal.kind === 'collect' ? goal.count : goal.points);

/** Una meta de puntos, en decenas. */
const score = (points: number): Goal => ({ kind: 'score', points: Math.round(points / 10) * 10 });

export function levelFor(n: number): Level {
  const five = n <= LAST_FIVE_PIECE_LEVEL;
  const pieces = five ? PIECES.filter((_, i) => i !== (n - 1) % PIECES.length) : [...PIECES];
  const targets = TARGETS[five ? 5 : 6];
  const [first, last] = five ? [1, LAST_FIVE_PIECE_LEVEL] : [LAST_FIVE_PIECE_LEVEL + 1, HARDEST_LEVEL];
  const climb = (Math.min(n, last) - first) / (last - first);
  const at = ([from, to]: readonly [number, number]) => Math.round(from + (to - from) * climb);
  const collect = (offset: number, count: number): Goal => ({
    kind: 'collect',
    piece: pieces[(n - 1 + offset) % pieces.length],
    count,
  });
  const goals: Record<(typeof KINDS)[number], () => Goal[]> = {
    one: () => [collect(0, at(targets.one))],
    two: () => [collect(0, at(targets.two)), collect(2, at(targets.two))],
    score: () => [score(at(targets.score))],
    mix: () => [collect(0, at(targets.mixCount)), score(at(targets.mixScore))],
  };
  return { id: n, cols: 7, rows: 8, moves: BALANCE.levelMoves, pieces, goals: goals[KINDS[(n - 1) % KINDS.length]]() };
}

export function startLevel(n: number, seed: number): SavedLevel {
  const level = levelFor(n);
  const rng = makeRng(seed);
  const board = newBoard(level, rng);
  return { level, board, movesLeft: level.moves, progress: level.goals.map(() => 0), score: 0, rngState: rng.state() };
}

function outcomeOf({ level, progress, movesLeft }: SavedLevel): Outcome {
  if (level.goals.every((goal, i) => progress[i] >= goalTarget(goal))) return 'won';
  return movesLeft > 0 ? 'playing' : 'lost';
}

/** Una jugada sobre la partida guardada. Solo una válida descuenta y avanza el azar. */
export function playSwap(s: SavedLevel, a: Pos, b: Pos): { saved: SavedLevel; result: SwapResult; outcome: Outcome } {
  const rng = makeRng(s.rngState);
  const result = outcomeOf(s) === 'playing' ? trySwap(s.board, a, b, rng) : noSwap(s.board);
  if (!result.valid) return { saved: s, result, outcome: outcomeOf(s) };
  const saved: SavedLevel = {
    ...s,
    board: result.board,
    movesLeft: s.movesLeft - 1,
    score: s.score + result.score,
    progress: s.level.goals.map((goal, i) => {
      const gain = goal.kind === 'collect' ? (result.cleared[goal.piece] ?? 0) : result.score;
      return Math.min(goalTarget(goal), s.progress[i] + gain);
    }),
    rngState: rng.state(),
  };
  return { saved, result, outcome: outcomeOf(saved) };
}

/**
 * Lo que paga el nivel `n`: 6 de un material y 4 del siguiente. Perdido, en proporción a lo logrado (el promedio de
 * los objetivos), hacia abajo y siempre al menos una unidad menos de cada uno que al ganar: 8 como máximo.
 */
export function levelReward(n: number, won: boolean, progress: number[]): Cost {
  const { goals } = levelFor(n);
  const done = goals.reduce((sum, goal, i) => sum + Math.min(1, Math.max(0, (progress[i] ?? 0) / goalTarget(goal))), 0);
  const first = Math.round(BALANCE.levelRewardBase * 0.6);
  const reward: Cost = {};
  [first, BALANCE.levelRewardBase - first].forEach((part, k) => {
    const amount = won ? part : Math.min(part - 1, Math.floor((part * done) / goals.length));
    if (amount > 0) reward[MATERIALS[(n - 1 + k) % MATERIALS.length]] = amount;
  });
  return reward;
}

/** Lo que suma acertar la pregunta del nivel `n`: algo más de su material principal. */
export function quizReward(n: number): Cost {
  return { [MATERIALS[(n - 1) % MATERIALS.length]]: BALANCE.quizBonus };
}
