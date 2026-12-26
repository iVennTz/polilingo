// La forma del estado guardado y su revisión al leerlo.
import { z } from 'zod';
import { MATERIALS } from '../engine/materials';
import { emptyProgress, type CourseProgress, type ProgressEvent } from '../engine/progress';
import { emptyWallet, type Wallet } from '../engine/rewards';
import type { SessionState } from '../engine/session';
import type { ItemMemory } from '../engine/srs';
import { initialStreak, type StreakState } from '../engine/streak';
import { PIECES, SPECIALS } from '../games/match/board';
import { emptyGames, type GamesState } from '../games/state';
import { emptyHouse, type HouseState } from '../house/unlocks';

/** La versión del estado que esta app conoce. La sube cada Etapa que agrega datos, y con ella convierte la anterior. */
export const CURRENT_SCHEMA_VERSION = 4;

export interface Settings {
  dailyGoal: 1 | 2 | 3;
  listen: boolean;
  speak: boolean;
  voicePausedUntil: number;
  onboarded: boolean;
}
export interface DayActivity {
  lessons: number;
  reviews: number;
  goalRewarded: boolean;
}
export interface SessionResult {
  lessonId: string; // 'review' en el repaso del día
  kind: 'lesson' | 'review'; // 'review' para el repaso del día y para una lección repetida
  day: string;
  total: number; // los ejercicios de la sesión, sin los omitidos
  firstTryCorrect: number;
  perfect: boolean;
  gained: { points: number; moves: number; spins: number }; // lo que esta sesión sumó a la billetera
  goalMet: boolean; // al cerrar la sesión, las lecciones del día alcanzan la meta diaria
  streak: number; // racha al cerrar la sesión
  test?: { stage: number; passed: boolean }; // solo tras una prueba de etapa o de nivel
}
/** Cómo se ve la casa: en 3D si el teléfono da; con un último intento pendiente, o siempre en modo simple. */
export type HouseMode = 'auto' | 'retry' | 'list';
export interface AppState {
  schemaVersion: 4;
  settings: Settings;
  progress: CourseProgress;
  memory: Record<string, ItemMemory>;
  streak: StreakState; // copia calculada: la racha sale de los días de `activity`
  wallet: Wallet;
  activity: Record<string, DayActivity>;
  events: (ProgressEvent & { seq: number })[];
  activeSession: SessionState | null;
  lastResult: SessionResult | null; // lo que muestra la pantalla de resultado
  lastBackupDay: string | null;
  house: HouseState; // cajas abiertas y decoración; qué está abierto en la casa sale de `events`
  houseMode: HouseMode;
  games: GamesState;
}

export function initialState(): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    settings: { dailyGoal: 1, listen: true, speak: true, voicePausedUntil: 0, onboarded: false },
    progress: structuredClone(emptyProgress),
    memory: {},
    streak: { ...initialStreak },
    wallet: structuredClone(emptyWallet),
    activity: {},
    events: [],
    activeSession: null,
    lastResult: null,
    lastBackupDay: null,
    house: structuredClone(emptyHouse),
    houseMode: 'auto',
    games: structuredClone(emptyGames),
  };
}

/** Alguna lección hecha o alguna etapa saltada: algo que perder. */
export function hasProgress({ progress }: AppState): boolean {
  return Object.keys(progress.lessons).length > 0 || progress.skippedStages.length > 0;
}

export class StateError extends Error {
  readonly reason: 'corrupt' | 'newer';

  constructor(reason: 'corrupt' | 'newer') {
    super(reason === 'newer' ? 'El estado es de una versión más nueva' : 'El estado no se puede leer');
    this.reason = reason;
  }
}

// Los esquemas descartan los campos que no conocen: un dato nuevo exige subir CURRENT_SCHEMA_VERSION y declararlo aquí.
// Subir la versión obliga además a que `migrate` convierta la anterior antes de validar: si no, todo estado guardado y
// todo respaldo anterior quedan ilegibles y la app parte vacía. Lo exige state.test.ts con un estado congelado.
// Un tipo de ejercicio o de evento que falte aquí vuelve ilegible todo el estado.
const day = z.iso.date();
const texts = z.array(z.string());
const direction = z.enum(['it-es', 'es-it']);
const outcome = z.enum(['correct', 'almost', 'wrong', 'skipped']);
const question = z.object({ id: z.string(), promptEs: z.string(), options: texts, answer: z.number() });

