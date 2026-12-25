import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import { buildLesson, type Exercise } from './exercises';
import { makeRng } from './rng';
import { current, startSession, submit, summarize, type Outcome, type SessionState } from './session';

const xs = buildLesson(makeUnit().lessons[0], {
  unit: makeUnit(),
  pool: makeUnit().words,
  rng: makeRng(1),
  listen: true,
  speak: true,
});
const playAll = (s: SessionState, outcome: Outcome) => {
  while (current(s)) s = submit(s, current(s)!.id, outcome);
  return s;
};

test('todo correcto termina y es perfecta', () => {
  const s = playAll(startSession('u01-l1', 1, xs, 0), 'correct');
  expect(s.phase).toBe('done');
  expect(summarize(s)).toMatchObject({ total: 15, firstTryCorrect: 15, perfect: true });
});
test('un error vuelve al final y no deja la lección perfecta', () => {
  let s = startSession('u01-l1', 1, xs, 0);
  const failed = current(s)!.id;
  s = submit(s, failed, 'wrong');
  for (let i = 1; i < xs.length; i++) s = submit(s, current(s)!.id, 'correct');
  expect(s.phase).toBe('retry');
  expect(current(s)!.id).toBe(failed);
  s = submit(s, failed, 'correct');
  expect(s.phase).toBe('done');
  expect(summarize(s)).toMatchObject({ firstTryCorrect: 14, perfect: false });
});
test('fallar de nuevo en la repetición lo deja pendiente', () => {
  let s = submit(startSession('u01-l1', 1, xs.slice(0, 1), 0), xs[0].id, 'wrong');
  s = submit(s, xs[0].id, 'wrong');
  expect(s.phase).toBe('retry');
  expect(current(s)!.id).toBe(xs[0].id);
});
test('un ejercicio omitido en la repetición sale de la cola', () => {
  let s = submit(startSession('u01-l1', 1, xs.slice(0, 2), 0), xs[0].id, 'wrong');
  s = submit(s, xs[1].id, 'correct');
  expect(s.phase).toBe('retry');
  s = submit(s, xs[0].id, 'skipped');
  expect(s.phase).toBe('done');
});
test('un doble toque no avanza dos veces', () => {
  const s0 = startSession('u01-l1', 1, xs, 0);
  const first = current(s0)!.id;
  const s1 = submit(s0, first, 'correct');
  expect(submit(s1, first, 'correct')).toBe(s1);
});
test('lo omitido no se repite ni cuenta como error', () => {
  const s = playAll(startSession('u01-l1', 1, xs, 0), 'skipped');
  expect(s.phase).toBe('done');
  expect(summarize(s)).toMatchObject({ perfect: true, firstTryCorrect: 0, items: [] });
});
test('el total no cuenta lo omitido al primer intento; lo fallado y después omitido, sí', () => {
  let s = startSession('u01-l1', 1, xs.slice(0, 3), 0);
  s = submit(s, xs[0].id, 'wrong');
  s = submit(s, xs[1].id, 'skipped');
  s = submit(s, xs[2].id, 'correct');
  s = submit(s, xs[0].id, 'skipped'); // la repetición
  expect(summarize(s)).toMatchObject({ total: 2, firstTryCorrect: 1, perfect: false });
});
test('casi cuenta como acierto', () => {
  expect(summarize(playAll(startSession('u01-l1', 1, xs, 0), 'almost')).firstTryCorrect).toBe(15);
});
test('se retoma igual después de guardarse como texto', () => {
  let s = startSession('u01-l1', 1, xs, 0);
  s = submit(s, current(s)!.id, 'wrong');
  s = submit(s, current(s)!.id, 'correct');
  const revived: SessionState = JSON.parse(JSON.stringify(s));
  expect(current(revived)).toEqual(current(s));
  expect(summarize(playAll(revived, 'correct'))).toEqual(summarize(playAll(s, 'correct')));
});

// Propias: reglas de la tarea que las pruebas de arriba no ejercitan.
const pair = (itemId: string) => ({ itemId, it: itemId, es: itemId });
const write = (id: string, itemId: string): Exercise => ({
  kind: 'write',
  id,
  itemId,
  direction: 'es-it',
  prompt: itemId,
  accepts: [itemId],
});

test('cerrar la app en cualquier ejercicio y volver no cambia nada', () => {
  const outcomes: Outcome[] = ['wrong', 'correct', 'skipped', 'wrong', 'almost'];
  let s = startSession('u01-l1', 1, xs, 0);
  let retried = 0;
  for (let step = 0; current(s) && step < 100; step++) {
    const saved: SessionState = JSON.parse(JSON.stringify(s));
    expect(saved).toStrictEqual(s);
    if (s.phase === 'retry') retried++;
    s = submit(saved, current(saved)!.id, outcomes[step % outcomes.length]);
  }
  expect(retried).toBeGreaterThan(1);
  expect(s.phase).toBe('done');
});
test('en la repetición, lo que vuelve a fallar se va al final de la cola', () => {
  const three = xs.slice(0, 3);
  const [a, b, c] = three.map((x) => x.id);
  let s = startSession('u01-l1', 1, three, 0);
  for (const id of [a, b, c]) s = submit(s, id, 'wrong');
  const turns: string[] = [];
  for (const outcome of ['wrong', 'correct', 'almost', 'correct'] as const) {
    turns.push(current(s)!.id);
    s = submit(s, current(s)!.id, outcome);
  }
  expect(turns).toEqual([a, b, c, a]);
  expect(s.phase).toBe('done');
  expect(s.queue).toEqual(three); // la lista de la lección no se toca: de ella salen el total y la barra de avance
});
test('cada ítem entra según el primer intento de su ejercicio', () => {
  const match: Exercise = { kind: 'match', id: 'a', pairs: [pair('u01-w01'), pair('u01-w02')] };
  let s = startSession('u01-l1', 1, [match, write('b', 'u01-p01'), write('c', 'u01-w01')], 0);
  s = submit(s, 'a', 'wrong');
  s = submit(s, 'b', 'skipped');
  s = submit(s, 'c', 'almost');
  s = submit(s, 'a', 'correct'); // acertar en la repetición no cambia el primer intento
  expect(summarize(s).items).toEqual([
    { itemId: 'u01-w01', correct: false },
    { itemId: 'u01-w02', correct: false },
    { itemId: 'u01-w01', correct: true },
  ]);
});
test('sin ejercicio actual no hay nada que responder', () => {
  const empty = startSession('u01-l1', 1, [], 0);
  expect(empty.phase).toBe('done');
  expect(current(empty)).toBeNull();
  const done = submit(startSession('u01-l1', 1, xs.slice(0, 1), 0), xs[0].id, 'correct');
  expect(submit(done, xs[0].id, 'wrong')).toBe(done);
});
test('responder no modifica el estado que recibe', () => {
  let s = startSession('u01-l1', 1, xs.slice(0, 2), 0);
  for (const outcome of ['wrong', 'wrong', 'wrong', 'correct', 'correct'] as const) {
    const before = structuredClone(s);
    const next = submit(s, current(s)!.id, outcome);
    expect(s).toStrictEqual(before);
    s = next;
  }
  expect(s.phase).toBe('done');
});
