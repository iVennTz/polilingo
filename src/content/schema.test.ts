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
