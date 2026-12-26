import { expect, test } from 'vitest';
import type { Exercise } from '../engine/exercises';
import { startSession } from '../engine/session';
import { emptyGames } from '../games/state';
import { emptyHouse } from '../house/unlocks';
import { exportBackup, importBackup } from './backup';
import { CURRENT_SCHEMA_VERSION, initialState, migrate, StateError, type AppState } from './state';
// Un estado de la versión 1 como queda en el teléfono, escrito a mano: una sesión a medias con los nueve ejercicios y
// todos los eventos. No se regenera ni se edita: toda versión posterior tiene que seguir leyéndolo.
import v1 from './state-v1.json';
// Lo mismo de la versión 2: una prueba de nivel a medias con trampas, una etapa saltada y el resultado de una prueba.
// Tampoco se vuelve a editar.
import v2 from './state-v2.json';
// Lo mismo de la versión 3: cajas abiertas, objetos comprados y puestos, materiales y la casa en lista, con un mueble y
// un punto que ya no están en el plano. Tampoco se vuelve a editar.
import v3 from './state-v3.json';
// Lo mismo de la versión 4: un nivel a medias con las cuatro especiales, una pregunta, el último resultado, una frase
// escondida, un premio sin recoger y dos comodines de la ruleta. Tampoco se vuelve a editar.
import v4 from './state-v4.json';

// La app exporta sin la sesión en curso; con ella, los ejercicios pasan también por el respaldo. Los dos checksum van
// escritos: un respaldo que ya está guardado no se vuelve a calcular.
const SAVED = [
  { saved: v1, checksum: 'a88366d3' },
  { saved: { ...v1, activeSession: null }, checksum: '75a7cd90' },
];

const backup = (state: { schemaVersion: number }, checksum: string): string =>
  `{"app":"polilingo","schemaVersion":${state.schemaVersion},"exportedAt":"2026-12-22T12:00:00.000Z","checksum":"${checksum}","state":${JSON.stringify(state)}}`;
// Lo mismo de la versión 2.
const SAVED_2 = [
  { saved: v2, checksum: 'efa91f43' },
  { saved: { ...v2, activeSession: null }, checksum: '1ba47a71' },
];

// Lo que tiene que sobrevivir: todo lo guardado, con la versión al día. Una versión nueva puede agregar datos.
const kept = (saved: object) => ({ ...saved, schemaVersion: CURRENT_SCHEMA_VERSION });
// Lo que recibe un estado anterior a los juegos.
const expectNoGamesYet = (state: AppState) => {
  expect(state.games).toEqual(emptyGames);
  expect(state.streak.bonusUsed).toBe(0);
};
// Lo que recibe un estado anterior a la casa.
const expectNoHouseYet = (state: AppState) => {
  expect(state.house).toEqual(emptyHouse);
  expect(state.houseMode).toBe('auto');
};

test('un estado guardado por la versión 1 se lee siempre, sin perder nada', () => {
  for (const { saved } of SAVED) {
    expect(migrate(saved)).toMatchObject(kept(saved));
    expectNoHouseYet(migrate(saved));
    expectNoGamesYet(migrate(saved));
  }
});
test('un estado guardado por la versión 2 se lee siempre, sin perder nada', () => {
  expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(2);
  expect(migrate(v2)).toMatchObject(kept(v2));
  expectNoHouseYet(migrate(v2));
  expectNoGamesYet(migrate(v2));
});
test('un estado guardado por la versión 3 se lee siempre, sin perder nada', () => {
  expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(3);
  expect(migrate(v3)).toMatchObject(kept(v3));
  // `toMatchObject` no ve lo que sobra dentro de un objeto: la casa se compara entera.
  expect(migrate(v3).house).toEqual(v3.house);
  expectNoGamesYet(migrate(v3));
});
test('un estado guardado por la versión 4 se lee siempre, sin perder nada', () => {
  expect(CURRENT_SCHEMA_VERSION).toBeGreaterThanOrEqual(4);
  expect(migrate(v4)).toMatchObject(kept(v4));
  // Los juegos y la racha se comparan enteros.
  expect(migrate(v4).games).toEqual(v4.games);
  expect(migrate(v4).streak).toEqual(v4.streak);
});
test('el nivel, la pregunta y el premio pendientes sobreviven al respaldo', () => {
  const state = migrate(v4);
  expect(importBackup(exportBackup(state, new Date('2026-12-25T12:00:00Z')))).toEqual({ ok: true, state });
});
test('un respaldo de la versión 1 se importa siempre, sin perder nada', () => {
  for (const { saved, checksum } of SAVED) {
    const imported = importBackup(backup(saved, checksum));
    expect(imported).toMatchObject({ ok: true, state: kept(saved) });
    if (imported.ok) expectNoHouseYet(imported.state);
  }
});
test('un respaldo de la versión 2 se importa siempre, sin perder nada', () => {
  for (const { saved, checksum } of SAVED_2) {
    const imported = importBackup(backup(saved, checksum));
    expect(imported).toMatchObject({ ok: true, state: kept(saved) });
    if (imported.ok) expectNoHouseYet(imported.state);
  }
});
test('el respaldo lleva la casa y cómo verla', () => {
  const state = migrate(v3);
  expect(importBackup(exportBackup(state, new Date('2026-12-22T12:00:00Z')))).toEqual({ ok: true, state });
});
test('un estado o un respaldo de una versión que aún no existe se rechaza por ser más nuevo', () => {
  const newer = { ...v4, schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
  expect(() => migrate(newer)).toThrow(new StateError('newer'));
  const file = JSON.stringify({ app: 'polilingo', schemaVersion: newer.schemaVersion, state: newer });
  expect(importBackup(file)).toEqual({ ok: false, reason: 'newer' });
});

test('las trampas de una sesión a medias no se pierden al recargar', () => {
  const traps = [{ it: 'Ho andata al mercato.', noteEs: 'Andare va con essere.' }];
  const phrase = { itemId: 'u01-p01', accepts: ['Sono andata al mercato.'], traps };
  const queue: Exercise[] = [
    { kind: 'write', id: 'a', direction: 'es-it', prompt: 'Fui al mercado.', ...phrase },
    { kind: 'listenWrite', id: 'b', audioText: 'Sono andata al mercato.', ...phrase },
    {
      kind: 'fill',
      id: 'c',
      itemId: 'u01-w01',
      before: '',
      after: 'andata al mercato.',
      answer: 'sono',
      options: ['sono', 'ho'],
      es: 'Fui al mercado.',
      traps: [{ it: 'ho', noteEs: 'Andare va con essere.' }],
    },
  ];
  const saved = { ...initialState(), activeSession: startSession('u01-l1', 1, queue, 0) };
  expect(migrate(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
});
