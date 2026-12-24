// El estado de la app para React y su guardado.
import { createContext, use, useEffect, useState, useSyncExternalStore } from 'react';
import type { Content } from '../content/schema';
import { StaleSaveError, type Store } from '../storage/db';
import { initialState, type AppState } from '../storage/state';
import { afterSync, now, phoneNow, syncClock, today } from './clock';
import { reduce, replay, type Action } from './reducer';

/** Lo que cambia mientras la app está abierta. Cada cambio deja un objeto nuevo. */
interface Snapshot {
  state: AppState;
  saveFailed: boolean;
  persistent: boolean;
  hadCorruptState: boolean;
  hadNewerState: boolean;
  setAside: AppState | null;
  unread: boolean; // la última relectura falló: no se sabe qué hay guardado
}

/** El almacén con el que arranca la app. `readFailed`: no se pudo leer al arrancar, así que no escribe. */
type OpenedStore = Store & { readFailed?: boolean };

const refuseToSave = () => Promise.reject(new Error('Lo guardado no se pudo leer: no se escribe encima'));

/**
 * El estado de partida. Si leer lo guardado falla, la app parte de cero con un almacén que no escribe: guardar encima
 * de lo que no se pudo leer lo perdería.
 */
export async function startFrom(store: Store): Promise<{ store: OpenedStore; initial: AppState }> {
  try {
    const saved = await store.load();
    store.accept?.();
    return { store, initial: saved ?? initialState() };
  } catch {
    return { store: { ...store, save: refuseToSave, readFailed: true }, initial: initialState() };
  }
}

