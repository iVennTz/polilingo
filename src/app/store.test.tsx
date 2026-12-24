// Lo del proveedor que las pruebas de las pantallas no tocan.
import { useLayoutEffect } from 'react';
import { expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { addDays, dayKey } from '../engine/calendar';
import { initialState, type AppState } from '../storage/state';
import { playFirstLesson, testContent } from '../test/helpers';
import { fakeStore, onboarded, renderApp } from '../test/render';
import { AppProvider, OpenOnStart, useApp } from './store';

const yesterday = () => addDays(dayKey(new Date()), -1);

/** El proveedor solo, con lo que entrega `useApp()` a la vista de la prueba. */
async function renderProvider(store = fakeStore(), initial = initialState(), children: React.ReactNode = null) {
  let app!: ReturnType<typeof useApp>;
  function Probe() {
    const value = useApp();
    useLayoutEffect(() => {
      app = value;
    });
    return null;
  }
  await render(
    <AppProvider store={store} content={testContent} initial={onboarded(initial)}>
      <Probe />
      {children}
    </AppProvider>,
  );
  return () => app;
}

test('al arrancar revisa la racha y la guarda', async () => {
  const save = vi.fn(async (_s: AppState) => {});
  const app = await renderProvider(fakeStore({ save }), playFirstLesson(), <OpenOnStart />); // sin actividad no hay racha que revisar
  await expect.poll(() => app().state.streak.checkedThrough).toBe(yesterday());
  expect(save).toHaveBeenLastCalledWith(app().state);
});

test('si al releer aparece un avance de una versión más nueva, pide actualizar y deja de guardar', async () => {
  const save = vi.fn(async (_s: AppState) => {});
  const store = fakeStore({
    save,
    load: async () => {
      store.hadNewerState = true; // como el almacén real: lo anota al leer
      return null;
    },
  });
  const { screen, state } = await renderApp({ store, state: onboarded(playFirstLesson()) });
  document.dispatchEvent(new Event('visibilitychange'));
  await expect.element(screen.getByText('Actualiza Polilingo para ver tu avance.')).toBeVisible();
  await expect.poll(() => state().streak.checkedThrough).toBe(yesterday());
  expect(save).not.toHaveBeenCalled();
});

test('recuperar el avance apartado lo importa y deja de ofrecerlo', async () => {
  const aside = onboarded(playFirstLesson());
  const app = await renderProvider(fakeStore({ setAside: aside, adoptSetAside: async () => aside }));
  expect(app().setAside).toBe(aside);
  await app().adoptSetAside();
  await expect.poll(() => Object.keys(app().state.progress.lessons)).toEqual(['u01-l1']);
  expect(app().setAside).toBeNull();
});
