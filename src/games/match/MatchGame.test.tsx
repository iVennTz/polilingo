import { afterEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { gameContent, playerState } from '../../test/games';
import { renderApp } from '../../test/render';
import { parseRoute, type Route } from '../../app/router';
import '../../styles/tokens.css';
import '../../styles/base.css';
import '../../styles/games.css';
import { adjacentPairs, previewSwap, type Board, type Pos } from './board';
import { goalTarget, playSwap, quizReward, startLevel, type SavedLevel } from './levels';
import { boardOf, stuckBoard, withCells } from './testing';

const MATCH: Route = { name: 'game', game: 'match' };

afterEach(async () => {
  vi.restoreAllMocks();
  await page.viewport(414, 896);
});

const level1 = startLevel(1, 11);
const playing = (saved: SavedLevel, moves = 30) =>
  playerState({
    wallet: { moves },
    games: { match: { level: saved.level.id, active: saved, quiz: null, last: null } },
  });

const validMoves = (board: Board) => adjacentPairs(board).filter(([a, b]) => previewSwap(board, a, b));
const invalidMove = (board: Board) => adjacentPairs(board).find(([a, b]) => !previewSwap(board, a, b))!;

type Screen = Awaited<ReturnType<typeof renderApp>>['screen'];
const cellsOf = (screen: Screen) => screen.getByRole('group', { name: 'Tablero' }).getByRole('button').elements();
const cell = (screen: Screen, { col, row }: Pos, cols = 7) => {
  const element = cellsOf(screen)[row * cols + col];
  if (!(element instanceof HTMLButtonElement)) throw new Error(`No hay casilla en ${col}, ${row}`);
  return element;
};
/** Lo que se ve en cada casilla: la pieza y su especial. */
const seen = (screen: Screen) =>
  cellsOf(screen).map((element) => {
    const icon = element.querySelector('svg')!;
    return `${icon.getAttribute('data-piece')} ${icon.getAttribute('data-special') ?? ''}`;
  });
const stored = (board: Board) =>
  board.cells.map((c) => `${c!.special === 'wild' ? 'wild' : c!.piece} ${c!.special ?? ''}`);
const tap = async (screen: Screen, [a, b]: [Pos, Pos], cols = 7) => {
  await userEvent.click(cell(screen, a, cols));
  await userEvent.click(cell(screen, b, cols));
};
/** Ya no queda ninguna pieza moviéndose. */
const settled = (screen: Screen) =>
  expect
    .poll(() => screen.getByRole('group', { name: 'Tablero' }).element().getAttribute('data-busy'), { timeout: 10_000 })
    .toBe('false');

test('sin partida guardada empieza el nivel, gratis', async () => {
  const { screen, state } = await renderApp({ state: playerState({ wallet: { moves: 7 } }), route: MATCH });
  await expect.element(screen.getByRole('group', { name: 'Tablero' })).toBeVisible();
  expect(cellsOf(screen)).toHaveLength(56);
  await expect.element(screen.getByText('Nivel 1', { exact: true })).toBeVisible();
  expect(state().games.match.active).not.toBeNull();
  expect(state().wallet.moves).toBe(7);
  expect(seen(screen)).toEqual(stored(state().games.match.active!.board));
});

test('cada casilla dice qué pieza es y dónde está', async () => {
  const { screen } = await renderApp({ state: playing(level1), route: MATCH });
  const names = cellsOf(screen).map((element) => element.getAttribute('aria-label'));
  for (const name of names)
    expect(name).toMatch(/^(Albahaca|Limón|Focaccia|Aceituna|Azulejo|Concha), fila \d, columna \d$/);
  expect(names[8]).toContain('fila 2, columna 2');
});

test('tocar dos vecinas hace la jugada, cobra un movimiento y deja a la vista el tablero guardado', async () => {
  const [move] = validMoves(level1.board);
  const expected = playSwap(level1, ...move).saved;
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  await tap(screen, move);
  await expect.poll(() => state().wallet.moves).toBe(29);
  expect(state().games.match.active).toEqual(expected);
  await settled(screen);
  expect(seen(screen)).toEqual(stored(expected.board));
  await expect.element(screen.getByText('Jugadas: 19')).toBeVisible();
});

test('deslizar una pieza hace la misma jugada que tocar las dos', async () => {
  const [move] = validMoves(level1.board);
  const expected = playSwap(level1, ...move).saved;
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  await userEvent.dragAndDrop(cell(screen, move[0]), cell(screen, move[1]));
  await expect.poll(() => state().wallet.moves).toBe(29);
  expect(state().games.match.active).toEqual(expected);
  await settled(screen);
  expect(state().wallet.moves).toBe(29); // el toque que sigue al arrastre no juega de nuevo
  expect(cellsOf(screen).some((element) => element.getAttribute('aria-pressed') === 'true')).toBe(false);
});

test('una jugada que no junta nada vuelve a su lugar y no cobra', async () => {
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  await tap(screen, invalidMove(level1.board));
  await expect.element(screen.getByRole('status')).toMatchTextContent('Ahí no se juntan tres');
  await settled(screen);
  expect(state().wallet.moves).toBe(30);
  expect(seen(screen)).toEqual(stored(level1.board));
});

test('un toque mientras caen las piezas se ignora y no cobra', async () => {
  const [move] = validMoves(level1.board);
  const next = playSwap(level1, ...move).saved;
  const [second] = validMoves(next.board);
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  await tap(screen, move);
  const board = screen.getByRole('group', { name: 'Tablero' }).element();
  expect(board.getAttribute('data-busy')).toBe('true');
  cell(screen, second[0]).click();
  cell(screen, second[1]).click();
  await settled(screen);
  expect(state().wallet.moves).toBe(29);
  expect(state().games.match.active).toEqual(next);
  expect(cellsOf(screen).some((element) => element.getAttribute('aria-pressed') === 'true')).toBe(false);
});

test('se puede jugar con el teclado', async () => {
  const [move] = validMoves(level1.board);
  const [a, b] = move;
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  cell(screen, a).focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(cell(screen, a)).toHaveAttribute('aria-pressed', 'true');
  await userEvent.keyboard(b.col > a.col ? '{ArrowRight}' : '{ArrowDown}');
  expect(document.activeElement).toBe(cell(screen, b));
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => state().wallet.moves).toBe(29);
});

