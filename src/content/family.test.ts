import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import { familyPhrases, familyTexts, markRead } from './family';

const u3 = () => makeUnit('u03', 1, 3);
test('encuentra a la familia en cualquier campo y no dentro de otra palabra', () => {
  const u = u3();
  u.phrases[0].acceptsEs = ['Lina está aquí.'];
  u.phrases[1].es = 'La Linares.';
  expect(familyTexts([u], ['Lina']).map((x) => x.id)).toEqual(['u03-p01']);
});
test('si cambia una variante cambia el texto que se leyó', () => {
  const u = u3();
  u.phrases[0].it = 'Lina è qui.';
  const [before] = familyTexts([u], ['Lina']);
  u.phrases[0].acceptsIt = ['Qui è Lina.'];
  expect(familyTexts([u], ['Lina'])[0].body).not.toBe(before.body);
});
test('trata igual a todas las unidades', () => {
  const u = makeUnit('u01');
  u.phrases[0].it = 'Lina è qui.';
  expect(familyTexts([u], ['Lina']).map((x) => x.id)).toEqual(['u01-p01']);
});
test('toda palabra de parentesco se lee, con o sin posesivo, en italiano y en español', () => {
  const u = u3();
  [
    'Ho un figlio e una figlia.',
    'La nonna è malata.',
    'I miei due nipoti sono qui.',
    'Il mio secondo figlio è qui.',
    'Il mio cane è qui.',
    'Prima prendo il primo treno.',
  ].forEach((it, i) => {
    u.phrases[i].it = it;
  });
  u.dialogue.lines[0].it = 'Mia sorella è qui.';
  u.situationEs = 'Preguntas por tu hija.';
  expect(familyTexts([u], ['Lina']).map((x) => x.id)).toEqual([
    'u03',
    'u03-p01',
    'u03-p02',
    'u03-p03',
    'u03-p04',
    'u03-d',
  ]);
});
test('una palabra suelta del vocabulario no se lee, y una expresión sí', () => {
  const u = u3();
  u.words[0].it = 'figlio';
  u.words[0].es = 'hijo';
  u.words[1].it = 'mio marito';
  expect(familyTexts([u], ['Lina']).map((x) => x.id)).toEqual(['u03-w02']);
});
test('el tope cuenta frases con nombre o parentesco; «famiglia» e «i miei» se leen y no cuentan', () => {
  const u = u3();
  u.phrases[0].it = 'Lina è qui.';
  u.phrases[1].it = 'Ho una zia.';
  u.dialogue.lines[0].it = 'Ciao, Lina!';
  u.phrases[2].it = 'La famiglia è grande.';
  u.phrases[3].it = 'Vado dai miei.';
  u.phrases[4].es = 'Mi familia.';
  expect(familyTexts([u], ['Lina']).map((x) => x.id)).toEqual([
    'u03-p01',
    'u03-p02',
    'u03-p03',
    'u03-p04',
    'u03-p05',
    'u03-d',
  ]);
  expect(familyPhrases(u, ['Lina'])).toEqual(['u03-p01', 'u03-p02']);
});
test('marca como leído solo lo entregado que no cambió', () => {
  const u = u3();
  u.phrases[0].it = 'Lina è qui.';
  u.phrases[1].it = 'Lina è a casa.';
  const delivered = Object.fromEntries(familyTexts([u], ['Lina']).map((x) => [x.id, x.body]));
  u.phrases[1].es = 'Lina está en casa.'; // cambió después de entregada
  u.phrases[2].it = 'Lina è gentile.'; // se agregó después
  const read = markRead({ 'u01-p01': 'leído antes' }, delivered, familyTexts([u], ['Lina']));
  expect(read).toEqual({ 'u01-p01': 'leído antes', 'u03-p01': delivered['u03-p01'] });
});
test.each([
  'Chiamo i tuoi.',
  'Vado dai suoi.',
  'Vives con los tuyos.',
  'Il genitore.',
  'I fidanzati.',
  'Le sorelline.',
  'I bisnonni.',
  'Ciao, babbo!',
  'La nonnina.',
  'Visitas a tus familiares.',
])('«%s» se lee y no cuenta para el tope', (text) => {
  const u = u3();
  u.phrases[0].it = text;
  expect(familyTexts([u], []).map((x) => x.id)).toEqual(['u03-p01']);
  expect(familyPhrases(u, [])).toEqual([]);
});
test('el parentesco en italiano citado en una explicación en español se lee', () => {
  const u = u3();
  u.notes[0].bodyEs = '«Nonna» lleva doble n.';
  u.phrases[0].traps = [{ it: 'Qui.', noteEs: 'No confundas con «nonno».' }];
  expect(familyTexts([u], []).map((x) => x.id)).toEqual(['u03-p01', 'u03-n1']);
});
test('el motivo de una variante excluida se revisa y se muestra', () => {
  const u = u3();
  u.phrases[0].noVariants = [{ text: 'Qui.', reason: 'Así no habla Lina.' }];
  const found = familyTexts([u], ['Lina']);
  expect(found.map((x) => x.id)).toEqual(['u03-p01']);
  expect(found[0].body).toContain('Así no habla Lina.');
});
