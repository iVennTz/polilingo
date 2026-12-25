// Los avisos del service worker. El registro de verdad se prueba de punta a punta (e2e/); aquí se simula lo que entrega
// el plugin para ver qué hace la app con ello.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { RegisterSWOptions } from 'virtual:pwa-register/react';
import { memoryStore } from '../../storage/db';
import { initialState, type AppState } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { fakeStore, onboarded, renderApp } from '../../test/render';
import { AppProvider } from '../store';
import { ReloadPrompt } from './ReloadPrompt';

const plugin = vi.hoisted(() => ({
  needRefresh: false,
  offlineReady: false,
  updateServiceWorker: vi.fn(async () => {}),
  options: undefined as RegisterSWOptions | undefined,
}));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options?: RegisterSWOptions) => {
    plugin.options = options;
    return {
      needRefresh: [plugin.needRefresh, () => {}],
      offlineReady: [plugin.offlineReady, () => {}],
      updateServiceWorker: plugin.updateServiceWorker,
    };
  },
}));

const OFFLINE_READY = 'Lista para usarse sin internet';
const NEW_VERSION = 'Hay una versión nueva';
const UPDATE = { name: 'Actualizar' };
const OFFLINE_READY_MS = 5000;
const cannotRead = async (): Promise<AppState | null> => {
  throw new Error('no se puede leer');
};

beforeEach(() => {
  plugin.needRefresh = false;
  plugin.offlineReady = false;
  plugin.updateServiceWorker.mockClear();
  plugin.options = undefined;
});
afterEach(() => {
  vi.useRealTimers();
  delete (navigator.serviceWorker as { getRegistration?: unknown }).getRegistration;
  vi.unstubAllGlobals();
});

/** El registro del service worker que ve la página. `waiting` es la versión nueva que espera su turno. */
function stubRegistration(registration: { waiting?: object | null; update?: () => Promise<unknown> }) {
  Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
    configurable: true,
    value: async () => registration,
  });
}

const prompt = (reload: () => void) => (
  <AppProvider store={fakeStore()} content={testContent} initial={onboarded(initialState())}>
    <ReloadPrompt reload={reload} />
  </AppProvider>
);

const noReload = () => {};

async function renderPrompt(reload: () => void) {
  return render(prompt(reload));
}

/**
 * Adelanta el reloj falso y deja que React redibuje. Con él, las esperas de Vitest (`expect.element`) lo adelantan por
 * su cuenta: la pantalla se mira directo, después de esto.
 */
async function pass(ms: number) {
  vi.advanceTimersByTime(ms);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

test('sin novedades del service worker no muestra nada', async () => {
  const { screen } = await renderApp({ store: fakeStore() });
  await expect.element(screen.getByRole('link', { name: 'Aprender' })).toBeVisible();
  expect(screen.getByText(OFFLINE_READY).query()).toBeNull();
  expect(screen.getByText(NEW_VERSION).query()).toBeNull();
  expect(screen.getByRole('button', UPDATE).query()).toBeNull();
});

test('en la primera carga avisa que quedó lista para usarse sin internet', async () => {
  plugin.offlineReady = true;
  const { screen } = await renderApp({ store: fakeStore() });
  await expect.element(screen.getByText(OFFLINE_READY)).toBeVisible();
  expect(screen.getByRole('button', UPDATE).query()).toBeNull();
});

test('«Lista para usarse sin internet» se quita sola a los 5 segundos de salir', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const screen = await renderPrompt(noReload);
  const shown = () => screen.getByText(OFFLINE_READY).query() !== null;
  await pass(60_000); // la instalación tarda: el plazo corre desde que sale el aviso, no desde que abre la app
  expect(shown()).toBe(false);

  plugin.offlineReady = true;
  await screen.rerender(prompt(noReload));
  await pass(0);
  expect(shown()).toBe(true);
  await pass(OFFLINE_READY_MS - 1);
  expect(shown()).toBe(true);
  await pass(1);
  expect(shown()).toBe(false);
});

test('el aviso de versión nueva y su botón no se quitan solos', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  plugin.needRefresh = true;
  plugin.offlineReady = true;
  const screen = await renderPrompt(noReload);
  await pass(60_000);
  expect(screen.getByText(OFFLINE_READY).query()).toBeNull();
  expect(screen.getByText(NEW_VERSION).query()).not.toBeNull();
  expect(screen.getByRole('button', UPDATE).query()).not.toBeNull();
});

