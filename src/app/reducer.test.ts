import { expect, test } from 'vitest';
import { itemIdsOf, skillOf } from '../engine/exercises';
import { emptyProgress, lessonStatus } from '../engine/progress';
import { current } from '../engine/session';
import type { ItemMemory } from '../engine/srs';
import { initialState, type AppState } from '../storage/state';
import { play, playFirstLesson, stagesContent, testContent } from '../test/helpers';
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

const startWith = (audio?: boolean) =>
  reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0, audio }, content);
const listensIn = (s: AppState) => s.activeSession!.queue.filter((x) => skillOf(x) === 'listen').length;
test('una lección sin cómo escuchar se arma sin esos ejercicios y no cambia el ajuste', () => {
  expect(listensIn(startWith(false))).toBe(0);
  expect(startWith(false).settings.listen).toBe(true);
  expect(listensIn(startWith())).toBe(2);
  expect(startWith(true)).toEqual(startWith());
});

const answer = (s: AppState, right: number): AppState => {
  for (let i = 0; s.activeSession!.phase !== 'done'; i++)
    s = reduce(
      s,
      { type: 'answered', exerciseId: current(s.activeSession!)!.id, outcome: i < right ? 'correct' : 'wrong' },
      stagesContent,
    );
  return s;
};
const begin = (mode: 'stageTest' | 'placement', stage = 1, s = initialState()) =>
  reduce(s, { type: 'stageTestStarted', stage, mode, seed: 7, now: 0 }, stagesContent);
const finish = (s: AppState) => reduce(s, { type: 'stageTestFinished', today: '2026-12-21', now: 5 }, stagesContent);

test('con 16 aciertos se salta la etapa: evento, 50 movimientos y su memoria, sin racha ni meta', () => {
  const s = finish(answer(begin('stageTest'), 16));
  expect(s.progress).toEqual({ lessons: {}, skippedStages: [1] });
  expect(s.events).toEqual([{ type: 'stageSkipped', stage: 1, day: '2026-12-21', seq: 1 }]);
  expect(s.wallet).toMatchObject({ points: 0, moves: 50 });
  expect(Object.keys(s.memory)).toHaveLength(20);
  expect(s.activity).toEqual({});
  expect(s.activeSession).toBeNull();
  expect(s.lastResult).toMatchObject({
    lessonId: 'stageTest',
    total: 20,
    firstTryCorrect: 16,
    test: { stage: 1, passed: true },
  });
  for (const id of ['u01-l1', 'u05-l1', 'u06-l1'])
    expect(lessonStatus(stagesContent.course, stagesContent.units, s.progress, id)).toBe('open');
});
test('con 15 aciertos no cambia nada más que el resultado', () => {
  const s = finish(answer(begin('stageTest'), 15));
  expect({ ...s, lastResult: null }).toEqual(initialState());
  expect(s.lastResult!.test).toEqual({ stage: 1, passed: false });
});
test('no se prueba una etapa sin pasar por la anterior, ni de nivel después de la 3', () => {
  expect(begin('stageTest', 3).activeSession).toBeNull();
  const s = { ...initialState(), progress: { ...emptyProgress, skippedStages: [1, 2, 3] } };
  expect(begin('placement', 4, s).activeSession).toBeNull();
  expect(begin('stageTest', 4, s).activeSession).not.toBeNull();
});
test('la prueba de nivel sigue sola hasta la 3 y para en la primera reprobada', () => {
  let s = finish(answer(begin('placement'), 8));
  expect(s.activeSession).toMatchObject({ mode: 'placement', stage: 2, seed: 8, startedAt: 5 });
  expect(finish(answer(s, 7))).toMatchObject({
    activeSession: null,
    progress: { skippedStages: [1] },
    lastResult: { test: { stage: 2, passed: false } },
  });
  s = finish(answer(finish(answer(s, 10)), 10));
  expect(s).toMatchObject({ activeSession: null, progress: { skippedStages: [1, 2, 3] }, wallet: { moves: 150 } });
});
test('una lección de una etapa saltada paga como nueva', () => {
  let s = reduce(
    finish(answer(begin('stageTest'), 20)),
    { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 },
    stagesContent,
  );
  s = reduce(answer(s, 15), { type: 'sessionFinished', today: '2026-12-21' }, stagesContent);
  expect(s.wallet.moves).toBe(62);
  expect(s.events.map((x) => x.type)).toEqual(['stageSkipped', 'firstLesson', 'lessonCompleted']);
});
test('cerrar una prueba como si fuera una lección no hace nada', () => {
  const s = answer(begin('stageTest'), 20);
  expect(reduce(s, { type: 'sessionFinished', today: '2026-12-21' }, stagesContent)).toBe(s);
});
test('cerrar una prueba sin terminar, o una lección, como prueba no hace nada', () => {
  const half = begin('stageTest');
  expect(finish(half)).toBe(half);
  const lesson = answer(
    reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, stagesContent),
    15,
  );
  expect(finish(lesson)).toBe(lesson);
});
test('lo omitido en una prueba no entra a la memoria', () => {
  let s = begin('stageTest');
  for (let i = 0; i < 20; i++)
    s = reduce(
      s,
      { type: 'answered', exerciseId: current(s.activeSession!)!.id, outcome: i < 17 ? 'correct' : 'skipped' },
      stagesContent,
    );
  s = finish(s);
  expect(s.lastResult).toMatchObject({ total: 17, test: { passed: true } });
  expect(Object.keys(s.memory)).toHaveLength(17);
});
test('la prueba no trae escuchar con la voz en pausa', () => {
  const s = { ...initialState(), settings: { ...initialState().settings, voicePausedUntil: 1000 } };
  expect(begin('stageTest', 1, s).activeSession!.queue.map(skillOf)).not.toContain('listen');
  expect(begin('stageTest').activeSession!.queue.map(skillOf)).toContain('listen');
});

