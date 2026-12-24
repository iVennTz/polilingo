// Lo del proveedor que las pruebas de las pantallas no tocan.
import { useLayoutEffect } from 'react';
import { openDB } from 'idb';
import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { addDays, dayKey } from '../engine/calendar';
import { openStore, StaleSaveError } from '../storage/db';
import { initialState, migrate, type AppState } from '../storage/state';
import { playFirstLesson, testContent } from '../test/helpers';
import { fakeStore, onboarded, renderApp } from '../test/render';
import { now, syncClock, today } from './clock';
import { AppProvider, OpenOnStart, startFrom, useApp } from './store';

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

// La hora corregida y las lecciones a medias.
const DAY = 86_400_000;
/** La hora que daría el servidor: la del teléfono más `ahead`. */
const serverReply = (ahead: number) =>
  new Response(null, { headers: { Date: new Date(Date.now() + ahead).toUTCString() } });
/** El día anterior al que será hoy dentro de `ahead`: hasta ahí revisa la racha al abrir. */
const dayBefore = (ahead: number) => addDays(dayKey(new Date(Date.now() + ahead)), -1);
afterEach(async () => {
  vi.unstubAllGlobals();
  await syncClock(async () => serverReply(0)); // el desfase vive en el módulo
});

test('con el teléfono atrasado, corregir la hora no descarta la lección recién empezada', async () => {
  let answer!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
  );
  const app = await renderProvider(fakeStore(), playFirstLesson(), <OpenOnStart />);
  app().dispatch({ type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: now() }); // antes de que responda
  answer(serverReply(10 * DAY));
  await expect.poll(() => app().state.streak.checkedThrough).toBe(dayBefore(10 * DAY)); // abrió con la hora corregida
  expect(app().state.activeSession?.lessonId).toBe('u01-l2');
});

test('una lección empezada sin conexión sigue al reabrir con la hora corregida', async () => {
  const save = vi.fn(async (_s: AppState) => {});
  const offline = await renderProvider(fakeStore({ save }), playFirstLesson());
  offline().dispatch({ type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: now() }); // con la fecha mala
  const saved = migrate(JSON.parse(JSON.stringify(save.mock.lastCall![0]))); // como se lee al volver a abrir
  vi.stubGlobal('fetch', async () => serverReply(10 * DAY));
  const reopened = await renderProvider(fakeStore(), saved, <OpenOnStart />);
  await expect.poll(() => reopened().state.streak.checkedThrough).toBe(dayBefore(10 * DAY));
  expect(reopened().state.activeSession?.lessonId).toBe('u01-l2');
});

// Releer lo guardado.
const NOT_SAVED = 'No se pudo guardar tu avance en este teléfono';
const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
/** Un almacén con su propio disco, al que se le puede romper la lectura. */
function flakyStore(disk: AppState) {
  const box = { disk, broken: true };
  const save = vi.fn(async (s: AppState) => {
    box.disk = s;
  });
  const load = async () => {
    if (box.broken) throw new Error('sin espacio');
    return box.disk;
  };
  return { box, save, store: fakeStore({ save, load }) };
}

test('si releer falla, no guarda encima hasta que una lectura salga bien', async () => {
  const mine = onboarded(playFirstLesson());
  const other: AppState = { ...mine, settings: { ...mine.settings, dailyGoal: 3 } }; // lo que guardó otra ventana
  const { box, save, store } = flakyStore(other);
  const { screen, state } = await renderApp({ store, state: mine });
  comeBack();
  await expect.poll(() => state().streak.checkedThrough).toBe(dayBefore(0)); // appOpened se despachó
  expect(save).not.toHaveBeenCalled();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();

  box.broken = false;
  comeBack();
  await expect.poll(() => state().settings.dailyGoal).toBe(3); // tomó lo guardado
  await expect.element(screen.getByText(NOT_SAVED)).not.toBeInTheDocument();
  expect(save).toHaveBeenLastCalledWith(state());
});

test('lo que se juega mientras no se puede releer no se pierde cuando la lectura vuelve', async () => {
  const mine = playFirstLesson();
  const { box, save, store } = flakyStore(onboarded(mine));
  const app = await renderProvider(store, mine);
  comeBack();
  await expect.poll(() => app().saveFailed).toBe(true);
  app().dispatch({ type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: now() });
  expect(save).not.toHaveBeenCalled();

  box.broken = false;
  comeBack();
  await expect.poll(() => box.disk.activeSession?.lessonId).toBe('u01-l2'); // quedó guardado
  expect(app().state.activeSession?.lessonId).toBe('u01-l2');
  await expect.poll(() => app().saveFailed).toBe(false);
});

test('si guardar y releer fallan a la vez, vuelve a guardar cuando el almacenamiento se recupera', async () => {
  const mine = onboarded(playFirstLesson());
  const box = { disk: mine, broken: true };
  const save = vi.fn(async (s: AppState) => {
    if (box.broken) throw new Error('sin espacio');
    box.disk = s;
  });
  const load = async () => {
    if (box.broken) throw new Error('sin espacio');
    return box.disk;
  };
  const app = await renderProvider(fakeStore({ save, load }), mine);
  // La relectura empieza con el guardado todavía en curso: fallan los dos.
  app().dispatch({ type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: now() });
  comeBack();
  await expect.poll(() => app().state.streak.checkedThrough).toBe(dayBefore(0)); // terminó de volver
  expect(app().saveFailed).toBe(true);

  box.broken = false;
  comeBack();
  await expect.poll(() => box.disk.activeSession?.lessonId).toBe('u01-l2'); // volvió a guardar
  expect(app().state.activeSession?.lessonId).toBe('u01-l2'); // lo guardado, que estaba atrasado, no pisó la memoria
  await expect.poll(() => app().saveFailed).toBe(false);
});

