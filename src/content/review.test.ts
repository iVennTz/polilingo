import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import { changedItems, missingFromReview, parseReview } from './review';

test('dice qué no revisó', () => {
  const u = makeUnit();
  const all = [...u.words, ...u.phrases, u.dialogue, ...u.dialogue.questions, ...u.notes].map((x) => x.id);
  const review = { unit: 'u01', role: 'gramatica', reviewed: all.slice(1), findings: [] };
  expect(missingFromReview(u, parseReview(review))).toEqual([all[0]]);
  expect(() => parseReview({ ...review, role: 'otra' })).toThrow();
});
test('una revisión de lo corregido solo tiene que cubrir lo que cambió', () => {
  const before = makeUnit(),
    after = structuredClone(before);
  after.words[1].es = 'otra';
  after.phrases[0].traps = [{ it: 'x', noteEs: 'x' }];
  expect(changedItems(before, before)).toEqual([]);
  expect(changedItems(before, after)).toEqual(['u01-w02', 'u01-p01']);
  const review = parseReview({ unit: 'u01', role: 'gramatica', reviewed: ['u01-w02'], findings: [] });
  expect(missingFromReview(after, review, changedItems(before, after))).toEqual(['u01-p01']);
});
