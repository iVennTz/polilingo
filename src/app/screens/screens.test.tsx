// Con renderApp y onboarded de 'src/test/render'; userEvent es el de Vitest Browser Mode.
import { openDB } from 'idb';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { addDays, dayKey } from '../../engine/calendar';
import type { Exercise } from '../../engine/exercises';
import { current, startSession } from '../../engine/session';
import type { ItemMemory } from '../../engine/srs';
import { BACKUP_MIME, backupFileName, exportBackup, importBackup } from '../../storage/backup';
import { memoryStore, openStore, type Store } from '../../storage/db';
import { CURRENT_SCHEMA_VERSION, initialState, type AppState } from '../../storage/state';
import { play, playFirstLesson, testContent } from '../../test/helpers';
import { fakeStore, onboarded, renderApp } from '../../test/render';
import { reduce, REVIEW_ID } from '../reducer';
import { parseRoute, type Route } from '../router';
import { startFrom } from '../store';

const today = dayKey(new Date());
const ME: Route = { name: 'me' };
const REMINDER = 'Guarda un respaldo de tu avance.';
const done = (): AppState => onboarded(playFirstLesson()); // una lección hecha el 2026-12-21, sin respaldo
const version = (n: number) => `"schemaVersion":${n}`; // como va escrita en un respaldo

// Memoria con ítems que vencen hoy. Sin escuchar ni hablar, para que el repaso traiga solo leer y escribir
const due = (itemId: string): ItemMemory => ({
  itemId,
  due: today,
  last: addDays(today, -1),
  stability: 2,
  stabilityFast: 2,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  failed: false,
});
const withDue = (ids: string[]): AppState => {
  const s = done();
  return {
    ...s,
    settings: { ...s.settings, listen: false, speak: false },
    memory: Object.fromEntries(ids.map((id) => [id, due(id)])),
  };
};
// Un repaso ya terminado hoy, con todo acertado, sobre esos vencidos
const reviewed = (ids: string[]): AppState => {
  const s = reduce(withDue(ids), { type: 'reviewStarted', seed: 1, now: 0, today }, testContent);
  return reduce(play(s, 'correct'), { type: 'sessionFinished', today }, testContent);
};
// Un repaso de cuatro a medio camino: el primer ejercicio ya está respondido
const REVIEW: Route = { name: 'review' };
const midReview = (): AppState => {
  const s = reduce(
    withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']),
    { type: 'reviewStarted', seed: 1, now: Date.now(), today },
    testContent,
  );
  return reduce(s, { type: 'answered', exerciseId: current(s.activeSession!)!.id, outcome: 'correct' }, testContent);
};
const backedUp = (daysAgo: number): AppState => ({ ...done(), lastBackupDay: addDays(today, -daysAgo) });
const backupFile = (text: string) => new File([text], backupFileName('2026-12-21'), { type: BACKUP_MIME });
// Simula la hoja de compartir del teléfono
const stubShare = (share: (data: ShareData) => Promise<void>) => {
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
};
afterEach(() => {
  delete (navigator as { canShare?: unknown }).canShare;
  delete (navigator as { share?: unknown }).share;
  vi.restoreAllMocks();
});
// Recuperar despacha además `appOpened` (recuadro de la 1.9), que recalcula la racha con el día de hoy. Las dos pruebas
// del encargo que comparan el estado entero con lo recuperado corren en el día de su lección, donde eso no la cambia.
const setDay = (date: Date) => {
  vi.setSystemTime(date);
  onTestFinished(() => void vi.useRealTimers());
};
const onLessonDay = () => setDay(new Date(2026, 11, 21, 12));

