// Contenido y jugadas de prueba compartidos.
import { reduce } from '../app/reducer';
import type { Content, HouseData } from '../content/schema';
import { current, type Outcome } from '../engine/session';
import { initialState, type AppState } from '../storage/state';
import { makeCourse, makeHouse, makeUnit } from './fixtures';

const units = [makeUnit('u01', 1, 1), makeUnit('u02', 1, 2)];
/** El plano de dos lugares de `makeHouse` con un catálogo corto: una planta, un color de muro y un objeto raro. */
const house: HouseData = {
  ...makeHouse(),
  catalog: [
    { id: 'planta', kind: 'plant', nameEs: 'Planta', nameIt: 'Pianta', model: 'basil', cost: { plant: 2 } },
    { id: 'verde', kind: 'color', nameEs: 'Verde', nameIt: 'Verde', model: '#7a9a6a', cost: { paint: 1 } },
    { id: 'rara', kind: 'plant', nameEs: 'Rara', nameIt: 'Rara', model: 'cactus', cost: {}, rare: true },
  ],
};
export const testContent: Content = { course: makeCourse(units), units, house };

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

const twentyUnits = Array.from({ length: 20 }, (_, i) =>
  makeUnit(`u${String(i + 1).padStart(2, '0')}`, Math.floor(i / 5) + 1, i + 1),
);
/** Cuatro etapas de cinco unidades, `u01` a `u20`: para las pruebas de etapa y de nivel. */
export const stagesContent: Content = { course: makeCourse(twentyUnits), units: twentyUnits, house };
