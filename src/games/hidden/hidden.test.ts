import { describe, expect, it } from 'vitest';
import { loadContent } from '../../content/load';
import type { Unit } from '../../content/schema';
import { makeRng } from '../../engine/rng';
import { makeUnit } from '../../test/fixtures';
import { guess, HIDDEN_MAX_MISSES, masked, pickPuzzle, type HiddenState } from './hidden';

/** Una unidad con solo las palabras dadas (y sus frases, si las hay). */
const unitOf = (words: string[], phrases: string[] = []): Unit => ({
  ...makeUnit(),
  words: words.map((text, i) => ({ id: `u01-w${i + 1}`, it: text, es: `pista ${i + 1}`, pos: 'other' })),
  phrases: phrases.map((text, i) => ({
    id: `u01-p${i + 1}`,
    it: text,
    es: `pista frase ${i + 1}`,
    acceptsIt: [],
    acceptsEs: [],
    wordIds: [],
    register: 'neutral',
  })),
});

const puzzle = (answer: string): HiddenState => ({
  itemId: 'u01-w1',
  answer,
  hintEs: 'pista',
  guessed: [],
  misses: 0,
  status: 'playing',
});

const play = (state: HiddenState, letters: string) => Array.from(letters).reduce(guess, state);

describe('pickPuzzle', () => {
  it('sin vocabulario apto da null', () => {
    const units = [unitOf(['no', 'a'.repeat(25), 'sono 20', 'España', 'garçon'])];
    const all = ['u01-w1', 'u01-w2', 'u01-w3', 'u01-w4', 'u01-w5'];
    expect(pickPuzzle(all, units, makeRng(1))).toBeNull();
    expect(pickPuzzle([], [unitOf(['ciao'])], makeRng(1))).toBeNull();
    expect(pickPuzzle(['u09-w1'], [unitOf(['ciao'])], makeRng(1))).toBeNull();
  });

  it('acepta de 3 a 24 letras, sin contar espacios ni signos', () => {
    for (const text of ['sei', 'a'.repeat(24), `${'a'.repeat(12)}, ${'b'.repeat(12)}!`]) {
      expect(pickPuzzle(['u01-w1'], [unitOf([text])], makeRng(1))).not.toBeNull();
    }
  });

  it('entrega el texto del curso con su traducción de pista, sin nada jugado', () => {
    expect(pickPuzzle(['u01-p1'], [unitOf(['ciao'], ['Come stai?'])], makeRng(1))).toEqual({
      itemId: 'u01-p1',
      answer: 'Come stai?',
      hintEs: 'pista frase 1',
      guessed: [],
      misses: 0,
      status: 'playing',
    });
  });

  it('deja fuera los textos cuya pista es la misma respuesta, aunque cambien mayúsculas, tildes o signos', () => {
    const unit = unitOf(['Lavanda', 'città', 'mare']);
    const hints = ['lavanda', '¡Citta!', 'mar'];
    const units = [{ ...unit, words: unit.words.map((word, i) => ({ ...word, es: hints[i] })) }];
    const all = ['u01-w1', 'u01-w2', 'u01-w3'];
    const picked = new Set(Array.from({ length: 50 }, (_, seed) => pickPuzzle(all, units, makeRng(seed))!.answer));
    expect([...picked]).toEqual(['mare']);
  });

  it('no repite la frase anterior mientras haya otra', () => {
    // La palabra y la frase dicen lo mismo: es la misma respuesta.
    const units = [unitOf(['ciao', 'grazie', 'prego'], ['Ciao!'])];
    const all = ['u01-w1', 'u01-w2', 'u01-w3', 'u01-p1'];
    const picked = new Set(
      Array.from({ length: 100 }, (_, seed) => pickPuzzle(all, units, makeRng(seed), 'ciao')!.answer),
    );
    expect([...picked].toSorted()).toEqual(['grazie', 'prego']);
    expect(pickPuzzle(['u01-w1'], units, makeRng(1), 'ciao')!.answer).toBe('ciao');
  });

  it('solo elige lo que está en el repaso y sigue en el contenido', () => {
    const units = [unitOf(['ciao', 'grazie', 'prego'], ['Come stai?'])];
    const picked = new Set(
      Array.from(
        { length: 100 },
        (_, seed) => pickPuzzle(['u01-w2', 'u01-p1', 'u09-w1'], units, makeRng(seed))!.itemId,
      ),
    );
    expect([...picked].toSorted()).toEqual(['u01-p1', 'u01-w2']);
  });
});

describe('guess', () => {
  it('una letra descubre todas sus apariciones, en mayúscula o minúscula y con tilde o sin ella', () => {
    expect(masked(guess(puzzle('È perché'), 'e'))).toBe('È _e___é');
    expect(masked(guess(puzzle('Anna'), 'A'))).toBe('A__a');
  });

  it('espacios, apóstrofos y puntuación se ven desde el inicio', () => {
    expect(masked(puzzle("L'amico, sì!"))).toBe("_'_____, __!");
  });

  it.each(['c', 'C', 'è', '1', ' ', "'", '', 'ci', 'ñ'])(
    'después de la c, «%s» no cambia nada: devuelve el mismo objeto',
    (letter) => {
      const state = guess(puzzle('ciao'), 'c');
      expect(guess(state, letter)).toBe(state);
    },
  );

  it('cuenta los errores y al sexto se pierde', () => {
    const five = play(puzzle('ciao'), 'bdefg');
    expect(five).toMatchObject({ misses: 5, status: 'playing' });
    expect(guess(five, 'h')).toMatchObject({ misses: HIDDEN_MAX_MISSES, status: 'lost' });
  });

  it('descubrir todo gana', () => {
    expect(play(puzzle("Sì, c'è."), 'sic')).toMatchObject({ status: 'playing' });
    expect(play(puzzle("Sì, c'è."), 'sice')).toMatchObject({ status: 'won', misses: 0 });
  });

  it('terminada no acepta más letras', () => {
    const won = play(puzzle('ciao'), 'ciao');
    const lost = play(puzzle('ciao'), 'bdefgh');
    expect(guess(won, 'z')).toBe(won);
    expect(guess(lost, 'c')).toBe(lost);
  });
});

describe('con el contenido del curso', () => {
  it('toda frase apta se puede ganar con el teclado de 26 letras', { timeout: 30_000 }, () => {
    const { units } = loadContent();
    const apt = units
      .flatMap((unit) => [...unit.words, ...unit.phrases])
      .flatMap((item) => pickPuzzle([item.id], units, makeRng(1)) ?? []);
    expect(apt.length).toBeGreaterThan(50);
    const keyboard = Array.from('abcdefghijklmnopqrstuvwxyz');
    for (const state of apt) {
      // Las teclas que están en la respuesta, en orden: todas las que no suman un error.
      const solved = keyboard.filter((letter) => guess(state, letter).misses === 0).reduce(guess, state);
      expect(solved.status, state.answer).toBe('won');
      expect(masked(solved)).toBe(state.answer.normalize('NFC'));
    }
  });
});