test('una prueba a medias no vence por un reloj de teléfono mal puesto, y sí a las 25 horas', () => {
  const s = reduce(
    initialState(),
    { type: 'stageTestStarted', stage: 1, mode: 'stageTest', seed: 7, now: 100 * DAY, phoneNow: 100 * DAY },
    stagesContent,
  );
  const openOn = (now: number, phoneNow: number) =>
    reduce(s, { type: 'appOpened', today: '2026-12-21', now, phoneNow }, stagesContent).activeSession;
  for (const phone of [110 * DAY, 90 * DAY]) expect(openOn(100 * DAY + HOUR, phone)).not.toBeNull();
  expect(openOn(100 * DAY + 25 * HOUR, 100 * DAY + 25 * HOUR)).toBeNull();
});

// Lo que guardó otra ventana mientras esta hacía la prueba: la primera lección.
const otherWindow = () => {
  const started = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, stagesContent);
  return reduce(answer(started, 15), { type: 'sessionFinished', today: '2026-12-21' }, stagesContent);
};
const closing: Action = { type: 'stageTestFinished', today: '2026-12-21', now: 5 };

test('cerrar una prueba sobre lo que guardó otra ventana aplica la de aquí sobre su avance', () => {
  const before = answer(begin('stageTest'), 16);
  const saved = otherWindow();
  const merged = replay(saved, closing, before, reduce(before, closing, stagesContent), stagesContent);
  expect(merged.progress).toEqual({ lessons: saved.progress.lessons, skippedStages: [1] });
  expect(merged.wallet.moves).toBe(saved.wallet.moves + 50);
  expect(merged.activeSession).toBeNull();
});
test('una etapa que la otra ventana ya saltó no se paga dos veces', () => {
  const before = answer(begin('stageTest'), 16);
  const saved = finish(answer(begin('stageTest'), 20));
  const merged = replay(saved, closing, before, reduce(before, closing, stagesContent), stagesContent);
  expect(merged.wallet).toEqual(saved.wallet);
  expect(merged.events).toEqual(saved.events);
});
test('la prueba empezada en esta ventana queda con sus ejercicios', () => {
  const action: Action = { type: 'stageTestStarted', stage: 1, mode: 'stageTest', seed: 7, now: 0 };
  const after = reduce(initialState(), action, stagesContent);
  expect(after.activeSession).not.toBeNull();
  const saved = { ...otherWindow(), settings: { ...initialState().settings, listen: false } };
  const merged = replay(saved, action, initialState(), after, stagesContent);
  expect(merged.activeSession).toBe(after.activeSession);
  expect(merged.progress).toBe(saved.progress);
});

// La casa de prueba es la de `makeHouse`: en la entrada, abierta desde el inicio, el perchero lo trae u01 y la banca,
// u02; la mesa está en la sala, que abre la etapa 1.
const act = (s: AppState, action: Action) => reduce(s, action, content);
const unitDone = (): AppState => ({
  ...initialState(),
  events: [{ type: 'unitCompleted', unitId: 'u01', day: '2026-12-21', seq: 1 }],
});
// Con materiales para comprar: los juegos que los dan llegan en la Etapa 5.
const stocked = (): AppState => {
  const s = unitDone();
  return { ...s, wallet: { ...s.wallet, materials: { plant: 5, paint: 2 } } };
};
const openCoatRack: Action = { type: 'boxOpened', furnitureId: 'tmp-perchero' };
const buyPlant: Action = { type: 'decorBought', itemId: 'planta' };
const putPlant: Action = { type: 'decorPlaced', slotId: 'tmp-d-planta', itemId: 'planta' };

