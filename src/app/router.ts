// Rutas por hash: funcionan en una carpeta publicada sin configurar el servidor y sin conexión.
import { useSyncExternalStore } from 'react';
import type { Content } from '../content/schema';
import { nextLesson } from '../engine/progress';
import type { AppState } from '../storage/state';
import { canReview } from './reducer';

const GAMES = ['match', 'hidden', 'wheel'] as const;
export type GameId = (typeof GAMES)[number];

export type Route =
  | { name: 'home' } // la Casa: el inicio
  | { name: 'learn' }
  | { name: 'lesson'; lessonId: string }
  | { name: 'review' }
  | { name: 'result' }
  | { name: 'me' }
  | { name: 'welcome' }
  | { name: 'voiceTest' }
  | { name: 'stageTest'; stage: number }
  | { name: 'placement' }
  | { name: 'games' }
  | { name: 'game'; game: GameId };

const PATHS = {
  home: '#/',
  learn: '#/aprender',
  review: '#/repaso',
  result: '#/resultado',
  me: '#/yo',
  welcome: '#/bienvenida',
  voiceTest: '#/prueba-voz',
  placement: '#/nivel',
  games: '#/juegos',
} as const;
const LESSON = '#/leccion/';
const STAGE_TEST = '#/prueba/';
const STAGE_NUMBER = /^[1-8]$/;
const GAME = '#/juegos/';
const isScreen = (name: string): name is keyof typeof PATHS => name in PATHS;

export function parseRoute(hash: string): Route {
  if (hash.startsWith(LESSON) && hash.length > LESSON.length) {
    return { name: 'lesson', lessonId: hash.slice(LESSON.length) };
  }
  if (hash.startsWith(STAGE_TEST) && STAGE_NUMBER.test(hash.slice(STAGE_TEST.length))) {
    return { name: 'stageTest', stage: Number(hash.slice(STAGE_TEST.length)) };
  }
  if (hash.startsWith(GAME)) {
    const game = GAMES.find((id) => id === hash.slice(GAME.length));
    return game ? { name: 'game', game } : { name: 'games' };
  }
  const screen = Object.keys(PATHS)
    .filter(isScreen)
    .find((name) => PATHS[name] === hash);
  return { name: screen ?? 'home' };
}

export function routeHref(route: Route): string {
  if (route.name === 'lesson') return `${LESSON}${route.lessonId}`;
  if (route.name === 'game') return `${GAME}${route.game}`;
  return route.name === 'stageTest' ? `${STAGE_TEST}${route.stage}` : PATHS[route.name];
}

/** A dónde ir a estudiar para ganar movimientos: la lección que sigue; sin ella, el repaso; sin él, Aprender. */
export function nextStudyRoute(state: AppState, content: Content, today: string): Route {
  // Una lección a medias se retoma. El repaso guardado no es una lección del contenido.
  const saved = state.activeSession?.lessonId;
  const inCourse = content.units.some((unit) => unit.lessons.some((lesson) => lesson.id === saved));
  const lessonId = saved && inCourse ? saved : nextLesson(content.course, content.units, state.progress);
  if (lessonId) return { name: 'lesson', lessonId };
  return { name: canReview(state.memory, content, today) ? 'review' : 'learn' };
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
