// Una lección: las notas del principio y después sus ejercicios.
import { useEffect, useRef, useState } from 'react';
import { lessonStatus } from '../../engine/progress';
import { now } from '../clock';
import { Button } from '../components/Button';
import { NoteCard } from '../components/NoteCard';
import { SessionPlayer, sessionSeed, useLeaveWhenOver } from '../components/SessionPlayer';
import { useRoute } from '../router';
import { useApp } from '../store';

export function Lesson({ lessonId }: { lessonId: string }) {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const lesson = content.units.flatMap((unit) => unit.lessons).find(({ id }) => id === lessonId);
  const playable =
    lesson !== undefined && lessonStatus(content.course, content.units, state.progress, lessonId) !== 'locked';
  const session = state.activeSession?.lessonId === lessonId ? state.activeSession : null;
  const [notesSeen, setNotesSeen] = useState(0);
  useLeaveWhenOver(lessonId);

  // Qué hacer al entrar se decide una sola vez.
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current) return;
    entered.current = true;
    if (!playable) navigate({ name: 'learn' }, { replace: true });
    // Con su sesión guardada la retoma; si no, empieza una, que reemplaza la que haya.
    else if (!session) dispatch({ type: 'lessonStarted', lessonId, seed: sessionSeed(), now: now() });
  }, [playable, session, lessonId, dispatch, navigate]);

  // Hasta que la sesión es la suya no hay nada que jugar: la que haya es de otra.
  if (!playable || !session) return null;

  // Las notas van antes del primer ejercicio; una lección ya empezada no las repite.
  const atStart = session.phase === 'main' && session.cursor === 0;
  const notes = content.units.flatMap((unit) => unit.notes);
  const noteId = atStart ? lesson.noteIds[notesSeen] : undefined;
  const note = notes.find(({ id }) => id === noteId);

  return (
    <main className="screen">
      {note ? (
        <>
          <NoteCard note={note} />
          <Button primary onClick={() => setNotesSeen(notesSeen + 1)}>
            Entendido
          </Button>
        </>
      ) : (
        <SessionPlayer />
      )}
    </main>
  );
}
