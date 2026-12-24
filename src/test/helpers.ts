// Contenido y jugadas de prueba compartidos.
import { reduce } from '../app/reducer';
import type { Content } from '../content/schema';
import { current, type Outcome } from '../engine/session';
import { initialState, type AppState } from '../storage/state';
import { makeCourse, makeUnit } from './fixtures';

const units = [makeUnit('u01', 1, 1), makeUnit('u02', 1, 2)];
export const testContent: Content = { course: makeCourse(units), units };

/** Responde una vez todo lo que quede de la sesión activa. Con 'wrong' quedan los fallados esperando repetición. */
export function play(s: AppState, outcome: Outcome): AppState {
  if (!s.activeSession) return s;
  const { queue, cursor, retry } = s.activeSession;
  let state = s;
  // Se cuenta antes de empezar: con 'wrong' la repetición no se vacía nunca.
  for (let left = queue.length - cursor + retry.length; left > 0; left -= 1) {
    const { id } = current(state.activeSession!)!;
    state = reduce(state, { type: 'answered', exerciseId: id, outcome }, testContent);
  }
  return state;
}

export function playFirstLesson(outcome: Outcome = 'correct'): AppState {
  const started = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, testContent);
  return reduce(play(started, outcome), { type: 'sessionFinished', today: '2026-12-21' }, testContent);
}
