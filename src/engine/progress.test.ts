import { expect, test } from 'vitest';
import { makeCourse, makeUnit } from '../test/fixtures';
import { completeLesson, emptyProgress, lessonStatus, nextLesson, type ProgressEvent } from './progress';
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
