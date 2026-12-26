// Con renderApp, onboarded, withQueue y fakeStore de 'src/test/render'.
import { expect, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { addDays, dayKey } from '../../engine/calendar';
import type { Exercise } from '../../engine/exercises';
import { current, startSession, submit } from '../../engine/session';
import { memoryStore } from '../../storage/db';
import { initialState, type AppState } from '../../storage/state';
import { play, playFirstLesson, testContent } from '../../test/helpers';
import { fakeStore, onboarded, renderApp, withQueue } from '../../test/render';
import { reduce } from '../reducer';
import { parseRoute, type Route } from '../router';

// Sin voz ni micrófono reales: el reproductor los consulta al entrar.
vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
  ttsReady: vi.fn(async () => true),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn(() => true) }));

const note = testContent.units[0].notes[0]; // 'u01-n1', la nota de la lección 'u01-l1'
const LESSON_1: Route = { name: 'lesson', lessonId: 'u01-l1' };
const LESSON_2: Route = { name: 'lesson', lessonId: 'u01-l2' };
// Sin escuchar ni hablar: la lección trae solo ejercicios de leer y escribir
const quiet = (): AppState => {
  const s = onboarded(initialState());
  return { ...s, settings: { ...s.settings, listen: false, speak: false } };
};
// La lección 'u01-l1' ya empezada, con dos ejercicios respondidos: el cursor queda en el tercero
const atThird = (): AppState => {
  let s = reduce(quiet(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: Date.now() }, testContent);
  for (let i = 0; i < 2; i++)
    s = reduce(s, { type: 'answered', exerciseId: current(s.activeSession!)!.id, outcome: 'correct' }, testContent);
  return s;
};
const choose = (n: number): Exercise => ({
  kind: 'choose',
  id: `u01-l2#${n}`,
  itemId: 'u01-w11',
  direction: 'it-es',
  prompt: 'ciao',
  options: ['hola', 'pan', 'casa', 'sol'],
  answer: 0,
});
const write = (n: number, noteId?: string): Exercise => ({
  kind: 'write',
  id: `u01-l2#${n}`,
  itemId: 'u01-p07',
  direction: 'es-it',
  prompt: 'Buenos días',
  accepts: ['Buongiorno'],
  ...(noteId ? { noteId } : {}),
});

