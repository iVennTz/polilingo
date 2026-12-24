import { expect, test } from 'vitest';
import { buildLexicon, checkText } from './check';
import { normalize, tokens } from './normalize';
import { makeUnit } from '../test/fixtures';

const LEX = new Set(['parlo', 'parla', 'porta', 'posta', 'casa', 'cosa', 'cassa', 'buongiorno', 'perche', "l'acqua"]);
const LEX_ES = new Set(['hablo', 'habla', 'italiano', 'buenos', 'dias', 'cinco', 'pesos', 'besos']);
const it = (input: string, accepts: string[]) => checkText(input, accepts, 'it', LEX);
const es = (input: string, accepts: string[]) => checkText(input, accepts, 'es', LEX_ES);

test('ignora mayúsculas y puntuación', () => {
  expect(it('Buongiorno!', ['buongiorno']).result).toBe('correct');
});
test('tilde faltante: casi, y muestra la forma correcta', () => {
  expect(it('perche', ['perché'])).toEqual({ result: 'almost', expected: 'perché', issue: 'accent' });
});
test('un error de tipeo en palabra larga: casi', () => {
  expect(it('buongorno', ['buongiorno'])).toEqual({ result: 'almost', expected: 'buongiorno', issue: 'typo' });
});
test('error en la última letra: mal', () => {
  expect(it('parla italiano', ['parlo italiano']).result).toBe('wrong');
});
test('lo escrito es otra palabra conocida: mal', () => {
  expect(it('porta', ['posta']).result).toBe('wrong');
});
test('consonante doble de menos: mal, y lo dice', () => {
  expect(it('matina', ['mattina'])).toEqual({ result: 'wrong', expected: 'mattina', issue: 'double' });
});
test('consonante doble de más: mal, y lo dice', () => {
  expect(it('la cassa', ['la casa'])).toEqual({ result: 'wrong', expected: 'la casa', issue: 'double' });
});
test('la doble no se perdona ni en palabra corta ni con tilde', () => {
  expect(it('nono', ['nonno'])).toEqual({ result: 'wrong', expected: 'nonno', issue: 'double' });
  expect(it('cita', ['città'])).toEqual({ result: 'wrong', expected: 'città', issue: 'double' });
});
test('una tilde faltante no tapa ni agrava el otro error', () => {
  expect(it('mia sorella e simpatca', ['Mia sorella è simpatica'])).toEqual({
    result: 'almost',
    expected: 'Mia sorella è simpatica',
    issue: 'typo',
  });
  expect(it('perche la matina', ['perché la mattina'])).toEqual({
    result: 'wrong',
    expected: 'perché la mattina',
    issue: 'double',
  });
});
test('palabra de menos de cinco letras no perdona', () => {
  expect(it('cesa', ['casa']).result).toBe('wrong'); // 'cesa' no está en LEX: es `wrong` solo porque 'casa' tiene 4 letras
});
test('dos errores de tipeo: mal', () => {
  expect(it('buongorno signra', ['buongiorno signora']).result).toBe('wrong');
});
test('apóstrofo tipográfico y espacio de sobra', () => {
  expect(it('l’ acqua', ["l'acqua"]).result).toBe('correct');
});
test('el truncamiento queda como palabra aparte y la elisión no', () => {
  expect(tokens(normalize("Parlo un po' di italiano."))).toEqual(['parlo', 'un', "po'", 'di', 'italiano']);
  expect(tokens(normalize('Vorrei un po’ d’ acqua'))).toEqual(['vorrei', 'un', "po'", "d'acqua"]);
});
test('acepta cualquiera de las respuestas válidas', () => {
  expect(it('ciao', ['salve', 'ciao']).result).toBe('correct');
});
test('vacío: mal y muestra la primera aceptada', () => {
  expect(it('   ', ['ciao'])).toEqual({ result: 'wrong', expected: 'ciao' });
});
test('en español las tildes no cuentan', () => {
  expect(es('como estas', ['¿Cómo estás?']).result).toBe('correct');
});
test('en español la ñ sí cuenta', () => {
  expect(es('ano', ['año']).result).toBe('wrong');
});
test('en español un error en la última letra también es mal', () => {
  expect(es('habla italiano', ['hablo italiano']).result).toBe('wrong');
});
test('en español un error de tipeo en palabra larga: casi, con aviso', () => {
  expect(es('buemos dias', ['Buenos días'])).toEqual({ result: 'almost', expected: 'Buenos días', issue: 'typo' });
});
test('en español lo escrito es otra palabra conocida: mal', () => {
  expect(es('cinco besos', ['cinco pesos']).result).toBe('wrong');
});
test('el léxico italiano trae los tokens de las frases y de sus variantes, y conserva el apóstrofo', () => {
  const u = makeUnit();
  u.words[0].it = "l'acqua";
  u.phrases[0].it = "Dov'è la città?";
  u.phrases[0].acceptsIt = ['Dove si trova?'];
  const lex = buildLexicon([u], 'it');
  for (const w of ["l'acqua", "dov'e", 'la', 'citta', 'dove', 'si', 'trova']) expect(lex.has(w)).toBe(true);
  expect(lex.has('città')).toBe(false); // va sin tildes
});
test('el léxico español trae los tokens sin tildes, conserva la ñ y no se mezcla con el italiano', () => {
  const u = makeUnit();
  u.words[0].es = 'mañana';
  u.phrases[0].es = '¿Dónde está el café?';
  u.phrases[0].acceptsEs = ['¿Dónde queda?'];
  const lex = buildLexicon([u], 'es');
  for (const w of ['mañana', 'donde', 'esta', 'el', 'cafe', 'queda']) expect(lex.has(w)).toBe(true);
  expect(lex.has('dónde')).toBe(false);
  expect(buildLexicon([u], 'it').has('mañana')).toBe(false); // cada léxico trae solo su idioma
});

// Además de las de la tarea. Lo escrito no está en el léxico: así la respuesta la decide la regla de la última letra
// y no la de "es otra palabra conocida". Y la doble frente a varias respuestas aceptadas.
test('cambiar, quitar, repetir o invertir la última letra es mal, no errata', () => {
  for (const input of ['parlari', 'parlar', 'parlaree', 'parlaer']) {
    expect(it(input, ['parlare'])).toEqual({ result: 'wrong', expected: 'parlare' });
  }
  for (const input of ['amiga', 'amig']) {
    expect(es(input, ['amigo'])).toEqual({ result: 'wrong', expected: 'amigo' });
  }
});
test('dos letras vecinas invertidas antes de la última: casi', () => {
  expect(it('buongoirno', ['buongiorno'])).toEqual({ result: 'almost', expected: 'buongiorno', issue: 'typo' });
});
test('la consonante doble manda aunque con otra aceptada sea una errata', () => {
  expect(it('matina', ['martina', 'mattina'])).toEqual({ result: 'wrong', expected: 'mattina', issue: 'double' });
});
