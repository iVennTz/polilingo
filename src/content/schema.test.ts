import { expect, test } from 'vitest';
import { parseUnit } from './schema';
import { makeUnit } from '../test/fixtures';

test('acepta una unidad bien formada', () => {
  const u = parseUnit(makeUnit());
  expect(u.id).toBe('u01');
  expect(u.phrases[0].noteId).toBe('u01-n1'); // el esquema conserva el campo
});
test('rechaza un id de palabra fuera de formato', () => {
  const u = makeUnit();
  u.words[0].id = 'palabra1';
  expect(() => parseUnit(u)).toThrow();
});
test('rechaza un id que no lleva el prefijo de su unidad', () => {
  const u = makeUnit();
  u.words[0].id = 'u02-w01';
  expect(() => parseUnit(u)).toThrow();
});
test('rechaza una pregunta cuya respuesta no existe', () => {
  const u = makeUnit();
  u.dialogue.questions[0].answer = 9;
  expect(() => parseUnit(u)).toThrow();
});
test('rechaza texto italiano vacío', () => {
  const u = makeUnit();
  u.phrases[0].it = '  ';
  expect(() => parseUnit(u)).toThrow();
});
test('conserva forms, newForms, traps y noVariants, y rechaza una trampa sin explicación o una exclusión sin motivo', () => {
  const u = makeUnit();
  u.words[0].forms = ['cilena'];
  u.newForms = { 'u01-w02': ['prende'] };
  u.phrases[0].traps = [{ it: 'x', noteEs: 'porque sí' }];
  u.phrases[0].noVariants = [{ text: 'y', reason: 'suena mal' }];
  const parsed = parseUnit(u);
  expect(parsed.words[0].forms).toEqual(['cilena']);
  expect(parsed.newForms).toEqual({ 'u01-w02': ['prende'] });
  expect(parsed.phrases[0].traps).toEqual([{ it: 'x', noteEs: 'porque sí' }]);
  expect(parsed.phrases[0].noVariants).toEqual([{ text: 'y', reason: 'suena mal' }]);

  const trap = makeUnit();
  expect(() => parseUnit({ ...trap, phrases: [{ ...trap.phrases[0], traps: [{ it: 'x' }] }] })).toThrow();
  const excluded = makeUnit();
  excluded.phrases[0].noVariants = [{ text: 'y', reason: ' ' }];
  expect(() => parseUnit(excluded)).toThrow();
});
