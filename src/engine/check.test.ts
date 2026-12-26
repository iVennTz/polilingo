import { expect, test } from 'vitest';
import { buildLexicon, checkText } from './check';
import { normalize, tokens } from './normalize';
import type { Trap } from '../content/schema';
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

// Además de las de la tarea. Lo escrito no está en el léxico: así la respuesta la decide la regla de la terminación
// y no la de "es otra palabra conocida". Y la doble frente a varias respuestas aceptadas.
test('cambiar, quitar, repetir o invertir la última letra es mal, no errata', () => {
  for (const input of ['parlari', 'parlar', 'parlaree', 'parlaer']) {
    expect(it(input, ['parlare'])).toEqual({ result: 'wrong', expected: 'parlare' });
  }
  for (const input of ['amiga', 'amig']) {
    expect(es(input, ['amigo'])).toEqual({ result: 'wrong', expected: 'amigo' });
  }
});
test('dos letras vecinas invertidas antes de las dos últimas: casi', () => {
  expect(it('buongoirno', ['buongiorno'])).toEqual({ result: 'almost', expected: 'buongiorno', issue: 'typo' });
});
test('la consonante doble manda aunque con otra aceptada sea una errata', () => {
  expect(it('matina', ['martina', 'mattina'])).toEqual({ result: 'wrong', expected: 'mattina', issue: 'double' });
});

// Reglas que Pablo cambió el 2026-12-24. Tampoco aquí lo mal escrito está en el léxico.
test('tocar la penúltima letra es mal, en italiano y en español', () => {
  expect(it('mangiano', ['mangiamo'])).toEqual({ result: 'wrong', expected: 'mangiamo' });
  expect(it('amice', ['amiche'])).toEqual({ result: 'wrong', expected: 'amiche' });
  expect(es('hotels', ['hoteles'])).toEqual({ result: 'wrong', expected: 'hoteles' });
  // Una letra de menos, una de más y dos invertidas que alcanzan la penúltima.
  for (const input of ['mangiao', 'mangiamno', 'mangimao']) {
    expect(it(input, ['mangiamo'])).toEqual({ result: 'wrong', expected: 'mangiamo' });
  }
});
test('una errata antes de las dos últimas letras sigue siendo casi', () => {
  // Justo antes de la penúltima: una cambiada, una de menos, una de más y dos invertidas.
  for (const input of ['mangiemo', 'mangimo', 'mangiaamo', 'mangaimo']) {
    expect(it(input, ['mangiamo'])).toEqual({ result: 'almost', expected: 'mangiamo', issue: 'typo' });
  }
});
test('cq es consonante doble: quitarla o ponerla de más es mal', () => {
  for (const [input, accept] of [
    ['aqua', 'acqua'],
    ['aquistare', 'acquistare'],
    ['acquila', 'aquila'],
  ]) {
    expect(it(input, [accept])).toEqual({ result: 'wrong', expected: accept, issue: 'double' });
  }
});
test('cq: una c de más delante sigue siendo consonante doble', () => {
  for (const [input, accept] of [
    ['accqua', 'acqua'],
    ['accquistare', 'acquistare'],
    ['naccque', 'nacque'],
    ['piaccque', 'piacque'],
    ['accquazzone', 'acquazzone'],
    ["l'accqua", "l'acqua"],
    ['accqua minerale', 'acqua minerale'],
  ]) {
    expect(it(input, [accept])).toEqual({ result: 'wrong', expected: accept, issue: 'double' });
  }
});
test('en italiano, el apóstrofo puesto en vez de la tilde es una tilde faltante', () => {
  for (const mark of ["'", '’', '‘', '‛', 'ʼ', '′', '´', '`']) {
    expect(it(`perche${mark}`, ['perché'])).toEqual({ result: 'almost', expected: 'perché', issue: 'accent' });
  }
  for (const [input, accept] of [
    ["e' bello", 'è bello'],
    ["la citta' e bella", 'La città è bella'],
    ["dov'e' il bagno", "Dov'è il bagno?"],
  ]) {
    expect(it(input, [accept])).toEqual({ result: 'almost', expected: accept, issue: 'accent' });
  }
});
test('el apóstrofo en vez de la tilde no tapa otro error', () => {
  expect(it("perche' la matina", ['perché la mattina'])).toEqual({
    result: 'wrong',
    expected: 'perché la mattina',
    issue: 'double',
  });
});
test('los demás apóstrofos quedan como estaban', () => {
  for (const text of ["un po'", "l'acqua", "dov'è", "un'ora"]) expect(it(text, [text]).result).toBe('correct');
  expect(it("l' acqua", ["l'acqua"]).result).toBe('correct');
  expect(it("da'", ['da'])).toEqual({ result: 'wrong', expected: 'da' }); // no se espera tilde
  expect(es("cafe'", ['café'])).toEqual({ result: 'wrong', expected: 'café' }); // la regla es solo del italiano
});
test('un emoji no deja restos en la respuesta', () => {
  // El corazón trae pegado un selector de variación (U+FE0F), que no se ve.
  for (const input of ['ciao \u2764\uFE0F', 'ciao\u2764\uFE0F', '\u2764\uFE0F ciao']) {
    expect(it(input, ['ciao'])).toEqual({ result: 'correct', expected: 'ciao' });
  }
});

