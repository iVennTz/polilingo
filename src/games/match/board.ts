// El tablero de combinar tres: repartir, intercambiar y resolver las cascadas. El azar llega siempre de afuera.
import type { Rng } from '../../engine/rng';
import { activate, specialFor } from './specials';

export const PIECES = ['basil', 'lemon', 'focaccia', 'olive', 'tile', 'shell'] as const;
export const SPECIALS = ['lineH', 'lineV', 'burst', 'wild'] as const;
export type Piece = (typeof PIECES)[number];
export type Special = (typeof SPECIALS)[number];
export interface Cell {
  piece: Piece;
  special?: Special;
}
/** Las casillas van por filas. `pieces` son las piezas con que se rellena. */
export interface Board {
  cols: number;
  rows: number;
  pieces: Piece[];
  cells: (Cell | null)[];
}
export interface Pos {
  col: number;
  row: number;
}
export type Goal = { kind: 'collect'; piece: Piece; count: number } | { kind: 'score'; points: number };
export interface Level {
  id: number;
  cols: number;
  rows: number;
  moves: number;
  pieces: Piece[];
  goals: Goal[];
}
/**
 * Un paso de cascada, en este orden: se limpian las casillas de `cleared`, nacen las de `created` (con la pieza que
 * tenían), caen las de `fallen` y entran las de `spawned`.
 */
export interface CascadeStep {
  cleared: Pos[];
  created: { at: Pos; special: Special }[];
  fallen: { from: Pos; to: Pos }[];
  spawned: { at: Pos; cell: Cell }[];
}
export interface SwapResult {
  valid: boolean;
  board: Board;
  steps: CascadeStep[];
  cleared: Partial<Record<Piece, number>>;
  score: number;
  reshuffled: boolean;
}

const SCORE_PER_CELL = 10;
/** Intentos de reparto o de mezcla antes de darse por vencido. Con los tableros de los niveles basta el primero. */
const ATTEMPTS = 200;

type Cells = (Cell | null)[];

const indexOf = (board: Board, { col, row }: Pos) => row * board.cols + col;
const posOf = (board: Board, index: number): Pos => ({ col: index % board.cols, row: Math.floor(index / board.cols) });
const inside = (board: Board, { col, row }: Pos) => col >= 0 && col < board.cols && row >= 0 && row < board.rows;

/** Los pares de casillas vecinas, cada uno una vez. */
export function adjacentPairs({ cols, rows }: Board): [Pos, Pos][] {
  const pairs: [Pos, Pos][] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (col + 1 < cols)
        pairs.push([
          { col, row },
          { col: col + 1, row },
        ]);
      if (row + 1 < rows)
        pairs.push([
          { col, row },
          { col, row: row + 1 },
        ]);
    }
  }
  return pairs;
}

type Direction = 'h' | 'v' | 'both';
/** Casillas de la misma pieza que forman una o varias líneas. `cross` es donde se cruzan. */
interface Group {
  cells: Set<number>;
  direction: Direction;
  cross?: number;
}

/** El color con que una casilla forma líneas: una comodín no tiene. */
const color = (cell: Cell | null | undefined) => (cell && cell.special !== 'wild' ? cell.piece : undefined);

/** Las líneas de tres o más piezas iguales: primero las acostadas y después las paradas. */
function findRuns(board: Board, cells: Cells): Group[] {
  const runs: Group[] = [];
  const scan = (start: number, stride: number, length: number, direction: Direction) => {
    let from = 0;
    for (let k = 1; k <= length; k += 1) {
      const own = color(cells[start + from * stride]);
      if (k < length && own !== undefined && color(cells[start + k * stride]) === own) continue;
      if (k - from >= 3) {
        runs.push({
          cells: new Set(Array.from({ length: k - from }, (_, n) => start + (from + n) * stride)),
          direction,
        });
      }
      from = k;
    }
  };
  for (let row = 0; row < board.rows; row += 1) scan(row * board.cols, 1, board.cols, 'h');
  for (let col = 0; col < board.cols; col += 1) scan(col, board.cols, board.rows, 'v');
  return runs;
}

/** Las líneas, juntando las que comparten una casilla (una L o una T). */
function findGroups(board: Board, cells: Cells): Group[] {
  let groups: Group[] = [];
  for (const run of findRuns(board, cells)) {
    const touching = groups.filter((group) => [...run.cells].some((index) => group.cells.has(index)));
    if (touching.length === 0) {
      groups.push(run);
      continue;
    }
    const joined: Group = {
      cells: new Set([run, ...touching].flatMap((group) => [...group.cells])),
      direction: 'both',
      cross: touching[0].cross ?? [...run.cells].find((index) => touching[0].cells.has(index)),
    };
    groups = [...groups.filter((group) => !touching.includes(group)), joined];
  }
  return groups;
}