test('solo una casilla entra en el orden del tabulador', async () => {
  const { screen } = await renderApp({ state: playing(level1), route: MATCH });
  expect(cellsOf(screen).filter((element) => element.getAttribute('tabindex') === '0')).toHaveLength(1);
});

test('al volver a entrar a mitad de una cascada se ve el tablero guardado, sin cobrar de nuevo', async () => {
  const [move] = validMoves(level1.board);
  const first = await renderApp({ state: playing(level1), route: MATCH });
  await tap(first.screen, move);
  const saved = first.state();
  await first.screen.unmount();
  const { screen, state } = await renderApp({ state: saved, route: MATCH });
  await settled(screen);
  expect(seen(screen)).toEqual(stored(saved.games.match.active!.board));
  expect(state()).toEqual(saved);
});

test('sin movimientos lo dice, no cobra y lleva a estudiar', async () => {
  const [move] = validMoves(level1.board);
  const { screen, state } = await renderApp({ state: playing(level1, 0), route: MATCH });
  await expect.element(screen.getByText('Te quedaste sin movimientos')).toBeVisible();
  await tap(screen, move);
  expect(state().games.match.active).toEqual(level1);
  await userEvent.click(screen.getByRole('button', { name: 'Hacer una lección' }));
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});

/** Un tablero chico con una sola jugada, y un azar con el que queda sin salida. */
function aboutToReshuffle() {
  const shell = { piece: 'shell' as const };
  const board = withCells(stuckBoard(5, 5), [
    [0, 0, shell],
    [1, 0, shell],
    [2, 1, shell],
  ]);
  const move: [Pos, Pos] = [
    { col: 2, row: 1 },
    { col: 2, row: 0 },
  ];
  const base: SavedLevel = { ...level1, level: { ...level1.level, cols: 5, rows: 5 }, board };
  for (let rngState = 1; rngState < 2000; rngState += 1) {
    const saved = { ...base, rngState };
    if (playSwap(saved, ...move).result.reshuffled) return { saved, move };
  }
  throw new Error('Ningún azar deja el tablero sin salida');
}

test('cuando el tablero se mezcla, lo avisa', async () => {
  const { saved, move } = aboutToReshuffle();
  const { screen, state } = await renderApp({ state: playing(saved), route: MATCH });
  await tap(screen, move, 5);
  await expect.element(screen.getByRole('status')).toMatchTextContent('el tablero se mezcló');
  await settled(screen);
  expect(seen(screen)).toEqual(stored(state().games.match.active!.board));
});

test('con movimiento reducido las piezas no caen: el tablero queda de una vez', async () => {
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query.includes('reduced-motion') ? Object.defineProperty(real(query), 'matches', { value: true }) : real(query),
  );
  const [move] = validMoves(level1.board);
  const { screen, state } = await renderApp({ state: playing(level1), route: MATCH });
  await tap(screen, move);
  await expect.poll(() => state().wallet.moves).toBe(29);
  expect(screen.getByRole('group', { name: 'Tablero' }).element().getAttribute('data-busy')).toBe('false');
  expect(seen(screen)).toEqual(stored(state().games.match.active!.board));
});