test('el resultado muestra aciertos, lo ganado, la racha y la meta cumplida', async () => {
  const { screen } = await renderApp({ state: done(), route: { name: 'result' } });
  await expect.element(screen.getByText('Lección terminada')).toBeVisible();
  for (const text of ['15 de 15', '10 puntos', '12 movimientos', 'Racha: 1 día', 'Meta de hoy cumplida'])
    await expect.element(screen.getByText(text, { exact: true })).toBeVisible();
});
test('tras repetir una lección, el resultado muestra lo ganado en la repetición y no el total de la billetera', async () => {
  let s = playFirstLesson();
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 2, now: 0 }, testContent);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, testContent);
  expect(s.wallet).toMatchObject({ points: 15, moves: 17 }); // el total de la billetera, que no es lo que se muestra
  const { screen } = await renderApp({ state: onboarded(s), route: { name: 'result' } });
  await expect.element(screen.getByText('5 puntos', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('5 movimientos', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('15 puntos')).not.toBeInTheDocument();
  await expect.element(screen.getByText('17 movimientos')).not.toBeInTheDocument();
});
/** 'u01-l1' terminada, con sus primeros `skipped` ejercicios omitidos y el resto acertado. */
const finishedSkipping = (skipped: number): AppState => {
  let s = reduce(
    onboarded(initialState()),
    { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 },
    testContent,
  );
  s.activeSession!.queue.forEach(({ id }, i) => {
    s = reduce(s, { type: 'answered', exerciseId: id, outcome: i < skipped ? 'skipped' : 'correct' }, testContent);
  });
  return reduce(s, { type: 'sessionFinished', today }, testContent);
};
test('lo omitido no cuenta en el total del resultado', async () => {
  const { screen } = await renderApp({ state: finishedSkipping(2), route: { name: 'result' } });
  await expect.element(screen.getByText('13 de 13', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('10 puntos', { exact: true })).toBeVisible(); // lo ganado es lo de siempre
});
test('si todo quedó omitido, el resultado no muestra aciertos', async () => {
  const { screen } = await renderApp({ state: finishedSkipping(15), route: { name: 'result' } });
  await expect.element(screen.getByText('Lección terminada')).toBeVisible();
  await expect.element(screen.getByText(/^\d+ de \d+$/)).not.toBeInTheDocument();
});
test('sin un resultado guardado, la ruta de resultado lleva a la Casa', async () => {
  const { screen } = await renderApp({ route: { name: 'result' } }); // el estado por defecto trae lastResult: null
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'home' });
  await expect.element(screen.getByText('Lección terminada')).not.toBeInTheDocument();
});
test('el repaso no aparece con menos de cuatro vencidos', async () => {
  const { screen } = await renderApp({ state: withDue(['u01-w01', 'u01-w02', 'u01-p01']) });
  await expect.element(screen.getByText('Continuar')).toBeVisible(); // Aprender ya está a la vista
  await expect.element(screen.getByText('Repaso del día')).not.toBeInTheDocument();
});
test('el repaso aparece con cuatro vencidos y arma su sesión', async () => {
  const { screen, state } = await renderApp({ state: withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']) });
  await screen.getByText('Repaso del día').click();
  await expect.poll(() => state().activeSession?.lessonId).toBe('review');
  expect(state().activeSession!.queue).toHaveLength(4);
});
test('con una lección guardada a medias, Aprender no ofrece el repaso', async () => {
  const s = reduce(
    withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']),
    { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: Date.now() },
    testContent,
  );
  const { screen } = await renderApp({ state: s });
  await expect.element(screen.getByText('Continuar')).toBeVisible();
  await expect.element(screen.getByText('Repaso del día')).not.toBeInTheDocument();
});
test('al terminar un repaso el título es "Repaso terminado", y sin vencidos no se ofrece otro', async () => {
  const { screen } = await renderApp({
    state: reviewed(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']),
    route: { name: 'result' },
  });
  await expect.element(screen.getByText('Repaso terminado')).toBeVisible();
  await expect.element(screen.getByText('Lección terminada')).not.toBeInTheDocument();
  await expect.element(screen.getByText('Otro repaso')).not.toBeInTheDocument();
});
test('si tras un repaso quedan cuatro vencidos, el resultado ofrece "Otro repaso" y arma la sesión siguiente', async () => {
  const ids = Array.from({ length: 16 }, (_, i) => `u01-w${String(i + 1).padStart(2, '0')}`); // 16 vencidos: el repaso toma 12 y quedan 4
  const { screen, state } = await renderApp({ state: reviewed(ids), route: { name: 'result' } });
  await expect.element(screen.getByText('Repaso terminado')).toBeVisible();
  await screen.getByText('Otro repaso').click();
  await expect.poll(() => state().activeSession?.lessonId).toBe('review');
  expect(state().activeSession!.queue).toHaveLength(4);
});
test('recargar a mitad de un repaso lo retoma en el mismo ejercicio', async () => {
  const s = midReview();
  const { screen, state } = await renderApp({ state: s, route: REVIEW });
  await expect.element(screen.getByText('2 de 4')).toBeVisible();
  expect(state().activeSession).toEqual(s.activeSession); // no armó otro repaso
});
test('confirmar "Salir" en un repaso lo abandona y vuelve a Aprender', async () => {
  const s = midReview();
  const { screen, state } = await renderApp({ state: s, route: REVIEW });
  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect.element(screen.getByText('¿Salir del repaso? Lo que respondiste no se guarda.')).toBeVisible();
  await screen.getByRole('button', { name: 'Sí, salir' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'learn' });
  await expect.poll(() => state().activeSession).toBeNull();
  expect(state().wallet).toEqual(s.wallet);
  expect(state().memory).toEqual(s.memory);
});
test('cambiar la meta diaria la guarda', async () => {
  const store = memoryStore();
  const { screen, state } = await renderApp({ store, route: ME });
  await screen.getByText('2 lecciones').click();
  await expect.poll(() => state().settings.dailyGoal).toBe(2);
  await expect.poll(async () => (await store.load())?.settings.dailyGoal).toBe(2);
});
test('un respaldo dañado no cambia el avance', async () => {
  const text = exportBackup(playFirstLesson(), new Date()).replace('"points":10', '"points":9999');
  const { screen, state } = await renderApp({ route: ME });
  const before = state();
  await userEvent.upload(screen.getByTestId('backup-file'), backupFile(text));
  await expect.element(screen.getByText('Este archivo está dañado.')).toBeVisible();
  expect(state()).toEqual(before);
});
test('recuperar un respaldo válido reemplaza el avance tras confirmar', async () => {
  onLessonDay();
  const saved = done();
  const { screen, state } = await renderApp({ route: ME });
  await userEvent.upload(screen.getByTestId('backup-file'), backupFile(exportBackup(saved, new Date())));
  await expect.element(screen.getByText('Esto reemplaza tu avance actual.')).toBeVisible();
  expect(state().progress.lessons).toEqual({}); // todavía no cambia nada
  await screen.getByRole('button', { name: 'Reemplazar' }).click();
  await expect.poll(() => state()).toEqual({ ...saved, lastResult: null });
});
test('recordatorio de respaldo a los 14 días', async () => {
  const { screen } = await renderApp({ state: backedUp(14), route: ME });
  await expect.element(screen.getByText(REMINDER)).toBeVisible();
});
test('a los 13 días todavía no hay recordatorio', async () => {
  const { screen } = await renderApp({ state: backedUp(13), route: ME });
  await expect.element(screen.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  await expect.element(screen.getByText(REMINDER)).not.toBeInTheDocument();
});
test('sin ningún respaldo, el recordatorio llega con cinco lecciones hechas y también se ve en Aprender', async () => {
  const s = done();
  const lessons = Object.fromEntries(
    ['u01-l1', 'u01-l2', 'u01-l3', 'u01-l4', 'u01-l5'].map((id) => [id, { day: '2026-12-21', perfect: true }]),
  );
  const { screen } = await renderApp({ state: { ...s, progress: { ...s.progress, lessons } } });
  await expect.element(screen.getByText(REMINDER)).toBeVisible();
});
test('guardar respaldo comparte un archivo de texto', async () => {
  const share = vi.fn(async (_data: ShareData) => {});
  stubShare(share);
  const { screen, state } = await renderApp({ state: done(), route: ME });
  await screen.getByRole('button', { name: 'Guardar respaldo' }).click();
  await expect.poll(() => state().lastBackupDay).toBe(today);
  expect(share).toHaveBeenCalledTimes(1);
  const file = share.mock.calls[0][0].files![0];
  expect(file.name).toBe(`polilingo-respaldo-${today}.txt`);
  expect(file.type).toBe('text/plain');
  expect(importBackup(await file.text())).toMatchObject({ ok: true });
});
test('cerrar la hoja de compartir no cuenta como respaldo', async () => {
  const share = vi.fn(async (_data: ShareData) => {
    throw new DOMException('cerrada', 'AbortError');
  });
  stubShare(share);
  const createObjectURL = vi.spyOn(URL, 'createObjectURL');
  const { screen, state } = await renderApp({ state: done(), route: ME });
  await screen.getByRole('button', { name: 'Guardar respaldo' }).click();
  await expect.poll(() => share.mock.calls.length).toBe(1);
  await new Promise((resolve) => setTimeout(resolve, 50)); // deja que la pantalla termine de reaccionar al rechazo
  expect(state().lastBackupDay).toBeNull();
  expect(createObjectURL).not.toHaveBeenCalled(); // no hubo descarga
});
test('Yo muestra la versión de la app en un elemento propio', async () => {
  const { screen } = await renderApp({ route: ME });
  await expect.element(screen.getByText(`Versión ${__APP_VERSION__}`, { exact: true })).toBeVisible();
});
const MAY_BE_ERASED = 'Este teléfono puede borrar tu avance. Guarda un respaldo.';

test('si el teléfono puede borrar el avance y ya hay una lección hecha, Yo lo avisa', async () => {
  const { screen } = await renderApp({ store: memoryStore(), state: done(), route: ME }); // su persistent es falso
  await expect.element(screen.getByText(MAY_BE_ERASED)).toBeVisible();
});
test('sin ninguna lección terminada, Yo no avisa que el teléfono puede borrar el avance', async () => {
  // Una lección a medias todavía no es una terminada.
  const halfway = reduce(
    onboarded(initialState()),
    { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: Date.now() },
    testContent,
  );
  const { screen } = await renderApp({ store: memoryStore(), state: halfway, route: ME });
  await expect.element(screen.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  await expect.element(screen.getByText(MAY_BE_ERASED)).not.toBeInTheDocument();
});
test('con almacenamiento persistente, Yo no avisa aunque haya lecciones', async () => {
  const { screen } = await renderApp({ store: fakeStore(), state: done(), route: ME });
  await expect.element(screen.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  await expect.element(screen.getByText(MAY_BE_ERASED)).not.toBeInTheDocument();
});
test('con un avance anterior apartado, Yo ofrece recuperarlo y lo adopta tras confirmar', async () => {
  onLessonDay();
  const older = done(); // lo apartado: una lección hecha
  const store: Store = {
    load: async () => null,
    save: async () => {},
    persistent: true,
    hadCorruptState: false,
    hadNewerState: false,
    setAside: older,
    adoptSetAside: async () => older,
  };
  const { screen, state } = await renderApp({ store, route: ME });
  await expect.element(screen.getByText('Hay un avance anterior guardado')).toBeVisible();
  await screen.getByRole('button', { name: 'Recuperarlo' }).click();
  await expect.element(screen.getByText('Esto reemplaza tu avance actual.')).toBeVisible();
  expect(state().progress.lessons).toEqual({}); // todavía no cambia nada
  await screen.getByRole('button', { name: 'Reemplazar' }).click();
  await expect.poll(() => state()).toEqual({ ...older, lastResult: null });
  await expect.element(screen.getByText('Hay un avance anterior guardado')).not.toBeInTheDocument();
});

// Propias. Los recuadros del encargo.

test('un respaldo fechado más de dos días adelante se trata como vencido', async () => {
  const { screen } = await renderApp({ state: backedUp(-3), route: ME });
  await expect.element(screen.getByText(REMINDER)).toBeVisible();
});
test('un respaldo fechado hasta dos días adelante puede ser un viaje: no hay recordatorio', async () => {
  const { screen } = await renderApp({ state: backedUp(-2), route: ME });
  await expect.element(screen.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  await expect.element(screen.getByText(REMINDER)).not.toBeInTheDocument();
});
test('recuperar un respaldo o lo apartado vuelve a calcular la racha', async () => {
  setDay(new Date(2027, 2, 1, 12)); // meses después de la única lección: la racha de 1 ya se perdió
  const saved = done();
  expect(saved.streak.current).toBe(1);
  const fromFile = async () => {
    const { screen, state } = await renderApp({ route: ME });
    await userEvent.upload(screen.getByTestId('backup-file'), backupFile(exportBackup(saved, new Date())));
    return { screen, state };
  };
  const fromSetAside = async () => {
    const store: Store = { ...memoryStore(), setAside: saved, adoptSetAside: async () => saved };
    const { screen, state } = await renderApp({ store, route: ME });
    await screen.getByRole('button', { name: 'Recuperarlo' }).click();
    return { screen, state };
  };
  for (const recover of [fromFile, fromSetAside]) {
    const { screen, state } = await recover();
    await screen.getByRole('button', { name: 'Reemplazar' }).click();
    await expect.poll(() => Object.keys(state().progress.lessons)).toEqual(['u01-l1']);
    await expect.poll(() => state().streak).toMatchObject({ current: 0, best: 1 });
    await expect.element(screen.getByText('Racha: 0 días', { exact: true })).toBeVisible();
    await screen.unmount();
  }
});

// Propias. La app vuelve a la vista otro día, con la pantalla abierta.

// Sin conexión manda la fecha del teléfono, que es la que la prueba adelanta.
const comeBackTomorrow = () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  setDay(new Date(`${addDays(today, 1)}T12:00:00`));
  document.dispatchEvent(new Event('visibilitychange'));
};

test('al volver otro día, Aprender pone al día el recordatorio y el repaso', async () => {
  const s = withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']);
  const tomorrow = Object.fromEntries(Object.values(s.memory).map((m) => [m.itemId, { ...m, due: addDays(today, 1) }]));
  const { screen } = await renderApp({ state: { ...s, memory: tomorrow, lastBackupDay: addDays(today, -13) } });
  await expect.element(screen.getByText('Continuar')).toBeVisible();
  await expect.element(screen.getByText(REMINDER)).not.toBeInTheDocument();
  await expect.element(screen.getByText('Repaso del día')).not.toBeInTheDocument();
  comeBackTomorrow();
  await expect.element(screen.getByText(REMINDER)).toBeVisible();
  await expect.element(screen.getByText('Repaso del día')).toBeVisible();
});
test('al volver otro día, el resultado de un repaso ofrece lo que venció', async () => {
  const s = reviewed(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']);
  const ids = ['u01-w03', 'u01-w04', 'u01-w05', 'u01-w06'];
  const memory = { ...s.memory, ...Object.fromEntries(ids.map((id) => [id, { ...due(id), due: addDays(today, 1) }])) };
  const { screen } = await renderApp({ state: { ...s, memory }, route: { name: 'result' } });
  await expect.element(screen.getByText('Repaso terminado')).toBeVisible();
  await expect.element(screen.getByText('Otro repaso')).not.toBeInTheDocument();
  comeBackTomorrow();
  await expect.element(screen.getByText('Otro repaso')).toBeVisible();
});

// Propias. Lo que dice el encargo y sus pruebas no tocan.

test('Yo muestra la racha actual y la mejor', async () => {
  const s = done();
  const { screen } = await renderApp({ state: { ...s, streak: { ...s.streak, current: 2, best: 9 } }, route: ME });
  await expect.element(screen.getByText('Racha: 2 días', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('Mejor racha: 9 días', { exact: true })).toBeVisible();
});
test('los interruptores de escuchar y de hablar apagan y vuelven a encender, y se guarda', async () => {
  const store = memoryStore();
  const { screen, state } = await renderApp({ store, route: ME });
  for (const [label, key] of [
    ['Ejercicios de escuchar', 'listen'],
    ['Ejercicios de hablar', 'speak'],
  ] as const) {
    const control = screen.getByRole('switch', { name: label });
    await expect.element(control).toBeChecked();
    await control.click();
    await expect.element(control).not.toBeChecked();
    await expect.poll(async () => (await store.load())?.settings[key]).toBe(false);
    await control.click();
    await expect.element(control).toBeChecked();
    expect(state().settings[key]).toBe(true);
  }
});
test('un archivo ajeno o de una versión más nueva dice por qué y no cambia nada', async () => {
  const newer = exportBackup(done(), new Date()).replace(
    version(CURRENT_SCHEMA_VERSION),
    version(CURRENT_SCHEMA_VERSION + 1),
  );
  const { screen, state } = await renderApp({ route: ME });
  const before = state();
  for (const [text, message] of [
    ['una lista de compras', 'Este archivo está dañado.'],
    ['{"app":"otra"}', 'Este archivo no es de Polilingo.'],
    [newer, 'Este respaldo es de una versión más nueva. Actualiza la app primero.'],
  ]) {
    await userEvent.upload(screen.getByTestId('backup-file'), backupFile(text));
    await expect.element(screen.getByText(message, { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Esto reemplaza tu avance actual.')).not.toBeInTheDocument();
  }
  expect(state()).toEqual(before);
});
test('"Cancelar" deja el avance como estaba', async () => {
  const { screen, state } = await renderApp({ route: ME });
  const before = state();
  await userEvent.upload(screen.getByTestId('backup-file'), backupFile(exportBackup(done(), new Date())));
  await screen.getByRole('button', { name: 'Cancelar' }).click();
  await expect.element(screen.getByText('Esto reemplaza tu avance actual.')).not.toBeInTheDocument();
  expect(state()).toEqual(before);
});
test('sin poder compartir el archivo, o si compartir falla, el respaldo se descarga', async () => {
  const failing = vi.fn(async (_data: ShareData) => {
    throw new DOMException('no se pudo', 'NotAllowedError');
  });
  const unused = vi.fn(async (_data: ShareData) => {});
  const downloads: { name: string; url: string }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, url: this.href });
  });
  for (const [share, canShare] of [
    [unused, false],
    [failing, true],
  ] as const) {
    stubShare(share);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => canShare });
    const { screen, state } = await renderApp({ state: done(), route: ME });
    await screen.getByRole('button', { name: 'Guardar respaldo' }).click();
    await expect.poll(() => state().lastBackupDay).toBe(today);
    await screen.unmount();
  }
  expect(unused).not.toHaveBeenCalled();
  expect(failing).toHaveBeenCalledTimes(1);
  expect(downloads.map(({ name }) => name)).toEqual([backupFileName(today), backupFileName(today)]);
  expect(downloads.every(({ url }) => url.startsWith('blob:'))).toBe(true);
});
test('lo que ya no está en el contenido no cuenta para ofrecer el repaso', async () => {
  const { screen } = await renderApp({ state: withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u09-w01']) });
  await expect.element(screen.getByText('Continuar')).toBeVisible();
  await expect.element(screen.getByText('Repaso del día')).not.toBeInTheDocument();
});
test('entrar al repaso sin vencidos o con una lección guardada lleva a Aprender sin tocar nada', async () => {
  const ids = ['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02'];
  const savedLesson = reduce(
    withDue(ids),
    { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: Date.now() },
    testContent,
  );
  for (const s of [withDue(ids.slice(1)), savedLesson]) {
    const { screen, state } = await renderApp({ state: s, route: REVIEW });
    await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'learn' });
    expect(state()).toEqual(s);
    await screen.unmount();
  }
});
test('terminado un repaso, ni "Seguir" ni "atrás" dejan una entrada que empiece otro', async () => {
  for (let i = 0; i < 3; i++) history.pushState(null, '', '#/aprender'); // para que los "atrás" no salgan del historial propio
  // Siete vencidos y un repaso de un ejercicio: al terminarlo quedan de sobra para que una entrada vieja arme otro.
  const choose: Exercise = {
    kind: 'choose',
    id: 'review#1',
    itemId: 'u01-w01',
    direction: 'it-es',
    prompt: 'ciao',
    options: ['hola', 'pan', 'casa', 'sol'],
    answer: 0,
  };
  const s = withDue(['u01-w01', 'u01-w02', 'u01-w03', 'u01-w04', 'u01-w05', 'u01-w06', 'u01-w07']);
  const { screen, state } = await renderApp({
    state: { ...s, activeSession: startSession(REVIEW_ID, 1, [choose], Date.now()) },
  });
  await screen.getByRole('button', { name: 'Repaso del día' }).click();
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByRole('button', { name: 'Otro repaso' })).toBeVisible();
  await screen.getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'home' });
  // Con las salidas reemplazando la entrada, ni el resultado ni el repaso quedan atrás.
  for (let i = 0; i < 2; i++) {
    const moved = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
    history.back();
    await moved;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(parseRoute(location.hash)).toEqual({ name: 'learn' });
  }
  expect(state().activeSession).toBeNull();
});

// Sin un avance legible no se recupera respaldo. Guardarlo pide al menos una lección y que no sea de una versión más nueva.

const NOT_SAVED = 'No se pudo guardar tu avance en este teléfono';
const UNREADABLE = 'No se pudo leer tu avance. Si tienes un respaldo, recupéralo en Yo.';
const CONFIRM = 'Esto reemplaza tu avance actual.';
type Screen = Awaited<ReturnType<typeof renderApp>>['screen'];
const button = (screen: Screen, name: string) => screen.getByRole('button', { name, exact: true });
const SAVE_AND_RECOVER = ['Guardar respaldo', 'Recuperar respaldo'];
const ALL_THREE = [...SAVE_AND_RECOVER, 'Recuperarlo'];
const expectButtons = async (screen: Screen, how: 'toBeEnabled' | 'toBeDisabled', names = ALL_THREE) => {
  for (const name of names) await expect.element(button(screen, name))[how]();
};
const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test('con un avance de una versión más nueva no se guarda ni se recupera, hasta que una lectura salga bien', async () => {
  const share = vi.fn(async (_data: ShareData) => {});
  stubShare(share);
  const createObjectURL = vi.spyOn(URL, 'createObjectURL');
  const store = fakeStore({
    hadNewerState: true,
    setAside: done(),
    load: async () => {
      store.hadNewerState = false; // como el almacén real: lo anota al leer
      return null;
    },
  });
  const { screen, state } = await renderApp({ store, state: done(), route: ME }); // con lecciones: apaga la versión
  await expectButtons(screen, 'toBeDisabled');
  await expect.element(screen.getByText('Actualiza Polilingo para ver tu avance.')).toBeVisible();
  // Forzado, sin esperar a que se habilite: uno deshabilitado no hace nada.
  await button(screen, 'Guardar respaldo').click({ force: true });
  await settle();
  expect(share).not.toHaveBeenCalled();
  expect(createObjectURL).not.toHaveBeenCalled();
  expect(state().lastBackupDay).toBeNull();
  comeBack();
  await expectButtons(screen, 'toBeEnabled');
});
test('si leer falló al arrancar y no hay lecciones, no se guarda ni se recupera', async () => {
  const { store, initial } = await startFrom(fakeStore({ load: () => Promise.reject(new Error('ilegible')) }));
  const { screen } = await renderApp({ store, state: onboarded(initial), route: ME });
  await expectButtons(screen, 'toBeDisabled', SAVE_AND_RECOVER);
  await screen.getByRole('button', { name: '2 lecciones' }).click();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
  comeBack(); // con un guardado fallido no relee: vuelven al abrir la app de nuevo
  await settle();
  await expectButtons(screen, 'toBeDisabled', SAVE_AND_RECOVER);
});
test('si releer falla, no se recupera hasta que una lectura salga bien, pero sí se puede respaldar', async () => {
  let broken = true;
  const store = fakeStore({
    setAside: done(),
    load: async () => {
      if (broken) throw new Error('ilegible');
      return null;
    },
  });
  const { screen } = await renderApp({ store, state: done(), route: ME });
  await expectButtons(screen, 'toBeEnabled');
  await userEvent.upload(screen.getByTestId('backup-file'), backupFile(exportBackup(playFirstLesson(), new Date())));
  await expect.element(screen.getByText(CONFIRM)).toBeVisible();
  comeBack();
  await expect.element(screen.getByText(CONFIRM)).not.toBeInTheDocument(); // el diálogo abierto ya no puede cumplir
  await expectButtons(screen, 'toBeDisabled', ['Recuperar respaldo', 'Recuperarlo']);
  await expect.element(button(screen, 'Guardar respaldo')).toBeEnabled();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
  broken = false;
  comeBack();
  await expectButtons(screen, 'toBeEnabled');
  await expect.element(screen.getByText(CONFIRM)).not.toBeInTheDocument(); // y no reaparece solo
});
test('con un avance dañado no se guarda un respaldo vacío, y recuperar sigue abierto como dice el aviso', async () => {
  const load = vi.fn(async () => onboarded(initialState())); // lo que quedó guardado después de apartar lo dañado
  const { screen } = await renderApp({ store: fakeStore({ hadCorruptState: true, load }), route: ME });
  await expect.element(screen.getByText(UNREADABLE)).toBeVisible();
  await expect.element(button(screen, 'Guardar respaldo')).toBeDisabled();
  await expect.element(button(screen, 'Recuperar respaldo')).toBeEnabled();
  comeBack(); // releer ese estado vacío no le devuelve nada que respaldar
  await expect.poll(() => load.mock.calls.length).toBe(1);
  await settle();
  await expect.element(button(screen, 'Guardar respaldo')).toBeDisabled();
  await userEvent.upload(screen.getByTestId('backup-file'), backupFile(exportBackup(done(), new Date())));
  await screen.getByRole('button', { name: 'Reemplazar' }).click();
  await expect.element(button(screen, 'Guardar respaldo')).toBeEnabled();
});
test('que falle el guardado no quita el respaldo, que es la salida', async () => {
  const store = fakeStore({ save: () => Promise.reject(new Error('sin espacio')) });
  const { screen } = await renderApp({ store, state: done(), route: ME });
  await screen.getByRole('button', { name: '2 lecciones' }).click();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
  await expectButtons(screen, 'toBeEnabled', SAVE_AND_RECOVER);
});
test('lo jugado después de una relectura fallida se puede respaldar, y el archivo lo trae', async () => {
  const share = vi.fn(async (_data: ShareData) => {});
  stubShare(share);
  const save = vi.fn(async (_s: AppState) => {});
  // Sin ninguna lección hecha y con la primera a un ejercicio de terminar.
  const choose: Exercise = {
    kind: 'choose',
    id: 'u01-l1#1',
    itemId: 'u01-w01',
    direction: 'it-es',
    prompt: 'ciao',
    options: ['hola', 'pan', 'casa', 'sol'],
    answer: 0,
  };
  const s = onboarded(initialState());
  const { screen } = await renderApp({
    store: fakeStore({ load: () => Promise.reject(new Error('ilegible')), save }),
    state: {
      ...s,
      settings: { ...s.settings, listen: false, speak: false },
      activeSession: startSession('u01-l1', 1, [choose], Date.now()),
    },
    route: { name: 'lesson', lessonId: 'u01-l1' },
  });
  comeBack();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
  for (const name of ['Entendido', 'hola', 'Comprobar', 'Continuar', 'Seguir'])
    await screen.getByRole('button', { name, exact: true }).click();
  await screen.getByRole('link', { name: 'Yo' }).click();
  expect(save).not.toHaveBeenCalled(); // la lección está solo en la memoria
  await button(screen, 'Guardar respaldo').click();
  await expect.poll(() => share.mock.calls.length).toBe(1);
  const file = importBackup(await share.mock.calls[0][0].files![0].text());
  expect(file.ok && Object.keys(file.state.progress.lessons)).toEqual(['u01-l1']);
});
test('respaldar mientras no se puede releer no hace que la memoria pise lo que guardó otra ventana', async () => {
  stubShare(async () => {});
  const mine = done();
  const other: AppState = { ...mine, settings: { ...mine.settings, dailyGoal: 3 } };
  let broken = true;
  const load = async () => {
    if (broken) throw new Error('ilegible');
    return other;
  };
  const { screen, state } = await renderApp({ store: fakeStore({ load }), state: mine, route: ME });
  comeBack();
  await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
  await button(screen, 'Guardar respaldo').click();
  await expect.poll(() => state().lastBackupDay).toBe(today);
  broken = false;
  comeBack();
  await expect.poll(() => state().settings.dailyGoal).toBe(3); // tomó lo guardado
});
test('al reabrir con un avance dañado, ya sin aviso, tampoco sale un respaldo vacío', async () => {
  // El almacén de verdad: el primer arranque aparta lo dañado y guarda desde cero, y el segundo ya no avisa.
  const db = await openDB('polilingo', 1, { upgrade: (opened) => void opened.createObjectStore('kv') });
  await db.put('kv', { schemaVersion: 1 }, 'state');
  db.close();
  const first = await startFrom(await openStore());
  expect(first.store.hadCorruptState).toBe(true);
  await first.store.save(first.initial);
  const second = await startFrom(await openStore());
  expect(second.store.hadCorruptState).toBe(false);
  const { screen } = await renderApp({ store: second.store, state: onboarded(second.initial), route: ME });
  await expect.element(button(screen, 'Guardar respaldo')).toBeDisabled();
  await expect.element(button(screen, 'Recuperar respaldo')).toBeEnabled();
});
// El gesto de compartir se resuelve al volver a la app, que es cuando se está releyendo.
test.each([
  ['tras una lectura fallida', true],
  ['sin que haya fallado ninguna', false],
])('respaldar con la relectura pendiente, %s, no pisa lo que guardó otra ventana', async (_, failedBefore) => {
  stubShare(async () => {});
  const mine = done();
  const lessons = { ...mine.progress.lessons, 'u01-l2': { day: today, perfect: true } };
  let disk: AppState = { ...mine, progress: { ...mine.progress, lessons } }; // otra ventana hizo la segunda lección
  let broken = failedBefore;
  let finishRead: ((s: AppState) => void) | undefined;
  const save = vi.fn(async (s: AppState) => {
    disk = s;
  });
  const load = () => {
    if (broken) return Promise.reject(new Error('ilegible'));
    return new Promise<AppState>((resolve) => {
      finishRead = resolve;
    });
  };
  const { screen, state } = await renderApp({ store: fakeStore({ save, load }), state: mine, route: ME });
  if (failedBefore) {
    comeBack();
    await expect.element(screen.getByText(NOT_SAVED)).toBeVisible();
    broken = false;
  }
  comeBack();
  await expect.poll(() => finishRead).toBeDefined();
  const read = disk; // lo que la lectura encontró, antes de que se toque "Guardar respaldo"
  await button(screen, 'Guardar respaldo').click();
  await expect.poll(() => state().lastBackupDay).toBe(today);
  const savedSoFar = save.mock.calls.length;
  finishRead!(read);
  await expect.poll(() => save.mock.calls.length).toBeGreaterThan(savedSoFar); // lo que guarda `appOpened`
  expect(Object.keys(disk.progress.lessons)).toEqual(['u01-l1', 'u01-l2']);
  expect(disk.lastBackupDay).toBe(today);
});

// La confirmación de recuperar dice qué entra y qué hay (pedido de Pablo).

const withLessons = (count: number): AppState => {
  const s = done();
  const lessons = Object.fromEntries(
    Array.from({ length: count }, (_, i) => [`u01-l${i + 1}`, { day: '2026-12-21', perfect: true }]),
  );
  return { ...s, progress: { ...s.progress, lessons } };
};
const replaces = (detail: string) => `${CONFIRM} ${detail}`;

test.each([
  [3, 5, 'Trae 3 lecciones y ahora tienes 5.'],
  [1, 0, 'Trae 1 lección y ahora tienes 0.'],
  [0, 1, 'Trae 0 lecciones y ahora tienes 1.'],
])('un respaldo con %i lecciones, teniendo %i, lo dice antes de reemplazar', async (incoming, inPhone, detail) => {
  const { screen } = await renderApp({ state: withLessons(inPhone), route: ME });
  const file = backupFile(exportBackup(withLessons(incoming), new Date()));
  await userEvent.upload(screen.getByTestId('backup-file'), file);
  await expect.element(screen.getByText(replaces(detail), { exact: true })).toBeVisible();
});
test('recuperar lo apartado dice lo mismo antes de reemplazar', async () => {
  const older = withLessons(3);
  const store = fakeStore({ setAside: older, adoptSetAside: async () => older });
  const { screen } = await renderApp({ store, state: withLessons(5), route: ME });
  await button(screen, 'Recuperarlo').click();
  await expect.element(screen.getByText(replaces('Trae 3 lecciones y ahora tienes 5.'), { exact: true })).toBeVisible();
});

test('con una etapa saltada y ninguna lección también se puede guardar un respaldo', async () => {
  const state = onboarded({ ...initialState(), progress: { lessons: {}, skippedStages: [1] } });
  const { screen } = await renderApp({ state, route: ME });
  await expect.element(screen.getByRole('button', { name: 'Guardar respaldo' })).toBeEnabled();
});
