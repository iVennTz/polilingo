import { expect, test } from 'vitest';
import type { LessonPlan } from '../content/schema';
import { makeUnit } from '../test/fixtures';
import {
  buildLesson,
  buildOne,
  itemIdsOf,
  LESSON_MAX_PHRASES,
  LESSON_MAX_PHRASES_DIALOGUE,
  LESSON_MAX_WORDS,
  LESSON_MAX_WORDS_DIALOGUE,
  skillOf,
  type BuildContext,
  type Exercise,
} from './exercises';
import { makeRng } from './rng';

const unit = makeUnit();
const ctx = (over: Partial<BuildContext> = {}): BuildContext => ({
  unit,
  pool: unit.words,
  rng: makeRng(1),
  listen: true,
  speak: true,
  ...over,
});
const kinds = (xs: Exercise[]) => xs.map((x) => x.kind);
const mix = (lesson: LessonPlan, over: Partial<BuildContext> = {}) => {
  const count: Record<string, number> = {};
  for (const x of buildLesson(lesson, ctx(over))) {
    const key = x.kind === 'choose' || x.kind === 'write' ? `${x.kind}:${x.direction}` : x.kind;
    count[key] = (count[key] ?? 0) + 1;
  }
  return count;
};

test('una lección de contenido tiene 15 ejercicios', () => {
  expect(buildLesson(unit.lessons[0], ctx())).toHaveLength(15);
});
test('cubre todas las palabras y frases de la lección', () => {
  const seen = new Set(buildLesson(unit.lessons[1], ctx()).flatMap(itemIdsOf));
  for (const id of [...unit.lessons[1].wordIds, ...unit.lessons[1].phraseIds]) expect(seen.has(id)).toBe(true);
});
test('la misma semilla da la misma lección', () => {
  expect(buildLesson(unit.lessons[0], ctx())).toEqual(buildLesson(unit.lessons[0], ctx()));
});
test('otra semilla da otra lección', () => {
  expect(buildLesson(unit.lessons[0], ctx({ rng: makeRng(2) }))).not.toEqual(buildLesson(unit.lessons[0], ctx()));
});
test('sin voz para escuchar no hay ejercicios de escuchar y siguen siendo 15', () => {
  const xs = buildLesson(unit.lessons[0], ctx({ listen: false }));
  expect(xs).toHaveLength(15);
  expect(kinds(xs)).not.toContain('listenChoose');
  expect(kinds(xs)).not.toContain('listenWrite');
});
test('sin micrófono no hay ejercicios de hablar y siguen siendo 15', () => {
  const xs = buildLesson(unit.lessons[0], ctx({ speak: false }));
  expect(xs).toHaveLength(15);
  expect(kinds(xs)).not.toContain('speak');
});
test('elegir tiene cuatro opciones distintas y la correcta está', () => {
  const ex = buildLesson(unit.lessons[0], ctx()).find((x) => x.kind === 'choose')!;
  if (ex.kind !== 'choose') throw new Error();
  expect(new Set(ex.options).size).toBe(4);
  expect(ex.answer).toBeGreaterThanOrEqual(0);
  expect(ex.answer).toBeLessThan(4);
});
test('ordenar trae la solución más dos distractores', () => {
  const ex = buildLesson(unit.lessons[0], ctx()).find((x) => x.kind === 'order')!;
  if (ex.kind !== 'order') throw new Error();
  expect(ex.tokens).toHaveLength(ex.solution.length + 2);
  for (const t of ex.solution) expect(ex.tokens).toContain(t);
});
test('la lección con diálogo termina con el diálogo', () => {
  expect(buildLesson(unit.lessons[0], ctx()).at(-1)!.kind).toBe('dialogue');
});
test('la lección de repaso tiene 12 ejercicios', () => {
  expect(buildLesson(unit.lessons[4], ctx())).toHaveLength(12);
});
test('un ejercicio armado desde una frase con nota trae su noteId', () => {
  const xs = buildLesson(unit.lessons[0], ctx());
  const of = (id: string) => xs.filter((x) => itemIdsOf(x).length === 1 && itemIdsOf(x)[0] === id);
  expect(of('u01-p01').length).toBeGreaterThan(0);
  for (const x of of('u01-p01')) expect(x.noteId).toBe('u01-n1');
  expect(of('u01-p02').length).toBeGreaterThan(0);
  for (const x of of('u01-p02')) expect(x.noteId).toBeUndefined();
});
test('una lección con el máximo de palabras y frases las cubre todas', () => {
  const u = makeUnit();
  u.lessons[0].wordIds.push(...u.lessons[2].wordIds.splice(0, 1)); // con diálogo: 11 palabras
  u.lessons[0].phraseIds.push(...u.lessons[2].phraseIds.splice(0, 1)); // y 7 frases
  u.lessons[1].wordIds.push(...u.lessons[2].wordIds.splice(0, 2)); // sin diálogo: 12 palabras
  u.lessons[1].phraseIds.push(...u.lessons[2].phraseIds.splice(0, 1)); // y 7 frases
  expect(u.lessons[0].wordIds).toHaveLength(LESSON_MAX_WORDS_DIALOGUE);
  expect(u.lessons[0].phraseIds).toHaveLength(LESSON_MAX_PHRASES_DIALOGUE);
  expect(u.lessons[1].wordIds).toHaveLength(LESSON_MAX_WORDS);
  expect(u.lessons[1].phraseIds).toHaveLength(LESSON_MAX_PHRASES);
  for (const lesson of [u.lessons[0], u.lessons[1]])
    for (const seed of [1, 2, 3]) {
      const xs = buildLesson(lesson, ctx({ unit: u, pool: u.words, rng: makeRng(seed) }));
      expect(xs).toHaveLength(15);
      const seen = new Set(xs.flatMap(itemIdsOf));
      for (const id of [...lesson.wordIds, ...lesson.phraseIds]) expect(seen.has(id)).toBe(true);
    }
});
test('si ninguna frase contiene una palabra de la lección, completar se cambia por elegir', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `alfa${i} beta${i} gamma${i}`;
  });
  const xs = buildLesson(u.lessons[1], ctx({ unit: u, pool: u.words }));
  expect(xs).toHaveLength(15);
  expect(kinds(xs)).not.toContain('fill');
  expect(kinds(xs).filter((k) => k === 'choose')).toHaveLength(6); // los 4 de una lección sin diálogo más los 2 que reemplazan a fill
  const seen = new Set(xs.flatMap(itemIdsOf));
  for (const id of [...u.lessons[1].wordIds, ...u.lessons[1].phraseIds]) expect(seen.has(id)).toBe(true);
});
test('completar parte el texto original de la frase y deja la puntuación fuera del espacio', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `Alfa${i} beta${i}`;
  });
  u.words[10].it = 'ciao';
  u.phrases[6].it = 'Ciao, come va?'; // w11 y p07, de la lección 2
  u.words[11].it = 'pane';
  u.phrases[7].it = 'Vorrei il pane, grazie.'; // w12 y p08
  const fills = buildLesson(u.lessons[1], ctx({ unit: u, pool: u.words })).flatMap((x) =>
    x.kind === 'fill' ? [x] : [],
  );
  expect(fills).toHaveLength(2);
  expect(fills.find((x) => x.itemId === 'u01-w11')).toMatchObject({ before: '', after: ', come va?', answer: 'ciao' });
  expect(fills.find((x) => x.itemId === 'u01-w12')).toMatchObject({
    before: 'Vorrei il',
    after: ', grazie.',
    answer: 'pane',
  });
  for (const x of fills) {
    expect(new Set(x.options).size).toBe(4);
    expect(x.options).toContain(x.answer);
  }
});
test('ordenar acepta la variante con las mismas palabras en otro orden y descarta la que usa otras', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `alfa${i} beta${i} gamma${i}`;
    p.acceptsIt = [`gamma${i} beta${i} alfa${i}`, `alfa${i} beta${i} delta${i}`]; // la primera reordena las mismas palabras; la segunda cambia una
  });
  const ex = buildLesson(u.lessons[0], ctx({ unit: u, pool: u.words })).find((x) => x.kind === 'order')!;
  if (ex.kind !== 'order') throw new Error();
  expect(ex.solution).toHaveLength(3);
  expect(ex.accepts).toEqual([ex.solution.toReversed()]);
});
test('ordenar toma las frases de tres palabras o más', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `alfa${i}`;
  }); // todas de una palabra
  for (const i of [7, 10]) u.phrases[i].it = `Alfa${i} beta${i}, gamma${i} delta${i}!`; // salvo p08 y p11, de la lección 2, con mayúscula y puntuación
  for (const seed of [1, 2, 3]) {
    const xs = buildLesson(u.lessons[1], ctx({ unit: u, pool: u.words, rng: makeRng(seed) }));
    expect(xs).toHaveLength(15);
    const orders = xs.filter((x) => x.kind === 'order');
    expect(orders.flatMap(itemIdsOf).toSorted()).toEqual(['u01-p08', 'u01-p11']);
    const p08 = orders.find((x) => itemIdsOf(x)[0] === 'u01-p08')!;
    if (p08.kind !== 'order') throw new Error();
    expect(p08.solution).toEqual(['alfa7', 'beta7', 'gamma7', 'delta7']); // en minúsculas y sin puntuación
  }
});
test('emparejar no junta dos palabras con la misma traducción', () => {
  const u = makeUnit();
  u.words[1].es = u.words[0].es; // w01 y w02, las dos de la lección 1, traducen igual
  for (let seed = 1; seed <= 20; seed++) {
    const xs = buildLesson(u.lessons[0], ctx({ unit: u, pool: u.words, rng: makeRng(seed) }));
    const ex = xs.find((x) => x.kind === 'match')!;
    if (ex.kind !== 'match') throw new Error();
    expect(new Set(ex.pairs.map((p) => p.es)).size).toBe(5);
    const seen = new Set(xs.flatMap(itemIdsOf));
    for (const id of u.lessons[0].wordIds) expect(seen.has(id)).toBe(true); // 10 palabras en 11 lugares de palabra: la que no entra al match va a otro ejercicio
  }
});
test('dos palabras con la misma traducción no van juntas como alternativas', () => {
  const u = makeUnit();
  for (let k = 0; k < 10; k++) u.words[k + 20].es = u.words[k].es; // w21 a w30 traducen igual que w01 a w10 y tienen su mismo `pos`: como "ciao" y "salve"
  for (let seed = 1; seed <= 20; seed++) {
    const ex = buildLesson(u.lessons[0], ctx({ unit: u, pool: u.words, rng: makeRng(seed) })).find(
      (x) => x.kind === 'choose' && x.direction === 'es-it',
    )!;
    if (ex.kind !== 'choose') throw new Error();
    const k = u.words.findIndex((w) => w.id === ex.itemId); // una palabra de la lección 1: k va de 0 a 9
    expect(ex.options[ex.answer]).toBe(u.words[k].it);
    expect(ex.options).not.toContain(u.words[k + 20].it); // su gemela no está entre las alternativas
  }
});
test('la respuesta correcta no está siempre en el mismo lugar', () => {
  const inChoose = new Set<number>(),
    inFill = new Set<number>();
  for (let seed = 1; seed <= 20; seed++) {
    const xs = buildLesson(unit.lessons[0], ctx({ rng: makeRng(seed) }));
    const choose = xs.find((x) => x.kind === 'choose')!,
      fill = xs.find((x) => x.kind === 'fill')!;
    if (choose.kind !== 'choose' || fill.kind !== 'fill') throw new Error();
    inChoose.add(choose.answer);
    inFill.add(fill.options.indexOf(fill.answer));
  }
  expect(inChoose.size).toBeGreaterThanOrEqual(3);
  expect(inFill.size).toBeGreaterThanOrEqual(3);
});
test('cada tipo de lección trae exactamente su mezcla de ejercicios', () => {
  // lección 1, con diálogo
  expect(mix(unit.lessons[0])).toEqual({
    'choose:it-es': 2,
    'choose:es-it': 1,
    match: 1,
    order: 2,
    fill: 2,
    'write:es-it': 1,
    'write:it-es': 1,
    listenChoose: 1,
    listenWrite: 1,
    speak: 2,
    dialogue: 1,
  });
  expect(mix(unit.lessons[0], { listen: false, speak: false })).toEqual({
    'choose:it-es': 3,
    'choose:es-it': 1,
    match: 1,
    order: 2,
    fill: 2,
    'write:es-it': 4,
    'write:it-es': 1,
    dialogue: 1,
  });
  // lección 2, sin diálogo
  expect(mix(unit.lessons[1])).toEqual({
    'choose:it-es': 3,
    'choose:es-it': 1,
    match: 1,
    order: 2,
    fill: 2,
    'write:es-it': 1,
    'write:it-es': 1,
    listenChoose: 1,
    listenWrite: 1,
    speak: 2,
  });
  // lección 5, de repaso
  expect(mix(unit.lessons[4])).toEqual({
    'choose:it-es': 1,
    'choose:es-it': 1,
    match: 1,
    order: 2,
    fill: 2,
    'write:es-it': 2,
    'write:it-es': 1,
    listenWrite: 1,
    speak: 1,
  });
});
test('los grupos van en su orden', () => {
  const rank: Record<Exercise['kind'], number> = {
    choose: 0,
    match: 0,
    listenChoose: 0,
    order: 1,
    fill: 1,
    write: 2,
    listenWrite: 2,
    speak: 2,
    dialogue: 3,
  };
  for (const lesson of [unit.lessons[0], unit.lessons[4]])
    for (let seed = 1; seed <= 5; seed++) {
      const ranks = kinds(buildLesson(lesson, ctx({ rng: makeRng(seed) }))).map((kind) => rank[kind]);
      expect(ranks).toEqual(ranks.toSorted((a, b) => a - b)); // nunca baja
    }
});
test('un generador creado con el estado de otro sigue su secuencia', () => {
  const a = makeRng(7);
  a.next();
  a.next();
  a.next();
  const b = makeRng(a.state());
  const fromB = [b.next(), b.next(), b.next()];
  expect(fromB).toEqual([a.next(), a.next(), a.next()]);
});

