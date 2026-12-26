// A dónde lleva "Continuar": la Casa y Aprender siguen la misma regla.
import { nextLesson } from '../engine/progress';
import { isTest } from '../engine/session';
import { routeOf } from './components/SessionPlayer';
import type { Route } from './router';
import { useApp } from './store';

/**
 * La lección a medias, que se retoma, o si no la primera abierta; null si no queda ninguna. El repaso y las pruebas
 * guardados no son lecciones del contenido: no cuentan.
 */
export function useNextLesson(): string | null {
  const { state, content } = useApp();
  const saved = state.activeSession?.lessonId;
  const inCourse = content.units.some((unit) => unit.lessons.some((lesson) => lesson.id === saved));
  return saved && inCourse ? saved : nextLesson(content.course, content.units, state.progress);
}

/** Lo que ofrece el botón principal: la prueba guardada, que va primero, o la lección. Null si no queda nada. */
export function useNextStep(): { label: string; route: Route } | null {
  const { activeSession } = useApp().state;
  const lessonId = useNextLesson();
  if (isTest(activeSession)) return { label: 'Seguir la prueba', route: routeOf(activeSession) };
  return lessonId === null ? null : { label: 'Continuar', route: { name: 'lesson', lessonId } };
}