const traps = z.array(z.object({ it: z.string(), noteEs: z.string() })).optional();
const common = { id: z.string(), noteId: z.string().optional() };
const item = { ...common, itemId: z.string() };
const exercise = z.discriminatedUnion('kind', [
  z.object({
    ...item,
    kind: z.literal('choose'),
    direction,
    prompt: z.string(),
    options: texts,
    answer: z.number(),
  }),
  z.object({
    ...common,
    kind: z.literal('match'),
    pairs: z.array(z.object({ itemId: z.string(), it: z.string(), es: z.string() })),
  }),
  z.object({
    ...item,
    kind: z.literal('order'),
    promptEs: z.string(),
    tokens: texts,
    solution: texts,
    accepts: z.array(texts),
  }),
  z.object({
    ...item,
    kind: z.literal('fill'),
    before: z.string(),
    after: z.string(),
    answer: z.string(),
    options: texts,
    es: z.string(),
    traps,
  }),
  z.object({ ...item, kind: z.literal('write'), direction, prompt: z.string(), accepts: texts, traps }),
  z.object({ ...item, kind: z.literal('listenChoose'), audioText: z.string(), options: texts, answer: z.number() }),
  z.object({ ...item, kind: z.literal('listenWrite'), audioText: z.string(), accepts: texts, traps }),
  z.object({ ...item, kind: z.literal('speak'), target: z.string(), es: z.string() }),
  z.object({ ...common, kind: z.literal('dialogue'), dialogueId: z.string(), question }),
]);

const session = z.object({
  lessonId: z.string(),
  seed: z.number(),
  queue: z.array(exercise),
  cursor: z.number(),
  retry: z.array(exercise),
  firstTry: z.record(z.string(), outcome),
  phase: z.enum(['main', 'retry', 'done']),
  startedAt: z.number(),
  // Opcional y sin subir la versión: una sesión sin ella se lee igual y vence solo por la hora corregida.
  startedAtPhone: z.number().optional(),
  mode: z.enum(['lesson', 'stageTest', 'placement']).optional(),
  stage: z.number().optional(),
});

const stamp = { seq: z.number(), day };
const progressEvent = z.discriminatedUnion('type', [
  z.object({ ...stamp, type: z.literal('firstLesson') }),
  z.object({ ...stamp, type: z.literal('lessonCompleted'), lessonId: z.string(), unitId: z.string() }),
  z.object({ ...stamp, type: z.literal('unitCompleted'), unitId: z.string() }),
  z.object({ ...stamp, type: z.literal('stageCompleted'), stage: z.number() }),
  z.object({ ...stamp, type: z.literal('courseCompleted') }),
  z.object({ ...stamp, type: z.literal('stageSkipped'), stage: z.number() }),
  z.object({ ...stamp, type: z.literal('streakMilestone'), days: z.literal([7, 30, 100]) }),
]);

const cost = z.partialRecord(z.enum(MATERIALS), z.number());
const piece = z.enum(PIECES);
const savedLevel = z.object({
  level: z.object({
    id: z.number(),
    cols: z.number(),
    rows: z.number(),
    moves: z.number(),
    pieces: z.array(piece),
    goals: z.array(
      z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('collect'), piece, count: z.number() }),
        z.object({ kind: z.literal('score'), points: z.number() }),
      ]),
    ),
  }),
  board: z.object({
    cols: z.number(),
    rows: z.number(),
    pieces: z.array(piece),
    cells: z.array(z.object({ piece, special: z.enum(SPECIALS).optional() }).nullable()),
  }),
  movesLeft: z.number(),
  progress: z.array(z.number()),
  score: z.number(),
  rngState: z.number(),
});
const games = z.object({
  match: z.object({
    level: z.number(),
    active: savedLevel.nullable(),
    quiz: z.object({ itemId: z.string(), promptIt: z.string(), options: texts, answer: z.number() }).nullable(),
    last: z.object({ level: z.number(), won: z.boolean(), reward: cost }).nullable(),
  }),
  hidden: z.object({
    active: z
      .object({
        itemId: z.string(),
        answer: z.string(),
        hintEs: z.string(),
        guessed: texts,
        misses: z.number(),
        status: z.enum(['playing', 'won', 'lost']),
      })
      .nullable(),
    solved: z.number(),
  }),
  wheel: z.object({
    pending: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('materials'), cost }),
        z.object({ kind: z.literal('moves'), amount: z.number() }),
        z.object({ kind: z.literal('joker') }),
        z.object({ kind: z.literal('decor'), itemId: z.string() }),
      ])
      .nullable(),
  }),
  jokerDays: z.array(day),
});

