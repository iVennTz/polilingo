import { expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { startLevel } from '../../games/match/levels';
import { gameContent, playerState } from '../../test/games';
import { playFirstLesson, testContent } from '../../test/helpers';
import { onboarded, renderApp } from '../../test/render';
import { reduce } from '../reducer';
import { parseRoute, type Route } from '../router';

const GAMES: Route = { name: 'games' };

test('la barra tiene Casa, Aprender, Juegos y Yo, y la de Juegos queda marcada', async () => {
  const { screen } = await renderApp({ state: playerState(), route: GAMES });
  const links = screen.getByRole('navigation').getByRole('link').elements();
  expect(links.map((link) => link.textContent)).toEqual(['Casa', 'Aprender', 'Juegos', 'Yo']);
  await expect.element(screen.getByRole('link', { name: 'Juegos' })).toHaveAttribute('aria-current', 'page');
});

test('se ven los movimientos, los giros y los cinco materiales', async () => {
  const state = playerState({ wallet: { moves: 24, spins: 1, materials: { wood: 6, tile: 3 } } });
  const { screen } = await renderApp({ state, route: GAMES });
  const stock = (label: string) => screen.getByTestId(`stock-${label}`);
  // Cada dato con su nombre y su número, y nada más.
  for (const [id, text] of [
    ['moves', 'Movimientos24'],
    ['spins', 'Giros1'],
    ['paint', 'Pintura0'],
    ['wood', 'Madera6'],
    ['fabric', 'Tela0'],
    ['plant', 'Plantas0'],
    ['tile', 'Baldosas3'],
  ])
    await expect.element(stock(id)).toHaveTextContent(text);
});

test('sin partida a medias, La despensa dice en qué nivel va y lleva a jugar', async () => {
  const { screen } = await renderApp({ state: playerState(), route: GAMES });
  const row = screen.getByRole('link', { name: /La despensa/ });
  await expect.element(row).toMatchTextContent(/Nivel 1/);
  await expect.element(row).toMatchTextContent(/Jugar/);
  await userEvent.click(row);
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'game', game: 'match' });
});

test('una partida a medias dice "Seguir"', async () => {
  const state = playerState({ games: { match: { level: 3, active: startLevel(3, 7), quiz: null, last: null } } });
  const { screen } = await renderApp({ state, route: GAMES });
  const row = screen.getByRole('link', { name: /La despensa/ });
  await expect.element(row).toMatchTextContent(/Nivel 3/);
  await expect.element(row).toMatchTextContent(/Seguir/);
});

test('una pregunta sin responder también es una partida a medias', async () => {
  const quiz = { itemId: 'u01-w01', promptIt: 'gatto', options: ['gato', 'perro', 'casa', 'mesa'], answer: 0 };
  const state = playerState({ games: { match: { level: 2, active: null, quiz, last: null } } });
  const { screen } = await renderApp({ state, route: GAMES });
  await expect.element(screen.getByRole('link', { name: /La despensa/ })).toMatchTextContent(/Seguir/);
});

test('un premio de la ruleta por recibir se avisa', async () => {
  const state = playerState({ games: { wheel: { pending: { kind: 'moves', amount: 5 } } } });
  const { screen } = await renderApp({ state, route: GAMES });
  const row = screen.getByRole('link', { name: /Rosa de los vientos/ });
  await expect.element(row).toMatchTextContent(/Tienes un premio por recibir/);
  await expect.element(row).toMatchTextContent(/Recibir/);
});

test('sin giros, la ruleta dice cómo se gana uno', async () => {
  const { screen } = await renderApp({ state: playerState(), route: GAMES });
  await expect
    .element(screen.getByRole('link', { name: /Rosa de los vientos/ }))
    .toMatchTextContent(/Ganas un giro al cumplir tu meta del día/);
});

test('el primer día la frase escondida está cerrada y explica por qué', async () => {
  const { screen } = await renderApp({ state: playerState(), route: GAMES, content: gameContent });
  await expect.element(screen.getByText('Tras la persiana')).toBeVisible();
  await expect.element(screen.getByText('Se abre cuando termines tu primera lección.')).toBeVisible();
  await expect.element(screen.getByRole('link', { name: /Tras la persiana/ })).not.toBeInTheDocument();
});

test('con palabras vistas, la frase escondida está abierta y dice lo que cuesta', async () => {
  const state = playerState({ memory: ['u01-w01', 'u01-w02'] });
  const { screen } = await renderApp({ state, route: GAMES, content: gameContent });
  const row = screen.getByRole('link', { name: /Tras la persiana/ });
  await expect.element(row).toMatchTextContent(/Cada frase usa 2 movimientos/);
  await expect.element(row).toMatchTextContent(/Jugar/);
});

test('un juego que no existe lleva a la sección', async () => {
  const { screen } = await renderApp({ state: playerState() });
  location.hash = '#/juegos/no-existe';
  await expect.element(screen.getByRole('link', { name: /La despensa/ })).toBeVisible();
});

// ---- El resultado de la lección ----

/** El resultado de la primera lección, que cumple la meta de un día y por eso da un giro. */
const finished = () => onboarded(playFirstLesson());

test('el resultado ofrece "Jugar" además de "Seguir", y avisa del giro ganado', async () => {
  const { screen } = await renderApp({ state: finished(), route: { name: 'result' } });
  await expect.element(screen.getByText('1 giro', { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Seguir' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Jugar' }));
  await expect.poll(() => parseRoute(location.hash)).toEqual(GAMES);
});

test('sin giro ganado en esa sesión, el resultado no lo nombra aunque tenga giros guardados', async () => {
  let state = finished();
  state = reduce(state, { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: 0 }, testContent);
  state = reduce(state, { type: 'sessionAbandoned' }, testContent);
  const result = finished().lastResult!;
  state = { ...state, lastResult: { ...result, gained: { ...result.gained, spins: 0 } } };
  expect(state.wallet.spins).toBeGreaterThan(0);
  const { screen } = await renderApp({ state, route: { name: 'result' } });
  await expect.element(screen.getByRole('button', { name: 'Jugar' })).toBeVisible();
  await expect.element(screen.getByText(/giro/)).not.toBeInTheDocument();
});
