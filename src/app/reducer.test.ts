import { expect, test } from 'vitest';
import { itemIdsOf, skillOf } from '../engine/exercises';
import type { ItemMemory } from '../engine/srs';
import { initialState, type AppState } from '../storage/state';
import { play, playFirstLesson, testContent } from '../test/helpers';
import { isVoicePaused, reduce, replay, VOICE_PAUSE_MS, type Action } from './reducer';

const content = testContent;
const firstLesson = playFirstLesson;

// Seis días seguidos, del 2026-12-15 al 2026-12-20, con una lección cada uno.
const sixDays = (): AppState => ({
  ...initialState(),
  activity: Object.fromEntries(
    ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((day) => [
      day,
      { lessons: 1, reviews: 0, goalRewarded: true },
    ]),
  ),
});

// Un ítem que vence el 2026-12-22.
const due = (itemId: string): ItemMemory => ({
  itemId,
  due: '2026-12-22',
  last: '2026-12-21',
  stability: 2,
  stabilityFast: 2,
  difficulty: 5,
  reps: 1,
  lapses: 0,
  failed: false,
});

// La primera lección hecha y, en la memoria, solo esos ítems, que vencen.
const withDue = (ids: string[]): AppState => ({
  ...playFirstLesson(),
  memory: Object.fromEntries(ids.map((id) => [id, due(id)])),
});

const open = (s: AppState, today: string) => reduce(s, { type: 'appOpened', today, now: 0 }, content);

// Hace la lección entera acertando y la termina ese día.
const study = (s: AppState, lessonId: string, today: string): AppState => {
  const started = reduce(s, { type: 'lessonStarted', lessonId, seed: 1, now: 0 }, content);
  return reduce(play(started, 'correct'), { type: 'sessionFinished', today }, content);
};

const paused = (voicePausedUntil: number) => isVoicePaused({ ...initialState().settings, voicePausedUntil }, 1000);

