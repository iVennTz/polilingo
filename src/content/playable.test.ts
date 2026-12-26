import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import { playableIssues } from './playable';

const ready = () => {
  const u = makeUnit();
  for (const phrase of u.phrases.slice(0, 3)) phrase.noteId = 'u01-n1';
  return u;
};

test('una nota que ilustra una sola frase', () => {
  expect(playableIssues(makeUnit())).toMatchObject([{ code: 'not-playable', unitId: 'u01', itemId: 'u01-n1' }]);
});
test('con la nota en tres frases no hay nada que observar', () => {
  expect(playableIssues(ready())).toEqual([]);
});
test('todas las respuestas del diálogo en el mismo lugar', () => {
  const u = ready();
  for (const question of u.dialogue.questions) question.answer = 0;
  expect(playableIssues(u)).toMatchObject([{ code: 'not-playable', itemId: 'u01-d' }]);
});
test('una lección que el generador no puede armar se informa en vez de reventar', () => {
  const u = ready();
  u.lessons[1].phraseIds = [];
  expect(playableIssues(u)).toMatchObject([{ code: 'not-playable', itemId: 'u01-l2' }]);
});
