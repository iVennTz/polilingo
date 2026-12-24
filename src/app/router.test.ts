import { expect, test } from 'vitest';
import { parseRoute, routeHref, type Route } from './router';

test('rutas de ida y vuelta', () => {
  for (const r of [
    { name: 'learn' },
    { name: 'lesson', lessonId: 'u01-l1' },
    { name: 'review' },
    { name: 'result' },
    { name: 'me' },
    { name: 'welcome' },
    { name: 'voiceTest' },
  ] as Route[])
    expect(parseRoute(routeHref(r))).toEqual(r);
});
test('una ruta desconocida lleva a aprender', () => {
  expect(parseRoute('#/cualquier-cosa')).toEqual({ name: 'learn' });
});
