import { expect, test } from 'vitest';
import { makeCourse, makePlan, makeUnit } from '../test/fixtures';
import { formsToAsk, italianLexicon, lexiconIssues, type RawDictionaries } from './lexicon';

const raw: RawDictionaries = {
  nouns: {
    casa: { G: 'F', P: 'case' },
    parto: { G: 'M', P: 'parti' },
    amica: { G: 'F', P: 'amiche' },
    italiano: { G: 'M', P: 'italiani' },
    frate: { G: 'M', P: 'frati' },
    ombra: { G: 'F', P: 'ombre' },
    vite: { G: 'F', P: 'viti' },
  },
  verbs: {
    parlare: { ind: { pres: { S1: 'parlo', S3: 'parla' } }, ger: { pres: 'parlando' } },
    partire: { ind: { pres: { S1: 'parto', S2: 'parti' } } },
    porre: { ind: { pres: { S1: 'pongo' } } },
  },
  adjectives: { bello: { MP: 'belli', FS: 'bella', FP: 'belle' } },
};
const lexicon = italianLexicon(raw);

test('conoce formas, plurales y pronombres pegados', () => {
  for (const form of ['case', 'parla', 'bella', 'Casa', 'parlarle', 'parlale', 'parlandole', 'porlo']) {
    expect([form, lexicon.has(form)]).toEqual([form, true]);
  }
});
test('un pronombre pegado no salva a una palabra mal escrita', () => {
  for (const form of ['caza', 'fratelo', 'ombrelo', 'vitelo', 'parlolo']) {
    expect([form, lexicon.has(form)]).toEqual([form, false]);
  }
});
test('separa las elisiones antes de buscar', () => {
  const u = makeUnit(),
    plan = makePlan([u]);
  plan.functionWords.push("l'", "d'");
  u.phrases[0].it = "L'amica parla d'italiano. Bell'amicca!";
  u.phrases[0].acceptsIt = ['7 amiche'];
  expect(
    lexiconIssues({ course: makeCourse([u]), units: [u] }, plan, lexicon, {}).filter((x) => x.itemId === 'u01-p01'),
  ).toMatchObject([{ code: 'not-a-word', message: expect.stringContaining('amicca') }]);
});
test('una forma puede tener varios lemas', () => {
  expect(lexicon.lemmas('parto').toSorted()).toEqual(['partire', 'parto']);
});
test('una palabra inexistente se marca, y deja de marcarse si está justificada', () => {
  const u = makeUnit(),
    plan = makePlan([u]);
  u.phrases[0].it = 'La caza parla';
  const found = (ok: Record<string, string>) =>
    lexiconIssues({ course: makeCourse([u]), units: [u] }, plan, lexicon, ok).filter((x) => x.message.includes('caza'));
  expect(found({})).toMatchObject([{ code: 'not-a-word', itemId: 'u01-p01' }]);
  expect(found({ caza: 'prueba' })).toEqual([]);
});
test('una forma que es de otra palabra', () => {
  const u = makeUnit();
  u.words[0].it = 'parla';
  u.words[0].forms = ['case'];
  const found = lexiconIssues({ course: makeCourse([u]), units: [u] }, makePlan([u]), lexicon, {});
  expect(found.filter((x) => x.code === 'form-lemma')).toMatchObject([
    { itemId: 'u01-w01', form: 'case', level: 'warning' },
  ]);
});
test('un género que no es el del diccionario', () => {
  const u = makeUnit();
  u.words[0].it = 'casa';
  const plan = makePlan([u]);
  plan.syllabus.units[0].words[0].gender = 'm';
  const found = lexiconIssues({ course: makeCourse([u]), units: [u] }, plan, lexicon, {});
  expect(found.filter((x) => x.code === 'gender')).toMatchObject([{ itemId: 'u01-w01', level: 'warning' }]);
});
test('el gerundio que el diccionario trae solo con pronombre', () => {
  const real = italianLexicon({
    ...raw,
    verbs: { parlare: { ger: { pres: 'parlandosi' } }, stare: { ger: { pres: 'standosene' } } },
  });
  for (const form of ['parlando', 'parlandole', 'stando']) expect([form, real.has(form)]).toEqual([form, true]);
});
test('al segundo diccionario se le pregunta también por las formas enteras de una pieza cortada', () => {
  const u = makeUnit(),
    plan = makePlan([u]);
  u.phrases[0].it = "Dov'è la zzz?";
  const asked = formsToAsk({ course: makeCourse([u]), units: [u] }, plan, lexicon, {});
  expect(asked).toEqual(expect.arrayContaining(["dov'", 'dova', 'dove', 'dovi', 'dovo', 'zzz']));
});
test('el infinitivo solo se corta antes del pronombre si queda en «r»; los imperativos cortos doblan', () => {
  const real = italianLexicon({
    ...raw,
    verbs: {
      scrivere: { imp: { S2: 'scrivi' }, ind: { S3: 'scrive' } },
      prendere: { ind: { S3: 'prende' } },
      leggere: { ind: { S3: 'legge' } },
      rispondere: { ind: { S3: 'risponde' } },
      dire: { imp: { S2: 'di' } },
      dare: { ind: { S3: 'da' } },
      fare: { ind: { S3: 'fa' } },
      stare: { ind: { S3: 'sta' } },
      andare: { ind: { S3: 'va' }, imp: { P2: 'andate' } },
      porre: {},
    },
  });
  const wrong = ['scrivemi', 'prendelo', 'leggelo', 'rispondemi', 'dimi', 'dilo', 'dalo', 'falo', 'stami', 'valo'];
  for (const form of wrong) expect([form, real.has(form)]).toEqual([form, false]);
  const right = ['scrivimi', 'scrivermi', 'porlo', 'andatevi', 'dammi', 'dillo', 'dimmi', 'fallo', 'stammi', 'vacci'];
  for (const form of [...right, 'vattene', 'dammelo', 'dagli', 'diglielo', 'faglielo']) {
    expect([form, real.has(form)]).toEqual([form, true]);
  }
});
