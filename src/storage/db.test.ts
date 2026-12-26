import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, expect, test, vi } from 'vitest';
import { reduce } from '../app/reducer';
import { current as currentExercise } from '../engine/session';
import { playFirstLesson, testContent } from '../test/helpers';
import { memoryStore, openStore, StaleSaveError } from './db';
import { CURRENT_SCHEMA_VERSION, initialState, migrate, StateError, type AppState } from './state';

const firstLesson = playFirstLesson;

// Cada prueba parte con una base limpia.
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

// Escribe un valor directo en el almacén, sin pasar por save(). El primer openStore() crea la base y el almacén 'kv'.
const putRaw = async (key: string, value: unknown) => {
  await openStore();
  const db = await openDB('polilingo');
  await db.put('kv', value, key);
  db.close();
};
const getRaw = async (key: string) => {
  const db = await openDB('polilingo');
  const value = await db.get('kv', key);
  db.close();
  return value;
};

// Dos ejercicios fallados: quedan la cola de repetición y los primeros intentos.
const failTwo = (s: AppState): AppState =>
  [1, 2].reduce((state) => {
    const { id } = currentExercise(state.activeSession!)!;
    return reduce(state, { type: 'answered', exerciseId: id, outcome: 'wrong' }, testContent);
  }, s);

test('guarda y carga el estado', async () => {
  const store = await openStore();
  await store.save(firstLesson());
  expect(await (await openStore()).load()).toEqual(firstLesson());
});
test('base vacía devuelve null', async () => {
  expect(await memoryStore().load()).toBeNull();
});
test('migrate rechaza un estado ilegible', () => {
  expect(() => migrate({ schemaVersion: 1, wallet: 'x' })).toThrow(StateError);
});
// Retomar a mitad de lección depende de que el esquema conozca todos los tipos de ejercicio.
test('una lección o un repaso a medias pasan migrate sin perder nada', () => {
  const lessons = testContent.units[0].lessons.map((lesson) =>
    reduce(initialState(), { type: 'lessonStarted', lessonId: lesson.id, seed: 1, now: 0 }, testContent),
  );
  const review = reduce(firstLesson(), { type: 'reviewStarted', seed: 1, now: 0, today: '2027-01-30' }, testContent);
  const states = [...lessons, review].map(failTwo);
  expect(states.at(-1)!.activeSession!.lessonId).toBe('review');
  expect(new Set(states.flatMap((s) => s.activeSession!.queue.map((x) => x.kind))).size).toBe(9);
  for (const state of states) expect(migrate(structuredClone(state))).toStrictEqual(state);
});
test('sin IndexedDB usa memoria y lo declara', async () => {
  vi.stubGlobal('indexedDB', undefined);
  expect((await openStore()).persistent).toBe(false);
  vi.unstubAllGlobals();
});
test('si la base no se deja abrir, no se da por vacía: ni se lee ni se guarda', async () => {
  // Una base de una versión mayor que la que pide la app: abrirla falla de verdad, con lo guardado adentro.
  const newer = await openDB('polilingo', 2, { upgrade: (db) => void db.createObjectStore('kv') });
  await newer.put('kv', firstLesson(), 'state');
  newer.close();
  const store = await openStore();
  expect(store.persistent).toBe(false);
  await expect(store.load()).rejects.toThrow();
  await expect(store.save(initialState())).rejects.toThrow();
});
test('si abrir falla una vez, reintenta y lee lo guardado', async () => {
  await (await openStore()).save(firstLesson());
  const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
    throw new DOMException('no se pudo abrir', 'UnknownError');
  });
  expect(await (await openStore()).load()).toEqual(firstLesson());
  expect(open).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});
