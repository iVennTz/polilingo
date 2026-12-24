// Ayudante de las pruebas de pantalla: monta la app con lo que cada prueba le entregue. No despacha `appOpened`.
import { useLayoutEffect } from 'react';
import { render } from 'vitest-browser-react';
import { App } from '../app/App';
import { routeHref, type Route } from '../app/router';
import { AppProvider, useApp } from '../app/store';
import type { Content } from '../content/schema';
import type { Exercise } from '../engine/exercises';
import { startSession } from '../engine/session';
import { memoryStore, type Store } from '../storage/db';
import { initialState, type AppState } from '../storage/state';
import { playFirstLesson, testContent } from './helpers';

/** El mismo estado con la bienvenida ya hecha. */
export function onboarded(s: AppState): AppState {
  return { ...s, settings: { ...s.settings, onboarded: true } };
}

/** Una sesión armada a mano, para saber qué ejercicio viene. */
export function withQueue(queue: Exercise[]): AppState {
  return { ...onboarded(playFirstLesson()), activeSession: startSession('u01-l2', 1, queue, Date.now()) };
}

/** Un almacén de mentira; cada prueba cambia solo lo que necesita. */
export function fakeStore(over: Partial<Store> = {}): Store {
  return {
    load: async () => null,
    save: async () => {},
    persistent: true,
    hadCorruptState: false,
    hadNewerState: false,
    setAside: null,
    adoptSetAside: async () => null,
    ...over,
  };
}

export async function renderApp({
  state = onboarded(initialState()),
  route = { name: 'learn' },
  store = memoryStore(),
  content = testContent,
}: { state?: AppState; route?: Route; store?: Store; content?: Content } = {}) {
  location.hash = routeHref(route);
  const seen = { state };
  function Probe() {
    const app = useApp();
    useLayoutEffect(() => {
      seen.state = app.state;
    });
    return null;
  }
  const screen = await render(
    <AppProvider store={store} content={content} initial={state}>
      <Probe />
      <App />
    </AppProvider>,
  );
  return { screen, state: () => seen.state };
}
