// El estado en IndexedDB. Lo guardado que no se puede leer se aparta en otra clave: no se borra ni se pisa.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { migrate, StateError, type AppState } from './state';

export interface Store {
  load(): Promise<AppState | null>;
  save(s: AppState): Promise<void>;
  persistent: boolean;
  memoryOnly?: boolean; // sin IndexedDB: recargar pierde lo guardado
  hadCorruptState: boolean;
  hadNewerState: boolean;
  setAside: AppState | null; // tras load(): lo apartado que ya se puede leer y no se adoptó solo
  adoptSetAside(): Promise<AppState | null>;
}

const DB_NAME = 'polilingo';
const KV = 'kv';
const STATE = 'state';
const ASIDE = 'state-corrupt';
// Lo que se espera antes de cada reintento de abrir la base.
const RETRY_MS = [200, 800];

interface Schema extends DBSchema {
  kv: { key: typeof STATE | typeof ASIDE; value: unknown };
}

export async function openStore(): Promise<Store> {
  for (let attempt = 0; ; attempt += 1) {
    let db: IDBPDatabase<Schema>;
    try {
      db = await openDB<Schema>(DB_NAME, 1, {
        upgrade: (opened) => {
          opened.createObjectStore(KV);
        },
      });
    } catch (error) {
      if (attempt === RETRY_MS.length) return unopenedStore(error);
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]));
      continue;
    }
    return diskStore(db, await askPersistence());
  }
}

/**
 * Cuando la base no se deja abrir. Lo guardado puede seguir ahí, así que no se da por vacía: ni se lee ni se escribe,
 * y `startFrom` la trata como un avance que no se pudo leer.
 */
function unopenedStore(cause: unknown): Store {
  const fail = () => Promise.reject(new Error('No se pudo abrir lo guardado', { cause }));
  return { ...memoryStore(), load: fail, save: fail };
}

/** Sin disco: el estado dura lo que dure la app abierta. */
export function memoryStore(): Store {
  let saved: AppState | null = null;
  return {
    load: async () => saved,
    save: async (state) => {
      saved = state;
    },
    persistent: false,
    memoryOnly: true,
    hadCorruptState: false,
    hadNewerState: false,
    setAside: null,
    adoptSetAside: async () => null,
  };
}

/** Pide al navegador que no borre lo guardado cuando le falte espacio. */
async function askPersistence(): Promise<boolean> {
  try {
    // Los tipos la dan por segura, pero no está en todos los navegadores.
    const storage: Partial<StorageManager> | undefined = navigator.storage;
    return (await storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

function diskStore(db: IDBPDatabase<Schema>, persistent: boolean): Store {
  const store: Store = {
    persistent,
    hadCorruptState: false,
    hadNewerState: false,
    setAside: null,

    async load() {
      // Una sola transacción: se hacen todos los cambios o ninguno.
      const tx = db.transaction(KV, 'readwrite');
      const saved = await tx.store.get(STATE);
      const apart = await tx.store.get(ASIDE);
      const current = read(saved);
      store.hadCorruptState = false;
      store.hadNewerState = current === 'newer';
      store.setAside = null;
      // De una versión más nueva: no se toca nada.
      if (current === 'newer') return null;

      const recovered = read(apart);
      const writes: Promise<unknown>[] = [];
      let result: AppState | null = null;
      if (typeof recovered === 'object' && !(typeof current === 'object' && hasProgress(current))) {
        // Lo apartado ya se puede leer y el estado actual no tiene nada que perder: toma su lugar.
        result = recovered;
        writes.push(tx.store.put(recovered, STATE));
        writes.push(current === 'corrupt' ? tx.store.put(saved, ASIDE) : tx.store.delete(ASIDE));
      } else if (current === 'corrupt') {
        // No caben los dos ilegibles: se queda el más grande, que es el que más avance guarda.
        if (apart === undefined || bytes(saved) > bytes(apart)) writes.push(tx.store.put(saved, ASIDE));
        writes.push(tx.store.delete(STATE));
        store.hadCorruptState = true;
      } else {
        result = current ?? null;
        if (typeof recovered === 'object') store.setAside = recovered;
      }
      await Promise.all([...writes, tx.done]);
      return result;
    },

    async save(state) {
      // Guardar encima de una versión más nueva la perdería.
      if (store.hadNewerState) return;
      await db.put(KV, state, STATE);
    },

    async adoptSetAside() {
      if (!store.setAside) return null;
      const tx = db.transaction(KV, 'readwrite');
      const recovered = read(await tx.store.get(ASIDE));
      if (typeof recovered !== 'object') return null;
      await Promise.all([tx.store.put(recovered, STATE), tx.store.delete(ASIDE), tx.done]);
      store.setAside = null;
      return recovered;
    },
  };
  return store;
}

/** Lo guardado, si se puede leer; si no, por qué. `undefined` si no hay nada. */
function read(raw: unknown): AppState | StateError['reason'] | undefined {
  if (raw === undefined) return undefined;
  try {
    return migrate(raw);
  } catch (error) {
    if (error instanceof StateError) return error.reason;
    throw error;
  }
}

function hasProgress(state: AppState): boolean {
  return Object.keys(state.progress.lessons).length > 0;
}

function bytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}