test('retoma una lección en curso en el mismo ejercicio', async () => {
  const s = atThird();
  const { screen, state } = await renderApp({ state: s, route: LESSON_1 });
  await expect.element(screen.getByText('3 de 15')).toBeVisible();
  expect(state().activeSession).toEqual(s.activeSession); // no la empezó de nuevo
});
test('si guardar falla, avisa y deja seguir', async () => {
  const failing = fakeStore({
    save: async () => {
      throw new Error('sin espacio');
    },
  });
  const { screen } = await renderApp({ store: failing, state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('No se pudo guardar tu avance en este teléfono')).toBeVisible();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
});
test('una lección con nota la muestra antes del primer ejercicio', async () => {
  const { screen } = await renderApp({ state: quiet(), route: LESSON_1 });
  await expect.element(screen.getByText(note.titleEs)).toBeVisible();
  await expect.element(screen.getByText('1 de 15')).not.toBeInTheDocument(); // la nota no es un ejercicio
  await screen.getByRole('button', { name: 'Entendido' }).click();
  await expect.element(screen.getByText('1 de 15')).toBeVisible();
  await expect.element(screen.getByText(note.titleEs)).not.toBeInTheDocument();
});
test('cada respuesta se compara con las palabras de su idioma', async () => {
  const content = structuredClone(testContent);
  const words = content.units[0].words;
  words[0].it = 'posta';
  words[1].it = 'porta';
  words[2].es = 'pesos';
  words[3].es = 'besos';
  const toItalian: Exercise = {
    kind: 'write',
    id: 'u01-l2#1',
    itemId: 'u01-p07',
    direction: 'es-it',
    prompt: 'el correo',
    accepts: ['posta'],
  };
  const toSpanish: Exercise = {
    kind: 'write',
    id: 'u01-l2#2',
    itemId: 'u01-p08',
    direction: 'it-es',
    prompt: 'i pesi',
    accepts: ['pesos'],
  };
  const { screen } = await renderApp({ content, state: withQueue([toItalian, toSpanish]), route: LESSON_2 });
  // con los léxicos cruzados o vacíos, las dos saldrían como error de tipeo
  for (const [answer, feedback] of [
    ['porta', 'La respuesta es: postaEscribiste: porta'],
    ['besos', 'La respuesta es: pesosEscribiste: besos'],
  ]) {
    await screen.getByRole('textbox').fill(answer);
    await screen.getByRole('button', { name: 'Comprobar' }).click();
    await expect.element(screen.getByText(feedback)).toBeVisible();
    await screen.getByRole('button', { name: 'Continuar' }).click();
    await expect.element(screen.getByText(feedback)).not.toBeInTheDocument();
  }
});
test('fallar un ejercicio con nota ofrece "Ver la nota" y la despliega', async () => {
  const { screen } = await renderApp({ state: withQueue([write(1, note.id), choose(2)]), route: LESSON_2 });
  await screen.getByRole('textbox').fill('Buonasera');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('La respuesta es: BuongiornoEscribiste: Buonasera')).toBeVisible();
  await expect.element(screen.getByText(note.titleEs)).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Ver la nota' }).click();
  await expect.element(screen.getByText(note.titleEs)).toBeVisible();
});
test('fallar un ejercicio sin nota no ofrece "Ver la nota"', async () => {
  const { screen } = await renderApp({ state: withQueue([write(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('textbox').fill('Buonasera');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('La respuesta es: BuongiornoEscribiste: Buonasera')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Ver la nota' })).not.toBeInTheDocument();
});
test('al retomar una lección ya empezada no se vuelve a mostrar la nota', async () => {
  const { screen } = await renderApp({ state: atThird(), route: LESSON_1 });
  await expect.element(screen.getByText('3 de 15')).toBeVisible();
  await expect.element(screen.getByText(note.titleEs)).not.toBeInTheDocument();
  await expect.element(screen.getByRole('button', { name: 'Entendido' })).not.toBeInTheDocument();
});
test('con un avance de una versión más nueva, pide actualizar y no guarda encima', async () => {
  const save = vi.fn(async (_s: AppState) => {});
  const newer = fakeStore({ save, hadNewerState: true });
  const { screen, state } = await renderApp({ store: newer, state: quiet(), route: LESSON_1 });
  await expect.element(screen.getByText('Actualiza Polilingo para ver tu avance.')).toBeVisible();
  await expect.poll(() => state().activeSession?.lessonId).toBe('u01-l1'); // la app sigue: la lección empezó
  expect(save).not.toHaveBeenCalled();
});
test('si guardar había fallado, volver a primer plano no relee lo guardado', async () => {
  const load = vi.fn(async () => onboarded(playFirstLesson())); // lo guardado quedó atrás: no tiene la lección en curso
  const failing = fakeStore({
    load,
    save: async () => {
      throw new Error('sin espacio');
    },
  });
  const { screen, state } = await renderApp({
    store: failing,
    state: withQueue([choose(1), choose(2)]),
    route: LESSON_2,
  });
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('No se pudo guardar tu avance en este teléfono')).toBeVisible();
  document.dispatchEvent(new Event('visibilitychange'));
  await expect.poll(() => state().streak.checkedThrough).toBe(addDays(dayKey(new Date()), -1)); // appOpened sí se despachó
  expect(load).not.toHaveBeenCalled();
  await expect.element(screen.getByText('2 de 2')).toBeVisible(); // la lección en curso sigue ahí
});
test('si responde mientras se relee lo guardado, lo leído se descarta', async () => {
  let finishLoad!: (s: AppState) => void;
  const slow = fakeStore({
    load: () =>
      new Promise<AppState | null>((resolve) => {
        finishLoad = resolve;
      }),
  });
  const { screen, state } = await renderApp({ store: slow, state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  document.dispatchEvent(new Event('visibilitychange')); // empieza a releer
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  finishLoad(onboarded(playFirstLesson())); // lo leído llega tarde y no tiene la lección en curso
  await expect.poll(() => state().streak.checkedThrough).toBe(addDays(dayKey(new Date()), -1)); // appOpened sí se despachó
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
});
test('cuando un guardado posterior sale bien, el aviso se quita', async () => {
  let fail = true;
  const flaky = fakeStore({
    save: async () => {
      if (fail) throw new Error('sin espacio');
    },
  });
  const { screen } = await renderApp({ store: flaky, state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  const answer = async () => {
    await screen.getByRole('button', { name: 'hola' }).click();
    await screen.getByRole('button', { name: 'Comprobar' }).click();
    await screen.getByRole('button', { name: 'Continuar' }).click();
  };
  await answer(); // el primer ejercicio: guardar falla
  await expect.element(screen.getByText('No se pudo guardar tu avance en este teléfono')).toBeVisible();
  fail = false;
  await answer(); // el segundo: guardar sale bien
  await expect.element(screen.getByText('No se pudo guardar tu avance en este teléfono')).not.toBeInTheDocument();
});
test('confirmar "Salir" en una lección vuelve a Aprender y la deja guardada', async () => {
  const s = atThird();
  const { screen, state } = await renderApp({ state: s, route: LESSON_1 });
  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await expect
    .element(screen.getByText('¿Salir de la lección? Queda guardada por un día, o hasta que empieces otra.'))
    .toBeVisible();
  await screen.getByRole('button', { name: 'Sí, salir' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'learn' });
  expect(state().activeSession).toEqual(s.activeSession); // sigue guardada: no se despacha nada
});
test('si la lección pasó las 24 horas, al volver a primer plano va a Aprender y no deja la pantalla vacía', async () => {
  const s = atThird();
  const old: AppState = { ...s, activeSession: { ...s.activeSession!, startedAt: Date.now() - 25 * 3600 * 1000 } };
  const { screen, state } = await renderApp({ store: fakeStore(), state: old, route: LESSON_1 });
  await expect.element(screen.getByText('3 de 15')).toBeVisible();
  document.dispatchEvent(new Event('visibilitychange'));
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'learn' });
  expect(state().activeSession).toBeNull();
});
test('fallar dos veces el único pendiente lo muestra limpio cada vez, y al acertar termina', async () => {
  const { screen, state } = await renderApp({ state: withQueue([choose(1)]), route: LESSON_2 });
  for (let i = 0; i < 2; i++) {
    await expect.element(screen.getByRole('button', { name: 'Comprobar' })).toBeDisabled(); // sin la respuesta anterior
    await screen.getByRole('button', { name: 'pan' }).click();
    await screen.getByRole('button', { name: 'Comprobar' }).click();
    await expect.element(screen.getByText('La respuesta es: hola')).toBeVisible();
    await screen.getByRole('button', { name: 'Continuar' }).click();
    await expect.element(screen.getByText('La respuesta es: hola')).not.toBeInTheDocument();
  }
  expect(state().activeSession!.phase).toBe('retry');
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'result' });
});
test('una lección que no existe o está bloqueada lleva a Aprender sin empezar nada', async () => {
  for (const lessonId of ['u09-l1', 'u01-l3']) {
    const { screen, state } = await renderApp({ state: quiet(), route: { name: 'lesson', lessonId } });
    await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'learn' });
    expect(state().activeSession).toBeNull();
    await screen.unmount(); // la segunda vuelta parte con la pantalla limpia
  }
});

// Propias. El historial: ninguna salida deja una entrada que vuelva a empezar una lección.

// Entradas de relleno: así los "atrás" de la prueba no se salen de su propio historial.
const padHistory = () => {
  for (let i = 0; i < 3; i++) history.pushState(null, '', '#/aprender');
};
/** El gesto "atrás", y el rato que tarda en montarse lo que haya detrás. */
const back = async () => {
  const moved = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
  history.back();
  await moved;
  await new Promise((resolve) => setTimeout(resolve, 100));
};

test('salir de una lección no deja en el historial una entrada que la vuelva a empezar', async () => {
  padHistory();
  const done = onboarded(playFirstLesson()); // 'u01-l1' hecha
  const s: AppState = { ...done, settings: { ...done.settings, listen: false, speak: false } };
  const { screen, state } = await renderApp({ state: s });
  const leave = async () => {
    await screen.getByRole('button', { name: 'Salir', exact: true }).click();
    await screen.getByRole('button', { name: 'Sí, salir' }).click();
    await expect.element(screen.getByRole('button', { name: 'Continuar' })).toBeVisible();
  };
  await screen.getByRole('button', { name: 'u01titulo, lección 1, hecha' }).click();
  await screen.getByRole('button', { name: 'Entendido' }).click();
  await leave();
  await screen.getByRole('button', { name: 'u01titulo, lección 2' }).click();
  await leave();
  const saved = state().activeSession!;
  expect(saved.lessonId).toBe('u01-l2');
  for (let i = 0; i < 3; i++) await back();
  expect(state().activeSession).toEqual(saved); // la de 'u01-l1' no la reemplazó
  expect(parseRoute(location.hash)).toEqual({ name: 'learn' });
});

test('después de salir, volver y terminar, "atrás" no empieza de nuevo la lección hecha', async () => {
  padHistory();
  const { screen, state } = await renderApp({ state: withQueue([choose(1)]) });
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await screen.getByRole('button', { name: 'Salir', exact: true }).click();
  await screen.getByRole('button', { name: 'Sí, salir' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'result' });
  for (let i = 0; i < 2; i++) await back();
  expect(state().activeSession).toBeNull(); // una nueva, además, borraría el resultado
  expect(state().lastResult).not.toBeNull();
});

// Propias. Con algo respondido, otra lección no reemplaza a la que está a medias sin preguntar.

const DISCARD = 'Tienes una lección a medias. Si partes otra, se pierde.';
const KEEP = { name: 'Seguir la que tenía' };
const START_OTHER = { name: 'Empezar la otra' };
const DEAF_MS = 500; // lo que el diálogo, recién aparecido, ignora los toques
/** Responde el diálogo cuando ya hace caso. */
const answerDialog = async (screen: Awaited<ReturnType<typeof renderApp>>['screen'], button: { name: string }) => {
  await expect.element(screen.getByRole('dialog')).toBeVisible();
  await new Promise((resolve) => setTimeout(resolve, DEAF_MS + 100));
  await screen.getByRole('button', button).click();
};
/** 'u01-l1' hecha y, de 'u01-l2', tantos ejercicios respondidos como se pidan. */
const secondAt = (answered: number, startedAt = Date.now()): AppState => {
  const done = onboarded(playFirstLesson());
  const settings = { ...done.settings, listen: false, speak: false };
  let s = reduce(
    { ...done, settings },
    { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: startedAt },
    testContent,
  );
  for (let i = 0; i < answered; i++)
    s = reduce(s, { type: 'answered', exerciseId: current(s.activeSession!)!.id, outcome: 'correct' }, testContent);
  return s;
};

test('abrir otra desde el mapa con una a medias pregunta antes, y no la toca', async () => {
  const s = secondAt(2);
  const { screen, state } = await renderApp({ state: s });
  await screen.getByRole('button', { name: 'u01titulo, lección 1, hecha' }).click();
  await expect.element(screen.getByRole('dialog', { name: DISCARD })).toBeVisible();
  await expect.element(screen.getByRole('button', KEEP)).toHaveFocus(); // lo que no pierde nada queda a mano
  expect(state().activeSession).toEqual(s.activeSession);
});

test('«Seguir la que tenía» vuelve a ella, en el mismo ejercicio, y "atrás" no pregunta otra vez', async () => {
  padHistory();
  const s = secondAt(2);
  const { screen, state } = await renderApp({ state: s });
  await screen.getByRole('button', { name: 'u01titulo, lección 1, hecha' }).click();
  await answerDialog(screen, KEEP);
  await expect.poll(() => parseRoute(location.hash)).toEqual(LESSON_2);
  await expect.element(screen.getByText(`3 de ${s.activeSession!.queue.length}`)).toBeVisible();
  expect(state().activeSession).toEqual(s.activeSession);
  await back();
  expect(parseRoute(location.hash)).toEqual({ name: 'learn' });
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
});

test('por su dirección también pregunta, y cerrar con Escape es seguir la que tenía', async () => {
  const s = secondAt(1);
  const { screen, state } = await renderApp({ state: s, route: LESSON_1 });
  await expect.element(screen.getByText(DISCARD)).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => parseRoute(location.hash)).toEqual(LESSON_2);
  await expect.element(screen.getByText(`2 de ${s.activeSession!.queue.length}`)).toBeVisible();
  expect(state().activeSession).toEqual(s.activeSession);
});

test('«Empezar la otra» descarta la que tenía y parte la nueva desde el principio', async () => {
  const { screen, state } = await renderApp({ state: secondAt(2), route: LESSON_1 });
  await answerDialog(screen, START_OTHER);
  await expect.element(screen.getByText(note.titleEs)).toBeVisible(); // la nota de 'u01-l1', como al entrar de nuevo
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
  expect(state().activeSession).toMatchObject({ lessonId: 'u01-l1', cursor: 0 });
  expect(parseRoute(location.hash)).toEqual(LESSON_1);
});

test('un repaso a medias también se pregunta, y «Seguir la que tenía» vuelve a él', async () => {
  const base = secondAt(0);
  const activeSession = submit(startSession('review', 1, [choose(1), choose(2)], Date.now()), choose(1).id, 'correct');
  const { screen, state } = await renderApp({ state: { ...base, activeSession }, route: LESSON_1 });
  await expect.element(screen.getByText(DISCARD)).toBeVisible();
  await answerDialog(screen, KEEP);
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'review' });
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  expect(state().activeSession).toEqual(activeSession);
});

