import { expect, test, vi } from 'vitest';
import { memoryStore, type Store } from '../storage/db';
import { initialState } from '../storage/state';
import { playFirstLesson } from '../test/helpers';
import { startFrom } from './store';

test('lo guardado es el estado de partida', async () => {
  const store = memoryStore();
  const saved = playFirstLesson();
  await store.save(saved);
  expect(await startFrom(store)).toEqual({ store, initial: saved });
  expect((await startFrom(memoryStore())).initial).toEqual(initialState());
});

test('si leer falla al arrancar, parte de cero y nunca escribe encima', async () => {
  const save = vi.fn(async () => {});
  const broken: Store = { ...memoryStore(), load: () => Promise.reject(new Error('sin espacio')), save };
  const { store, initial } = await startFrom(broken);
  expect(initial).toEqual(initialState());
  await expect(store.save(initial)).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});
