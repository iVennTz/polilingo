import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { paragraphs } from './paragraphs';

const folder = new URL('../../content/units/', import.meta.url);
const bodies = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8')).notes)
  .map((note): string => note.bodyEs);

test('las notas se parten en párrafos sin cambiar una letra del texto', () => {
  expect(bodies.length).toBeGreaterThan(50); // que se hayan leído de verdad
  for (const body of bodies) expect(paragraphs(body).join(' ')).toBe(body);
});
test('cada párrafo es corto: pasa de 170 letras solo si es una sola frase', () => {
  for (const body of bodies)
    for (const paragraph of paragraphs(body))
      if (paragraph.length > 170) expect(paragraphs(paragraph, 1), paragraph).toHaveLength(1);
});
test('corta entre frases y junta las cortas', () => {
  expect(paragraphs('Se usa «tú.» El verbo cambia: come stai. ¿Ves? Sí.', 30)).toEqual([
    'Se usa «tú.»',
    'El verbo cambia: come stai.',
    '¿Ves? Sí.',
  ]);
});
