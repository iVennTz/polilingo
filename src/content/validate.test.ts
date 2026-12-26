import { expect, test } from 'vitest';
import { validateCourse, validateUnit, type Issue } from './validate';
import { italianIssues } from './italian-rules';
import type { Unit } from './schema';
import { makeCourse, makePlan, makeUnit } from '../test/fixtures';

const u1 = () => makeUnit('u01', 1, 1);
const u2 = () => makeUnit('u02', 1, 2);
const codes = (xs: Issue[]) => xs.map((x) => x.code);

test('contenido válido no tiene observaciones', () => {
  expect(validateCourse(makeCourse([u1(), u2()]), [u1(), u2()], { complete: false })).toEqual([]);
});
test('palabra en dos lecciones', () => {
  const u = u1();
  u.lessons[1].wordIds.push(u.lessons[0].wordIds[0]);
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('lesson-coverage');
});
test('frase que usa una palabra de una unidad posterior', () => {
  const a = u1(),
    b = u2();
  a.phrases[0].wordIds = ['u02-w01'];
  expect(codes(validateCourse(makeCourse([a, b]), [a, b], { complete: false }))).toContain('vocab-not-introduced');
});
test('frase que usa una palabra de una lección posterior de su unidad', () => {
  const u = u1();
  u.phrases[0].wordIds = ['u01-w31']; // p01 es de la lección 1 y w31, de la 4
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('vocab-not-introduced');
});
test('unidad con 12 palabras', () => {
  const u = u1();
  u.words = u.words.slice(0, 12);
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('size');
});
test('la misma palabra italiana dos veces', () => {
  const a = u1(),
    b = u2();
  b.words[0].it = a.words[0].it;
  expect(codes(validateCourse(makeCourse([a, b]), [a, b], { complete: false }))).toContain('duplicate-text');
});
test('curso completo exige 8 etapas de 5 unidades', () => {
  const u = u1();
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: true }))).toContain('course-shape');
});
test('una nota que ninguna lección lista', () => {
  const u = u1();
  u.lessons[0].noteIds = [];
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('note-unused');
});
test('una frase que apunta a una nota o a una palabra que no existe', () => {
  const u = u1();
  u.phrases[0].noteId = 'u01-n9';
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('unknown-ref');
  const v = u1();
  v.phrases[0].wordIds = ['u01-w99']; // la unidad tiene 40 palabras: esa no existe
  expect(codes(validateCourse(makeCourse([v]), [v], { complete: false }))).toContain('unknown-ref');
});
test('un identificador repetido', () => {
  const u = u1();
  u.words[1].id = u.words[0].id;
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('duplicate-id');
});
test('una etapa que nombra una unidad que no existe, o una unidad sin etapa', () => {
  expect(codes(validateCourse(makeCourse([u1(), u2()]), [u1()], { complete: false }))).toContain('course-shape'); // la etapa nombra 'u02', que no está
  expect(codes(validateCourse(makeCourse([u1()]), [u1(), u2()], { complete: false }))).toContain('course-shape'); // 'u02' no está en ninguna etapa
});
test('el diálogo en dos lecciones o en ninguna', () => {
  const u = u1();
  u.lessons[1].withDialogue = true; // la lección 1 ya lo lleva
  expect(codes(validateCourse(makeCourse([u]), [u], { complete: false }))).toContain('lesson-coverage');
  const v = u1();
  v.lessons[0].withDialogue = false;
  expect(codes(validateCourse(makeCourse([v]), [v], { complete: false }))).toContain('lesson-coverage');
});
test('una unidad repetida en las etapas del curso', () => {
  // 39 unidades y 'u01' otra vez en la última etapa: parecen 8 etapas de 5.
  const units = Array.from({ length: 39 }, (_, i) =>
    makeUnit(`u${String(i + 1).padStart(2, '0')}`, Math.floor(i / 5) + 1, (i % 5) + 1),
  );
  const course = makeCourse(units);
  course.stages[7].unitIds.push('u01');
  for (const complete of [false, true]) {
    const issues = validateCourse(course, units, { complete });
    expect(issues.map((x) => [x.code, x.unitId])).toEqual([['course-shape', 'u01']]);
  }
});
test('una segunda lección de repaso entre las cuatro primeras', () => {
  const u = u1();
  const [first, second] = u.lessons;
  first.wordIds.push(...second.wordIds.splice(0));
  first.phraseIds.push(...second.phraseIds.splice(0));
  second.kind = 'review';
  const issues = validateCourse(makeCourse([u]), [u], { complete: false });
  expect(issues.filter((x) => x.code === 'size').map((x) => x.itemId)).toEqual(['u01-l2']);
});
test('una lección sin diálogo admite 12 palabras y no 13', () => {
  const u = u1();
  u.lessons[1].wordIds.push(...u.lessons[2].wordIds.splice(0, 2)); // la lección 2 queda con 12: justo en su tope
  expect(validateCourse(makeCourse([u]), [u], { complete: false })).toEqual([]);
  u.lessons[1].wordIds.push(...u.lessons[2].wordIds.splice(0, 1)); // 13: se pasa
  const issues = validateCourse(makeCourse([u]), [u], { complete: false });
  expect(codes(issues)).toEqual(['lesson-overflow']);
  expect(issues[0].itemId).toBe('u01-l2');
});
test('la lección con diálogo admite una palabra menos, y ninguna pasa de 7 frases', () => {
  const a = u1();
  a.lessons[0].wordIds.push(...a.lessons[1].wordIds.splice(0, 2)); // 12 palabras donde el tope es 11
  expect(codes(validateCourse(makeCourse([a]), [a], { complete: false }))).toEqual(['lesson-overflow']);
  const b = u1();
  b.lessons[2].phraseIds.push(...b.lessons[1].phraseIds.splice(0, 2)); // 8 frases donde el tope es 7; sus palabras quedan en una lección anterior
  expect(codes(validateCourse(makeCourse([b]), [b], { complete: false }))).toEqual(['lesson-overflow']);
});

