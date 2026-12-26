import { expect, test } from 'vitest';
import { italianIssues, pieces } from './italian-rules';

const codes = (text: string, people?: string[]) => italianIssues(text, people).map((x) => x.code);
test.each([
  ['A le sette', 'Alle sette', 'uncontracted'],
  ["Vado a l'università", "Vado all'università", 'uncontracted'],
  ['Il studente', 'Lo studente', 'wrong-article'],
  ['I zii sono qui', 'Gli zii sono qui', 'wrong-article'],
  ['Il libro del studente', 'Il libro dello studente', 'wrong-article'],
  ['Ho già andato', 'Sono già andato', 'wrong-auxiliary'],
  ['Mi ho svegliato', 'Mi ha svegliato', 'wrong-auxiliary'],
  ['Ho visto a Maria', 'Ho visto Maria', 'a-before-person'],
  ['Ho visto a mia sorella', 'Ho visto mia sorella', 'a-before-person'],
  ['Con miei amici', 'Con mia madre', 'bare-possessive'],
  ['Il amico è qui', "L'amico è qui", 'wrong-article'],
  ['Vado al ospedale', "Vado all'ospedale", 'wrong-article'],
  ['I amici sono qui', 'Un amico è qui', 'wrong-article'],
  ['Il nome di la strada', 'Il nome della strada', 'uncontracted'],
  ['Vengo da il medico', 'Vengo dal medico', 'uncontracted'],
  ['Sono in il bar', 'Sono nel bar', 'uncontracted'],
  ['Il gatto è su il letto', 'Il gatto è sul letto', 'uncontracted'],
  ['Ti hai svegliato', 'Ti sei svegliato', 'wrong-auxiliary'],
  ['Il tiramisù su il piatto', 'Il tiramisù sul piatto', 'uncontracted'],
])('%s se marca y %s no', (bad, good, code) => {
  expect(codes(bad, ['Maria'])).toEqual([code]);
  expect(codes(good, ['Maria'])).toEqual([]);
});
test('lo correcto que se parece a un error no se marca', () => {
  for (const text of [
    'Ho salito le scale',
    "Un po' di pane",
    'A casa mia',
    'Ho visto il film a Genova',
    'Lo spagnolo',
    'Vado a La Spezia',
  ])
    expect(codes(text, ['Maria'])).toEqual([]);
});
test.each([
  'Vieni su, la cena è pronta!',
  'Dai, su, la torta!',
  'Vieni su - la cena è pronta',
  'Ti aspetto, a Maria ci penso io',
  'Che fame che ho! Arrivata la pizza?',
])('la puntuación separa las palabras: %s', (text) => {
  expect(codes(text, ['Maria'])).toEqual([]);
});
test.each([
  'Metti su il caffè',
  'Ho messo su la pasta',
  'Tira su la serranda',
  'Per tirar su il morale',
  'Ho tirato su la serranda',
  'Tirati su il colletto',
  'Il check-in la settimana scorsa',
  "Vado a L'Aquila",
  'Ti mando un sms',
  'Avete un XL?',
  'Siamo nel XX secolo',
  'Il IV secolo',
  'Ha andata e ritorno?',
  'Ho stato di famiglia',
])('es correcto y no se marca: %s', (text) => {
  expect(codes(text)).toEqual([]);
});
test.each(['Abbiamo partite stasera', 'Non ho entrate', 'Hai uscite questa sera?', 'Ho stati di ansia'])(
  'un participio que también es sustantivo solo avisa: %s',
  (text) => {
    expect(italianIssues(text)).toMatchObject([{ code: 'wrong-auxiliary', level: 'warning' }]);
  },
);
test('lo y uno ante consonante solo avisan: también son pronombres', () => {
  expect(italianIssues('Lo prendo')).toMatchObject([{ code: 'wrong-article', level: 'warning' }]);
  expect(italianIssues('Il studente')).toMatchObject([{ code: 'wrong-article', level: 'error' }]);
});
test('la elisión se separa y el truncamiento no', () => {
  expect(pieces("L'amica parla un po' d'italiano.")).toEqual(["l'", 'amica', 'parla', 'un', "po'", "d'", 'italiano']);
});