/** Hay tres o más iguales en línea pasando por `at`. */
function lineThrough(board: Board, cells: Cells, at: Pos): boolean {
  const own = color(cells[indexOf(board, at)]);
  if (own === undefined) return false;
  const reach = (right: number, down: number) => {
    let n = 0;
    for (;;) {
      const next = { col: at.col + right * (n + 1), row: at.row + down * (n + 1) };
      if (!inside(board, next) || color(cells[indexOf(board, next)]) !== own) return n;
      n += 1;
    }
  };
  return reach(1, 0) + reach(-1, 0) >= 2 || reach(0, 1) + reach(0, -1) >= 2;
}

function isValidSwap(board: Board, a: Pos, b: Pos): boolean {
  if (!inside(board, a) || !inside(board, b) || Math.abs(a.col - b.col) + Math.abs(a.row - b.row) !== 1) return false;
  const first = board.cells[indexOf(board, a)];
  const second = board.cells[indexOf(board, b)];
  // Una comodín, o dos especiales entre sí, se activan sin formar línea.
  if (first?.special === 'wild' || second?.special === 'wild') return true;
  if (first?.special && second?.special) return true;
  // En un tablero asentado, una línea nueva solo puede pasar por las dos casillas cambiadas.
  const cells = swap(board, a, b);
  return lineThrough(board, cells, a) || lineThrough(board, cells, b);
}

function swap(board: Board, a: Pos, b: Pos): Cells {
  const cells = [...board.cells];
  [cells[indexOf(board, a)], cells[indexOf(board, b)]] = [cells[indexOf(board, b)], cells[indexOf(board, a)]];
  return cells;
}

export function hasValidMove(board: Board): boolean {
  return adjacentPairs(board).some(([a, b]) => isValidSwap(board, a, b));
}

/** Un tablero nuevo: cada casilla evita cerrar un trío con las dos de la izquierda o las dos de arriba. */
function deal(board: Board, rng: Rng): Cell[] {
  const { cols, rows, pieces } = board;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const cells: Cell[] = [];
    for (let i = 0; i < cols * rows; i += 1) {
      const options = pieces.filter(
        (piece) =>
          !(i % cols >= 2 && cells[i - 1].piece === piece && cells[i - 2].piece === piece) &&
          !(i >= 2 * cols && cells[i - cols].piece === piece && cells[i - 2 * cols].piece === piece),
      );
      cells.push({ piece: options[rng.int(options.length)] });
    }
    if (hasValidMove({ ...board, cells })) return cells;
  }
  throw new Error(`No sale un tablero con jugadas de ${cols} × ${rows} con ${pieces.length} piezas`);
}

export function newBoard(level: Level, rng: Rng): Board {
  const board: Board = { cols: level.cols, rows: level.rows, pieces: [...level.pieces], cells: [] };
  return { ...board, cells: deal(board, rng) };
}

/** Cada columna baja sobre sus huecos y se rellena por arriba. */
function collapse(board: Board, cells: Cells, rng: Rng): Pick<CascadeStep, 'fallen' | 'spawned'> {
  const fallen: CascadeStep['fallen'] = [];
  const spawned: CascadeStep['spawned'] = [];
  for (let col = 0; col < board.cols; col += 1) {
    let free = board.rows - 1;
    for (let row = board.rows - 1; row >= 0; row -= 1) {
      const from = { col, row };
      const cell = cells[indexOf(board, from)];
      if (!cell) continue;
      if (row !== free) {
        const to = { col, row: free };
        cells[indexOf(board, to)] = cell;
        cells[indexOf(board, from)] = null;
        fallen.push({ from, to });
      }
      free -= 1;
    }
    for (let row = free; row >= 0; row -= 1) {
      const at = { col, row };
      const cell: Cell = { piece: board.pieces[rng.int(board.pieces.length)] };
      cells[indexOf(board, at)] = cell;
      spawned.push({ at, cell });
    }
  }
  return { fallen, spawned };
}

/** Lo que hay que limpiar en un paso, y las especiales que ya se activaron. */
interface Blast {
  cleared: Set<number>;
  spent: Set<number>;
}

/** Lo que activa el intercambio mismo, con las casillas ya cambiadas de lugar. */
function swapBlast(board: Board, a: Pos, b: Pos): Blast {
  const [i, j] = [indexOf(board, a), indexOf(board, b)];
  const first = board.cells[i]!;
  const second = board.cells[j]!;
  if (first.special === 'wild' && second.special === 'wild') {
    const all = board.cells.map((_, index) => index);
    return { cleared: new Set(all), spent: new Set(all) };
  }
  if (first.special === 'wild' || second.special === 'wild') {
    const [wild, at, other] = first.special === 'wild' ? [i, a, second] : [j, b, first];
    const reached = activate(board, at, other.piece).map((p) => indexOf(board, p));
    return { cleared: new Set(reached), spent: new Set([wild]) };
  }
  // Dos especiales: las dos entran a limpiarse y la cadena las activa.
  return { cleared: new Set(first.special && second.special ? [i, j] : []), spent: new Set() };
}