test('terminar la primera lección perfecta', () => {
  const s = firstLesson();
  expect(s.wallet).toMatchObject({ points: 10, moves: 12, spins: 1 });
  expect(s.streak.current).toBe(1);
  expect(s.progress.lessons['u01-l1']).toEqual({ day: '2026-12-21', perfect: true });
  expect(s.events.map((e) => e.type)).toEqual(['firstLesson', 'lessonCompleted']);
  expect(s.events.map((e) => e.seq)).toEqual([1, 2]);
  expect(s.activity['2026-12-21']).toEqual({ lessons: 1, reviews: 0, goalRewarded: true });
  expect(Object.keys(s.memory).length).toBeGreaterThan(0);
  expect(s.activeSession).toBeNull();
});
test('enviar el final dos veces no paga dos veces', () => {
  const s = firstLesson();
  expect(reduce(s, { type: 'sessionFinished', today: '2026-12-21' }, content)).toBe(s);
});
test('terminar sin haber respondido todo no hace nada', () => {
  const s = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  expect(reduce(s, { type: 'sessionFinished', today: '2026-12-21' }, content)).toBe(s);
});
test('repetir una lección paga como repaso y no emite eventos', () => {
  let s = firstLesson();
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 2, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  expect(s.wallet).toMatchObject({ points: 15, moves: 17 });
  expect(s.events).toHaveLength(2);
});
test('llegar a siete días emite el hito', () => {
  let s = reduce(sixDays(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  expect(s.events.map((e) => e.type)).toEqual(['firstLesson', 'lessonCompleted', 'streakMilestone']);
  expect(s.events.at(-1)).toEqual({ type: 'streakMilestone', days: 7, day: '2026-12-21', seq: 3 });
});
test('con la meta en dos lecciones, el giro llega con la segunda y una sola vez', () => {
  let s = reduce(initialState(), { type: 'settingsChanged', patch: { dailyGoal: 2 } }, content);
  const finish = (lessonId: string) => {
    s = reduce(s, { type: 'lessonStarted', lessonId, seed: 1, now: 0 }, content);
    s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  };
  finish('u01-l1');
  expect(s.wallet.spins).toBe(0);
  expect(s.lastResult!.goalMet).toBe(false);
  finish('u01-l2');
  expect(s.wallet.spins).toBe(1);
  expect(s.lastResult!.goalMet).toBe(true);
  finish('u01-l3');
  expect(s.wallet.spins).toBe(1); // la meta del día ya se había pagado
});
test('con la voz en pausa la lección no trae escuchar ni hablar', () => {
  let s = reduce(initialState(), { type: 'voicePaused', until: 1000 }, content);
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 500 }, content);
  expect(s.activeSession!.queue.map(skillOf)).not.toContain('listen');
  expect(s.activeSession!.queue.map(skillOf)).not.toContain('speak');
});
test('una sesión de más de 24 horas se descarta al abrir', () => {
  const s = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  const HOUR = 3600 * 1000;
  expect(reduce(s, { type: 'appOpened', today: '2026-12-22', now: 23 * HOUR }, content).activeSession).not.toBeNull();
  expect(reduce(s, { type: 'appOpened', today: '2026-12-22', now: 25 * HOUR }, content).activeSession).toBeNull();
});
test('abrir la app dos veces tras un día perdido gasta un solo comodín', () => {
  let s = firstLesson(); // lunes 2026-12-21
  s = reduce(s, { type: 'appOpened', today: '2026-12-23', now: 0 }, content); // miércoles: el martes se perdió
  s = reduce(s, { type: 'appOpened', today: '2026-12-23', now: 0 }, content);
  expect(s.streak).toMatchObject({ current: 1, jokersUsed: 1 });
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-23' }, content);
  expect(s.streak).toMatchObject({ current: 2, jokersUsed: 1 });
});
test('el resultado de la última sesión queda guardado para la pantalla de resultado', () => {
  const s = firstLesson();
  expect(s.lastResult).toEqual({
    lessonId: 'u01-l1',
    kind: 'lesson',
    day: '2026-12-21',
    total: 15,
    firstTryCorrect: 15,
    perfect: true,
    gained: { points: 10, moves: 12, spins: 1 },
    goalMet: true,
    streak: 1,
  });
  expect(initialState().lastResult).toBeNull();
  expect(reduce(s, { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: 0 }, content).lastResult).toBeNull();
  expect(reduce(initialState(), { type: 'imported', state: s }, content).lastResult).toBeNull();
});
test('el resultado de una lección repetida trae solo lo ganado en la repetición', () => {
  let s = firstLesson();
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 2, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  expect(s.lastResult).toMatchObject({
    lessonId: 'u01-l1',
    kind: 'review',
    gained: { points: 5, moves: 5, spins: 0 },
    goalMet: true,
    streak: 1,
  });
});
test('el repaso del día arma su sesión, cuenta para la racha y paga como repaso', () => {
  const start: Action = { type: 'reviewStarted', seed: 1, now: 0, today: '2026-12-22' };

  const few = withDue(['u01-w01', 'u01-w02', 'u01-p01']); // 3 vencidos: menos que REVIEW_MIN
  expect(reduce(few, start, content)).toBe(few);
  const ghost = withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-w99']); // 3 válidos y uno que ya no existe en el contenido: no cuenta
  expect(reduce(ghost, start, content)).toBe(ghost);

  let s = reduce(withDue(['u01-w01', 'u01-w02', 'u01-p01', 'u01-p02']), start, content);
  expect(s.activeSession).toMatchObject({ lessonId: 'review' });
  expect(s.activeSession!.queue).toHaveLength(4);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-22' }, content);
  expect(s.activeSession).toBeNull();
  expect(s.wallet).toMatchObject({ points: 15, moves: 17, spins: 1 });
  expect(s.streak.current).toBe(2);
  expect(s.activity['2026-12-22']).toEqual({ lessons: 0, reviews: 1, goalRewarded: false });
  expect(s.events).toHaveLength(2);
  expect(s.lastResult).toMatchObject({
    lessonId: 'review',
    kind: 'review',
    total: 4,
    gained: { points: 5, moves: 5, spins: 0 },
    goalMet: false,
    streak: 2,
  });
});
test('abandonar una sesión no cambia billetera, racha, memoria ni avance', () => {
  const before = firstLesson();
  let s = reduce(before, { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: 0 }, content);
  s = reduce(s, { type: 'answered', exerciseId: s.activeSession!.queue[0].id, outcome: 'correct' }, content);
  s = reduce(s, { type: 'sessionAbandoned' }, content);
  expect(s.activeSession).toBeNull();
  expect(s.wallet).toEqual(before.wallet);
  expect(s.streak).toEqual(before.streak);
  expect(s.memory).toEqual(before.memory);
  expect(s.progress).toEqual(before.progress);
});
test('lo omitido en una lección entra al repaso y vence mañana; si ya tenía memoria, no cambia', () => {
  let s = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  const queue = s.activeSession!.queue;
  const answered = new Set(queue.filter((x) => x.kind !== 'speak').flatMap(itemIdsOf));
  const onlySkipped = queue
    .filter((x) => x.kind === 'speak')
    .flatMap(itemIdsOf)
    .filter((id) => !answered.has(id));
  expect(onlySkipped.length).toBeGreaterThan(0); // 6 frases y 5 lugares de frase que no son de hablar: al menos una queda solo en hablar
  for (const x of queue)
    // se omiten los dos de hablar y se acierta lo demás
    s = reduce(s, { type: 'answered', exerciseId: x.id, outcome: x.kind === 'speak' ? 'skipped' : 'correct' }, content);
  s = reduce(s, { type: 'sessionFinished', today: '2026-12-21' }, content);
  for (const id of onlySkipped)
    expect(s.memory[id]).toMatchObject({ due: '2026-12-22', last: '2026-12-21', reps: 1, lapses: 1, failed: true });
  for (const id of answered) expect(s.memory[id]).toMatchObject({ last: '2026-12-21', lapses: 0, failed: false });

  const before = s.memory; // repite la lección al día siguiente y lo omite todo
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 2, now: 0 }, content);
  s = reduce(play(s, 'skipped'), { type: 'sessionFinished', today: '2026-12-22' }, content);
  expect(s.memory).toEqual(before);
});
test('guardar un respaldo anota el día', () => {
  expect(initialState().lastBackupDay).toBeNull();
  expect(reduce(initialState(), { type: 'backupExported', today: '2026-12-21' }, content).lastBackupDay).toBe(
    '2026-12-21',
  );
});

