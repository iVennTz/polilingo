// Lo del reproductor que las pruebas de la lección no tocan.
import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Exercise } from '../../engine/exercises';
import { startSession } from '../../engine/session';
import type { AppState } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { fakeStore, renderApp, withQueue } from '../../test/render';
import { AppProvider } from '../store';
import { SessionPlayer, sessionSeed } from './SessionPlayer';

const choose: Exercise = {
  kind: 'choose',
  id: 'u01-l2#2',
  itemId: 'u01-w11',
  direction: 'it-es',
  prompt: 'ciao',
  options: ['hola', 'pan', 'casa', 'sol'],
  answer: 0,
};

// Provisional: la tarea 1.13 le da componente a estos tipos y reemplaza esta regla.
test('un ejercicio que todavía no tiene componente se omite solo', async () => {
  const listen: Exercise = {
    kind: 'listenChoose',
    id: 'u01-l2#1',
    itemId: 'u01-w12',
    audioText: 'ciao',
    options: ['hola', 'pan', 'casa', 'sol'],
    answer: 0,
  };
  const { screen, state } = await renderApp({
    state: withQueue([listen, choose]),
    route: { name: 'lesson', lessonId: 'u01-l2' },
  });
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  expect(state().activeSession!.firstTry).toEqual({ 'u01-l2#1': 'skipped' });
});

test('salir de un repaso avisa que no se guarda, y al confirmar lo abandona', async () => {
  const base = withQueue([choose]);
  const saved: AppState[] = [];
  const review: AppState = { ...base, activeSession: startSession('review', 1, [choose], Date.now()) };
  const screen = await render(
    <AppProvider
      store={fakeStore({
        save: async (s) => {
          saved.push(s);
        },
      })}
      content={testContent}
      initial={review}
    >
      <SessionPlayer />
    </AppProvider>,
  );
  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect.element(screen.getByText('¿Salir del repaso? Lo que respondiste no se guarda.')).toBeVisible();
  await screen.getByRole('button', { name: 'Cancelar' }).click();
  await expect.element(screen.getByText('¿Salir del repaso? Lo que respondiste no se guarda.')).not.toBeInTheDocument();
  expect(saved).toEqual([]);

  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await screen.getByRole('button', { name: 'Sí, salir' }).click();
  await expect.element(screen.getByRole('button', { name: 'Salir', exact: true })).not.toBeInTheDocument(); // sin sesión, nada
  expect(saved.at(-1)!.activeSession).toBeNull();
});

test('la semilla es la de ?seed=N y, sin ella, la hora', () => {
  expect(sessionSeed('?debug=1&seed=7')).toBe(7);
  for (const search of ['', '?seed=', '?seed=siete']) {
    expect(sessionSeed(search)).toBeGreaterThan(1_000_000);
  }
});
