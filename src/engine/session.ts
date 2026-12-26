// Estado de una lección en curso. Es JSON puro: se guarda tal cual y se retoma en el mismo ejercicio.
import { itemIdsOf, type Exercise } from './exercises';

export type Outcome = 'correct' | 'almost' | 'wrong' | 'skipped';
export interface SessionState {
  lessonId: string;
  seed: number;
  queue: Exercise[]; // todos los ejercicios de la lección; no cambia
  cursor: number; // cuántos de `queue` ya se respondieron una vez
  retry: Exercise[]; // los fallados que esperan repetición; en la fase 'retry', el primero es el actual
  firstTry: Record<string, Outcome>; // por identificador de ejercicio
  phase: 'main' | 'retry' | 'done';
  startedAt: number;
  startedAtPhone?: number; // la hora del teléfono sin corregir; falta en las sesiones guardadas antes
  mode?: 'lesson' | 'stageTest' | 'placement'; // sin él es una lección o un repaso
  stage?: number; // la etapa que se está probando
}
/** La prueba de una etapa, pedida sola ('stageTest') o como parte de la de nivel ('placement'). */
export interface TestSession extends SessionState {
  mode: 'stageTest' | 'placement';
  stage: number;
}
export interface Summary {
  total: number;
  firstTryCorrect: number;
  perfect: boolean;
  items: { itemId: string; correct: boolean }[];
}

export function isTest(s: SessionState | null): s is TestSession {
  return s?.mode === 'stageTest' || s?.mode === 'placement';
}

export function startSession(
  lessonId: string,
  seed: number,
  exercises: Exercise[],
  now: number,
  test?: Pick<TestSession, 'mode' | 'stage'>,
): SessionState {
  // Ida y vuelta por JSON: quita claves como `noteId: undefined`, que se perderían al guardar.
  const queue: Exercise[] = JSON.parse(JSON.stringify(exercises));
  const phase = phaseAt(queue.length, 0, 0);
  return { lessonId, seed, queue, cursor: 0, retry: [], firstTry: {}, phase, startedAt: now, ...test };
}

export function current(s: SessionState): Exercise | null {
  if (s.phase === 'done') return null;
  return s.phase === 'main' ? s.queue[s.cursor] : s.retry[0];
}

/** Registra el resultado del ejercicio actual. Con otro identificador devuelve el mismo estado. */
export function submit(s: SessionState, exerciseId: string, outcome: Outcome): SessionState {
  const exercise = current(s);
  if (exercise?.id !== exerciseId) return s;
  const inMain = s.phase === 'main';
  const cursor = inMain ? s.cursor + 1 : s.cursor;
  const waiting = inMain ? s.retry : s.retry.slice(1);
  // En una prueba lo fallado no se repite.
  const retry = outcome === 'wrong' && !isTest(s) ? [...waiting, exercise] : waiting;
  // En 'main' cada ejercicio sale una sola vez, así que ahí están todos los primeros intentos.
  const firstTry = inMain ? { ...s.firstTry, [exerciseId]: outcome } : s.firstTry;
  return { ...s, cursor, retry, firstTry, phase: phaseAt(s.queue.length, cursor, retry.length) };
}

/** Lo que cuenta es el primer intento de cada ejercicio; lo omitido no suma ni resta. */
export function summarize(s: SessionState): Summary {
  const outcomes = Object.values(s.firstTry);
  return {
    // Lo omitido al primer intento no está en el total: no se le puede pedir que lo haya acertado.
    total: s.queue.length - outcomes.filter((outcome) => outcome === 'skipped').length,
    firstTryCorrect: outcomes.filter((outcome) => outcome === 'correct' || outcome === 'almost').length,
    perfect: !outcomes.includes('wrong'),
    // Una entrada por ejercicio e ítem: un ítem que salió en dos ejercicios aparece dos veces.
    items: s.queue.flatMap((exercise) => {
      const outcome = s.firstTry[exercise.id];
      if (outcome === undefined || outcome === 'skipped') return [];
      return itemIdsOf(exercise).map((itemId) => ({ itemId, correct: outcome !== 'wrong' }));
    }),
  };
}

function phaseAt(total: number, cursor: number, waiting: number): SessionState['phase'] {
  if (cursor < total) return 'main';
  return waiting > 0 ? 'retry' : 'done';
}