// Fecha del teléfono mal puesta.
test('estudiar con la fecha un año adelantada y luego abrir con la buena deja la racha de antes', () => {
  const two = study(firstLesson(), 'u01-l2', '2026-12-22');
  const wrong = study(two, 'u01-l3', '2027-12-22');
  expect(open(wrong, '2026-12-23').streak).toEqual(open(two, '2026-12-23').streak);
  expect(open(wrong, '2026-12-23').streak).toMatchObject({ current: 2, best: 2 });
});
test('abrir con la fecha adelantada o atrasada no cambia lo que se ve al volver a la buena', () => {
  const s = firstLesson();
  const good = open(s, '2026-12-22');
  expect(good.streak.current).toBe(1);
  for (const wrong of ['2027-12-22', '2025-12-22']) expect(open(open(s, wrong), '2026-12-22')).toEqual(good);
});
test('una pausa de voz fechada lejos en el futuro no apaga la voz', () => {
  let s = reduce(initialState(), { type: 'voicePaused', until: 365 * 24 * 3600 * 1000 }, content);
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 500 }, content);
  expect(s.activeSession!.queue.map(skillOf)).toContain('listen');
  expect(s.activeSession!.queue.map(skillOf)).toContain('speak');

  expect(VOICE_PAUSE_MS).toBe(15 * 60 * 1000);
  expect(paused(1000)).toBe(false); // ya venció
  expect(paused(1000 + VOICE_PAUSE_MS)).toBe(true);
  expect(paused(1001 + VOICE_PAUSE_MS)).toBe(false);
});
test('el hito no se repite aunque la copia de la racha venga de una fecha mal puesta', () => {
  let s = reduce(sixDays(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  s = reduce(s, { type: 'appOpened', today: '2027-12-21', now: 0 }, content);
  expect(s.streak.current).toBe(0);
  s = reduce(s, { type: 'lessonStarted', lessonId: 'u01-l2', seed: 1, now: 0 }, content);
  s = reduce(play(s, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
  expect(s.events.filter((e) => e.type === 'streakMilestone')).toHaveLength(1);
});

// Propias. Una lección a medias vence solo si pasó más de un día según la hora corregida y según el teléfono.
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Empieza con la hora corregida en `now` y el reloj del teléfono en `phoneNow`.
const startAt = (now: number, phoneNow: number) =>
  reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now, phoneNow }, content);
const openAt = (s: AppState, now: number, phoneNow: number) =>
  reduce(s, { type: 'appOpened', today: '2026-12-22', now, phoneNow }, content).activeSession;

test('corregir una fecha mala no descarta la lección: según el teléfono no pasó un día', () => {
  expect(openAt(startAt(0, 0), 10 * DAY, 5000)).not.toBeNull();
});
test('arreglar el reloj del teléfono no descarta la lección: según la hora corregida no pasó un día', () => {
  // Empezada con el teléfono diez días atrasado y la hora ya corregida; una hora después el reloj está arreglado.
  expect(openAt(startAt(10 * DAY, 0), 10 * DAY + HOUR, 10 * DAY + HOUR)).not.toBeNull();
});
test('con 25 horas de verdad, la lección a medias se descarta', () => {
  expect(openAt(startAt(0, 0), 25 * HOUR, 25 * HOUR)).toBeNull();
});
test('una sesión guardada sin la hora del teléfono vence como antes', () => {
  const old = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  expect(openAt(old, 25 * HOUR, 5000)).toBeNull();
  expect(openAt(old, 23 * HOUR, 30 * DAY)).not.toBeNull();
});

test('abrir sin nada que cambiar devuelve el mismo estado', () => {
  const s = open(firstLesson(), '2026-12-23');
  expect(open(s, '2026-12-23')).toBe(s);
  expect(open(initialState(), '2026-12-23')).toEqual(initialState());
});

// Volver a hacer, sobre lo que guardó otra ventana, lo que no se alcanzó a guardar.
const startLesson = (s: AppState, lessonId: string, seed: number) =>
  reduce(s, { type: 'lessonStarted', lessonId, seed, now: 0 }, content);
test('salir de un repaso o una lección no descarta la que empezó otra ventana', () => {
  const before = startLesson(initialState(), 'u01-l1', 1);
  const after = reduce(before, { type: 'sessionAbandoned' }, content);
  const other = startLesson(initialState(), 'u01-l2', 2);
  expect(replay(other, { type: 'sessionAbandoned' }, before, after, content)).toBe(other);
  expect(replay(before, { type: 'sessionAbandoned' }, before, after, content).activeSession).toBeNull();
});
test('la lección empezada en esta ventana es la que queda, con sus ejercicios', () => {
  const before = initialState();
  const action = { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 } as const;
  const after = reduce(before, action, content);
  const other = reduce(before, { type: 'settingsChanged', patch: { listen: false } }, content);
  const merged = replay(other, action, before, after, content);
  expect(merged.activeSession).toBe(after.activeSession);
  expect(merged.settings.listen).toBe(false);
});