/** Suma lo que limpian las especiales alcanzadas, cada una una vez. */
function chain(board: Board, { cleared, spent }: Blast) {
  // Un Set también se recorre en lo que se le agrega mientras tanto.
  for (const index of cleared) {
    if (spent.has(index) || !board.cells[index]?.special) continue;
    spent.add(index);
    for (const at of activate(board, posOf(board, index))) cleared.add(indexOf(board, at));
  }
}

/** Una especial nace en la casilla movida; si nadie movió el grupo, en el cruce o en la del medio. */
function birthplace(group: Group, moved: number[]): number {
  const sorted = [...group.cells].toSorted((a, b) => a - b);
  return moved.find((index) => group.cells.has(index)) ?? group.cross ?? sorted[Math.floor(sorted.length / 2)];
}

/** Lo que un paso limpia y las especiales que nacen en él, con la pieza de su grupo. No cambia el tablero. */
function resolve(board: Board, blast: Blast, moved: number[]) {
  const groups = findGroups(board, board.cells);
  for (const group of groups) for (const index of group.cells) blast.cleared.add(index);
  chain(board, blast);
  const born = groups.flatMap((group) => {
    const special = specialFor(
      Array.from(group.cells, (index) => posOf(board, index)),
      group.direction,
    );
    if (!special) return [];
    const index = birthplace(group, moved);
    return [{ index, cell: { piece: board.cells[index]!.piece, special } }];
  });
  return { gone: [...blast.cleared].toSorted((a, b) => a - b), born };
}

function toStep(board: Board, { gone, born }: ReturnType<typeof resolve>): Pick<CascadeStep, 'cleared' | 'created'> {
  return {
    cleared: gone.map((index) => posOf(board, index)),
    created: born.map(({ index, cell }) => ({ at: posOf(board, index), special: cell.special })),
  };
}

/** Las dos casillas de la jugada, con las piezas ya cambiadas, y primero aquella a la que se arrastró. */
function opening(board: Board, a: Pos, b: Pos) {
  const swapped: Board = { ...board, cells: swap(board, a, b) };
  return { swapped, blast: swapBlast(swapped, a, b), moved: [indexOf(board, b), indexOf(board, a)] };
}

/** El primer paso de una jugada, que no depende del azar: qué limpia y qué hace nacer. `null` si no es jugada. */
export function previewSwap(board: Board, a: Pos, b: Pos): Pick<CascadeStep, 'cleared' | 'created'> | null {
  if (!isValidSwap(board, a, b)) return null;
  const { swapped, blast, moved } = opening(board, a, b);
  return toStep(board, resolve(swapped, blast, moved));
}

/** Limpia, hace caer y rellena hasta que no quede nada por resolver. Cambia `cells`. */
function cascade(board: Board, cells: Cells, rng: Rng, first: Blast, moved: number[]) {
  const steps: CascadeStep[] = [];
  const cleared: SwapResult['cleared'] = {};
  let score = 0;
  let blast = first;
  let dragged = moved;
  for (;;) {
    const found = resolve({ ...board, cells }, blast, dragged);
    if (found.gone.length === 0) return { steps, cleared, score };
    for (const index of found.gone) {
      const { piece } = cells[index]!;
      cleared[piece] = (cleared[piece] ?? 0) + 1;
      cells[index] = null;
    }
    for (const { index, cell } of found.born) cells[index] = cell;
    score += found.gone.length * SCORE_PER_CELL * (steps.length + 1);
    steps.push({ ...toStep(board, found), ...collapse(board, cells, rng) });
    blast = { cleared: new Set(), spent: new Set() };
    dragged = [];
  }
}

/** Las mismas casillas en otro orden, sin líneas y con jugada. Si con ellas no hay arreglo, se reparte de nuevo. */
function reshuffle(board: Board, rng: Rng): Board {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const shuffled = { ...board, cells: rng.shuffle(board.cells) };
    if (findRuns(shuffled, shuffled.cells).length === 0 && hasValidMove(shuffled)) return shuffled;
  }
  return { ...board, cells: deal(board, rng) };
}

/** El resultado de lo que no es una jugada: todo queda igual. */
export function noSwap(board: Board): SwapResult {
  return { valid: false, board, steps: [], cleared: {}, score: 0, reshuffled: false };
}

export function trySwap(board: Board, a: Pos, b: Pos, rng: Rng): SwapResult {
  if (!isValidSwap(board, a, b)) return noSwap(board);
  const { swapped, blast, moved } = opening(board, a, b);
  const cells = swapped.cells;
  const { steps, cleared, score } = cascade(board, cells, rng, blast, moved);
  const settled: Board = { ...board, cells };
  const reshuffled = !hasValidMove(settled);
  return { valid: true, board: reshuffled ? reshuffle(settled, rng) : settled, steps, cleared, score, reshuffled };
}
