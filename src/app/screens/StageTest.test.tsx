// La prueba de etapa y la de nivel, con las cuatro etapas de `stagesContent`.
import { expect, test, vi } from 'vitest';
import { current } from '../../engine/session';
import { initialState, type AppState } from '../../storage/state';
import { stagesContent } from '../../test/helpers';
import { onboarded, renderApp } from '../../test/render';
import { reduce } from '../reducer';
import { parseRoute, type Route } from '../router';

// Sin voz ni micrófono reales: el reproductor los consulta al entrar.
vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
  ttsReady: vi.fn(async () => true),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn(() => true) }));

type Mode = 'stageTest' | 'placement';
type Screen = Awaited<ReturnType<typeof renderApp>>['screen'];
const TEST_1: Route = { name: 'stageTest', stage: 1 };
const PLACEMENT: Route = { name: 'placement' };
const LEARN: Route = { name: 'learn' };
const LESSON_1: Route = { name: 'lesson', lessonId: 'u01-l1' };
const KEEP = { name: 'Seguir la que tenía' };
const TEST_DISCARD = 'Tienes una prueba a medias. Si partes otra cosa, se pierde.';
const LESSON_DISCARD = 'Tienes una lección a medias. Si partes la prueba, se pierde.';
const DEAF_MS = 500; // lo que el diálogo, recién aparecido, ignora los toques

const fresh = (skippedStages: number[] = []): AppState => {
  const s = onboarded(initialState());
  return { ...s, progress: { ...s.progress, skippedStages } };
};
const begin = (mode: Mode, stage = 1, s = fresh()) =>
  reduce(s, { type: 'stageTestStarted', stage, mode, seed: 7, now: Date.now() }, stagesContent);
/** Responde `count` ejercicios, los primeros `right` bien. */
const answer = (s: AppState, count: number, right = count): AppState => {
  let state = s;
  for (let i = 0; i < count; i++) {
    const { id } = current(state.activeSession!)!;
    const outcome = i < right ? 'correct' : 'wrong';
    state = reduce(state, { type: 'answered', exerciseId: id, outcome }, stagesContent);
  }
  return state;
};
const lessonAt = (answered: number) =>
  answer(
    reduce(fresh(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: Date.now() }, stagesContent),
    answered,
  );
const show = (state: AppState, route: Route) => renderApp({ state, route, content: stagesContent });
const route = () => parseRoute(location.hash);
const tapDialog = async (screen: Screen, button: { name: string }) => {
  await expect.element(screen.getByRole('dialog')).toBeVisible();
  await new Promise((resolve) => setTimeout(resolve, DEAF_MS + 100));
  await screen.getByRole('button', button).click();
};
/** Falla en pantalla el último ejercicio que queda: la sesión se cierra como en la app. */
const failLast = async (screen: Screen, s: AppState) => {
  const exercise = current(s.activeSession!)!;
  if ('options' in exercise) {
    const answerText = exercise.kind === 'fill' ? exercise.answer : exercise.options[exercise.answer];
    const wrong = exercise.options.find((option) => option !== answerText)!;
    await screen.getByRole('button', { name: wrong, exact: true }).click();
  } else await screen.getByRole('textbox').fill('zzz');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
};

test('desde "Ya sé esto" empieza la prueba de la primera etapa sin terminar', async () => {
  const { screen, state } = await show(fresh(), LEARN);
  await screen.getByRole('button', { name: 'Ya sé esto' }).click();
  await expect.poll(route).toEqual(TEST_1);
  await expect.element(screen.getByRole('heading', { name: /^Prueba: / })).toBeVisible();
  await expect
    .element(screen.getByText('Son 20 preguntas. Con 16 buenas te saltas la etapa. Si no, todo queda igual.'))
    .toBeVisible();
  expect(state().activeSession).toMatchObject({ mode: 'stageTest', stage: 1, cursor: 0 });
  expect(state().activeSession!.queue).toHaveLength(20);
});