test('un estado guardado ilegible se aparta y no se borra', async () => {
  const bad = { schemaVersion: 1, wallet: 'x' };
  await putRaw('state', bad);
  const store = await openStore();
  expect(await store.load()).toBeNull();
  expect(store.hadCorruptState).toBe(true);
  expect(store.hadNewerState).toBe(false);
  expect(await getRaw('state-corrupt')).toEqual(bad);
  expect(await getRaw('state')).toBeUndefined();
});
test('un estado de una versión más nueva no se aparta ni se pisa', async () => {
  const newer = { ...initialState(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
  await putRaw('state', newer);
  const store = await openStore();
  expect(await store.load()).toBeNull();
  expect(store.hadNewerState).toBe(true);
  expect(store.hadCorruptState).toBe(false);
  await store.save(initialState()); // no escribe: no se pisa lo más nuevo
  expect(await getRaw('state')).toEqual(newer);
  expect(await getRaw('state-corrupt')).toBeUndefined();
});
test('un estado apartado que ahora se puede leer se restaura', async () => {
  const good = firstLesson();
  await putRaw('state-corrupt', good); // como si una versión anterior lo hubiera apartado
  const store = await openStore();
  expect(await store.load()).toEqual(good);
  expect(store.hadCorruptState).toBe(false);
  expect(await getRaw('state')).toEqual(good);
  expect(await getRaw('state-corrupt')).toBeUndefined();
});
test('con un estado nuevo ya guardado, lo apartado se sigue reintentando', async () => {
  const good = firstLesson(); // lo apartado: una lección hecha
  await putRaw('state-corrupt', good);
  await putRaw('state', initialState()); // la app ya guardó un estado nuevo, sin lecciones
  const store = await openStore();
  expect(await store.load()).toEqual(good); // el actual no tiene avance: lo apartado lo reemplaza
  expect(store.setAside).toBeNull();
  expect(await getRaw('state')).toEqual(good);
  expect(await getRaw('state-corrupt')).toBeUndefined();

  const current = { ...firstLesson(), lastBackupDay: '2026-12-21' }; // un estado actual con avance, distinto de lo apartado
  await putRaw('state-corrupt', good);
  await putRaw('state', current);
  const again = await openStore();
  expect(await again.load()).toEqual(current); // se conserva el actual
  expect(again.setAside).toEqual(good); // y lo apartado queda a la espera, donde estaba
  expect(await getRaw('state-corrupt')).toEqual(good);
  expect(await again.adoptSetAside()).toEqual(good); // lo que hace "Recuperarlo" en Yo
  expect(await getRaw('state')).toEqual(good);
  expect(await getRaw('state-corrupt')).toBeUndefined();
});
test('si llega un estado ilegible y ya hay uno apartado, se conserva el más grande en bytes', async () => {
  const small = { schemaVersion: 1, wallet: 'x' }; // 32 bytes como JSON
  const big = { schemaVersion: 1, wallet: 'x', pad: 'y'.repeat(100) }; // 141 bytes como JSON

  await putRaw('state-corrupt', small);
  await putRaw('state', big); // llega uno más grande: ocupa el lugar del apartado
  const store = await openStore();
  expect(await store.load()).toBeNull();
  expect(store.hadCorruptState).toBe(true);
  expect(await getRaw('state-corrupt')).toEqual(big);
  expect(await getRaw('state')).toBeUndefined();

  await putRaw('state', small); // llega uno más chico: el apartado se queda
  const again = await openStore();
  expect(await again.load()).toBeNull();
  expect(again.hadCorruptState).toBe(true);
  expect(await getRaw('state-corrupt')).toEqual(big);
  expect(await getRaw('state')).toBeUndefined();
});
test('lo apartado que ya se puede leer le gana a un estado ilegible más grande', async () => {
  const good = firstLesson();
  const bad = { schemaVersion: 1, wallet: 'x', pad: 'y'.repeat(JSON.stringify(good).length) }; // pesa más que lo apartado
  await putRaw('state-corrupt', good);
  await putRaw('state', bad);
  const store = await openStore();
  expect(await store.load()).toEqual(good);
  expect(store.hadCorruptState).toBe(false);
  expect(await getRaw('state')).toEqual(good);
  expect(await getRaw('state-corrupt')).toEqual(bad); // lo ilegible ocupa el lugar de lo apartado
});
test('con un estado de una versión más nueva no se toca lo apartado', async () => {
  const newer = { ...initialState(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
  const good = firstLesson(); // se puede leer, y aun así no se adopta ni se ofrece
  await putRaw('state-corrupt', good);
  await putRaw('state', newer);
  const store = await openStore();
  expect(await store.load()).toBeNull();
  expect(store.hadNewerState).toBe(true);
  expect(store.setAside).toBeNull();
  expect(await getRaw('state')).toEqual(newer);
  expect(await getRaw('state-corrupt')).toEqual(good);
});
test('persistent dice lo que respondió el navegador', async () => {
  for (const granted of [true, false]) {
    vi.stubGlobal('navigator', { storage: { persist: async () => granted } });
    expect((await openStore()).persistent).toBe(granted);
  }
  vi.unstubAllGlobals();
});
test('persistent es falso si persist no existe o falla', async () => {
  for (const storage of [undefined, {}, { persist: () => Promise.reject(new Error('sin permiso')) }]) {
    vi.stubGlobal('navigator', { storage });
    expect((await openStore()).persistent).toBe(false);
  }
  vi.unstubAllGlobals();
});

// Dos ventanas sobre la misma base. Cada guardado sube la revisión; la que quedó atrás no escribe.
const openWindow = async () => {
  const store = await openStore();
  await store.load();
  store.accept!();
  return store;
};
const backedUp = (day: string): AppState => ({ ...firstLesson(), lastBackupDay: day });
test('con dos ventanas, la que quedó atrás no escribe encima hasta que toma lo de la otra', async () => {
  const [a, b] = [await openWindow(), await openWindow()];
  await b.save(firstLesson());
  await expect(a.save(initialState())).rejects.toBeInstanceOf(StaleSaveError);
  expect(await getRaw('state')).toEqual(firstLesson());
  expect(await a.load()).toEqual(firstLesson());
  await expect(a.save(initialState())).rejects.toBeInstanceOf(StaleSaveError); // leer no es tomar
  a.accept!();
  await a.save(backedUp('2026-12-22'));
  expect(await getRaw('state')).toEqual(backedUp('2026-12-22'));
});
test('un guardado pedido antes de tomar lo leído no pisa lo que la lectura encontró', async () => {
  const [a, b] = [await openWindow(), await openWindow()];
  await b.save(firstLesson());
  const reading = a.load();
  const early = a.save(initialState()); // se pidió con lo de antes en la memoria
  const rejected = expect(early).rejects.toBeInstanceOf(StaleSaveError);
  await reading;
  a.accept!();
  await rejected;
  expect(await getRaw('state')).toEqual(firstLesson());
});
test('dos guardados seguidos de la misma ventana, sin esperar, entran los dos', async () => {
  const a = await openWindow();
  await Promise.all([a.save(firstLesson()), a.save(backedUp('2026-12-22'))]);
  expect(await getRaw('state')).toEqual(backedUp('2026-12-22'));
  expect(await getRaw('revision')).toBe(2);
});
test('un avance guardado sin revisión vale 0', async () => {
  await putRaw('state', firstLesson());
  const a = await openWindow();
  await a.save(backedUp('2026-12-22'));
  expect(await getRaw('revision')).toBe(1);
});
test('lo apartado no se adopta encima de una versión más nueva', async () => {
  await putRaw('state-corrupt', firstLesson());
  await putRaw('state', backedUp('2026-12-22'));
  const a = await openWindow();
  const newer = { ...initialState(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
  await putRaw('state', newer);
  expect(await a.adoptSetAside()).toBeNull();
  expect(await getRaw('state')).toEqual(newer);
});

test('una etapa saltada es avance: lo apartado no la reemplaza', async () => {
  const good = firstLesson(),
    current = { ...initialState(), progress: { lessons: {}, skippedStages: [1] } };
  await putRaw('state-corrupt', good);
  await putRaw('state', current);
  const store = await openStore();
  expect(await store.load()).toEqual(current);
  expect(store.setAside).toEqual(good);
});