test('a 360 px las casillas miden 48 px o más y el tablero no se sale', async () => {
  await page.viewport(360, 740);
  const { screen } = await renderApp({ state: playing(level1), route: MATCH });
  await expect.element(screen.getByRole('group', { name: 'Tablero' })).toBeVisible();
  await document.fonts.ready;
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  for (const element of cellsOf(screen)) {
    const { width, height } = element.getBoundingClientRect();
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(47.99);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

// ---- El fin del nivel ----

/** El nivel 1 a una jugada de ganarse. */
function oneMoveFromWin() {
  for (let seed = 1; seed < 500; seed += 1) {
    const start = startLevel(1, seed);
    const saved = { ...start, progress: start.level.goals.map((goal) => goalTarget(goal) - 1) };
    const move = validMoves(saved.board).find((pair) => playSwap(saved, ...pair).outcome === 'won');
    if (move) return { saved, move };
  }
  throw new Error('Ningún tablero gana con una jugada');
}

const words = ['u01-w01', 'u01-w02', 'u01-w03', 'u01-w04', 'u01-w05'];

test('al ganar se ve el premio y una pregunta; acertar suma el extra una vez y sigue el nivel 2', async () => {
  const { saved, move } = oneMoveFromWin();
  const state0 = { ...playing(saved), memory: playerState({ memory: words }).memory };
  const { screen, state } = await renderApp({ state: state0, route: MATCH, content: gameContent });
  await tap(screen, move);
  await expect.element(screen.getByRole('heading', { name: 'Nivel 1 ganado' })).toBeVisible();
  const quiz = state().games.match.quiz!;
  await expect.element(screen.getByText(`«${quiz.promptIt}»`)).toBeVisible();
  const before = { ...state().wallet.materials };
  await userEvent.click(screen.getByRole('button', { name: quiz.options[quiz.answer], exact: true }));
  await expect.element(screen.getByText(/^Bien:/)).toBeVisible();
  const [[material, amount]] = Object.entries(quizReward(1));
  expect(state().wallet.materials[material]).toBe((before[material] ?? 0) + amount);
  await userEvent.click(screen.getByRole('button', { name: 'Jugar el nivel 2' }));
  await expect.element(screen.getByText('Nivel 2', { exact: true })).toBeVisible();
  expect(state().games.match.active!.level.id).toBe(2);
});

test('fallar la pregunta muestra la correcta y no quita nada', async () => {
  const quiz = { itemId: 'u01-w03', promptIt: 'gatto', options: ['gracias', 'gato', 'por qué', 'hola'], answer: 1 };
  const last = { level: 1, won: true, reward: { paint: 6, wood: 4 } };
  const start = playerState({
    wallet: { materials: { paint: 6, wood: 4 } },
    games: { match: { level: 2, active: null, quiz, last } },
  });
  const { screen, state } = await renderApp({ state: start, route: MATCH, content: gameContent });
  // Volver a entrar a mitad de la pregunta retoma la pregunta.
  await expect.element(screen.getByText('«gatto»')).toBeVisible();
  await expect.element(screen.getByText('Ganaste 6 de pintura y 4 de madera.')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: /Jugar el nivel/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'gracias', exact: true }));
  await expect.element(screen.getByText('Significa «gato». No pierdes nada.')).toBeVisible();
  expect(state().wallet.materials).toEqual({ paint: 6, wood: 4 });
  expect(state().games.match.quiz).toBeNull();
});

test('sin jugadas en el nivel se puede intentar de nuevo', async () => {
  const [move] = validMoves(level1.board);
  const { screen, state } = await renderApp({ state: playing({ ...level1, movesLeft: 1 }), route: MATCH });
  await tap(screen, move);
  await expect.element(screen.getByRole('heading', { name: 'Se acabaron las jugadas' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
  await expect.element(screen.getByText('Jugadas: 20')).toBeVisible();
  expect(state().games.match.active!.level.id).toBe(1);
});

test('una especial se nombra por lo que hace', async () => {
  const board = boardOf(['BLFOT', 'LFOTB', 'FOTBL', 'OTBLF', 'TBLFO']);
  const special = withCells(board, [
    [0, 0, { piece: 'basil', special: 'lineH' }],
    [1, 0, { piece: 'lemon', special: 'wild' }],
  ]);
  const saved: SavedLevel = { ...level1, level: { ...level1.level, cols: 5, rows: 5 }, board: special };
  const { screen } = await renderApp({ state: playing(saved), route: MATCH });
  await expect
    .element(screen.getByRole('button', { name: 'Albahaca, limpia la fila, fila 1, columna 1' }))
    .toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Frasco comodín, fila 1, columna 2' })).toBeVisible();
});