test.each([
  ['stageTest', TEST_1, '4 de 20'],
  ['placement', PLACEMENT, '4 de 10'],
] as const)('recargar a mitad retoma la prueba en el mismo ejercicio y modo (%s)', async (mode, path, shown) => {
  const s = answer(begin(mode), 3);
  const { screen, state } = await show(s, path);
  await expect.element(screen.getByText(shown)).toBeVisible();
  await expect.element(screen.getByText(/^Son \d+ preguntas/)).not.toBeInTheDocument();
  expect(state().activeSession).toEqual(s.activeSession);
});

test.each<[string, Route]>([
  ['Aprender', LEARN],
  ['la Casa', { name: 'home' }],
])('con una prueba guardada, %s ofrece "Seguir la prueba"', async (_name, path) => {
  const s: AppState = { ...answer(begin('stageTest'), 3), houseMode: 'list' };
  const { screen, state } = await show(s, path);
  await expect.element(screen.getByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Seguir la prueba' }).click();
  await expect.poll(route).toEqual(TEST_1);
  expect(state().activeSession).toEqual(s.activeSession);
});

test('con una lección a medias la prueba pregunta antes, y no la toca', async () => {
  const s = lessonAt(2);
  const { screen, state } = await show(s, TEST_1);
  await expect.element(screen.getByRole('dialog', { name: LESSON_DISCARD })).toBeVisible();
  await tapDialog(screen, KEEP);
  await expect.poll(route).toEqual(LESSON_1);
  expect(state().activeSession).toEqual(s.activeSession);
});
test('«Empezar la prueba» descarta la lección a medias', async () => {
  const { screen, state } = await show(lessonAt(2), TEST_1);
  await tapDialog(screen, { name: 'Empezar la prueba' });
  await expect.poll(() => state().activeSession).toMatchObject({ mode: 'stageTest', stage: 1, cursor: 0 });
});

test('con una prueba a medias, abrir una lección pregunta, y "Seguir la que tenía" vuelve a la prueba', async () => {
  const s = answer(begin('placement'), 2);
  const { screen, state } = await show(s, LESSON_1);
  await expect.element(screen.getByRole('dialog', { name: TEST_DISCARD })).toBeVisible();
  await tapDialog(screen, KEEP);
  await expect.poll(route).toEqual(PLACEMENT);
  expect(state().activeSession).toEqual(s.activeSession);
});

test('con otra prueba guardada, la ruta lleva a esa y no la toca', async () => {
  const s = begin('placement');
  const { screen, state } = await show(s, TEST_1);
  await expect.poll(route).toEqual(PLACEMENT);
  await expect.element(screen.getByRole('heading', { name: /^Prueba de nivel: / })).toBeVisible();
  expect(state().activeSession).toEqual(s.activeSession);
});

test('una prueba sin respuestas no pregunta al abrir una lección, y con una respuesta sí', async () => {
  const first = await show(begin('stageTest'), LESSON_1);
  await expect.poll(() => first.state().activeSession?.lessonId).toBe('u01-l1');
  await expect.element(first.screen.getByRole('dialog')).not.toBeInTheDocument();
  await first.screen.unmount();
  const second = await show(answer(begin('stageTest'), 1), LESSON_1);
  await expect.element(second.screen.getByRole('dialog', { name: TEST_DISCARD })).toBeVisible();
});

test('una prueba respondida entera y sin cerrar se cobra al abrir una lección', async () => {
  const { state } = await show(answer(begin('stageTest'), 20), LESSON_1);
  await expect.poll(() => state().activeSession?.lessonId).toBe('u01-l1');
  expect(state().progress.skippedStages).toEqual([1]);
  expect(state().wallet.moves).toBe(50);
});
test('una prueba respondida entera y sin cerrar se cobra al abrir la de la etapa siguiente, que empieza', async () => {
  const { state } = await show(answer(begin('stageTest'), 20), { name: 'stageTest', stage: 2 });
  await expect.poll(() => state().activeSession).toMatchObject({ mode: 'stageTest', stage: 2, cursor: 0 });
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(route()).toEqual({ name: 'stageTest', stage: 2 }); // no pasó por el resultado
  expect(state().progress.skippedStages).toEqual([1]);
});

test('aprobar muestra "Etapa lista" y "Seguir" lleva a la Casa', async () => {
  const s = answer(begin('stageTest'), 19);
  const { screen, state } = await show(s, TEST_1);
  await failLast(screen, s);
  const title = stagesContent.course.stages[0].titleEs;
  await expect.element(screen.getByRole('heading', { name: `Etapa lista: ${title}` })).toBeVisible();
  for (const text of ['19 de 20', 'Sus unidades quedan abiertas, por si quieres hacerlas.', '50 movimientos'])
    await expect.element(screen.getByText(text, { exact: true })).toBeVisible();
  await expect.element(screen.getByText(/Racha|puntos|Meta/)).not.toBeInTheDocument();
  expect(state().progress.skippedStages).toEqual([1]);
  await screen.getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(route).toEqual({ name: 'home' });
});
test('reprobar dice "Todavía no" y no cambia el avance', async () => {
  const s = answer(begin('stageTest'), 19, 10);
  const { screen, state } = await show(s, TEST_1);
  await failLast(screen, s);
  await expect.element(screen.getByRole('heading', { name: 'Todavía no' })).toBeVisible();
  await expect.element(screen.getByText('10 de 20', { exact: true })).toBeVisible();
  await expect.element(screen.getByText(/movimientos/)).not.toBeInTheDocument();
  expect(state().progress).toEqual(s.progress);
});

test('la prueba de nivel pasa sola a la etapa siguiente y al reprobar dice dónde partir', async () => {
  const [, second] = stagesContent.course.stages;
  const s = answer(begin('placement'), 9);
  const { screen, state } = await show(s, PLACEMENT);
  await failLast(screen, s);
  await expect.element(screen.getByRole('heading', { name: `Prueba de nivel: ${second.titleEs}` })).toBeVisible();
  expect(state().activeSession).toMatchObject({ mode: 'placement', stage: 2, cursor: 0 });
  expect(route()).toEqual(PLACEMENT);
  await screen.unmount();

  const last = answer(state(), 9, 2);
  const end = await show(last, PLACEMENT);
  await failLast(end.screen, last);
  await expect.element(end.screen.getByRole('heading', { name: 'Ya sabemos dónde partir' })).toBeVisible();
  await expect.element(end.screen.getByText(`Partes en «${second.titleEs}».`)).toBeVisible();
});
test('aprobar la de nivel hasta la 3 parte en la 4', async () => {
  const s = answer(begin('placement', 3, fresh([1, 2])), 9);
  const { screen } = await show(s, PLACEMENT);
  await failLast(screen, s);
  await expect.element(screen.getByText(`Partes en «${stagesContent.course.stages[3].titleEs}».`)).toBeVisible();
});

test('salir de la prueba la descarta y vuelve a Aprender', async () => {
  const { screen, state } = await show(begin('stageTest'), TEST_1); // también sin respuestas
  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect.element(screen.getByText('¿Salir de la prueba? Lo que respondiste no se guarda.')).toBeVisible();
  await screen.getByRole('button', { name: 'Sí, salir' }).click();
  await expect.poll(route).toEqual(LEARN);
  expect(state().activeSession).toBeNull();
});

test('una etapa que no toca lleva a Aprender sin empezar nada', async () => {
  const { state } = await show(fresh(), { name: 'stageTest', stage: 3 });
  await expect.poll(route).toEqual(LEARN);
  expect(state().activeSession).toBeNull();
});
test('después de la etapa 3, la de nivel lleva a Aprender', async () => {
  const { state } = await show(fresh([1, 2, 3]), PLACEMENT);
  await expect.poll(route).toEqual(LEARN);
  expect(state().activeSession).toBeNull();
});

test('sin bienvenida, las dos rutas llevan a la bienvenida', async () => {
  for (const path of [TEST_1, PLACEMENT]) {
    const { screen, state } = await show(initialState(), path);
    await expect.poll(route).toEqual({ name: 'welcome' });
    expect(state().activeSession).toBeNull();
    await screen.unmount();
  }
});