test('sin ningún ejercicio respondido no pregunta', async () => {
  const { screen, state } = await renderApp({ state: secondAt(0), route: LESSON_1 });
  await expect.element(screen.getByText(note.titleEs)).toBeVisible();
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
  expect(state().activeSession!.lessonId).toBe('u01-l1');
});

test('abrir la misma que está a medias la retoma sin preguntar', async () => {
  const { screen } = await renderApp({ state: secondAt(2), route: LESSON_2 });
  await expect.element(screen.getByRole('button', { name: 'Comprobar' })).toBeVisible();
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
});

test('si la que estaba a medias vence mientras decide, parte la nueva y no queda la pantalla vacía', async () => {
  const s = secondAt(2, Date.now() - 25 * 3600 * 1000);
  const { screen, state } = await renderApp({ store: fakeStore(), state: s, route: LESSON_1 });
  await expect.element(screen.getByText(DISCARD)).toBeVisible();
  document.dispatchEvent(new Event('visibilitychange'));
  await expect.element(screen.getByText(note.titleEs)).toBeVisible();
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
  expect(state().activeSession!.lessonId).toBe('u01-l1');
});

// Propias. El segundo toque de un doble toque en el mapa cae sobre un botón del diálogo que el primero abrió.

/** El reloj falso solo lo mueve `pass`: por eso aquí no hay `locator.click()` ni `expect.element`, que lo adelantan. */
const fakeClock = () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => void vi.useRealTimers());
};
async function pass(ms: number) {
  vi.advanceTimersByTime(ms);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
async function tapNow(element: Element) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await pass(0);
}
const nextRoute = () => new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));

