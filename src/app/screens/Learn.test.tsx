// Con renderApp, onboarded y fakeStore de 'src/test/render'; ninguna necesita la pantalla de la lección.
import { expect, test, vi } from 'vitest';
import type { Content } from '../../content/schema';
import { addDays, dayKey } from '../../engine/calendar';
import { nextLesson } from '../../engine/progress';
import { initialState } from '../../storage/state';
import { playFirstLesson, testContent } from '../../test/helpers';
import { fakeStore, onboarded, renderApp } from '../../test/render';
import { reduce } from '../reducer';
import { parseRoute } from '../router';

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