const withPlan = (units: Unit[], plan = makePlan(units)) =>
  validateCourse(makeCourse(units), units, { complete: false, plan });
const errors = (xs: Issue[]) => xs.filter((x) => x.level !== 'warning').map((x) => x.code);
const warnings = (xs: Issue[]) => xs.filter((x) => x.level === 'warning').map((x) => x.code);

test('con su plan, una unidad de prueba solo avisa que no trae trampas', () => {
  expect(withPlan([u1(), u2()]).map((x) => [x.code, x.level])).toEqual([
    ['few-traps', 'warning'],
    ['few-traps', 'warning'],
  ]);
});
test('una palabra que nadie presentó, y la misma declarada como forma', () => {
  const u = u1(),
    plan = makePlan([u]);
  u.phrases[0].it += ' cilena';
  expect(errors(withPlan([u], plan))).toEqual(['unknown-token']);
  u.words[0].forms = ['cilena'];
  expect(errors(withPlan([u], plan))).toEqual([]);
});
test('una forma que estrena una unidad posterior no sirve hacia atrás', () => {
  const a = u1(),
    b = u2(),
    plan = makePlan([a, b]);
  b.newForms = { 'u01-w01': ['cilena'] };
  b.phrases[0].it += ' cilena';
  expect(errors(withPlan([a, b], plan))).toEqual([]);
  a.phrases[0].it += ' cilena';
  expect(
    withPlan([a, b], plan)
      .filter((x) => x.code === 'unknown-token')
      .map((x) => x.unitId),
  ).toEqual(['u01']);
});
test('una glosa vale en el diálogo y no en una frase', () => {
  const u = u1(),
    plan = makePlan([u]);
  plan.syllabus.units[0].glosses.push('nome');
  u.dialogue.lines[0].it += ' nome';
  expect(errors(withPlan([u], plan))).toEqual([]);
  u.phrases[0].it += ' nome';
  expect(errors(withPlan([u], plan))).toEqual(['unknown-token']);
});
test('dos frases con la misma traducción se aceptan entre sí', () => {
  const u = u1();
  u.phrases[1].es = u.phrases[0].es;
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual(['ambiguous-prompt']);
  u.phrases[0].acceptsIt = [u.phrases[1].it];
  u.phrases[1].acceptsIt = [u.phrases[0].it];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual([]);
});
test('una trampa que solo pierde la tilde también es una respuesta aceptada', () => {
  const u = u1();
  u.phrases[0].acceptsIt = ['È qui'];
  u.phrases[0].traps = [{ it: 'E qui.', noteEs: 'x' }];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual(['trap-accepted']);
});
test.each([
  ["Un po' di pane.", 'Un po di pane.'],
  ["Un po' di pane.", 'Un pò di pane.'],
  ['Perché no?', "Perche' no?"],
  ['È qui.', "E' qui."],
])('la trampa de «%s» escrita «%s» no saltaría nunca', (it, trap) => {
  const u = u1();
  u.phrases[0].it = it;
  u.phrases[0].traps = [{ it: trap, noteEs: 'x' }];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual(['trap-accepted']);
});
test('falta la variante sin pronombre', () => {
  const u = u1();
  u.phrases[0].it = `Io ${u.phrases[0].it}`;
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual(['missing-variant']);
});
test('una variante excluida que sigue aceptada', () => {
  const u = u1(),
    text = u.phrases[0].it;
  u.phrases[0].it = `Io ${text}`;
  u.phrases[0].noVariants = [{ text, reason: 'prueba' }];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual([]);
  u.phrases[0].acceptsIt = [text];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual(['missing-variant']);
});
test('un identificador del candado que desaparece', () => {
  const u = u1(),
    plan = makePlan([u]);
  plan.lock = ['u01-w01', 'u01-w99'];
  expect(withPlan([u], plan).filter((x) => x.code === 'id-removed')).toMatchObject([
    { unitId: 'u01', itemId: 'u01-w99' },
  ]);
});
test('sustantivo sin género, palabra cambiada y familia donde no va', () => {
  const u = u1(),
    plan = makePlan([u]);
  plan.syllabus.units[0].words[0].gender = 'm'; // la unidad no lo trae
  expect(errors(withPlan([u], plan))).toEqual(['plan-mismatch', 'noun-gender']);
  const v = u1(),
    planV = makePlan([v]);
  planV.names.family = ['Lina'];
  planV.syllabus.units[0].family = false;
  v.situationEs = 'Lina te visita.';
  expect(errors(withPlan([v], planV))).toEqual(['family-not-planned']);
});
test('un hablante de la familia desde la unidad 3, aunque la unidad la admita', () => {
  const u = makeUnit('u03', 1, 3),
    plan = makePlan([u]);
  plan.names.family = ['Lina'];
  u.dialogue.lines[0].speaker = 'Lina';
  expect(errors(withPlan([u], plan))).toEqual(['family-not-planned']);
  const early = makeUnit('u02', 1, 2),
    earlyPlan = makePlan([early]);
  earlyPlan.names.family = ['Lina'];
  early.dialogue.lines[0].speaker = 'Lina';
  expect(errors(withPlan([early], earlyPlan))).toEqual([]);
});
test('avisos: misma traducción, consonante doble, pocas frases largas y wordIds', () => {
  const u = u1(),
    plan = makePlan([u]);
  u.words[1].es = u.words[0].es;
  u.phrases[6].wordIds = [];
  expect(warnings(withPlan([u], plan))).toEqual(expect.arrayContaining(['same-translation', 'word-ids']));
  const a = u1();
  a.words[0].it = 'nonno';
  a.words[1].it = 'nono';
  expect(warnings(validateCourse(makeCourse([a]), [a], { complete: false }))).toContain('double-pair');
  expect(italianIssues('nono nonno')).toEqual([]); // eso lo mira el curso, no un texto solo
  const b = u1();
  b.phrases.forEach((p, i) => {
    p.it = `alfa${i} beta${i}`;
  });
  expect(warnings(validateCourse(makeCourse([b]), [b], { complete: false }))).toEqual(['few-long-phrases']);
});
test('las reglas del italiano miran frases, variantes, diálogo y ejemplos, no las trampas', () => {
  const u = u1();
  u.phrases[0].traps = [{ it: 'Vado a il mare.', noteEs: 'x' }];
  expect(errors(validateCourse(makeCourse([u]), [u], { complete: false }))).toEqual([]);
  u.phrases[1].acceptsIt = ['Vado a il mare.'];
  u.dialogue.lines[0].it = 'Vado a il mare.';
  u.notes[0].examples[0].it = 'Vado a il mare.';
  expect(
    validateCourse(makeCourse([u]), [u], { complete: false })
      .filter((x) => x.code === 'uncontracted')
      .map((x) => x.itemId),
  ).toEqual(['u01-p02', 'u01-d', 'u01-n1']);
});
test('wordIds ve la palabra que va tras una elisión', () => {
  const u = u1();
  u.words[0].it = 'amica';
  u.words[1].it = 'acqua';
  u.phrases[0].it = "L'amica beve un po' d'acqua.";
  u.phrases[0].wordIds = ['u01-w01', 'u01-w02'];
  u.phrases[1].it = "Bevo l'acqua fresca."; // su wordIds ya es ['u01-w02']
  const found = () =>
    withPlan([u], makePlan([u]))
      .filter((x) => x.code === 'word-ids')
      .map((x) => x.itemId);
  expect(found()).toEqual([]);
  u.phrases[0].wordIds = ['u01-w01'];
  expect(found()).toEqual(['u01-p01']);
});
test('una unidad sola: vale lo cerrado y lo repartido a una hermana de número menor', () => {
  const [a, b, c, d] = [1, 2, 3, 4].map((n) => makeUnit(`u0${n}`, 1, n));
  const plan = makePlan([a, b, c, d]);
  const closed = { course: makeCourse([a]), units: [a] }; // u02 está repartida y sin escribir
  c.phrases[0].it += ` ${a.words[0].it} ${b.words[0].it}`;
  c.phrases[0].wordIds.push('u01-w01', 'u02-w01');
  expect(errors(validateUnit(c, closed, plan))).toEqual([]);
  c.phrases[0].it += ` ${d.words[0].it}`; // u04 viene después
  expect(errors(validateUnit(c, closed, plan))).toEqual(['unknown-token']);
});
test('validar una unidad que ya está en el curso la reemplaza, no la duplica', () => {
  const a = u1(),
    b = u2(),
    plan = makePlan([a, b]),
    closed = { course: makeCourse([a, b]), units: [a, b] };
  const fixed = structuredClone(b);
  expect(errors(validateUnit(fixed, closed, plan))).toEqual([]);
  fixed.phrases[0].acceptsIt = [fixed.phrases[0].it + ' x'];
  fixed.phrases[0].traps = [{ it: fixed.phrases[0].it, noteEs: 'x' }];
  expect(errors(validateUnit(fixed, closed, plan))).toEqual(['trap-accepted']);
});
test('una unidad sola: lo que comparte con una cerrada posterior se le atribuye a ella', () => {
  const a = u1(),
    b = u2(),
    plan = makePlan([a, b]),
    closed = { course: makeCourse([a, b]), units: [a, b] };
  const fixed = structuredClone(a);
  fixed.words[0].it = b.words[0].it;
  fixed.phrases[0].es = b.phrases[0].es;
  expect(validateUnit(fixed, closed, plan).map((x) => [x.code, x.unitId])).toEqual(
    expect.arrayContaining([
      ['duplicate-text', 'u01'],
      ['ambiguous-prompt', 'u01'],
    ]),
  );
});
test('una unidad sola: vale lo repartido a etapas anteriores que aún no se escriben', () => {
  const units = [makeUnit('u01', 1, 1), makeUnit('u02', 1, 2), makeUnit('u03', 2, 3)];
  const [a, b, c] = units;
  c.phrases[0].it += ` ${b.words[0].it}`;
  c.phrases[0].wordIds.push('u02-w01');
  expect(errors(validateUnit(c, { course: makeCourse([a]), units: [a] }, makePlan(units)))).toEqual([]);
});
