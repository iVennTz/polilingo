// El repaso del día: el reproductor, sin notas.
import { useEffect, useRef } from 'react';
import { now, today } from '../clock';
import { SessionPlayer, sessionSeed, useLeaveWhenOver } from '../components/SessionPlayer';
import { canReview, hasSavedLesson, REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { useApp } from '../store';

export function Review() {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const mine = state.activeSession?.lessonId === REVIEW_ID;
  useLeaveWhenOver(REVIEW_ID);

  // Qué hacer al entrar se decide una sola vez. Con un repaso guardado lo retoma.
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current) return;
    entered.current = true;
    if (mine) return;
    const day = today();
    // Una lección a medias no se pisa con un repaso.
    if (hasSavedLesson(state) || !canReview(state.memory, content, day)) navigate({ name: 'learn' }, { replace: true });
    else dispatch({ type: 'reviewStarted', seed: sessionSeed(), now: now(), today: day });
  }, [mine, state, content, dispatch, navigate]);

  if (!mine) return null;

  return (
    <main className="screen">
      <SessionPlayer />
    </main>
  );
}
