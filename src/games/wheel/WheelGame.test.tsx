import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { parseRoute, type Route } from '../../app/router';
import { gameContent, playerState } from '../../test/games';
import { renderApp } from '../../test/render';
import type { Prize } from './wheel';

const WHEEL: Route = { name: 'game', game: 'wheel' };
const render = (state: ReturnType<typeof playerState>) => renderApp({ state, route: WHEEL, content: gameContent });
const withSpins = (spins: number, points = 10) => playerState({ wallet: { spins, points, moves: 3 } });
const withPrize = (pending: Prize) => playerState({ wallet: { moves: 3 }, games: { wheel: { pending } } });
const reduceMotion = () => {
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query.includes('reduced-motion') ? Object.defineProperty(real(query), 'matches', { value: true }) : real(query),
  );
};

afterEach(() => void vi.restoreAllMocks());

test('sin giros explica cómo se gana uno y lleva a estudiar', async () => {
  const { screen } = await render(withSpins(0));
  await expect.element(screen.getByText('Ganas un giro cada vez que cumples tu meta del día.')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Girar' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Hacer una lección' }));
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});

test('un doble toque en "Girar" gasta un solo giro', async () => {
  const { screen, state } = await render(withSpins(2));
  await userEvent.dblClick(screen.getByRole('button', { name: 'Girar' }));
  expect(state().wallet.spins).toBe(1);
  expect(state().games.wheel.pending).not.toBeNull();
});

test('mientras gira no dice el premio; al detenerse lo dice en texto, para el lector de pantalla', async () => {
  const { screen, state } = await render(withSpins(1));
  const announce = screen.getByRole('status');
  await userEvent.click(screen.getByRole('button', { name: 'Girar' }));
  await expect.element(screen.getByRole('button', { name: 'Girando' })).toBeDisabled();
  expect(announce.element().textContent).toBe('');
  await expect.element(announce, { timeout: 10_000 }).toMatchTextContent(/^Ganaste /);
  await expect.element(screen.getByRole('button', { name: 'Recibir' })).toBeVisible();
  expect(state().games.wheel.pending).not.toBeNull();
});

test('volver a entrar durante el giro muestra el premio para recibirlo, sin girar de nuevo', async () => {
  const first = await render(withSpins(1));
  await userEvent.click(first.screen.getByRole('button', { name: 'Girar' }));
  const saved = first.state();
  await first.screen.unmount();
  const { screen, state } = await render(saved);
  await expect.element(screen.getByRole('status')).toMatchTextContent(/^Ganaste /);
  await expect.element(screen.getByRole('button', { name: 'Recibir' })).toBeVisible();
  expect(state()).toEqual(saved);
});

/** Entra con el mismo estado, gira, mira el premio y sale. */
const spinOnce = async () => {
  const { screen, state } = await render(withSpins(1, 40));
  await userEvent.click(screen.getByRole('button', { name: 'Girar' }));
  const prize = state().games.wheel.pending;
  await screen.unmount();
  return prize;
};

test('salir y volver a entrar antes de girar no cambia la suerte', async () => {
  reduceMotion();
  const first = await spinOnce();
  expect([await spinOnce(), await spinOnce()]).toEqual([first, first]);
});

test.each<[Prize, string]>([
  [{ kind: 'materials', cost: { wood: 4 } }, 'Ganaste 4 de madera.'],
  [{ kind: 'moves', amount: 5 }, 'Ganaste 5 movimientos.'],
  [{ kind: 'joker' }, 'Ganaste un comodín: cuida tu racha un día que no estudies.'],
  [{ kind: 'decor', itemId: 'rara' }, 'Ganaste «Rara» para tu casa.'],
])('el premio %o se dice en texto', async (prize, text) => {
  const { screen } = await render(withPrize(prize));
  await expect.element(screen.getByRole('status')).toHaveTextContent(text);
});

test('"Recibir" entrega el premio una sola vez', async () => {
  const { screen, state } = await render(withPrize({ kind: 'moves', amount: 5 }));
  await userEvent.dblClick(screen.getByRole('button', { name: 'Recibir' }));
  expect(state().wallet.moves).toBe(8);
  expect(state().games.wheel.pending).toBeNull();
  await expect.element(screen.getByRole('button', { name: 'Recibir' })).not.toBeInTheDocument();
  await expect.element(screen.getByRole('status')).toHaveTextContent('Recibiste 5 movimientos.');
});

test('con movimiento reducido el resultado aparece directo', async () => {
  reduceMotion();
  const { screen } = await render(withSpins(1));
  await userEvent.click(screen.getByRole('button', { name: 'Girar' }));
  expect(screen.getByRole('button', { name: 'Recibir' }).element()).toBeTruthy();
  expect(screen.getByRole('status').element().textContent).toMatch(/^Ganaste /);
});

test('el rumbo que queda bajo la aguja es del premio ganado', async () => {
  const { screen } = await render(withPrize({ kind: 'joker' }));
  await expect.element(screen.getByRole('status')).toMatchTextContent('comodín');
  const won = document.querySelector('.wheel .won')!;
  expect(won.getAttribute('data-kind')).toBe('joker');
});