// Vive fuera de React: así cada acción parte del estado que dejó la anterior y se guarda una sola vez.
function createApp(store: OpenedStore, content: Content, initial: AppState) {
  let snapshot: Snapshot = {
    state: initial,
    saveFailed: false,
    persistent: store.persistent,
    // Se lee al arrancar: la siguiente relectura lo deja en falso.
    hadCorruptState: store.hadCorruptState,
    hadNewerState: store.hadNewerState,
    setAside: store.setAside,
    unread: false,
  };
  const listeners = new Set<() => void>();
  let dispatched = 0;
  let writeFailed = false; // el último guardado falló: lo guardado quedó atrás
  let unsaved = false; // se jugó sin poder guardar: manda lo que está en la memoria
  // Las acciones que aún no están en el disco, por si hay que volver a hacerlas sobre lo que guardó otra ventana.
  let pending: { n: number; action: Action; before: AppState; after: AppState }[] = [];
  let count = 0;
  let catchingUp = false;

  function set(patch: Partial<Snapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }

  function dispatch(action: Action) {
    apply(action);
    // La racha de un avance recuperado es la del día en que se guardó: se vuelve a calcular hoy.
    if (action.type === 'imported') apply({ type: 'appOpened', today: today(), now: now() });
  }

  function apply(action: Action) {
    // Respaldar no cambia el avance: no deja viejo lo que se esté leyendo ni, sin poder releer, le gana después.
    const backup = action.type === 'backupExported';
    if (!backup) dispatched += 1;
    // Junto a la hora corregida va la del teléfono: sin ella, corregir la fecha vencería una lección a medias.
    const timed = 'now' in action ? { phoneNow: phoneNow(), ...action } : action;
    const before = snapshot.state;
    const state = reduce(before, timed, content);
    if (state !== before) {
      pending.push({ n: ++count, action: timed, before, after: state });
      set({ state });
    } else if (action.type !== 'appOpened' || !(writeFailed || unsaved || snapshot.unread)) {
      // Sin cambios no se escribe, salvo al volver a la app con algo sin guardar o sin poder releer (se avisa abajo).
      return;
    }
    if (store.hadNewerState) return;
    // Sin saber qué hay guardado no se escribe encima, y se avisa que no se está guardando.
    if (!snapshot.unread) save(state);
    else {
      // Ni abrir la app ni respaldar es jugar: por eso la memoria no le gana después a lo que haya guardado.
      unsaved ||= action.type !== 'appOpened' && !backup;
      set({ saveFailed: true });
    }
  }

  // Cada guardado lleva el estado completo: uno que sale bien cubre los que fallaron antes.
  function save(state: AppState) {
    void write(state).catch((error: unknown) => {
      if (error instanceof StaleSaveError) void catchUp();
      else written(true);
    });
  }

  async function write(state: AppState) {
    unsaved = false; // va la memoria entera
    const upTo = count;
    await store.save(state);
    pending = pending.filter(({ n }) => n > upTo);
    written(false);
  }

  function written(failed: boolean) {
    writeFailed = failed;
    set({ saveFailed: failed });
  }

  /**
   * Otra ventana guardó después de lo que aquí se leyó: se relee, se vuelve a hacer encima lo que no se guardó y se
   * guarda. Es un solo intento; si vuelve a fallar se avisa, y lo retoma la próxima acción o la vuelta a la app.
   */
  async function catchUp() {
    if (catchingUp) return; // la que está en curso se lleva todo lo pendiente
    catchingUp = true;
    try {
      const saved = await store.load();
      if (store.hadNewerState) {
        set({ hadNewerState: true });
        return;
      }
      // Sin nada legible guardado, la memoria es lo mejor que hay.
      const state = saved
        ? pending.reduce((merged, p) => replay(merged, p.action, p.before, p.after, content), saved)
        : snapshot.state;
      store.accept?.();
      set({ state, unread: false, setAside: store.setAside });
      await write(state);
    } catch (error) {
      if (!(error instanceof StaleSaveError)) set({ unread: true });
      written(true);
    } finally {
      catchingUp = false;
    }
  }

  /** Toma lo que haya guardado, por si otra ventana avanzó. */
  async function reread() {
    // Con un guardado fallido, lo guardado quedó atrás y pisaría lo ganado: no hay para qué releer. Salvo que además
    // haya fallado la relectura: hasta que una salga bien no se escribe. Lo leído entonces tampoco se toma (abajo).
    if (writeFailed && !snapshot.unread) return;
    const before = dispatched;
    const backupDay = snapshot.state.lastBackupDay;
    let saved: AppState | null;
    try {
      saved = await store.load();
    } catch {
      set({ unread: true });
      return;
    }
    set({ unread: false, hadNewerState: store.hadNewerState, setAside: store.setAside });
    // Si algo pasó mientras se leía, lo leído ya es viejo. Lo jugado sin poder guardar tampoco se cambia por ello. Sin
    // tomarlo, el próximo guardado nota que lo guardado cambió y junta las dos cosas.
    if (saved && dispatched === before && !writeFailed && !unsaved && !catchingUp) {
      store.accept?.();
      // Un respaldo hecho mientras se leía no está en lo leído: se le anota.
      const { lastBackupDay } = snapshot.state;
      const backedUp = lastBackupDay !== backupDay;
      const state = backedUp ? { ...saved, lastBackupDay } : saved;
      set({ state });
      // Lo anotado recién se guarda. Y si había un aviso de que no se guardaba, el guardado que sale bien lo quita.
      if (backedUp || snapshot.saveFailed) save(state);
    }
  }

  /** La app volvió a la vista: relee lo guardado y revisa el día. */
  async function resume() {
    const synced = syncClock();
    await reread();
    await afterSync(synced, () => dispatch({ type: 'appOpened', today: today(), now: now() }));
  }

  return {
    content,
    readFailed: store.readFailed === true,
    memoryOnly: store.memoryOnly === true,
    dispatch,
    resume,
    /** Al arrancar no hace falta releer: el estado se acaba de cargar. */
    start: () => afterSync(syncClock(), () => dispatch({ type: 'appOpened', today: today(), now: now() })),
    adoptSetAside: async () => {
      const state = await store.adoptSetAside();
      if (!state) return;
      dispatch({ type: 'imported', state });
      set({ setAside: null });
    },
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const AppContext = createContext<ReturnType<typeof createApp> | null>(null);

function useController() {
  const app = use(AppContext);
  if (!app) throw new Error('Falta AppProvider');
  return app;
}

export function AppProvider(props: {
  store: OpenedStore;
  content: Content;
  initial: AppState;
  children: React.ReactNode;
}) {
  const [app] = useState(() => createApp(props.store, props.content, props.initial));

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void app.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [app]);

  return <AppContext value={app}>{props.children}</AppContext>;
}

/** La revisión del día al arrancar. La monta `main.tsx`, no las pruebas de pantalla. */
export function OpenOnStart() {
  const app = useController();
  useEffect(() => {
    void app.start();
  }, [app]);
  return null;
}

/**
 * El día de hoy para lo que se dibuja. Una llamada suelta a `today()` la memoriza el React Compiler; esto se vuelve a
 * leer con cada cambio del estado, que es lo que pasa al volver a la app otro día.
 */
export function useToday(): string {
  return useSyncExternalStore(useController().subscribe, today);
}

export function useApp(): Snapshot & {
  unreadable: boolean; // lo guardado no se pudo leer o es de una versión más nueva: aquí no se puede escribir
  unsavedProgress: boolean; // puede haber avance que solo está en memoria: recargar la página lo perdería
  readFailed: boolean; // al arrancar no se pudo leer lo guardado: hay que cerrar la app y abrirla de nuevo
  content: Content;
  dispatch: (a: Action) => void;
  adoptSetAside: () => Promise<void>; // recupera el avance apartado, si lo hay
} {
  const app = useController();
  const snapshot = useSyncExternalStore(app.subscribe, app.getSnapshot);
  const unreadable = app.readFailed || snapshot.unread || snapshot.hadNewerState;
  // `saveFailed` cubre también lo jugado sin poder releer, que sigue sin guardarse aunque la relectura ya salga bien.
  const unsavedProgress = snapshot.saveFailed || snapshot.unread || app.memoryOnly;
  return {
    ...snapshot,
    unreadable,
    unsavedProgress,
    readFailed: app.readFailed,
    content: app.content,
    dispatch: app.dispatch,
    adoptSetAside: app.adoptSetAside,
  };
}
