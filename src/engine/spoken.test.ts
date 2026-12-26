import { expect, test } from 'vitest';
import { speakMode, spokenMatches } from './spoken';

test('igual', () => {
  expect(spokenMatches(['buongiorno signora'], 'Buongiorno, signora!')).toBe(true);
});
test('ignora tildes', () => {
  expect(spokenMatches(['come stai perche'], 'Come stai, perché?')).toBe(true);
});
test('una palabra de cuatro distinta: pasa', () => {
  expect(spokenMatches(['vorrei un cafe grazie'], 'Vorrei un caffè, grazie')).toBe(true);
});
test('dos palabras de cuatro distintas: no pasa', () => {
  expect(spokenMatches(['voglio un te grazie'], 'Vorrei un caffè, grazie')).toBe(false);
});
test('basta con que una alternativa calce', () => {
  expect(spokenMatches(['bon giorno', 'buongiorno'], 'Buongiorno')).toBe(true);
});
test('sin alternativas', () => {
  expect(spokenMatches([], 'Buongiorno')).toBe(false);
});
// por palabras da 1 − 2/1; sin espacios las dos son 'buongiorno'
test('"buon giorno" vale por "buongiorno" con una sola alternativa', () => {
  expect(spokenMatches(['buon giorno'], 'Buongiorno')).toBe(true);
});
// con los números en palabras quedan iguales; sin eso serían 2 palabras distintas de 6: 0,67
test('"ho 2 figli e 3 fratelli" vale por "Ho due figli e tre fratelli."', () => {
  expect(spokenMatches(['ho 2 figli e 3 fratelli'], 'Ho due figli e tre fratelli.')).toBe(true);
});
// por palabras da 0, y sin espacios no son iguales
test('"buonasera" no vale por "buongiorno"', () => {
  expect(spokenMatches(['buonasera'], 'Buongiorno')).toBe(false);
});
// por palabras da 0, sin espacios no son iguales, y trae un `non` de más
test('"non" no vale por "no"', () => {
  expect(spokenMatches(['non'], 'No')).toBe(false);
});
test('una terminación distinta en una frase corta no vale, y una negación de más tampoco', () => {
  expect(spokenMatches(['ho un figlio'], 'Ho una figlia')).toBe(false); // por palabras, 1 − 2/3
  expect(spokenMatches(['parla italiano'], 'Parlo italiano')).toBe(false); // por palabras, 1 − 1/2
  expect(spokenMatches(['non mi piace il caffè'], 'Mi piace il caffè')).toBe(false); // por palabras da 0,75: la descarta el `non`
});

test('se reconoce la voz solo con reconocimiento, conexión y micrófono; si no, se repite', () => {
  expect(speakMode(true, true, false, true)).toBe('recognize');
  expect(speakMode(false, true, false, true)).toBe('repeat');
  expect(speakMode(true, false, false, true)).toBe('repeat');
  expect(speakMode(true, true, true, true)).toBe('repeat');
  expect(speakMode(true, true, false, false)).toBe('repeat');
});
