// Lo que las pruebas de punta a punta leen y hacen con la app. Solo se monta con `?debug=1` (main.tsx).
import { useLayoutEffect } from 'react';
import type { Exercise } from '../engine/exercises';
import { current } from '../engine/session';
import type { AppState } from '../storage/state';
import { useApp } from './store';

interface DebugApi {
  state(): AppState;
  currentExercise(): Exercise | null;
  finishOnboarding(): void;
}

declare global {
  interface Window {
    __polilingo?: DebugApi;
  }
}

export function DebugBridge(): null {
  const { state, dispatch } = useApp();

  // Con `useLayoutEffect` lo expuesto cambia junto con la pantalla: nunca queda un paso atrás de lo que se ve.
  useLayoutEffect(() => {
    window.__polilingo = {
      state: () => state,
      currentExercise: () => (state.activeSession ? current(state.activeSession) : null),
      finishOnboarding: () => dispatch({ type: 'settingsChanged', patch: { onboarded: true } }),
    };
  }, [state, dispatch]);

  return null;
}