// Propias: reglas de la tarea que las pruebas de arriba no ejercitan.
test('armar uno solo: lleva el id pedido, va es-it si no se dice otra cosa y da null si no se puede', () => {
  const u = makeUnit();
  u.words[1].noteId = 'u01-n1';
  u.phrases[0].it = 'alfa beta'; // p01 era la única frase de w01, y quedó con dos palabras
  u.phrases[6].it = 'u01parola01 gamma delta'; // p07 la trae, pero es de la lección 2 y w01, de la 1
  const c = ctx({ unit: u, pool: u.words });
  expect(buildOne('choose', 'u01-w02', c, 'review#1')).toMatchObject({
    id: 'review#1',
    direction: 'es-it',
    prompt: 'u01palabra02',
    noteId: 'u01-n1',
  });
  expect(buildOne('fill', 'u01-w02', c, 'a')).toMatchObject({ itemId: 'u01-w02', noteId: 'u01-n1' });
  expect(buildOne('write', 'u01-p02', c, 'a')).toMatchObject({ direction: 'es-it', accepts: [u.phrases[1].it] });
  expect(buildOne('fill', 'u01-w01', c, 'a')).toBeNull();
  expect(buildOne('order', 'u01-p01', c, 'a')).toBeNull();
  expect(buildOne('write', 'u01-w01', c, 'a')).toBeNull(); // el identificador de una palabra no es una frase
});
test('si faltan frases de tres palabras, ordenar completa con las más largas que queden', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `alfa${i}`;
  });
  u.phrases[6].it = 'uno due'; // p07
  u.phrases[8].it = 'tre quattro cinque'; // p09
  for (let seed = 1; seed <= 5; seed++) {
    const xs = buildLesson(u.lessons[1], ctx({ unit: u, pool: u.words, rng: makeRng(seed) }));
    expect(xs).toHaveLength(15);
    expect(
      xs
        .filter((x) => x.kind === 'order')
        .flatMap(itemIdsOf)
        .toSorted(),
    ).toEqual(['u01-p07', 'u01-p09']);
  }
});
test('ordenar no repite palabras en los distractores ni toma por variante la misma secuencia', () => {
  const u = makeUnit();
  u.phrases.forEach((p, i) => {
    p.it = `alfa beta gamma${i}`;
    p.acceptsIt = [`Alfa, beta gamma${i}.`];
  });
  for (let seed = 1; seed <= 20; seed++) {
    const ex = buildOne('order', 'u01-p01', ctx({ unit: u, pool: u.words, rng: makeRng(seed) }), 'a')!;
    if (ex.kind !== 'order') throw new Error();
    expect(new Set(ex.tokens).size).toBe(5);
    expect(ex.accepts).toEqual([]);
  }
});
const nfd = (text: string) => text.normalize('NFD');
test('completar no separa la tilde de su palabra aunque el contenido venga en dos piezas', () => {
  const u = makeUnit();
  u.words[0].it = nfd('città');
  u.phrases[0].it = nfd("Dov'è la città?");
  expect(buildOne('fill', 'u01-w01', ctx({ unit: u, pool: u.words }), 'a')).toMatchObject({
    before: nfd("Dov'è la"),
    after: '?',
    answer: nfd('città'),
  });
});
test('ordenar acepta toda variante que se pueda armar con las fichas del banco', () => {
  const u = makeUnit();
  u.phrases.forEach((p) => {
    p.it = 'qui ora';
  }); // las únicas fichas que pueden salir de distractor
  u.phrases[0].it = 'Io sono Poli';
  u.phrases[0].acceptsIt = [
    'Sono Poli.', // omite una palabra de la solución
    'Io sono Poli, qui!', // usa un distractor
    'Io sono Poli domani', // pide una palabra que no está
    'Io io sono Poli', // pide más copias de las que hay
  ];
  const ex = buildOne('order', 'u01-p01', ctx({ unit: u, pool: u.words }), 'a')!;
  if (ex.kind !== 'order') throw new Error();
  expect(ex.tokens.toSorted()).toEqual(['io', 'ora', 'poli', 'qui', 'sono']);
  expect(ex.accepts).toEqual([
    ['sono', 'poli'],
    ['io', 'sono', 'poli', 'qui'],
  ]);
});
test('ordenar cuenta las fichas repetidas', () => {
  const u = makeUnit();
  u.phrases[0].it = 'No, no, grazie.';
  u.phrases[0].acceptsIt = ['No grazie no', 'No grazie', 'No no no'];
  const ex = buildOne('order', 'u01-p01', ctx({ unit: u, pool: u.words }), 'a')!;
  if (ex.kind !== 'order') throw new Error();
  expect(ex.accepts).toEqual([
    ['no', 'grazie', 'no'],
    ['no', 'grazie'],
  ]);
});
test('las alternativas son del mismo tipo de palabra cuando alcanzan', () => {
  const nouns = new Set(unit.words.filter((w) => w.pos === 'noun').map((w) => w.it));
  for (let seed = 1; seed <= 20; seed++) {
    const ex = buildOne('choose', 'u01-w01', ctx({ rng: makeRng(seed) }), 'a')!;
    if (ex.kind !== 'choose') throw new Error();
    expect(ex.options.filter((option) => nouns.has(option))).toHaveLength(4);
  }
});
test('dentro de cada grupo el orden es al azar, y la pregunta del diálogo también', () => {
  const first = new Set<string>(),
    asked = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const xs = buildLesson(unit.lessons[0], ctx({ rng: makeRng(seed) }));
    first.add(xs[0].kind);
    const last = xs.at(-1)!;
    if (last.kind !== 'dialogue') throw new Error();
    asked.add(last.question.id);
  }
  expect([...first].toSorted()).toEqual(['choose', 'listenChoose', 'match']);
  expect(asked.size).toBe(2);
});
test('cada ejercicio entrena una habilidad, y el diálogo no tiene ítems', () => {
  const xs = buildLesson(unit.lessons[0], ctx());
  expect(Object.fromEntries(xs.map((x) => [x.kind, skillOf(x)]))).toEqual({
    choose: 'read',
    match: 'read',
    order: 'read',
    fill: 'read',
    dialogue: 'read',
    write: 'write',
    listenChoose: 'listen',
    listenWrite: 'listen',
    speak: 'speak',
  });
  expect(itemIdsOf(xs.at(-1)!)).toEqual([]);
});

