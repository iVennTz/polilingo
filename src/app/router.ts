// Rutas por hash: funcionan en una carpeta publicada sin configurar el servidor y sin conexión.
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'learn' }
  | { name: 'lesson'; lessonId: string }
  | { name: 'review' }
  | { name: 'result' }
  | { name: 'me' }
  | { name: 'welcome' }
  | { name: 'voiceTest' };

const PATHS = {
  learn: '#/',
  review: '#/repaso',
  result: '#/resultado',
  me: '#/yo',
  welcome: '#/bienvenida',
  voiceTest: '#/prueba-voz',
} as const;
const LESSON = '#/leccion/';
const isScreen = (name: string): name is keyof typeof PATHS => name in PATHS;

export function parseRoute(hash: string): Route {
  if (hash.startsWith(LESSON) && hash.length > LESSON.length) {
    return { name: 'lesson', lessonId: hash.slice(LESSON.length) };
  }
  const screen = Object.keys(PATHS)
    .filter(isScreen)
    .find((name) => PATHS[name] === hash);
  return { name: screen ?? 'learn' };
}

export function routeHref(route: Route): string {
  return route.name === 'lesson' ? `${LESSON}${route.lessonId}` : PATHS[route.name];
}

/** Con `replace`, la ruta nueva ocupa la entrada actual del historial. */
function navigate(route: Route, opts?: { replace?: boolean }): void {
  if (opts?.replace) location.replace(routeHref(route));
  else location.hash = routeHref(route);
}

function subscribe(changed: () => void): () => void {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
}

export function useRoute(): [Route, (r: Route, opts?: { replace?: boolean }) => void] {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return [parseRoute(hash), navigate];
}