test('el segundo toque de un doble toque en el mapa no responde el diálogo hasta pasados 500 ms', async () => {
  fakeClock();
  const s = secondAt(2);
  const { screen, state } = await renderApp({ state: s });
  const button = (name: string) => screen.getByRole('button', { name }).element();
  const moved = nextRoute();
  await tapNow(button('u01titulo, lección 1, hecha'));
  await moved;
  await pass(0);
  const tapBoth = async () => {
    await tapNow(button(START_OTHER.name));
    expect(state().activeSession).toEqual(s.activeSession);
    await tapNow(button(KEEP.name));
    expect(parseRoute(location.hash)).toEqual(LESSON_1);
  };
  await tapBoth();
  await pass(DEAF_MS - 1);
  await tapBoth();
  await pass(1);
  await tapNow(button(START_OTHER.name));
  expect(state().activeSession).toMatchObject({ lessonId: 'u01-l1', cursor: 0 });
});

test('mientras ignora los toques, Escape sigue siendo «Seguir la que tenía»', async () => {
  fakeClock();
  const { screen } = await renderApp({ state: secondAt(1), route: LESSON_1 });
  expect(screen.getByRole('dialog').query()).not.toBeNull();
  const moved = nextRoute();
  await userEvent.keyboard('{Escape}'); // el reloj no se ha movido desde que apareció
  await moved;
  expect(parseRoute(location.hash)).toEqual(LESSON_2);
});