const stateSchema: z.ZodType<AppState> = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  settings: z.object({
    dailyGoal: z.literal([1, 2, 3]),
    listen: z.boolean(),
    speak: z.boolean(),
    voicePausedUntil: z.number(),
    onboarded: z.boolean(),
  }),
  progress: z.object({
    lessons: z.record(z.string(), z.object({ day, perfect: z.boolean() })),
    skippedStages: z.array(z.number()),
  }),
  memory: z.record(
    z.string(),
    z.object({
      itemId: z.string(),
      due: day,
      last: day,
      stability: z.number(),
      stabilityFast: z.number(),
      difficulty: z.number(),
      reps: z.number(),
      lapses: z.number(),
      failed: z.boolean(),
    }),
  ),
  streak: z.object({
    current: z.number(),
    best: z.number(),
    lastActiveDay: day.nullable(),
    checkedThrough: day.nullable(),
    jokerWeek: z.string().nullable(),
    jokersUsed: z.number(),
    bonusUsed: z.number(),
  }),
  wallet: z.object({
    points: z.number(),
    moves: z.number(),
    spins: z.number(),
    materials: z.record(z.string(), z.number()),
  }),
  activity: z.record(day, z.object({ lessons: z.number(), reviews: z.number(), goalRewarded: z.boolean() })),
  events: z.array(progressEvent),
  activeSession: session.nullable(),
  lastResult: z
    .object({
      lessonId: z.string(),
      kind: z.enum(['lesson', 'review']),
      day,
      total: z.number(),
      firstTryCorrect: z.number(),
      perfect: z.boolean(),
      gained: z.object({ points: z.number(), moves: z.number(), spins: z.number() }),
      goalMet: z.boolean(),
      streak: z.number(),
      test: z.object({ stage: z.number(), passed: z.boolean() }).optional(),
    })
    .nullable(),
  lastBackupDay: day.nullable(),
  // Los identificadores no se comparan con el plano ni con el catálogo: si estos cambian, lo guardado se sigue leyendo.
  house: z.object({ openedBoxes: texts, owned: texts, placed: z.record(z.string(), z.string()) }),
  houseMode: z.literal(['auto', 'retry', 'list']),
  games,
});

/**
 * Las conversiones se encadenan y solo agregan: la 2 sumó datos opcionales, así que un estado de la 1 pasa a ella sin
 * otro cambio; la 3 suma la casa, que parte vacía; la 4, los juegos y la cuenta de comodines de la ruleta.
 */
function upgrade(raw: unknown): unknown {
  let state = raw;
  const first = z.looseObject({ schemaVersion: z.literal(1) }).safeParse(state);
  if (first.success) state = { ...first.data, schemaVersion: 2 };
  const second = z.looseObject({ schemaVersion: z.literal(2) }).safeParse(state);
  if (second.success) state = { ...second.data, schemaVersion: 3, house: emptyHouse, houseMode: 'auto' };
  const third = z.looseObject({ schemaVersion: z.literal(3), streak: z.looseObject({}) }).safeParse(state);
  if (third.success) {
    const streak = { ...third.data.streak, bonusUsed: 0 };
    state = { ...third.data, schemaVersion: 4, streak, games: emptyGames };
  }
  return state;
}

/** El estado guardado, revisado. Lanza `StateError` si es de una versión más nueva o si no se puede leer. */
export function migrate(raw: unknown): AppState {
  const version = z.object({ schemaVersion: z.number() }).safeParse(raw);
  if (version.success && version.data.schemaVersion > CURRENT_SCHEMA_VERSION) throw new StateError('newer');
  const state = stateSchema.safeParse(upgrade(raw));
  if (!state.success) throw new StateError('corrupt');
  return state.data;
}
