import { expect, test } from 'vitest';
import { makeCourse, makeUnit } from '../test/fixtures';
import { stagesContent } from '../test/helpers';
import { itemIdsOf, skillOf, type Exercise } from './exercises';
import { buildStageTest, passesTest, PLACEMENT_SIZE, STAGE_TEST_SIZE, testableStage } from './placement';
import { emptyProgress } from './progress';
import { makeRng } from './rng';
import { current, isTest, startSession, submit } from './session';

const test1 = (size: number, listen = true) => buildStageTest(1, stagesContent, makeRng(1), size, { listen });
const shape = (x: Exercise) => (x.kind === 'choose' || x.kind === 'write' ? `${x.kind}:${x.direction}` : x.kind);
const count = (xs: Exercise[]) =>
  xs.reduce<Record<string, number>>((all, x) => ({ ...all, [shape(x)]: (all[shape(x)] ?? 0) + 1 }), {});

test('la prueba de etapa trae 20 ejercicios, 4 de cada unidad, sin repetir ítems ni pedir hablar', () => {
  const xs = test1(STAGE_TEST_SIZE),
    ids = xs.flatMap(itemIdsOf);
  expect(xs).toHaveLength(20);
  expect(new Set(ids).size).toBe(20);
  for (const u of ['u01', 'u02', 'u03', 'u04', 'u05']) expect(ids.filter((id) => id.startsWith(u))).toHaveLength(4);
  expect(xs.map((x) => x.kind)).not.toContain('speak');
});
test('la de nivel trae 10, y sin escuchar no hay ejercicios de escuchar', () => {
  expect(test1(PLACEMENT_SIZE)).toHaveLength(10);
  expect(test1(STAGE_TEST_SIZE, false).map(skillOf)).not.toContain('listen');
});
test('los cuatro tipos van por partes iguales, y sin escuchar se escribe en español', () => {
  expect(count(test1(STAGE_TEST_SIZE))).toEqual({ 'write:es-it': 5, fill: 5, listenWrite: 5, 'choose:es-it': 5 });
  expect(count(test1(STAGE_TEST_SIZE, false))).toEqual({
    'write:es-it': 5,
    fill: 5,
    'write:it-es': 5,
    'choose:es-it': 5,
  });
});
test('los identificadores llevan la etapa y no se repiten', () => {
  const ids = test1(STAGE_TEST_SIZE).map((x) => x.id);
  expect(ids).toEqual(Array.from({ length: 20 }, (_, i) => `test1#${i + 1}`));
});
test('si ninguna palabra sirve para completar, se elige', () => {
  const unit = makeUnit();
  for (const phrase of unit.phrases) phrase.it = `u01sola ${phrase.id}`;
  const content = { course: makeCourse([unit]), units: [unit] };
  const xs = buildStageTest(1, content, makeRng(1), 8, { listen: true });
  expect(count(xs)).toEqual({ 'write:es-it': 2, 'choose:es-it': 4, listenWrite: 2 });
});
test('un ítem se repite solo cuando ya salieron todos', () => {
  const unit = makeUnit();
  unit.phrases = unit.phrases.slice(0, 3);
  const content = { course: makeCourse([unit]), units: [unit] };
  const ids = buildStageTest(1, content, makeRng(1), 12, { listen: true })
    .flatMap(itemIdsOf)
    .filter((id) => id.includes('-p'));
  expect(ids).toHaveLength(6);
  expect(new Set(ids.slice(0, 6)).size).toBe(3);
});
/** Responde una prueba entera (lo que no es acierto ni error, omitido) y dice si la aprueba. */
const run = (right: number, wrong: number, mode: 'stageTest' | 'placement' = 'stageTest') => {
  const size = mode === 'stageTest' ? 20 : 10;
  let s = startSession(mode, 1, test1(size), 0, { mode, stage: 1 });
  for (let i = 0; i < size; i++)
    s = submit(s, current(s)!.id, i < right ? 'correct' : i < right + wrong ? 'wrong' : 'skipped');
  expect(s.phase).toBe('done'); // lo fallado no volvió
  if (!isTest(s)) throw new Error();
  return passesTest(s);
};
test('aprueba con cuatro de cada cinco de lo respondido, si respondió al menos la mitad', () => {
  expect([run(16, 4), run(15, 5), run(14, 3), run(13, 4), run(9, 0)]).toEqual([true, false, true, false, false]);
  expect([run(8, 2, 'placement'), run(7, 3, 'placement')]).toEqual([true, false]);
});
test('la etapa que se puede probar es la primera sin terminar ni saltar', () => {
  const { course, units } = stagesContent;
  expect(testableStage(course, units, emptyProgress)).toBe(1);
  expect(testableStage(course, units, { ...emptyProgress, skippedStages: [1, 2] })).toBe(3);
  expect(testableStage(course, units, { ...emptyProgress, skippedStages: [1, 2, 3, 4] })).toBeNull();
});
test('una etapa terminada no se prueba, y una sin unidades no cuenta', () => {
  const { course, units } = stagesContent;
  const lessons = Object.fromEntries(
    units
      .slice(0, 5)
      .flatMap((u) => u.lessons)
      .map((l) => [l.id, { day: '2026-12-21', perfect: true }]),
  );
  expect(testableStage(course, units, { ...emptyProgress, lessons })).toBe(2);
  const empty = { stages: [{ id: 0, titleEs: 'Sin unidades', unitIds: [] }, ...course.stages] };
  expect(testableStage(empty, units, emptyProgress)).toBe(1);
});