// Propias. Una respondida entera que no alcanzó a cerrarse (la app se cerró justo ahí) no está a medias: se cobra.

/** Lo que deja el cierre de una sesión. */
const earned = ({ wallet, activity, progress, memory, events }: AppState) => ({
  wallet,
  activity,
  progress,
  memory,
  events,
});
const unpaidLesson = () => play(secondAt(0), 'correct');
const unpaidReview = (): AppState => {
  const only = startSession('review', 1, [choose(1)], Date.now());
  return { ...secondAt(0), activeSession: submit(only, choose(1).id, 'correct') };
};

test.each([
  ['una lección', unpaidLesson],
  ['un repaso', unpaidReview],
])('%s sin cobrar se cobra una sola vez y parte la otra, sin preguntar ni ir al resultado', async (_, unpaid) => {
  const s = unpaid();
  expect(s.activeSession!.phase).toBe('done');
  const paid = reduce(s, { type: 'sessionFinished', today: dayKey(new Date()) }, testContent);
  const store = memoryStore();
  const { screen, state } = await renderApp({ store, state: s, route: LESSON_1 });
  await expect.element(screen.getByText(note.titleEs)).toBeVisible(); // la nueva ya partió
  await expect.element(screen.getByText(DISCARD)).not.toBeInTheDocument();
  expect(earned(state())).toEqual(earned(paid));
  expect(state().activeSession).toMatchObject({ lessonId: 'u01-l1', cursor: 0 });

  document.dispatchEvent(new Event('visibilitychange')); // volver a la app relee lo guardado: no se cobra de nuevo
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(earned(state())).toEqual(earned(paid));
  expect(earned((await store.load())!)).toEqual(earned(paid));
  expect(parseRoute(location.hash)).toEqual(LESSON_1);
});
