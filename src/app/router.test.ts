import { expect, test } from 'vitest';
import { addDays } from '../engine/calendar';
import { initialState, type AppState } from '../storage/state';
import { memoryOf } from '../test/games';
import { testContent } from '../test/helpers';
import { nextStudyRoute, parseRoute, routeHref, type Route } from './router';

test('rutas de ida y vuelta', () => {
  for (const r of [
    { name: 'home' },
    { name: 'learn' },
    { name: 'lesson', lessonId: 'u01-l1' },
    { name: 'review' },
    { name: 'result' },
    { name: 'me' },
    { name: 'welcome' },
    { name: 'voiceTest' },
    { name: 'stageTest', stage: 1 },
    { name: 'stageTest', stage: 8 },
    { name: 'placement' },
    { name: 'games' },
    { name: 'game', game: 'match' },
    { name: 'game', game: 'hidden' },
    { name: 'game', game: 'wheel' },
  ] as Route[])
    expect(parseRoute(routeHref(r))).toEqual(r);
});
test('la casa está en la raíz y Aprender tiene su dirección', () => {
  expect(routeHref({ name: 'home' })).toBe('#/');
  expect(routeHref({ name: 'learn' })).toBe('#/aprender');
  expect(parseRoute('')).toEqual({ name: 'home' });
});
test('una ruta desconocida lleva a la casa', () => {
  expect(parseRoute('#/cualquier-cosa')).toEqual({ name: 'home' });
});
test('las pruebas tienen su dirección, y una etapa que no existe lleva a la casa', () => {
  expect(routeHref({ name: 'stageTest', stage: 3 })).toBe('#/prueba/3');
  expect(routeHref({ name: 'placement' })).toBe('#/nivel');
  for (const hash of ['#/prueba/9', '#/prueba/0', '#/prueba/x', '#/prueba/', '#/prueba/12'])
    expect(parseRoute(hash)).toEqual({ name: 'home' });
});
test('los juegos tienen su dirección, y uno que no existe lleva a la sección', () => {
  expect(routeHref({ name: 'games' })).toBe('#/juegos');
  expect(routeHref({ name: 'game', game: 'wheel' })).toBe('#/juegos/wheel');
  for (const hash of ['#/juegos/', '#/juegos/otro', '#/juegos/match/x'])
    expect(parseRoute(hash)).toEqual({ name: 'games' });
});

const today = '2026-12-25';
const allLessons = Object.fromEntries(
  testContent.units.flatMap((unit) => unit.lessons).map(({ id }) => [id, { day: today, perfect: true }]),
);
const done = (): AppState => ({ ...initialState(), progress: { ...initialState().progress, lessons: allLessons } });

test('estudiar lleva a la lección que sigue', () => {
  expect(nextStudyRoute(initialState(), testContent, today)).toEqual({ name: 'lesson', lessonId: 'u01-l1' });
});
test('sin lecciones pendientes, estudiar lleva al repaso', () => {
  const due = memoryOf(['u01-w01', 'u01-w02', 'u01-w03', 'u01-w04']);
  for (const item of Object.values(due)) item.due = addDays(today, -1);
  expect(nextStudyRoute({ ...done(), memory: due }, testContent, today)).toEqual({ name: 'review' });
});
test('sin lecciones ni repaso, estudiar lleva a Aprender', () => {
  expect(nextStudyRoute(done(), testContent, today)).toEqual({ name: 'learn' });
});
