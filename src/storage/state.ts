// La forma del estado guardado y su revisión al leerlo.
import { z } from 'zod';
import { emptyProgress, type CourseProgress, type ProgressEvent } from '../engine/progress';
import { emptyWallet, type Wallet } from '../engine/rewards';
import type { SessionState } from '../engine/session';
import type { ItemMemory } from '../engine/srs';
import { initialStreak, type StreakState } from '../engine/streak';

/** La versión del estado que esta app conoce. La sube cada Etapa que agrega datos, y con ella convierte la anterior. */
export const CURRENT_SCHEMA_VERSION = 1;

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
}
export interface AppState {
  schemaVersion: 1;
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
  };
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
  }),
  z.object({ ...item, kind: z.literal('write'), direction, prompt: z.string(), accepts: texts }),
  z.object({ ...item, kind: z.literal('listenChoose'), audioText: z.string(), options: texts, answer: z.number() }),
  z.object({ ...item, kind: z.literal('listenWrite'), audioText: z.string(), accepts: texts }),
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
});

const stamp = { seq: z.number(), day };
const progressEvent = z.discriminatedUnion('type', [
  z.object({ ...stamp, type: z.literal('firstLesson') }),
  z.object({ ...stamp, type: z.literal('lessonCompleted'), lessonId: z.string(), unitId: z.string() }),
  z.object({ ...stamp, type: z.literal('unitCompleted'), unitId: z.string() }),
  z.object({ ...stamp, type: z.literal('stageCompleted'), stage: z.number() }),
  z.object({ ...stamp, type: z.literal('courseCompleted') }),
  z.object({ ...stamp, type: z.literal('streakMilestone'), days: z.literal([7, 30, 100]) }),
]);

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
    })
    .nullable(),
  lastBackupDay: day.nullable(),
});

/** El estado guardado, revisado. Lanza `StateError` si es de una versión más nueva o si no se puede leer. */
export function migrate(raw: unknown): AppState {
  const version = z.object({ schemaVersion: z.number() }).safeParse(raw);
  if (version.success && version.data.schemaVersion > CURRENT_SCHEMA_VERSION) throw new StateError('newer');
  const state = stateSchema.safeParse(raw);
  if (!state.success) throw new StateError('corrupt');
  return state.data;
}
