import { expect, test } from 'vitest';
import { makeCourse, makeUnit } from '../test/fixtures';
import { stagesContent } from '../test/helpers';
import { completeLesson, emptyProgress, lessonStatus, nextLesson, skipStage, type ProgressEvent } from './progress';
import { emptyWallet, rewardGoal, rewardLesson, rewardReview } from './rewards';

const a = makeUnit('u01', 1, 1),
  b = makeUnit('u02', 1, 2);
const course = makeCourse([a, b]);
const types = (xs: ProgressEvent[]) => xs.map((x) => x.type);
const doLessons = (ids: string[]) =>
  ids.reduce((p, id) => completeLesson(course, [a, b], p, id, true, '2026-12-21').progress, emptyProgress);

test('al inicio solo está abierta la primera lección', () => {
  expect(lessonStatus(course, [a, b], emptyProgress, 'u01-l1')).toBe('open');
  expect(lessonStatus(course, [a, b], emptyProgress, 'u01-l2')).toBe('locked');
  expect(lessonStatus(course, [a, b], emptyProgress, 'u02-l1')).toBe('locked');
});
test('la primera lección emite sus dos eventos', () => {
  const r = completeLesson(course, [a, b], emptyProgress, 'u01-l1', true, '2026-12-21');
  expect(types(r.events)).toEqual(['firstLesson', 'lessonCompleted']);
  expect(lessonStatus(course, [a, b], r.progress, 'u01-l2')).toBe('open');
});
test('terminar la quinta lección completa la unidad y abre la siguiente', () => {
  const p = doLessons(['u01-l1', 'u01-l2', 'u01-l3', 'u01-l4']);
  const r = completeLesson(course, [a, b], p, 'u01-l5', false, '2026-12-22');
  expect(types(r.events)).toEqual(['lessonCompleted', 'unitCompleted']);
  expect(lessonStatus(course, [a, b], r.progress, 'u02-l1')).toBe('open');
});
test('terminar la última unidad de la etapa y del curso', () => {
  const all = [a, b].flatMap((u) => u.lessons.map((l) => l.id));
  const r = completeLesson(course, [a, b], doLessons(all.slice(0, -1)), all.at(-1)!, true, '2026-12-23');
  expect(types(r.events)).toEqual(['lessonCompleted', 'unitCompleted', 'stageCompleted', 'courseCompleted']);
});
test('repetir una lección no emite eventos', () => {
  const r = completeLesson(course, [a, b], doLessons(['u01-l1']), 'u01-l1', true, '2026-12-22');
  expect(r).toMatchObject({ events: [], repeated: true });
});
test('la siguiente lección', () => {
  expect(nextLesson(course, [a, b], emptyProgress)).toBe('u01-l1');
  expect(nextLesson(course, [a, b], doLessons(['u01-l1']))).toBe('u01-l2');
});
test('recompensas', () => {
  expect(rewardLesson(emptyWallet, false)).toMatchObject({ points: 10, moves: 10 });
  expect(rewardLesson(emptyWallet, true)).toMatchObject({ points: 10, moves: 12 });
  expect(rewardReview(emptyWallet)).toMatchObject({ points: 5, moves: 5 });
  expect(rewardGoal(emptyWallet).spins).toBe(1);
});
// Regla de la tarea que las pruebas de arriba no tocan: la unidad anterior cuenta si su etapa se saltó.
test('una etapa saltada abre la unidad que sigue a cada una de las suyas', () => {
  const skipped = { ...emptyProgress, skippedStages: [1] };
  expect(lessonStatus(course, [a, b], skipped, 'u02-l1')).toBe('open');
  expect(lessonStatus(course, [a, b], skipped, 'u02-l2')).toBe('locked');
});

test('tras saltar la etapa 1, lo siguiente es la 2, y la 1 vuelve cuando no queda otra', () => {
  const { course: four, units } = stagesContent;
  expect(nextLesson(four, units, { ...emptyProgress, skippedStages: [1] })).toBe('u06-l1');
  expect(nextLesson(four, units, { ...emptyProgress, skippedStages: [1, 2, 3, 4] })).toBe('u01-l1');
});
test('una etapa saltada cuenta para terminar el curso, una sola vez', () => {
  const { course: four, units } = stagesContent;
  const r = skipStage(four, units, { ...emptyProgress, skippedStages: [1, 2, 3] }, 4, '2026-12-21');
  expect(r.events.map((x) => x.type)).toEqual(['stageSkipped', 'courseCompleted']);
  expect(skipStage(four, units, r.progress, 4, '2026-12-21')).toEqual({ progress: r.progress, events: [] });
  expect(completeLesson(four, units, r.progress, 'u01-l1', true, '2026-12-22').events.map((x) => x.type)).toEqual([
    'firstLesson',
    'lessonCompleted',
  ]);
});
test('el curso se completa con la última lección que faltaba, con las otras etapas saltadas', () => {
  const { course: four, units } = stagesContent;
  const last = units.slice(15).flatMap((u) => u.lessons.map((l) => l.id));
  const p = last.slice(0, -1).reduce((done, id) => completeLesson(four, units, done, id, true, '2026-12-21').progress, {
    ...emptyProgress,
    skippedStages: [1, 2, 3],
  });
  expect(types(completeLesson(four, units, p, last.at(-1)!, true, '2026-12-22').events)).toEqual([
    'lessonCompleted',
    'unitCompleted',
    'stageCompleted',
    'courseCompleted',
  ]);
});
