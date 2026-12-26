// Las escenas sembradas: cada pantalla y estado de la app, con lo que hay que tocar para llegar. Las usan la prueba de
// contraste y letra grande (screens.spec.ts) y las capturas de referencia (visual.spec.ts). Las Etapas siguientes
// suman aquí sus pantallas.
import { expect, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import type { PoliMood } from '../src/app/components/Poli';
import { routeHref, type Route } from '../src/app/router';
import type { Unit } from '../src/content/schema';
import { addDays, dayKey } from '../src/engine/calendar';
import type { Exercise } from '../src/engine/exercises';
import { startSession, submit } from '../src/engine/session';
import { startLevel } from '../src/games/match/levels';
import type { GamesState } from '../src/games/state';
import { initialState, type AppState } from '../src/storage/state';
import { phoneVoice, respond, seedState } from './helpers';

export interface Scene {
  name: string;
  route: Route;
  state: AppState;
  shows: string; // un texto exacto que prueba que se llegó a la escena
  mood?: PoliMood | PoliMood[]; // las expresiones de Poli que se ven, en orden; sin ellas, Poli no aparece
  act?: (page: Page) => Promise<void>; // lo que hay que tocar para llegar
}

// Se lee con `fs`, no con `load.ts`, que solo funciona dentro de Vite.
const units = (): Unit[] =>
  readdirSync('content/units')
    .filter((name) => name.endsWith('.json'))
    .map((name): Unit => JSON.parse(readFileSync(`content/units/${name}`, 'utf8')));

/** Lo que ya pasó la bienvenida y hizo la primera lección ayer. */
function ready(): AppState {
  const base = initialState();
  const yesterday = addDays(dayKey(new Date()), -1);
  return {
    ...base,
    settings: { ...base.settings, onboarded: true },
    progress: { ...base.progress, lessons: { 'u01-l1': { day: yesterday, perfect: true } } },
    activity: { [yesterday]: { lessons: 1, reviews: 0, goalRewarded: true } },
  };
}

function finished(): AppState {
  const state = ready();
  const day = addDays(dayKey(new Date()), -1);
  const all = units().flatMap((unit) => unit.lessons.map(({ id }) => [id, { day, perfect: true }] as const));
  return { ...state, progress: { ...state.progress, lessons: Object.fromEntries(all) } };
}

// El ejercicio que va antes: sin uno ya respondido, la lección muestra la nota del principio y no el ejercicio.
const BEFORE: Exercise = {
  kind: 'write',
  id: 'escena#0',
  itemId: 'u01-p01',
  direction: 'it-es',
  prompt: 'Ciao, Poli!',
  accepts: ['¡Hola, Poli!'],
};
const ID = 'escena#1';

const dialogue = units().find((unit) => unit.dialogue.id === 'u01-d')!.dialogue;

const EXERCISES = {
  elegir: {
    kind: 'choose',
    id: ID,
    itemId: 'u01-w07',
    direction: 'es-it',
    prompt: 'hasta luego',
    options: ['appuntamento', 'arrivederci', 'centoventicinque', 'buongiorno'],
    answer: 1,
    noteId: 'u01-n1',
  },
  emparejar: {
    kind: 'match',
    id: ID,
    pairs: [
      { itemId: 'u01-w07', it: 'arrivederci', es: 'hasta luego' },
      { itemId: 'u01-w08', it: 'buonanotte', es: 'buenas noches (al irse a dormir)' },
      { itemId: 'u01-w01', it: 'appuntamento', es: 'cita' },
      { itemId: 'u01-w02', it: 'centoventicinque', es: 'ciento veinticinco' },
      { itemId: 'u01-w06', it: 'grazie', es: 'gracias' },
    ],
  },
  ordenar: {
    kind: 'order',
    id: ID,
    itemId: 'u01-p01',
    promptEs: 'Tengo una cita mañana',
    tokens: ['appuntamento', 'arrivederci', 'ho', 'domani', 'centoventicinque', 'un'],
    solution: ['ho', 'un', 'appuntamento', 'domani'],
    accepts: [],
  },
  completar: {
    kind: 'fill',
    id: ID,
    itemId: 'u01-w02',
    before: 'Abito al numero',
    after: '.',
    answer: 'centoventicinque',
    options: ['arrivederci', 'centoventicinque', 'appuntamento', 'buonanotte'],
    es: 'Vivo en el número ciento veinticinco.',
  },
  escribir: {
    kind: 'write',
    id: ID,
    itemId: 'u01-p02',
    direction: 'es-it',
    prompt: '¡Buenos días, señora!',
    accepts: ['Buongiorno, signora!'],
  },
  'escuchar-elegir': {
    kind: 'listenChoose',
    id: ID,
    itemId: 'u01-w07',
    audioText: 'arrivederci',
    options: ['buenos días', 'hasta luego', 'gracias', 'buenas noches (al irse a dormir)'],
    answer: 1,
  },
  'escuchar-escribir': {
    kind: 'listenWrite',
    id: ID,
    itemId: 'u01-p02',
    audioText: 'Buongiorno, signora!',
    accepts: ['Buongiorno, signora!'],
  },
  hablar: {
    kind: 'speak',
    id: ID,
    itemId: 'u01-p04',
    target: 'Grazie e arrivederci!',
    es: '¡Gracias y hasta luego!',
  },
  dialogo: { kind: 'dialogue', id: ID, dialogueId: dialogue.id, question: dialogue.questions[0] },
} satisfies Record<string, Exercise>;

const LESSON: Route = { name: 'lesson', lessonId: 'u01-l2' };

/** Una lección en curso en ese ejercicio; sin `answered`, en su primer ejercicio. */
function playing(exercise: Exercise, answered = true): AppState {
  const session = startSession('u01-l2', 1, answered ? [BEFORE, exercise] : [exercise], Date.now());
  return { ...ready(), activeSession: answered ? submit(session, BEFORE.id, 'correct') : session };
}

const tap = async (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

const write = (text: string) => async (page: Page) => {
  await page.getByRole('textbox').fill(text);
  await tap(page, 'Comprobar');
};
const fail = (exercise: Exercise) => async (page: Page) => {
  await respond(page, exercise, 'wrong');
  await tap(page, 'Comprobar');
};

// Sin reconocimiento de voz, hablar es «escucha y repite».
const withoutRecognition = async (page: Page) => {
  await page.addInitScript(() => {
    for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) Reflect.deleteProperty(window, name);
  });
  await page.reload();
};

function result(firstTryCorrect: number, best: boolean): AppState {
  return {
    ...ready(),
    lastResult: {
      lessonId: 'u01-l2',
      kind: 'lesson',
      day: dayKey(new Date()),
      total: 15,
      firstTryCorrect,
      perfect: best,
      gained: { points: 120, moves: 2, spins: 0 },
      goalMet: best,
      streak: best ? 3 : 1,
    },
  };
}

/** Una prueba de la etapa 2, recién empezada en ese ejercicio. */
function testing(mode: 'stageTest' | 'placement', exercise: Exercise): AppState {
  const state = ready();
  const progress = { ...state.progress, skippedStages: [1] };
  return { ...state, progress, activeSession: startSession(mode, 1, [exercise], Date.now(), { mode, stage: 2 }) };
}

/** El resultado de una prueba de la etapa 2. */
function tested(mode: 'stageTest' | 'placement', passed: boolean): AppState {
  const state = result(passed ? 18 : 9, false);
  const skippedStages = passed ? [1, 2] : [1];
  const gained = { points: 0, moves: passed ? 50 : 0, spins: 0 };
  return {
    ...state,
    progress: { ...state.progress, skippedStages },
    lastResult: { ...state.lastResult!, lessonId: mode, kind: 'review', total: 20, gained, test: { stage: 2, passed } },
  };
}

const RESULT: Route = { name: 'result' };
const tests = (): Scene[] => [
  {
    name: 'prueba',
    route: { name: 'stageTest', stage: 2 },
    state: testing('stageTest', EXERCISES.escribir),
    shows: 'Prueba: El barrio',
    mood: 'neutral',
  },
  {
    name: 'prueba-nivel',
    route: { name: 'placement' },
    state: testing('placement', EXERCISES.completar),
    shows: 'Prueba de nivel: El barrio',
  },
  {
    name: 'prueba-lista',
    route: RESULT,
    state: tested('stageTest', true),
    shows: 'Etapa lista: El barrio',
    mood: 'celebra',
  },
  { name: 'prueba-todavia', route: RESULT, state: tested('stageTest', false), shows: 'Todavía no', mood: 'alegre' },
  {
    name: 'prueba-partida',
    route: RESULT,
    state: tested('placement', false),
    shows: 'Partes en «El barrio».',
    mood: 'alegre',
  },
];

/** Con las siete primeras etapas saltadas: la actual es la última del mapa. */
function atLastStage(): AppState {
  const state = ready();
  return { ...state, progress: { ...state.progress, skippedStages: [1, 2, 3, 4, 5, 6, 7] } };
}

/** Con movimientos, un giro, algunos materiales y una palabra vista: los tres juegos abiertos. */
export function player(): AppState {
  const state = ready();
  const day = addDays(dayKey(new Date()), -1);
  const seen = (itemId: string) => ({
    itemId,
    due: addDays(day, 30),
    last: day,
    stability: 2,
    stabilityFast: 2,
    difficulty: 5,
    reps: 1,
    lapses: 0,
    failed: false,
  });
  const ids = ['u01-w01', 'u01-w02', 'u01-w06', 'u01-w07'];
  return {
    ...state,
    wallet: { ...state.wallet, moves: 24, spins: 1, materials: { paint: 4, wood: 6 } },
    memory: Object.fromEntries(ids.map((id) => [id, seen(id)])),
  };
}

/** El jugador de `player`, con esa parte de los juegos ya puesta. */
export function withGames(games: Partial<GamesState>): AppState {
  const state = player();
  return { ...state, games: { ...state.games, ...games } };
}

const MATCH: Route = { name: 'game', game: 'match' };
const despensa = (): Scene[] => [
  {
    name: 'despensa',
    route: MATCH,
    state: withGames({ match: { level: 1, active: startLevel(1, 11), quiz: null, last: null } }),
    shows: 'Toca dos piezas vecinas o desliza una.',
  },
  {
    name: 'despensa-fin',
    route: MATCH,
    state: withGames({
      match: {
        level: 2,
        active: null,
        quiz: {
          itemId: 'u01-w07',
          promptIt: 'arrivederci',
          options: ['gracias', 'hasta luego', 'cita', 'hola'],
          answer: 1,
        },
        last: { level: 1, won: true, reward: { paint: 6, wood: 4 } },
      },
    }),
    shows: 'Nivel 1 ganado',
  },
];

const HIDDEN: Route = { name: 'game', game: 'hidden' };
const WHEEL: Route = { name: 'game', game: 'wheel' };
const puzzle = {
  itemId: 'u01-w07',
  answer: 'come ti chiami',
  hintEs: '¿cómo te llamas?',
  guessed: ['c', 'i', 'z'],
  misses: 1,
  status: 'playing' as const,
};
const persianaAndRosa = (): Scene[] => [
  {
    name: 'persiana',
    route: HIDDEN,
    state: withGames({ hidden: { active: puzzle, solved: 0 } }),
    shows: 'Errores: 1 de 6',
  },
  {
    name: 'persiana-fin',
    route: HIDDEN,
    state: withGames({
      hidden: {
        active: { ...puzzle, answer: 'gatto', hintEs: 'gato', guessed: ['g', 'a', 't', 'o'], misses: 0, status: 'won' },
        solved: 1,
      },
    }),
    shows: 'La descubriste. Ganaste 2 de pintura.',
  },
  { name: 'rosa', route: WHEEL, state: player(), shows: 'Girar' },
  {
    name: 'rosa-premio',
    route: WHEEL,
    state: withGames({ wheel: { pending: { kind: 'materials', cost: { wood: 4 } } } }),
    shows: 'Ganaste 4 de madera.',
  },
];

/** Función, porque las fechas son relativas a hoy. */
export function scenes(): Scene[] {
  const lesson = (name: keyof typeof EXERCISES, shows: string, act?: Scene['act']): Scene => ({
    name,
    route: LESSON,
    state: playing(EXERCISES[name]),
    shows,
    act,
  });
  const correction = (
    name: string,
    from: keyof typeof EXERCISES,
    shows: string,
    mood: Scene['mood'],
    act: Scene['act'],
  ): Scene => ({ ...lesson(from, shows, act), name, mood });
  const repeat: Scene = { ...lesson('hablar', 'Escucha y repite', withoutRecognition), name: 'hablar-repetir' };

  return [
    { name: 'bienvenida', route: { name: 'welcome' }, state: initialState(), shows: 'Empezar', mood: 'alegre' },
    {
      name: 'bienvenida-meta',
      route: { name: 'welcome' },
      state: initialState(),
      shows: 'Meta diaria',
      mood: 'neutral',
      act: (page) => tap(page, 'Empezar'),
    },
    // La Casa en modo simple: así la escena no depende de que este computador dibuje en 3D.
    {
      name: 'casa',
      route: { name: 'home' },
      state: { ...ready(), houseMode: 'list' },
      shows: 'Poli se mudó.',
      mood: 'alegre',
    },
    {
      name: 'decorar-falta',
      route: { name: 'home' },
      state: { ...player(), houseMode: 'list' },
      shows: 'Ir a Juegos',
      mood: 'alegre',
      act: async (page) => {
        await page.getByRole('button', { name: /^Color de Recibidor/ }).click();
        await page.getByRole('button', { name: 'Comprar Lino' }).click();
        await page.getByRole('button', { name: 'Ir a Juegos' }).waitFor();
        // La hoja queda siempre a la misma altura: cuánto la desplaza el toque varía.
        await page.locator('.sheet-body').evaluate((body) => (body.scrollTop = 200));
      },
    },
    { name: 'aprender', route: { name: 'learn' }, state: ready(), shows: 'Continuar' },
    {
      name: 'aprender-terminado',
      route: { name: 'learn' },
      state: finished(),
      shows: 'Terminaste todas las lecciones que hay por ahora.',
      mood: 'celebra',
    },
    { name: 'aprender-ultima', route: { name: 'learn' }, state: atLastStage(), shows: 'Soltura' },
    ...tests(),
    { name: 'yo', route: { name: 'me' }, state: ready(), shows: 'Meta diaria' },
    { name: 'juegos', route: { name: 'games' }, state: player(), shows: 'Tus materiales' },
    ...despensa(),
    ...persianaAndRosa(),
    { ...lesson('elegir', 'Sí, salir', (page) => tap(page, 'Salir')), name: 'salir' },
    { name: 'nota', route: LESSON, state: playing(EXERCISES.elegir, false), shows: 'Entendido' },
    lesson('elegir', 'Elige cómo se dice en italiano'),
    lesson('emparejar', 'Une las parejas'),
    lesson('ordenar', 'Forma la frase en italiano'),
    lesson('completar', 'Completa la frase'),
    { ...lesson('escribir', 'Escribe en italiano'), mood: 'neutral' },
    lesson('escuchar-elegir', 'Escucha y elige qué significa'),
    lesson('escuchar-escribir', 'Escucha y escribe en italiano'),
    lesson('hablar', 'Di la frase en voz alta'),
    lesson('dialogo', 'Lee el diálogo y responde'),
    repeat,
    // Al escribir, Poli acompaña la frase y además sale en la hoja.
    correction('correccion-bien', 'escribir', 'Bien', ['neutral', 'alegre'], write('Buongiorno, signora!')),
    correction(
      'correccion-casi',
      'escribir',
      'Buongiorno, signora!',
      ['neutral', 'piensa'],
      write('Buongiirno, signora!'),
    ),
    correction('correccion-mal', 'elegir', 'La respuesta es: arrivederci', 'neutral', fail(EXERCISES.elegir)),
    correction('correccion-nota', 'elegir', 'Tú y usted: tu y Lei', 'neutral', async (page) => {
      await fail(EXERCISES.elegir)(page);
      await tap(page, 'Ver la nota');
    }),
    correction('correccion-emparejar', 'emparejar', 'Continuar', 'neutral', fail(EXERCISES.emparejar)),
    {
      ...repeat,
      name: 'correccion-omitido',
      shows: 'Sigamos. Esto no cuenta como error.',
      mood: 'descansa',
      act: async (page) => {
        await withoutRecognition(page);
        await tap(page, 'Todavía no');
      },
    },
    {
      name: 'resultado',
      route: { name: 'result' },
      state: result(12, false),
      shows: 'Lección terminada',
      mood: 'alegre',
    },
    {
      name: 'resultado-perfecto',
      route: { name: 'result' },
      state: result(15, true),
      shows: 'Lección terminada',
      mood: 'celebra',
    },
  ];
}

/** Siembra el estado, va a la ruta, toca lo que haga falta y espera a que todo esté quieto. */
export async function openScene(page: Page, scene: Scene): Promise<void> {
  await phoneVoice(page);
  await seedState(page, scene.state);
  await page.goto(`/polilingo/?debug=1${routeHref(scene.route)}`);
  await scene.act?.(page);
  await expect(page.getByText(scene.shows, { exact: true }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Nada se mide a medio fundido.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
}