test('con una versión nueva la ofrece y no actualiza por su cuenta', async () => {
  plugin.needRefresh = true;
  const { screen } = await renderApp({ store: fakeStore() });
  await expect.element(screen.getByText(NEW_VERSION)).toBeVisible();
  await expect.element(screen.getByRole('button', UPDATE)).toBeVisible();
  expect(plugin.updateServiceWorker).not.toHaveBeenCalled();
  // Sin esto el plugin recarga solo cuando la versión nueva toma el control, también si la pidió otra ventana.
  expect(plugin.options?.onNeedReload).toBeTypeOf('function');
});

test('"Actualizar" pide la versión nueva y recarga cuando ella toma el control', async () => {
  plugin.needRefresh = true;
  stubRegistration({ waiting: {} });
  const reload = vi.fn();
  const screen = await renderPrompt(reload);
  await screen.getByRole('button', UPDATE).click();
  await expect.poll(() => plugin.updateServiceWorker.mock.calls).toEqual([[true]]);
  expect(reload).not.toHaveBeenCalled();
  navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  expect(reload).toHaveBeenCalledOnce();
});

test('si otra ventana ya activó la versión nueva, "Actualizar" recarga de inmediato', async () => {
  plugin.needRefresh = true;
  stubRegistration({ waiting: null });
  const reload = vi.fn();
  const screen = await renderPrompt(reload);
  await screen.getByRole('button', UPDATE).click();
  await expect.poll(() => reload.mock.calls.length).toBe(1);
});

test('con el guardado fallando no ofrece "Actualizar", y la vuelve a ofrecer cuando guarda', async () => {
  plugin.needRefresh = true;
  let full = true;
  const save = async (_s: AppState) => {
    if (full) throw new Error('sin espacio');
  };
  const { screen } = await renderApp({ store: fakeStore({ save }), route: { name: 'me' } });
  await expect.element(screen.getByRole('button', UPDATE)).toBeVisible();

  await screen.getByRole('switch', { name: 'Ejercicios de escuchar' }).click();
  await expect.element(screen.getByRole('button', UPDATE)).not.toBeInTheDocument();
  await expect.element(screen.getByText(NEW_VERSION)).toBeVisible();

  full = false;
  await screen.getByRole('switch', { name: 'Ejercicios de escuchar' }).click();
  await expect.element(screen.getByRole('button', UPDATE)).toBeVisible();
});

test('sin poder releer el avance no ofrece "Actualizar"', async () => {
  plugin.needRefresh = true;
  // Sin respuesta del servidor, la app tarda 3 s en revisar el día y recién ahí intentaría guardar.
  vi.stubGlobal('fetch', () => new Promise<Response>(() => {}));
  const { screen } = await renderApp({ store: fakeStore({ load: cannotRead }) });
  await expect.element(screen.getByRole('button', UPDATE)).toBeVisible();
  document.dispatchEvent(new Event('visibilitychange'));
  // Antes de esos 3 s: todavía no falló ningún guardado, solo la relectura.
  await expect.element(screen.getByRole('button', UPDATE), { timeout: 1000 }).not.toBeInTheDocument();
  await expect.element(screen.getByText(NEW_VERSION)).toBeVisible();
});

test('sin IndexedDB, con el avance solo en memoria, no ofrece "Actualizar"', async () => {
  plugin.needRefresh = true;
  const { screen } = await renderApp({ store: memoryStore() });
  await expect.element(screen.getByText(NEW_VERSION)).toBeVisible();
  expect(screen.getByRole('button', UPDATE).query()).toBeNull();
});

test('al volver a primer plano busca una versión nueva, y sin conexión no deja errores', async () => {
  const update = vi.fn(async () => {
    throw new TypeError('sin red'); // un rechazo suelto haría fallar la corrida
  });
  stubRegistration({ update });
  await renderPrompt(() => {});
  expect(update).not.toHaveBeenCalled();
  document.dispatchEvent(new Event('visibilitychange'));
  await expect.poll(() => update.mock.calls.length).toBe(1);
});
