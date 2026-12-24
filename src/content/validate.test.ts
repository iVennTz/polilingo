import { expect, test } from 'vitest';
import { validateCourse, type Issue } from './validate';
import { makeCourse, makeUnit } from '../test/fixtures';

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
