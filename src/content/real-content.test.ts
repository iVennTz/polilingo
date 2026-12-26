// El contenido real: cumple las reglas de content:check, y el candado trae sus identificadores.
import { expect, test } from 'vitest';
import { emptyHouse, houseStatus } from '../house/unlocks';
import { contentIds, decide, readAccepted, readPlan } from './files';
import { loadContent } from './load';
import { playableIssues } from './playable';
import { validateCourse } from './validate';

const { course, units } = loadContent();
const root = process.cwd();
const plan = readPlan(root);
test('el contenido real cumple todas las reglas y no deja avisos por decidir', () => {
  const issues = [
    ...validateCourse(course, units, { complete: units.length === 40, plan }),
    ...units.flatMap(playableIssues),
  ];
  expect(
    decide(
      issues,
      readAccepted(root),
      'content',
      units.map((u) => u.id),
    ),
  ).toEqual({ errors: [], undecided: [], stale: [] });
}, 30_000); // con 40 unidades demoró 3 segundos en el ensayo, y el tope por defecto es 5
test('el candado trae todos los identificadores, y ninguno más', () => {
  expect(plan.lock).toEqual(contentIds(units).toSorted());
});
test('las dos primeras unidades son las piloto', () => {
  expect(
    units
      .map((u) => u.id)
      .toSorted()
      .slice(0, 2),
  ).toEqual(['u01', 'u02']);
});
test('la unidad de la familia nombra a su gente', () => {
  const text = JSON.stringify(units.find((u) => u.id === 'u02'));
  for (const name of ['Poli', 'Pablo', 'Claudio', 'Claudia', 'Lina', 'Juan Gabriel', 'Pamela', 'Ximena'])
    expect(text).toMatch(new RegExp(`\\b${name}\\b`));
  expect(text.replaceAll('Juan Gabriel', '')).toMatch(/\bGabriel\b/); // Gabriel, el sobrino: aparece también fuera de "Juan Gabriel"
});

// Un lugar de la casa que el curso ya enseña se llama igual que en el curso: la casa no le cambia la palabra.
const meanings = (es: string) =>
  es
    .replace(/\([^)]*\)/g, '')
    .split(',')
    .map((meaning) => meaning.trim().toLowerCase());
test('los lugares de la casa usan la palabra italiana que enseña el curso', () => {
  const taught = units.flatMap((unit) => unit.words);
  const renamed = loadContent().house.plan.rooms.flatMap(({ nameEs, nameIt }) => {
    const words = taught.filter((word) => meanings(word.es).includes(nameEs.toLowerCase())).map((word) => word.it);
    return words.length === 0 || words.includes(nameIt.toLowerCase()) ? [] : [{ nameEs, nameIt, words }];
  });
  expect(renamed).toEqual([]);
});

// Las cajas se abren por unidad terminada o etapa saltada, no por las palabras que enseña el curso: varios muebles se
// llaman con palabras que no están en él, y por eso la casa los muestra siempre con su traducción.
test('terminar el curso, haciéndolo o saltándolo, deja todas las cajas por abrir', () => {
  const house = loadContent().house;
  const done = units.map(({ id }) => ({ type: 'unitCompleted' as const, unitId: id, day: '2026-12-25' }));
  const stages = course.stages.map(({ id }) => ({ type: 'stageCompleted' as const, stage: id, day: '2026-12-25' }));
  const skipped = course.stages.map(({ id }) => ({ type: 'stageSkipped' as const, stage: id, day: '2026-12-25' }));
  for (const events of [[...done, ...stages], skipped]) {
    const { furniture } = houseStatus(house.plan, house.map, course, events, emptyHouse);
    expect(Object.entries(furniture).filter(([, state]) => state !== 'ready')).toEqual([]);
  }
  expect(house.plan.furniture.filter(({ nameEs, nameIt }) => !nameEs.trim() || !nameIt.trim())).toEqual([]);
});