const TRAPS = [{ it: 'Ho andata al mercato.', noteEs: 'Andare va con essere.' }];
/** Una unidad cuya primera frase trae trampas, con la palabra 1 como la que se completa. */
const trapped = (traps = TRAPS, word = 'sono', it = 'Sono andata al mercato.') => {
  const u = makeUnit();
  u.words[0].it = word;
  u.phrases[0] = { ...u.phrases[0], it, traps };
  return { u, context: ctx({ unit: u, pool: u.words }) };
};
const fillOf = ({ context }: ReturnType<typeof trapped>) => {
  const ex = buildOne('fill', 'u01-w01', context, 'a')!;
  if (ex.kind !== 'fill') throw new Error();
  return ex;
};

test('completar ofrece la trampa que calza en el espacio, y la correcta sigue estando', () => {
  const ex = fillOf(trapped([...TRAPS, { it: 'Sono andata a il mercato.', noteEs: 'x' }]));
  expect(ex.options).toHaveLength(4);
  expect(ex.options).toEqual(expect.arrayContaining(['sono', 'ho']));
  expect(ex.traps).toEqual([{ it: 'ho', noteEs: 'Andare va con essere.' }]);
});
test('completar: a lo más tres trampas, sin repetir, y nunca la respuesta ni un espacio vacío', () => {
  const wrong = ['Sono', 'Ho', 'Ho', 'Sei', 'È', 'Siamo'].map((w) => ({ it: `${w} andata al mercato.`, noteEs: w }));
  const ex = fillOf(trapped([{ it: 'Andata al mercato.', noteEs: 'vacío' }, ...wrong]));
  expect(ex.traps).toEqual([
    { it: 'ho', noteEs: 'Ho' },
    { it: 'sei', noteEs: 'Sei' },
    { it: 'è', noteEs: 'È' },
  ]);
  expect(ex.options.toSorted()).toEqual(['ho', 'sei', 'sono', 'è'].toSorted());
});
test('completar: una trampa que ya era alternativa no queda repetida', () => {
  const ex = fillOf(trapped([{ it: 'U01parola02 andata al mercato.', noteEs: 'x' }]));
  expect(new Set(ex.options).size).toBe(ex.options.length);
  expect(ex.traps).toEqual([{ it: 'u01parola02', noteEs: 'x' }]);
  expect(ex.options).toContain('u01parola02');
});
test('completar: una trampa en medio de la frase se corta por los dos lados', () => {
  const ex = fillOf(trapped([{ it: 'Domani io ho al mare.', noteEs: 'x' }], 'vado', 'Domani io vado al mare.'));
  expect(ex.traps).toEqual([{ it: 'ho', noteEs: 'x' }]);
});
test('escribir en italiano y escuchar y escribir traen las trampas de la frase; escribir en español, no', () => {
  const { context } = trapped();
  const of = (kind: 'write' | 'listenWrite', direction?: 'it-es' | 'es-it') =>
    buildOne(kind, 'u01-p01', context, 'a', direction)!;
  expect(of('write', 'es-it')).toMatchObject({ traps: TRAPS });
  expect(of('listenWrite')).toMatchObject({ traps: TRAPS });
  expect(of('write', 'it-es')).not.toHaveProperty('traps');
});
test('sin trampas que sirvan, la clave no va', () => {
  for (const [kind, id] of [
    ['write', 'u01-p01'],
    ['listenWrite', 'u01-p01'],
    ['fill', 'u01-w01'],
  ] as const) {
    expect(buildOne(kind, id, ctx(), 'a')).not.toHaveProperty('traps');
    expect(buildOne(kind, id, trapped([]).context, 'a')).not.toHaveProperty('traps');
  }
  expect(fillOf(trapped([{ it: 'Sono andata a il mercato.', noteEs: 'x' }]))).not.toHaveProperty('traps');
});
