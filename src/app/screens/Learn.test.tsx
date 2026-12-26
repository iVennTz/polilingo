// Con renderApp, onboarded y fakeStore de 'src/test/render'; ninguna necesita la pantalla de la lección.
import { expect, onTestFinished, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { loadContent } from '../../content/load';
import type { Content } from '../../content/schema';
import { addDays, dayKey } from '../../engine/calendar';
import { nextLesson } from '../../engine/progress';
import { initialState, type AppState } from '../../storage/state';
import { playFirstLesson, testContent } from '../../test/helpers';
import { fakeStore, onboarded, renderApp } from '../../test/render';
import { reduce } from '../reducer';
import { parseRoute } from '../router';
// Aquí se mide: hacen falta los estilos.
import '../../styles/tokens.css';
import '../../styles/base.css';
import '../../styles/games.css';

// Sin voz ni micrófono reales: el reproductor los consulta al entrar.
vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
  ttsReady: vi.fn(async () => true),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn(() => true) }));

test('al volver a primer plano relee el estado y revisa la racha', async () => {
  const saved = onboarded(playFirstLesson()); // lo guardado: una lección hecha el 2026-12-21, como si la hubiera terminado otra ventana
  const { state } = await renderApp({ store: fakeStore({ load: async () => saved }) }); // la app parte con el estado por defecto, sin lecciones
  expect(state().progress.lessons).toEqual({});
  document.dispatchEvent(new Event('visibilitychange')); // en la prueba la página ya está visible
  await expect.poll(() => Object.keys(state().progress.lessons)).toEqual(['u01-l1']); // releyó lo guardado
  await expect.poll(() => state().streak.checkedThrough).toBe(addDays(dayKey(new Date()), -1)); // appOpened revisó la racha hasta ayer
});
test('si el avance guardado no se pudo leer, lo avisa', async () => {
  const { screen } = await renderApp({ store: fakeStore({ hadCorruptState: true }) });
  await expect
    .element(screen.getByText('No se pudo leer tu avance. Si tienes un respaldo, recupéralo en Yo.'))
    .toBeVisible();
});
test('con todas las lecciones hechas, Aprender lo dice y no ofrece "Continuar"', async () => {
  const s = onboarded(initialState());
  const lessons = Object.fromEntries(
    testContent.units.flatMap((u) => u.lessons).map((l) => [l.id, { day: '2026-12-21', perfect: true }]),
  );
  const { screen } = await renderApp({ state: { ...s, progress: { ...s.progress, lessons } } }); // las diez lecciones de testContent: nextLesson da null
  await expect.element(screen.getByText('Terminaste todas las lecciones que hay por ahora.')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
});
test('con una lección guardada, "Continuar" la retoma', async () => {
  // está repitiendo 'u01-l1'
  const s = reduce(
    onboarded(playFirstLesson()),
    { type: 'lessonStarted', lessonId: 'u01-l1', seed: 2, now: Date.now() },
    testContent,
  );
  expect(nextLesson(testContent.course, testContent.units, s.progress)).toBe('u01-l2');
  const { screen } = await renderApp({ state: s });
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});
test('desde Aprender se abre una lección ya hecha, y las bloqueadas no se pueden tocar', async () => {
  const { titleEs: title, situationEs } = testContent.units[0];
  const content: Content = {
    ...testContent,
    course: { stages: [...testContent.course.stages, { id: 2, titleEs: 'Etapa vacía', unitIds: [] }] },
  };
  const { screen } = await renderApp({ state: onboarded(playFirstLesson()), content });
  await expect.element(screen.getByText(situationEs, { exact: true })).toBeVisible();
  await expect.element(screen.getByText('1 de 5', { exact: true })).toBeVisible(); // el avance de la unidad
  await expect.element(screen.getByText('Etapa vacía')).not.toBeInTheDocument();
  await expect.element(screen.getByRole('button', { name: `${title}, lección 3`, exact: true })).toBeDisabled();
  await screen.getByRole('button', { name: `${title}, lección 1, hecha`, exact: true }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});

test('en Aprender el aviso de respaldo trae «Guardar respaldo», y guardarlo lo quita', async () => {
  const s = onboarded(initialState());
  const lessons = Object.fromEntries(
    testContent.units.flatMap((u) => u.lessons).map((l) => [l.id, { day: '2026-12-21', perfect: true }]),
  );
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }); // se descarga
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  onTestFinished(() => {
    delete (navigator as { canShare?: unknown }).canShare;
    download.mockRestore();
  });
  const { screen, state } = await renderApp({ state: { ...s, progress: { ...s.progress, lessons } } });
  await screen.getByRole('button', { name: 'Guardar respaldo' }).click();
  await expect.poll(() => state().lastBackupDay).toBe(dayKey(new Date()));
  expect(download).toHaveBeenCalledTimes(1);
  await expect.element(screen.getByText('Guarda un respaldo de tu avance.')).not.toBeInTheDocument();
});