test('abrir una caja lista solo la anota como abierta, una vez', () => {
  const s = unitDone();
  const opened = act(s, openCoatRack);
  expect(opened).toEqual({ ...s, house: { ...s.house, openedBoxes: ['tmp-perchero'] } });
  expect(act(opened, openCoatRack)).toBe(opened);
});
test('una caja sin ganar, de un lugar cerrado o de un mueble desconocido no cambia nada', () => {
  const s = unitDone();
  for (const furnitureId of ['tmp-banca', 'tmp-mesa', 'tmp-no-esta']) {
    expect(act(s, { type: 'boxOpened', furnitureId })).toBe(s);
  }
});
test('una etapa saltada deja listas las cajas de sus unidades', () => {
  const s: AppState = {
    ...initialState(),
    events: [{ type: 'stageSkipped', stage: 1, day: '2026-12-21', seq: 1 }],
  };
  expect(act(s, { type: 'boxOpened', furnitureId: 'tmp-banca' }).house.openedBoxes).toEqual(['tmp-banca']);
});
test('comprar solo cobra los materiales y deja el objeto en la colección, una vez', () => {
  const s = stocked();
  const bought = act(s, buyPlant);
  expect(bought).toEqual({
    ...s,
    house: { ...s.house, owned: ['planta'] },
    wallet: { ...s.wallet, materials: { plant: 3, paint: 2 } },
  });
  expect(act(bought, buyPlant)).toBe(bought);
});
test('una compra sin materiales, de un objeto raro o de uno desconocido no cambia nada', () => {
  const s = stocked();
  for (const itemId of ['rara', 'no-esta']) expect(act(s, { type: 'decorBought', itemId })).toBe(s);
  const poor = unitDone();
  expect(act(poor, buyPlant)).toBe(poor);
});
test('colocar y devolver a la colección solo cambian lo puesto', () => {
  const owned = act(stocked(), buyPlant);
  const placed = act(owned, putPlant);
  expect(placed).toEqual({ ...owned, house: { ...owned.house, placed: { 'tmp-d-planta': 'planta' } } });
  expect(act(placed, putPlant)).toBe(placed);
  const takeBack: Action = { type: 'decorPlaced', slotId: 'tmp-d-planta', itemId: null };
  const back = act(placed, takeBack);
  expect(back).toEqual(owned);
  expect(act(back, takeBack)).toBe(back);
});
test('colocar algo que no es suyo, donde no va o que no existe no cambia nada', () => {
  const s = act(act(stocked(), buyPlant), putPlant);
  const refused: [string, string | null][] = [
    ['tmp-d-color', 'verde'], // sin comprarlo
    ['tmp-d-color', 'planta'], // una planta no es un color
    ['tmp-no-esta', 'planta'],
    ['tmp-no-esta', null],
    ['tmp-d-planta', 'no-esta'], // no vacía el punto
  ];
  for (const [slotId, itemId] of refused) expect(act(s, { type: 'decorPlaced', slotId, itemId })).toBe(s);
});
test('cambiar cómo ver la casa solo cambia eso', () => {
  const s = initialState();
  const list = act(s, { type: 'houseModeChanged', mode: 'list' });
  expect(list).toEqual({ ...s, houseMode: 'list' });
  expect(act(list, { type: 'houseModeChanged', mode: 'list' })).toBe(list);
});
test('lo guardado de muebles, objetos y puntos que ya no existen se conserva', () => {
  const s: AppState = {
    ...stocked(),
    house: { openedBoxes: ['tmp-viejo'], owned: ['viejo'], placed: { 'tmp-d-vieja': 'viejo' } },
  };
  expect([openCoatRack, buyPlant, putPlant].reduce(act, s).house).toEqual({
    openedBoxes: ['tmp-viejo', 'tmp-perchero'],
    owned: ['viejo', 'planta'],
    placed: { 'tmp-d-vieja': 'viejo', 'tmp-d-planta': 'planta' },
  });
});
test('comprar lo mismo en dos ventanas cobra una sola vez', () => {
  const before = stocked();
  const saved = act(before, buyPlant);
  expect(replay(saved, buyPlant, before, act(before, buyPlant), content)).toBe(saved);
});
test('lo hecho en la casa en esta ventana se suma a lo que guardó la otra', () => {
  const before = stocked();
  const saved = act(before, buyPlant);
  const replayed = (action: Action) => replay(saved, action, before, act(before, action), content);
  expect(replayed(openCoatRack)).toEqual({ ...saved, house: { ...saved.house, openedBoxes: ['tmp-perchero'] } });
  expect(replayed({ type: 'houseModeChanged', mode: 'list' })).toEqual({ ...saved, houseMode: 'list' });
  // Aquí la planta aún no era suya; en la otra ventana ya la compró.
  expect(replayed(putPlant).house.placed).toEqual({ 'tmp-d-planta': 'planta' });
});

test('sin audio la prueba se arma sin escuchar, también la que la de nivel deja armada', () => {
  const noAudio = { audio: false, now: 0 } as const;
  const start = { type: 'stageTestStarted', stage: 1, mode: 'placement', seed: 7, ...noAudio } as const;
  const first = reduce(initialState(), start, stagesContent);
  const second = reduce(
    answer(first, 10),
    { type: 'stageTestFinished', today: '2026-12-21', ...noAudio },
    stagesContent,
  );
  expect(second.activeSession!.stage).toBe(2);
  for (const s of [first, second]) expect(s.activeSession!.queue.map(({ kind }) => kind)).not.toContain('listenWrite');
  const heard = reduce(initialState(), { ...start, audio: true }, stagesContent);
  expect(heard.activeSession!.queue.map(({ kind }) => kind)).toContain('listenWrite');
});