test("po' sin apóstrofo, o como pò, es como una tilde faltante", () => {
  for (const input of ['un po', 'un pò', 'Un pò.']) {
    expect(it(input, ["un po'"])).toEqual({ result: 'almost', expected: "un po'", issue: 'accent' });
  }
  const phrase = "Parlo un po' di italiano.";
  for (const input of ['parlo un po di italiano', 'Parlo un pò di italiano']) {
    expect(it(input, [phrase])).toEqual({ result: 'almost', expected: phrase, issue: 'accent' });
  }
  // La que calza es una de las variantes, y es la que se muestra.
  expect(it("io parlo un po d'italiano", [phrase, "Io parlo un po' d'italiano."])).toEqual({
    result: 'almost',
    expected: "Io parlo un po' d'italiano.",
    issue: 'accent',
  });
});
test('el po sin apóstrofo no tapa otro error', () => {
  expect(it('un po di matina', ["un po' di mattina"])).toEqual({
    result: 'wrong',
    expected: "un po' di mattina",
    issue: 'double',
  });
});
test("la regla de po' no toca ninguna otra palabra", () => {
  for (const [input, accept] of [
    // `po` escrito donde va otra palabra, y `po'` esperado con otra cosa escrita.
    ['un po', 'un poco'],
    ['po', 'poi'],
    ['un poco', "un po'"],
    ['un poi', "un po'"],
    // Los demás truncamientos siguen pidiendo su apóstrofo.
    ['va', "va'"],
    ['da', "da'"],
    // Al revés no: un apóstrofo donde no va sigue mal.
    ["po'", 'po'],
  ]) {
    expect(it(input, [accept])).toEqual({ result: 'wrong', expected: accept });
  }
  // En español no hay tal regla.
  expect(es('un po', ["un po'"])).toEqual({ result: 'wrong', expected: "un po'" });
});

const TRAPS = [{ it: 'Ho andata al mercato.', noteEs: 'Andare va con essere.' }];
const verdict = (input: string, traps?: Trap[]) =>
  checkText(input, ['Sono andata al mercato.'], 'it', new Set(), traps);
test('una trampa se marca mal y explica por qué', () => {
  expect(verdict('ho andata al mercato', TRAPS)).toEqual({
    result: 'wrong',
    expected: 'Sono andata al mercato.',
    note: 'Andare va con essere.',
  });
});
test('otra respuesta mala, una buena o no tener trampas no llevan explicación', () => {
  expect(verdict('Vado al mercato', TRAPS)).not.toHaveProperty('note');
  expect(verdict('sono andata al mercato', TRAPS)).toEqual({ result: 'correct', expected: 'Sono andata al mercato.' });
  expect(verdict('ho andata al mercato')).not.toHaveProperty('note');
});
test('la trampa le gana a la explicación de la consonante doble', () => {
  expect(checkText('late', ['latte'], 'it', new Set(), [{ it: 'late', noteEs: 'Con dos t.' }])).toMatchObject({
    result: 'wrong',
    note: 'Con dos t.',
  });
});
test('la trampa se reconoce aunque le falten las tildes', () => {
  expect(checkText('e li', ['È qui'], 'it', new Set(), [{ it: 'È lì', noteEs: 'Aquí es qui.' }])).toMatchObject({
    result: 'wrong',
    note: 'Aquí es qui.',
  });
});
