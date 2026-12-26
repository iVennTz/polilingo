import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { parseRoute, type Route } from '../../app/router';
import { gameContent, playerState } from '../../test/games';
import { renderApp } from '../../test/render';
import '../../styles/tokens.css';
import '../../styles/base.css';
import '../../styles/games.css';
import type { HiddenState } from './hidden';

const HIDDEN: Route = { name: 'game', game: 'hidden' };

afterEach(() => page.viewport(414, 896));

const puzzle = (over: Partial<HiddenState> = {}): HiddenState => ({
  itemId: 'u01-w03',
  answer: 'gatto',
  hintEs: 'gato',
  guessed: [],
  misses: 0,
  status: 'playing',
  ...over,
});
const playing = (over: Partial<HiddenState> = {}, moves = 10) =>
  playerState({
    wallet: { moves },
    memory: ['u01-w01', 'u01-w02', 'u01-w03'],
    games: { hidden: { active: puzzle(over), solved: 0 } },
  });

const render = (state: ReturnType<typeof playerState>) => renderApp({ state, route: HIDDEN, content: gameContent });
type Screen = Awaited<ReturnType<typeof renderApp>>['screen'];
const keys = (screen: Screen) => screen.getByRole('group', { name: 'Letras' }).getByRole('button').elements();
const key = (screen: Screen, letter: string) => screen.getByRole('button', { name: new RegExp(`^${letter}(,|$)`) });
const tiles = () => [...document.querySelectorAll('.phrase .tile')].map((tile) => tile.textContent);

