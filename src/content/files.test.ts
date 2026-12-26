import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { addVariants, contentIds, decide, lockIds, readAccepted, readContent, type Accepted } from './files';
import type { Issue } from './validate';
import { makeCourse, makeUnit } from '../test/fixtures';

const warn = (itemId: string): Issue => ({ unitId: 'u01', itemId, code: 'word-ids', level: 'warning', message: '' });
const ok = (itemId: string): Accepted => ({ code: 'word-ids', itemId, reason: 'homógrafo' });
const flagged = (form: string): Issue => ({
  unitId: 'u01',
  itemId: 'u01-w01',
  form,
  code: 'form-lemma',
  message: form,
  level: 'warning',
});
test('separa errores, avisos por decidir y aceptaciones que sobran', () => {
  const error: Issue = { unitId: 'u01', code: 'size', message: '' };
  expect(decide([error, warn('u01-p01'), warn('u01-p02')], [ok('u01-p01'), ok('u01-p09')], 'content', ['u01'])).toEqual(
    {
      errors: [error],
      undecided: [warn('u01-p02')],
      stale: [ok('u01-p09')],
    },
  );
});
test('un error no se puede aceptar', () => {
  const error: Issue = { unitId: 'u01', itemId: 'u01-p01', code: 'missing-variant', message: '' };
  expect(
    decide([error], [{ code: 'missing-variant', itemId: 'u01-p01', reason: 'x' }], 'content', ['u01']).errors,
  ).toEqual([error]);
});
test('no sobra la aceptación de una unidad que aún no existe ni la que decide otro comando', () => {
  const pair: Accepted = { code: 'double-pair', itemId: 'u07-w12', reason: 'van a contrastarse' };
  const gender: Accepted = { code: 'gender', itemId: 'u01-w01', reason: 'vale para los dos' };
  const stale = (check: 'plan' | 'content' | 'lexicon', units: string[]) =>
    decide([], [pair, gender], check, units).stale;
  expect(stale('content', ['u01', 'u02'])).toEqual([]);
  expect(stale('content', ['u01', 'u07'])).toEqual([pair]);
  expect(stale('plan', ['u01', 'u07'])).toEqual([pair]);
  expect(stale('lexicon', ['u01', 'u07'])).toEqual([gender]);
});
test('un aviso sin itemId se acepta con su unitId', () => {
  const issue: Issue = { unitId: 'u01', code: 'few-traps', level: 'warning', message: '' };
  const accepted: Accepted = { code: 'few-traps', itemId: 'u01', reason: 'las agrega otra tarea' };
  expect(decide([issue], [accepted], 'content', ['u01'])).toEqual({ errors: [], undecided: [], stale: [] });
});
test('aceptar un form-lemma acepta esa forma y no las demás de la palabra', () => {
  const accepted: Accepted = { code: 'form-lemma', itemId: 'u01-w01', form: 'bella', reason: 'x' };
  expect(decide([flagged('bella'), flagged('bellu')], [accepted], 'lexicon', ['u01'])).toEqual({
    errors: [],
    undecided: [flagged('bellu')],
    stale: [],
  });
  const { form, ...whole } = accepted;
  expect(decide([flagged(form ?? '')], [whole], 'lexicon', ['u01'])).toMatchObject({ undecided: [{}], stale: [whole] });
});
test('las aceptaciones se leen de content/review/accepted.json, y un campo de más falla', () => {
  const root = mkdtempSync(join(tmpdir(), 'polilingo-'));
  try {
    mkdirSync(join(root, 'content', 'review'), { recursive: true });
    const file = join(root, 'content', 'review', 'accepted.json');
    const entry = { code: 'double-pair', itemId: 'u07-w12', reason: 'van a contrastarse' };
    const withForm = { code: 'form-lemma', itemId: 'u02-w07', form: 'bella', reason: 'es de «bello»' };
    writeFileSync(file, JSON.stringify([entry, withForm]));
    expect(readAccepted(root)).toEqual([entry, withForm]);
    writeFileSync(file, JSON.stringify([{ ...entry, motivo: 'x' }]));
    expect(() => readAccepted(root)).toThrow();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('readContent no lee una unidad que course.json no nombra', () => {
  const root = mkdtempSync(join(tmpdir(), 'polilingo-'));
  try {
    mkdirSync(join(root, 'content', 'units'), { recursive: true });
    const unit = makeUnit();
    writeFileSync(join(root, 'content', 'course.json'), JSON.stringify(makeCourse([unit])));
    writeFileSync(join(root, 'content', 'units', 'u01.json'), JSON.stringify(unit));
    writeFileSync(join(root, 'content', 'units', 'u02.json'), '{ un borrador a medio escribir');
    expect(readContent(root).units.map((u) => u.id)).toEqual(['u01']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('addVariants escribe solo las variantes que faltan y no toca el archivo completo si no falta ninguna', async () => {
  const root = mkdtempSync(join(tmpdir(), 'polilingo-'));
  try {
    const unit = makeUnit();
    unit.phrases[0].es = 'Yo vivo aquí.';
    const file = join(root, 'u01.json');
    writeFileSync(file, JSON.stringify(unit, null, 2));
    expect(await addVariants(file)).toBe(3); // sin «yo», con «acá» y las dos cosas
    const written = readFileSync(file, 'utf8');
    expect(JSON.parse(written).phrases[0].acceptsEs).toEqual(['Vivo aquí.', 'Yo vivo acá.', 'Vivo acá.']);
    expect(await addVariants(file)).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(written);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('lockIds suma los identificadores nuevos ordenados y no quita ninguno', async () => {
  const root = mkdtempSync(join(tmpdir(), 'polilingo-'));
  try {
    mkdirSync(join(root, 'content', 'units'), { recursive: true });
    const unit = makeUnit();
    writeFileSync(join(root, 'content', 'course.json'), JSON.stringify(makeCourse([unit])));
    writeFileSync(join(root, 'content', 'units', 'u01.json'), JSON.stringify(unit));
    const file = join(root, 'content', 'ids.lock.json');
    writeFileSync(file, JSON.stringify(['u01']));
    const all = contentIds([unit]).toSorted();
    expect(await lockIds(root)).toEqual({ added: all.length - 1, missing: [] });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(all);
    writeFileSync(file, JSON.stringify([...all, 'u01-w99']));
    const before = readFileSync(file, 'utf8');
    expect(await lockIds(root)).toEqual({ added: 0, missing: ['u01-w99'] });
    expect(readFileSync(file, 'utf8')).toBe(before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