// Dos ventanas de la app sobre la misma base real de Chrome.
/** Lo guardado, leído como lo lee la app. */
const onDisk = async () => (await (await openStore()).load())!;
const lessonsOnDisk = async () => Object.keys((await onDisk()).progress.lessons).toSorted();
/** Deja la base con ese avance y nada más. */
async function seedDisk(state: AppState) {
  const db = await openDB('polilingo', 1, { upgrade: (opened) => void opened.createObjectStore('kv') });
  await db.clear('kv');
  await db.put('kv', state, 'state');
  db.close();
}
/** Una ventana más: lee de la base y arranca, como `main.tsx`. */
async function openWindow(children: React.ReactNode = null) {
  const { store, initial } = await startFrom(await openStore());
  return renderProvider(store, initial, children);
}
/** Hace la lección entera en esa ventana. */
async function study(app: Awaited<ReturnType<typeof openWindow>>, lessonId: string) {
  app().dispatch({ type: 'lessonStarted', lessonId, seed: 1, now: now() });
  await expect.poll(() => app().state.activeSession?.lessonId).toBe(lessonId);
  for (const { id } of app().state.activeSession!.queue)
    app().dispatch({ type: 'answered', exerciseId: id, outcome: 'correct' });
  app().dispatch({ type: 'sessionFinished', today: today() });
}

test('lo que termina una ventana no lo borra la otra, y cada una se pone al día al guardar', async () => {
  await seedDisk(onboarded(initialState()));
  const a = await openWindow();
  const b = await openWindow();
  await study(b, 'u01-l1');
  await expect.poll(lessonsOnDisk).toEqual(['u01-l1']);
  a().dispatch({ type: 'settingsChanged', patch: { dailyGoal: 3 } });
  await expect.poll(async () => (await onDisk()).settings.dailyGoal).toBe(3);
  expect(await lessonsOnDisk()).toEqual(['u01-l1']);
  await expect.poll(() => Object.keys(a().state.progress.lessons)).toEqual(['u01-l1']);
  expect(a().saveFailed).toBe(false);
});

test('una lección terminada en la ventana atrasada se suma a la que terminó la otra', async () => {
  await seedDisk(onboarded(initialState()));
  const a = await openWindow();
  const b = await openWindow();
  await study(b, 'u01-l2');
  await expect.poll(lessonsOnDisk).toEqual(['u01-l2']);
  const onlyOne = (await onDisk()).wallet.points;
  await study(a, 'u01-l1');
  await expect.poll(lessonsOnDisk).toEqual(['u01-l1', 'u01-l2']);
  expect((await onDisk()).wallet.points).toBeGreaterThan(onlyOne);
  expect((await onDisk()).activity[today()].lessons).toBe(2);
  expect(a().saveFailed).toBe(false);
});

test('la revisión del día al abrir, que espera la hora, no pisa lo que guardó otra ventana mientras tanto', async () => {
  await seedDisk(onboarded(playFirstLesson()));
  let answer!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
  );
  const a = await openWindow(<OpenOnStart />);
  const b = await openWindow();
  await study(b, 'u01-l2');
  await expect.poll(lessonsOnDisk).toEqual(['u01-l1', 'u01-l2']);
  answer(serverReply(0));
  await expect.poll(() => Object.keys(a().state.progress.lessons).toSorted()).toEqual(['u01-l1', 'u01-l2']);
  expect(await lessonsOnDisk()).toEqual(['u01-l1', 'u01-l2']);
});

test('lo que se hace mientras se relee no pisa lo que guardó otra ventana', async () => {
  await seedDisk(onboarded(initialState()));
  const a = await openWindow();
  // La otra ventana escribe directo con su almacén, así solo A vuelve a la vista.
  const other = await openStore();
  await other.load();
  other.accept?.();
  await other.save(onboarded(playFirstLesson()));
  comeBack();
  a().dispatch({ type: 'settingsChanged', patch: { dailyGoal: 3 } }); // antes de que termine de leer
  await expect.poll(async () => (await onDisk()).settings.dailyGoal).toBe(3);
  expect(await lessonsOnDisk()).toEqual(['u01-l1']);
});

test('si otra ventana vuelve a adelantarse, se reintenta una sola vez y se avisa', async () => {
  const save = vi.fn(async (_s: AppState) => {
    throw new StaleSaveError();
  });
  const load = vi.fn(async () => onboarded(initialState()));
  const app = await renderProvider(fakeStore({ save, load }));
  app().dispatch({ type: 'settingsChanged', patch: { dailyGoal: 3 } });
  await expect.poll(() => app().saveFailed).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(load).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(2);
  expect(app().state.settings.dailyGoal).toBe(3); // sigue en la memoria
});

test('abrir la app sin nada que cambiar no guarda', async () => {
  vi.stubGlobal('fetch', async () => serverReply(0));
  const save = vi.fn(async (_s: AppState) => {});
  await renderProvider(fakeStore({ save }), initialState(), <OpenOnStart />);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(save).not.toHaveBeenCalled();
});
