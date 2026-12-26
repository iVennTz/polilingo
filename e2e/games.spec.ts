// Los juegos contra lo compilado: con el dedo de verdad y recargando a mitad de camino.
import { expect, test, type Page } from '@playwright/test';
import { adjacentPairs, previewSwap, type Board, type Pos } from '../src/games/match/board';
import { goalTarget, playSwap, startLevel } from '../src/games/match/levels';
import { phoneVoice, playLesson, seedState, waitForSave } from './helpers';
import { withGames } from './scenes';

const MATCH = '/polilingo/?debug=1#/juegos/match';
const LESSON = '/polilingo/?debug=1&seed=1#/leccion/u01-l1';
const level = () => startLevel(1, 11);
const playing = () => withGames({ match: { level: 1, active: level(), quiz: null, last: null } });

// Sin voz italiana ni audios grabados: los juegos no dependen de lo que suene.
test.beforeEach(({ page }) => phoneVoice(page, 'es-CL'));

const validMoves = (board: Board) => adjacentPairs(board).filter(([a, b]) => previewSwap(board, a, b));
const app = (page: Page) => page.evaluate(() => window.__polilingo!.state());
const board = (page: Page) => page.getByRole('group', { name: 'Tablero' });
const cell = (page: Page, { col, row }: Pos) =>
  board(page)
    .getByRole('button')
    .nth(row * 7 + col);
const center = async (page: Page, at: Pos) => {
  const box = (await cell(page, at).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** Lo que se ve en cada casilla contra lo guardado. */
async function expectSavedBoard(page: Page) {
  await expect(board(page)).toHaveAttribute('data-busy', 'false');
  const shown = await board(page)
    .locator('svg')
    .evaluateAll((all) => all.map((svg) => svg.getAttribute('data-piece')));
  const { cells } = (await app(page)).games.match.active!.board;
  expect(shown).toEqual(cells.map((c) => (c!.special === 'wild' ? 'wild' : c!.piece)));
}

test('La despensa a 360 px: casillas de 48 px, deslizar con el dedo y recargar a mitad de la cascada', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await seedState(page, playing());
  await page.goto(MATCH);
  await expect(board(page)).toBeVisible();
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
  for (const piece of await board(page).getByRole('button').all()) {
    const box = (await piece.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(47.99);
  }
  // Todo el tablero cabe en la pantalla: no hay que desplazarla para jugar.
  await expect(board(page)).toBeInViewport({ ratio: 1 });

  const [a, b] = validMoves(level().board)[0];
  const [from, to] = [await center(page, a), await center(page, b)];
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', [from]);
  await touch('touchMove', [{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }]);
  await touch('touchMove', [to]);
  await touch('touchEnd', []);
  await expect.poll(async () => (await app(page)).wallet.moves).toBe(23);

  // A mitad de la cascada se recarga: el tablero es el guardado y no se cobra de nuevo.
  await waitForSave(page);
  const saved = await app(page);
  await page.reload();
  await expect(board(page)).toBeVisible();
  await page.waitForFunction(() => window.__polilingo !== undefined);
  expect(await app(page)).toEqual(saved);
  await expectSavedBoard(page);

  // La siguiente jugada, tocando.
  const [c, d] = validMoves(saved.games.match.active!.board)[0];
  await cell(page, c).tap();
  await cell(page, d).tap();
  await expect.poll(async () => (await app(page)).wallet.moves).toBe(22);
  await expectSavedBoard(page);
});

/** Recarga con lo guardado al día: nada de lo hecho se pierde ni se cobra de nuevo. */
async function reloadSaved(page: Page) {
  await waitForSave(page);
  const saved = await app(page);
  await page.reload();
  await page.waitForFunction(() => window.__polilingo !== undefined);
  await expect.poll(() => app(page)).toEqual(saved);
  return saved;
}

test('el circuito: lección, nivel ganado, ruleta y frase, recargando entre pasos', async ({ page }) => {
  test.setTimeout(150_000);
  // El nivel 1 a una jugada del final.
  const start = level();
  const almost = { ...start, progress: start.level.goals.map((goal) => goalTarget(goal) - 1) };
  const [a, b] = validMoves(almost.board).find(([from, to]) => playSwap(almost, from, to).outcome === 'won')!;
  await seedState(page, withGames({ match: { level: 1, active: almost, quiz: null, last: null } }));

  await page.goto(LESSON);
  await playLesson(page, 'right');
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.getByRole('heading', { name: 'Juegos' })).toBeVisible();
  const studied = await reloadSaved(page);
  expect(studied.wallet.moves).toBeGreaterThan(24);

  await page.getByRole('link', { name: /La despensa/ }).click();
  await cell(page, a).click();
  await cell(page, b).click();
  await expect(page.getByRole('heading', { name: 'Nivel 1 ganado' })).toBeVisible();
  const won = await reloadSaved(page);
  expect(won.wallet.moves).toBe(studied.wallet.moves - 1);
  const quiz = won.games.match.quiz!;
  await page.getByRole('button', { name: quiz.options[quiz.answer], exact: true }).click();
  await expect(page.getByRole('button', { name: 'Jugar el nivel 2' })).toBeVisible();

  await page.getByRole('button', { name: 'Juegos' }).click();
  await page.getByRole('link', { name: /Rosa de los vientos/ }).click();
  await page.getByRole('button', { name: 'Girar' }).click();
  // Se recarga a mitad de la vuelta: el premio ya está sorteado y espera.
  const spun = await reloadSaved(page);
  expect(spun.games.wheel.pending).not.toBeNull();
  await page.getByRole('button', { name: 'Recibir' }).click();
  await expect(page.getByText(/^Recibiste /)).toBeVisible();
  const claimed = await reloadSaved(page);
  expect(claimed.games.wheel.pending).toBeNull();

  await page.getByRole('button', { name: 'Juegos' }).click();
  await page.getByRole('link', { name: /Tras la persiana/ }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  const dealt = await app(page);
  expect(dealt.wallet.moves).toBe(claimed.wallet.moves - 2);
  const letter = dealt.games.hidden.active!.answer.toLowerCase().match(/[a-z]/)![0];
  await page.getByRole('button', { name: letter, exact: true }).click();
  const guessed = await reloadSaved(page);
  expect(guessed.games.hidden.active!.guessed).toEqual([letter]);
});