// El curso de verdad, con sus ocho etapas, en un teléfono chico.
const real = loadContent();
const small = () => page.viewport(360, 640);
const withProgress = (progress: Partial<AppState['progress']>): AppState => {
  const s = onboarded(initialState());
  return { ...s, progress: { ...s.progress, ...progress } };
};
const expanded = () => document.querySelectorAll('[aria-expanded="true"]');

test('solo la etapa actual parte abierta', async () => {
  await small();
  const { screen } = await renderApp({ content: real });
  await expect.element(screen.getByRole('button', { name: /^Primeros pasos/ })).toBeVisible();
  expect(expanded()).toHaveLength(1);
  expect(document.querySelectorAll('.unit')).toHaveLength(5);
  // Abrir otra no cierra la actual, y tocarla de nuevo la pliega.
  const second = screen.getByRole('button', { name: /^El barrio/ });
  await second.click();
  expect(expanded()).toHaveLength(2);
  await second.click();
  expect(expanded()).toHaveLength(1);
});
test('con una lección guardada, la etapa abierta es la de esa lección', async () => {
  const s = reduce(
    withProgress({ skippedStages: [1] }),
    { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: Date.now() },
    real,
  );
  const { screen } = await renderApp({ content: real, state: s });
  await expect
    .element(screen.getByRole('button', { name: /^Primeros pasos/ }))
    .toHaveAttribute('aria-expanded', 'true');
  expect(expanded()).toHaveLength(1);
});
test('la etapa actual queda a la vista sin desplazarse', async () => {
  await small();
  for (const [skippedStages, name] of [
    [[], /^Primeros pasos/],
    [[1, 2, 3, 4, 5, 6, 7], /^Soltura/],
  ] as const) {
    const { screen } = await renderApp({ content: real, state: withProgress({ skippedStages: [...skippedStages] }) });
    const header = screen.getByRole('button', { name });
    await expect.element(header).toHaveAttribute('aria-expanded', 'true');
    const { bottom } = header.element().getBoundingClientRect();
    expect(bottom).toBeLessThanOrEqual(640);
    // Ni escondida bajo el pie.
    expect(bottom).toBeLessThanOrEqual(document.querySelector('.dock')!.getBoundingClientRect().top);
    for (const toggle of document.querySelectorAll('[aria-expanded]')) {
      const { height } = toggle.getBoundingClientRect();
      expect(height).toBeGreaterThanOrEqual(48);
      expect(height).toBeLessThanOrEqual(56);
    }
    await screen.unmount();
  }
});
test('no se sale a lo ancho con todo abierto', async () => {
  await small();
  await renderApp({ content: real, state: withProgress({ skippedStages: [1, 2, 3] }) });
  for (const toggle of document.querySelectorAll<HTMLElement>('[aria-expanded="false"]')) toggle.click();
  await expect.poll(() => expanded().length).toBe(8);
  expect(document.querySelectorAll('.unit')).toHaveLength(40);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
});
test('cada etapa dice su avance', async () => {
  const lessons = { 'u01-l1': { day: '2026-12-21', perfect: true } };
  const { screen } = await renderApp({ content: real, state: withProgress({ lessons }) });
  await expect.element(screen.getByText('1 de 25', { exact: true })).toBeVisible();
  expect(screen.getByText('0 de 25', { exact: true }).elements()).toHaveLength(7);
});
test('una etapa saltada se abre y sus lecciones se pueden hacer', async () => {
  const { screen, state } = await renderApp({ content: real, state: withProgress({ skippedStages: [1] }) });
  const first = screen.getByRole('button', { name: /^Primeros pasos.*saltada/ });
  await expect.element(first).toHaveAttribute('aria-expanded', 'false');
  await first.click();
  await screen
    .getByRole('button', { name: `${real.units.find(({ id }) => id === 'u03')!.titleEs}, lección 1` })
    .click();
  await expect.poll(() => state().activeSession?.lessonId).toBe('u03-l1');
});