test('el teclado tiene 26 teclas, de 48 px o más a 360 px de ancho', async () => {
  await page.viewport(360, 740);
  const { screen } = await render(playing());
  await expect.element(screen.getByRole('group', { name: 'Letras' })).toBeVisible();
  await document.fonts.ready;
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  expect(keys(screen).map((element) => element.textContent)).toEqual(Array.from('abcdefghijklmnopqrstuvwxyz'));
  for (const element of keys(screen)) {
    const { width, height } = element.getBoundingClientRect();
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(47.99);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

test('arriba va la pista, y la frase parte con los postigos cerrados', async () => {
  const { screen } = await render(playing());
  await expect.element(screen.getByText('En español')).toBeVisible();
  await expect.element(screen.getByText('gato', { exact: true })).toBeVisible();
  expect(tiles()).toEqual(['', '', '', '', '']);
  await expect
    .element(screen.getByText('Frase de 5 letras: oculta, oculta, oculta, oculta, oculta.'))
    .toBeInTheDocument();
});

test('una letra acertada abre sus postigos y queda marcada con un signo', async () => {
  const { screen, state } = await render(playing());
  await userEvent.click(key(screen, 't'));
  expect(tiles()).toEqual(['', '', 't', 't', '']);
  await expect.element(screen.getByRole('status')).toMatchTextContent('La «t» está 2 veces.');
  const used = screen.getByRole('button', { name: 't, acertada' });
  await expect.element(used).toBeDisabled();
  expect(used.element().querySelector('svg')).not.toBeNull();
  expect(state().games.hidden.active!.guessed).toEqual(['t']);
});

test('una letra que no está queda tachada y cuenta un error', async () => {
  const { screen } = await render(playing());
  await userEvent.click(key(screen, 'z'));
  const used = screen.getByRole('button', { name: 'z, no está' });
  await expect.element(used).toBeDisabled();
  expect(getComputedStyle(used.element()).textDecorationLine).toBe('line-through');
  await expect.element(screen.getByRole('status')).toMatchTextContent('La «z» no está.');
  await expect.element(screen.getByText('Errores: 1 de 6')).toBeVisible();
});

test('también se juega con el teclado del computador', async () => {
  const { state } = await render(playing());
  await userEvent.keyboard('g');
  await expect.poll(() => state().games.hidden.active!.guessed).toEqual(['g']);
});

test('una palabra no se corta entre líneas, ni a 360 px', async () => {
  await page.viewport(360, 740);
  const answer = 'buongiorno arrivederci';
  await render(playing({ answer, hintEs: 'buenos días, hasta luego', guessed: Array.from('buongiorno') }));
  await expect.poll(() => document.querySelectorAll('.phrase .word').length).toBe(2);
  await document.fonts.ready;
  await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  for (const word of document.querySelectorAll('.phrase .word')) {
    const tops = new Set(
      [...word.querySelectorAll('.tile')].map((tile) => Math.round(tile.getBoundingClientRect().top)),
    );
    expect(tops.size).toBe(1);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});

test('al sexto error muestra la respuesta y su traducción', async () => {
  const { screen, state } = await render(playing({ guessed: Array.from('bcdef'), misses: 5 }));
  await userEvent.click(key(screen, 'h'));
  await expect.element(screen.getByText('La respuesta era')).toBeVisible();
  await expect.element(screen.getByText('gatto', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('gato', { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('group', { name: 'Letras' })).not.toBeInTheDocument();
  expect(state().games.hidden.active!.status).toBe('lost');
  expect(state().wallet.materials).toEqual({});
});

test('ganar paga una vez y ofrece otra frase; volver a entrar muestra lo mismo sin pagar de nuevo', async () => {
  const first = await render(playing({ guessed: Array.from('gat') }));
  await userEvent.click(key(first.screen, 'o'));
  await expect.element(first.screen.getByRole('status')).toMatchTextContent('Ganaste 2 de pintura.');
  const saved = first.state();
  expect(saved.wallet.materials).toEqual({ paint: 2 });
  await first.screen.unmount();
  const { screen, state } = await render(saved);
  await expect.element(screen.getByRole('status')).toMatchTextContent('Ganaste 2 de pintura.');
  expect(state().wallet).toEqual(saved.wallet);
  await userEvent.click(screen.getByRole('button', { name: 'Otra frase (2 movimientos)' }));
  await expect.poll(() => state().games.hidden.active!.status).toBe('playing');
  expect(state().wallet.moves).toBe(8);
});

test('la primera vez explica el juego y lo que cuesta, y empieza al pedirlo', async () => {
  const start = playerState({ wallet: { moves: 10 }, memory: ['u01-w01', 'u01-w02'] });
  const { screen, state } = await render(start);
  await expect.element(screen.getByText('Cada frase usa 2 movimientos. Tienes 10.')).toBeVisible();
  expect(state().wallet.moves).toBe(10);
  await userEvent.click(screen.getByRole('button', { name: 'Empezar' }));
  await expect.element(screen.getByRole('group', { name: 'Letras' })).toBeVisible();
  expect(state().wallet.moves).toBe(8);
});

test('salir y volver a entrar no cambia la frase que toca', async () => {
  const start = playerState({ wallet: { moves: 10 }, memory: ['u01-w01', 'u01-w02', 'u01-w03', 'u01-w05'] });
  const deal = async () => {
    const { screen, state } = await render(start);
    await userEvent.click(screen.getByRole('button', { name: 'Empezar' }));
    await expect.poll(() => state().games.hidden.active).not.toBeNull();
    const { itemId } = state().games.hidden.active!;
    await screen.unmount();
    return itemId;
  };
  const first = await deal();
  expect([await deal(), await deal()]).toEqual([first, first]);
});

test('sin vocabulario lo explica y lleva a estudiar', async () => {
  const { screen } = await render(playerState({ wallet: { moves: 10 } }));
  await expect.element(screen.getByText(/Las frases salen de lo que ya viste/)).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Empezar' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Hacer una lección' }));
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});

test('sin movimientos ofrece estudiar, al empezar y al pedir otra frase', async () => {
  const none = await render(playerState({ wallet: { moves: 1 }, memory: ['u01-w01'] }));
  await expect.element(none.screen.getByText('Te faltan movimientos')).toBeVisible();
  await expect.element(none.screen.getByRole('button', { name: 'Empezar' })).not.toBeInTheDocument();
  await none.screen.unmount();
  const { screen } = await render(playing({ status: 'lost', misses: 6 }, 0));
  await expect.element(screen.getByRole('button', { name: 'Hacer una lección' })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: /Otra frase/ })).not.toBeInTheDocument();
});

test('con una frase a medias y sin movimientos se puede terminar', async () => {
  const { screen, state } = await render(playing({}, 0));
  await userEvent.click(key(screen, 'g'));
  expect(state().games.hidden.active!.guessed).toEqual(['g']);
});
