import { expect, test } from 'vitest';
import { buildLesson, itemIdsOf } from '../engine/exercises';
import { makeRng } from '../engine/rng';
import { loadContent } from './load';
import { validateCourse } from './validate';

const { course, units } = loadContent();
test('el contenido real cumple todas las reglas', () => {
  expect(validateCourse(course, units, { complete: false })).toEqual([]);
  for (const unit of units) {
    expect(new Set(unit.dialogue.questions.map((q) => q.answer)).size).toBeGreaterThanOrEqual(2); // la correcta cambia de lugar
    // Todo sustantivo dice su género, salvo «nipote» (u02-w13): vale para los dos y el esquema solo admite uno. Con uno
    // puesto, la app diría «Palabra femenina» o «Palabra masculina», y ninguna de las dos es toda la verdad.
    const noGender = unit.words.filter((w) => w.pos === 'noun' && !w.gender && w.id !== 'u02-w13');
    expect(noGender.map((w) => w.id)).toEqual([]);
  }
});
test('las dos primeras unidades son las piloto', () => {
  expect(
    units
      .map((u) => u.id)
      .toSorted()
      .slice(0, 2),
  ).toEqual(['u01', 'u02']);
});
test('la unidad de la familia nombra a su gente', () => {
  const text = JSON.stringify(units.find((u) => u.id === 'u02'));
  for (const name of ['Poli', 'Pablo', 'Claudio', 'Claudia', 'Lina', 'Juan Gabriel', 'Pamela', 'Ximena'])
    expect(text).toMatch(new RegExp(`\\b${name}\\b`));
  expect(text.replaceAll('Juan Gabriel', '')).toMatch(/\bGabriel\b/); // Gabriel, el sobrino: aparece también fuera de "Juan Gabriel"
});
test('el generador arma todas las lecciones reales y cubre sus palabras y frases', () => {
  for (const unit of units)
    for (const lesson of unit.lessons)
      for (const seed of [1, 2, 3, 4, 5]) {
        const xs = buildLesson(lesson, { unit, pool: unit.words, rng: makeRng(seed), listen: true, speak: true });
        expect(xs).toHaveLength(lesson.kind === 'content' ? 15 : 12);
        if (lesson.kind === 'content') expect(xs.filter((x) => x.kind === 'fill')).toHaveLength(2);
        for (const x of xs) if (x.kind === 'order') expect(x.solution.length).toBeGreaterThanOrEqual(3);
        const seen = new Set(xs.flatMap(itemIdsOf));
        for (const id of [...lesson.wordIds, ...lesson.phraseIds]) expect(seen.has(id)).toBe(true);
      }
});
test('cada nota está en una lección y la ilustran al menos tres frases', () => {
  for (const unit of units)
    for (const note of unit.notes) {
      expect(unit.lessons.some((l) => l.noteIds.includes(note.id))).toBe(true);
      expect(unit.phrases.filter((p) => p.noteId === note.id).length).toBeGreaterThanOrEqual(3);
    }
});
