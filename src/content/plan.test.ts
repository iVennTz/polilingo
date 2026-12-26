import { expect, test } from 'vitest';
import { doubledKey, parseSyllabus, plannedWordId, planIssues, type PlannedUnit, type PlannedWord } from './plan';

const word = (it: string, es: string, lesson: 1 | 2 | 3 | 4 = 1): PlannedWord => ({ it, es, pos: 'other', lesson });
const LESSONS = [1, 2, 3, 4] as const; // 40 palabras: 10 por lección
const unit = (id: string, over: Partial<PlannedUnit> = {}): PlannedUnit => ({
  id,
  stage: 1,
  titleEs: 't',
  titleIt: 't',
  situationEs: 's',
  register: 'tu',
  grammar: ['g'],
  contrast: 'c',
  dialogueEs: 'd',
  family: false,
  glosses: [],
  words: Array.from({ length: 40 }, (_, i) => word(`${id}p${i}`, `${id}e${i}`, LESSONS[Math.floor(i / 10)])),
  ...over,
});
const codes = (...units: PlannedUnit[]) => planIssues({ units }).map((x) => x.code);

test('un reparto bien hecho no tiene observaciones', () => {
  expect(codes(unit('u01'), unit('u02'))).toEqual([]);
});
test('una palabra repetida entre unidades, aunque cambie la mayúscula', () => {
  const b = unit('u02');
  b.words[0].it = 'U01P0';
  expect(planIssues({ units: [unit('u01'), b] })).toMatchObject([
    { code: 'duplicate-text', unitId: 'u02', itemId: 'u02-w01' },
  ]);
});
test('misma traducción y consonante doble son avisos', () => {
  const a = unit('u01'),
    b = unit('u02');
  a.words[0] = word('nonno', 'abuelo');
  b.words[0] = word('nono', 'noveno');
  b.words[1] = word('avo', 'Abuelo');
  expect(planIssues({ units: [a, b] }).map((x) => [x.code, x.level, x.itemId])).toEqual([
    ['same-translation', 'warning', 'u02-w02'],
    ['double-pair', 'warning', 'u02-w01'],
  ]);
});
test('topes por lección, tamaño, género y glosas', () => {
  const a = unit('u01');
  a.words[0].lesson = 4;
  a.words[1].lesson = 4; // 12 donde caben 11
  expect(codes(a)).toEqual(['lesson-overflow']);
  expect(codes(unit('u01', { words: unit('u01').words.slice(0, 29) }))).toEqual(['size']);
  const n = unit('u01');
  n.words[0].pos = 'noun';
  expect(codes(n)).toEqual(['noun-gender']);
  n.words[0].gender = 'mf';
  expect(codes(n)).toEqual([]);
  expect(codes(unit('u01', { glosses: Array.from({ length: 9 }, (_, i) => `g${i}`) }))).toEqual(['too-many-glosses']);
});
test('unidades fuera de orden', () => {
  expect(codes(unit('u02'), unit('u01'))).toEqual(['course-shape']);
});
test('la clave sin dobles no junta vocales', () => {
  expect(doubledKey('Nonno')).toBe('nono');
  expect(doubledKey('zoo')).toBe('zoo');
});
test('el identificador de una palabra del reparto', () => {
  expect(plannedWordId('u06', 0)).toBe('u06-w01');
  expect(plannedWordId('u06', 39)).toBe('u06-w40');
});
test('el reparto rechaza un campo mal escrito', () => {
  expect(parseSyllabus({ units: [unit('u01')] })).toEqual({ units: [unit('u01')] });
  expect(() => parseSyllabus({ units: [{ ...unit('u01'), glosas: [] }] })).toThrow();
  const extra = Object.assign(word('a', 'b'), { gen: 'm' });
  expect(() => parseSyllabus({ units: [unit('u01', { words: [extra] })] })).toThrow();
});
