import { describe, expect, it } from 'vitest';
import type { Unit } from '../content/schema';
import { makeRng } from '../engine/rng';
import { makeUnit } from '../test/fixtures';
import { buildQuiz } from './quiz';

/** Una unidad con solo esas palabras, cada una como [italiano, traducción]. */
const unitOf = (words: [string, string][]): Unit => ({
  ...makeUnit(),
  words: words.map(([italian, es], i) => ({ id: `u01-w${i + 1}`, it: italian, es, pos: 'other' })),
});
const ids = (n: number) => Array.from({ length: n }, (_, i) => `u01-w${i + 1}`);
const SIX: [string, string][] = [
  ['casa', 'casa'],
  ['mare', 'mar'],
  ['sole', 'sol'],
  ['gatto', 'gato'],
  ['pane', 'pan'],
  ['latte', 'leche'],
];
const seeds = Array.from({ length: 100 }, (_, seed) => seed);

describe('buildQuiz', () => {
  it('pregunta una palabra vista y ofrece cuatro traducciones de palabras vistas, con la suya', () => {
    const units = [unitOf(SIX)];
    for (const seed of seeds) {
      const quiz = buildQuiz(ids(5), units, makeRng(seed))!;
      const word = units[0].words.find((w) => w.id === quiz.itemId)!;
      expect(ids(5)).toContain(quiz.itemId);
      expect(quiz.promptIt).toBe(word.it);
      expect(new Set(quiz.options).size).toBe(4);
      expect(quiz.options[quiz.answer]).toBe(word.es);
      expect(quiz.options).not.toContain('leche');
    }
  });

  it('con la misma semilla da la misma pregunta', () => {
    expect(buildQuiz(ids(6), [unitOf(SIX)], makeRng(7))).toEqual(buildQuiz(ids(6), [unitOf(SIX)], makeRng(7)));
  });

  it('con menos de cuatro palabras vistas no hay pregunta', () => {
    const units = [unitOf(SIX)];
    expect(buildQuiz(ids(3), units, makeRng(1))).toBeNull();
    expect(buildQuiz([], units, makeRng(1))).toBeNull();
    // Las frases y lo que ya no está en el contenido no cuentan.
    expect(buildQuiz([...ids(3), 'u01-p01', 'u09-w01'], units, makeRng(1))).toBeNull();
    expect(buildQuiz(ids(4), units, makeRng(1))).not.toBeNull();
  });

  it('dos palabras que se traducen igual cuentan como una sola alternativa', () => {
    const units = [
      unitOf([
        ['ciao', 'hola'],
        ['salve', 'Hola'],
        ['mare', 'mar'],
        ['sole', 'sol'],
      ]),
    ];
    expect(buildQuiz(ids(4), units, makeRng(1))).toBeNull();
  });

  it('la otra traducción de la palabra preguntada no aparece como alternativa', () => {
    const units = [unitOf([['piano', 'piso'], ['piano', 'despacio'], ...SIX.slice(1, 4)])];
    const asked = seeds.map((seed) => buildQuiz(ids(5), units, makeRng(seed))!).filter((q) => q.promptIt === 'piano');
    expect(asked.length).toBeGreaterThan(0);
    for (const { options } of asked) {
      expect(options.filter((option) => option === 'piso' || option === 'despacio')).toHaveLength(1);
    }
  });
});
