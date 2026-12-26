import { expect, test } from 'vitest';
import type { CourseProgress } from '../engine/progress';
import { makeCourse, makeUnit } from '../test/fixtures';
import { stagesToDownload } from './stage-audio';

const units = [makeUnit('u01', 1, 1), makeUnit('u02', 1, 2), makeUnit('u03', 1, 3), makeUnit('u04', 2, 4)];
const course = makeCourse(units);
const done = (...ids: string[]): CourseProgress => ({
  skippedStages: [],
  lessons: Object.fromEntries(
    units
      .filter(({ id }) => ids.includes(id))
      .flatMap(({ lessons }) => lessons)
      .map(({ id }) => [id, { day: '2026-12-25', perfect: true }]),
  ),
});

test('baja la etapa en que está; la siguiente, cuando le queda una unidad', () => {
  expect(stagesToDownload(course, units, done())).toEqual([1]);
  expect(stagesToDownload(course, units, done('u01'))).toEqual([1]);
  expect(stagesToDownload(course, units, done('u01', 'u02'))).toEqual([1, 2]);
  expect(stagesToDownload(course, units, done('u01', 'u02', 'u03'))).toEqual([2]);
});
test('con el curso terminado, la última; sin unidades, ninguna', () => {
  expect(stagesToDownload(course, units, done('u01', 'u02', 'u03', 'u04'))).toEqual([2]);
  expect(stagesToDownload({ stages: [] }, [], done())).toEqual([]);
});
