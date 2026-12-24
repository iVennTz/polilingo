// Lo del reproductor que las pruebas de la lección no tocan.
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Exercise } from '../../engine/exercises';
import { startSession } from '../../engine/session';
import type { AppState } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { fakeStore, withQueue } from '../../test/render';
import { AppProvider } from '../store';
import { SessionPlayer, sessionSeed } from './SessionPlayer';

// Sin voz ni micrófono reales: el reproductor los consulta al entrar.
vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
  ttsReady: vi.fn(async () => true),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn(() => true) }));

const choose: Exercise = {
  kind: 'choose',
  id: 'u01-l2#2',
  itemId: 'u01-w11',
  direction: 'it-es',
  prompt: 'ciao',
  options: ['hola', 'pan', 'casa', 'sol'],
  answer: 0,
};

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
