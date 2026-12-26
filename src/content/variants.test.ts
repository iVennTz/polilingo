import { expect, test } from 'vitest';
import { makeUnit } from '../test/fixtures';
import type { Phrase } from './schema';
import { missingVariants } from './variants';

const phrase = (it: string, es: string): Phrase => ({
  ...makeUnit().phrases[0],
  it,
  es,
  acceptsIt: [],
  acceptsEs: [],
});
test('completa sin pronombre, con Ud. y con acá, en todas sus combinaciones', () => {
  expect(missingVariants(phrase('Lei è gentile.', 'Usted vive aquí.'))).toEqual({
    it: ['È gentile.'],
    es: ['Vive aquí.', 'Ud. vive aquí.', 'Usted vive acá.', 'Vive acá.', 'Ud. vive acá.'],
  });
});
test('no confunde el posesivo ni un sujeto compuesto', () => {
  expect(missingVariants(phrase('Tu e Marco siete qui.', 'Tu hija es simpática.'))).toEqual({ it: [], es: [] });
});
test('completar dos veces no agrega nada', () => {
  const p = phrase('Lei è gentile.', 'Usted vive aquí.');
  const { it, es } = missingVariants(p);
  expect(missingVariants({ ...p, acceptsIt: it, acceptsEs: es })).toEqual({ it: [], es: [] });
});
test.each([
  ['Noi due siamo amici.', 'Nosotras dos vamos.'],
  ['Noi sei siamo qui.', 'Nosotros los chilenos somos así.'],
  ['Noi tutti andiamo.', 'Ustedes todos van.'],
  ['Io stessa porto il pane.', 'Yo misma llevo el pan.'],
  ['Io che parlo poco.', 'Yo que tú iría.'],
  ['Io neanche.', 'Yo tampoco.'],
  ['Noi donne siamo qui.', 'Ustedes los jóvenes salen.'],
  ['Voi sette siete qui.', 'Nosotras, las vecinas, vamos.'],
])('sin el pronombre quedarían mal: %s / %s', (it, es) => {
  expect(missingVariants(phrase(it, es)).it).toEqual([]);
  expect(missingVariants(phrase(it, es)).es).toEqual([]);
});
test('ante su verbo sí se quita, aunque haya un pronombre o un adverbio en medio', () => {
  expect(missingVariants(phrase('Noi ci vediamo domani.', 'Nosotros los vemos mañana.'))).toEqual({
    it: ['Ci vediamo domani.'],
    es: ['Los vemos mañana.'],
  });
  expect(missingVariants(phrase('Voi siete qui.', 'Ustedes ya están allá.'))).toEqual({
    it: ['Siete qui.'],
    es: ['Ya están allá.'],
  });
});
test.each([
  ['Lui si chiama Marco.', 'Él se llama Marco.', ['Si chiama Marco.'], ['Se llama Marco.']],
  ['Loro non sono qui.', 'Ellas no están allá.', ['Non sono qui.'], ['No están allá.']],
  ['Loro vorrebbero un caffè.', 'Ella es mi amiga.', ['Vorrebbero un caffè.'], ['Es mi amiga.']],
  ['Lui e Marta vengono.', 'Él y Marta vienen.', [], []],
  ['Loro due vengono.', 'Ellos, los vecinos, vienen.', [], []],
  ['Lui stesso cucina.', 'El abuelo vive cerca.', [], []],
])('la tercera persona se quita solo ante su verbo: %s / %s', (it, es, itOut, esOut) => {
  expect(missingVariants(phrase(it, es))).toEqual({ it: itOut, es: esOut });
});
test.each([
  ['Lui a casa, io al lavoro.', 'Ustedes con nosotros.'],
  ['Lui da solo.', 'Él a casa.'],
  ['Lui senza di me.', 'Él de Chile.'],
  ['Loro in centro.', 'Ellos en casa.'],
  ['Voi con noi.', 'Ellas sin mí.'],
  ['Noi di Roma.', 'Ellos según dicen.'],
  ['Lui tra noi.', 'Él para casa, yo al trabajo.'],
  ['Lui fra poco.', 'Ella desde Chile.'],
  ['Loro contro tutti.', 'Él entre amigos.'],
  ['Loro dentro casa.', 'Ella hasta mañana.'],
  ['Ciao.', 'Él sobre la mesa.'],
])('una preposición no es el verbo: %s / %s', (it, es) => {
  expect(missingVariants(phrase(it, es))).toEqual({ it: [], es: [] });
});
test('«da» es preposición en italiano y verbo en español', () => {
  expect(missingVariants(phrase('Ciao.', 'Él da clases.')).es).toEqual(['Da clases.']);
});
test.each([
  ['Voi donne uscite.', 'Ella también canta.'],
  ['Loro ragazzi studiano.', 'Ellos primero.'],
  ['Lui solo cucina.', 'Nosotras las vecinas vamos.'],
  ['Ciao.', 'Ella mejor no.'],
])('sin su verbo a la vista el pronombre se queda: %s / %s', (it, es) => {
  expect(missingVariants(phrase(it, es))).toEqual({ it: [], es: [] });
});
test('chao también vale como chau', () => {
  expect(missingVariants(phrase('Ciao.', 'Chao, Lina.')).es).toEqual(['Chau, Lina.']);
});
test('las respuestas aceptadas también dan variantes', () => {
  const p = { ...phrase('Ciao.', 'Hola.'), acceptsIt: ['Lei è gentile.'], acceptsEs: ['Vive usted aquí.'] };
  expect(missingVariants(p)).toEqual({
    it: ['È gentile.'],
    es: ['Vive aquí.', 'Vive Ud. aquí.', 'Vive usted acá.', 'Vive acá.', 'Vive Ud. acá.'],
  });
});
test.each([
  ['Yo no entiendo.', ['No entiendo.']],
  ['Nosotros ya no vivimos lejos.', ['Ya no vivimos lejos.']],
  ['Yo no.', []],
  ['Yo no, gracias.', []],
  ['Yo no y tú sí.', []],
])('«no» deja quitar el pronombre solo si después viene algo que decir: %s', (es, out) => {
  expect(missingVariants(phrase('Ciao.', es)).es).toEqual(out);
});
test.each([
  ['¿Dónde vive usted?', ['¿Dónde vive?', '¿Dónde vive Ud.?']],
  ['¿Es usted chilena?', ['¿Es chilena?', '¿Es Ud. chilena?']],
  ['¿Qué toma usted, señora?', ['¿Qué toma, señora?', '¿Qué toma Ud., señora?']],
  ['Si usted quiere, vamos.', ['Si quiere, vamos.', 'Si Ud. quiere, vamos.']],
  ['¿Dónde viven ustedes?', ['¿Dónde viven?']],
  ['¿Y usted?', ['¿Y Ud.?']],
  ['Es para usted, señora.', ['Es para Ud., señora.']],
  ['Primero usted, señora.', ['Primero Ud., señora.']],
  ['A usted le gusta el café.', ['A Ud. le gusta el café.']],
  ['¿Solo usted?', ['¿Solo Ud.?']],
  ['¿Sólo usted?', ['¿Sólo Ud.?']],
  ['¿Pero usted?', ['¿Pero Ud.?']],
  ['¿Primero usted?', ['¿Primero Ud.?']],
  ['¿Ahora usted?', ['¿Ahora Ud.?']],
  ['¿También ustedes?', []],
  ['¿Bien ustedes?', []],
  ['¿Este es usted?', ['¿Este es Ud.?']],
  ['¿Es usted?', ['¿Es Ud.?']],
  ['¿De dónde es usted?', ['¿De dónde es?', '¿De dónde es Ud.?']],
  ['¿Quién es usted?', ['¿Quién es?', '¿Quién es Ud.?']],
  ['¿De qué ciudad es usted?', ['¿De qué ciudad es?', '¿De qué ciudad es Ud.?']],
  ['¿Tampoco usted?', ['¿Tampoco Ud.?']],
  ['¿Justo usted?', ['¿Justo Ud.?']],
  ['¿Todavía usted?', ['¿Todavía Ud.?']],
])('«usted» en medio se quita junto a su verbo y no tras una preposición: %s', (es, out) => {
  expect(missingVariants(phrase('Ciao.', es)).es).toEqual(out);
});
test('los signos de apertura se conservan', () => {
  expect(missingVariants(phrase('Tu sei Marco?', '¿Usted habla español?'))).toEqual({
    it: ['Sei Marco?'],
    es: ['¿Habla español?', '¿Ud. habla español?'],
  });
  expect(missingVariants(phrase('Che bello!', '¡Ud. es muy amable!')).es).toEqual(['¡Es muy amable!']);
});
test('el punto de «Ud.» no se duplica y la oración que abría «usted» queda con mayúscula', () => {
  expect(missingVariants(phrase('Ciao.', 'Gracias a usted.')).es).toEqual(['Gracias a Ud.']);
  expect(missingVariants(phrase('Ciao.', '¡Hola! ¿Usted habla español?')).es).toEqual([
    '¡Hola! ¿Habla español?',
    '¡Hola! ¿Ud. habla español?',
  ]);
});
test('una variante excluida no se pide ni da origen a otras', () => {
  const noVariants = [
    { text: 'Gente siete qui.', reason: 'gente no es el verbo' },
    { text: 'Vive aquí.', reason: 'prueba' },
  ];
  const { it, es } = missingVariants({ ...phrase('Voi gente siete qui.', 'Usted vive aquí.'), noVariants });
  expect(it).toEqual([]);
  expect(es.toSorted()).toEqual(['Ud. vive acá.', 'Ud. vive aquí.', 'Usted vive acá.', 'Vive acá.']);
});
