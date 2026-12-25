// Una lección: las notas del principio y después sus ejercicios.
import { useEffect, useRef, useState } from 'react';
import { lessonStatus } from '../../engine/progress';
import { now, today } from '../clock';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NoteCard } from '../components/NoteCard';
import { SessionPlayer, sessionSeed, useLeaveWhenOver } from '../components/SessionPlayer';
import { REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { useApp } from '../store';

// Cuánto ignora los toques la pregunta recién aparecida: un doble toque en el mapa la abre y la toca.
const DISCARD_IGNORE_TAPS_MS = 500;

export function Lesson({ lessonId }: { lessonId: string }) {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const lesson = content.units.flatMap((unit) => unit.lessons).find(({ id }) => id === lessonId);
  const playable =
    lesson !== undefined && lessonStatus(content.course, content.units, state.progress, lessonId) !== 'locked';
  const session = state.activeSession?.lessonId === lessonId ? state.activeSession : null;
  const [notesSeen, setNotesSeen] = useState(0);
  useLeaveWhenOver(lessonId);

  // Otra lección o un repaso a medias: empezar esta se lo haría perder.
  const other = state.activeSession;
  const wouldLose =
    playable && other !== null && other.lessonId !== lessonId && other.cursor > 0 && other.phase !== 'done';
  // Uno respondido entero que no alcanzó a cerrarse (la app se cerró justo ahí) no está a medias: falta cobrarlo.
  const unpaid = other?.phase === 'done';
  // Se le pregunta solo si ya estaba así al entrar, y hasta que ella elige.
  const [asking, setAsking] = useState(wouldLose);

  // Qué hacer al entrar se decide una sola vez; mientras ella no elija, todavía no.
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || (asking && wouldLose)) return;
    entered.current = true;
    if (!playable) navigate({ name: 'learn' }, { replace: true });
    // Con su sesión guardada la retoma; si no, empieza una, que reemplaza la que haya.
    else if (!session) {
      // Se cobra antes de reemplazarlo, y sin pasar por el resultado: ella pidió la otra.
      if (unpaid) dispatch({ type: 'sessionFinished', today: today() });
      dispatch({ type: 'lessonStarted', lessonId, seed: sessionSeed(), now: now() });
    }
  }, [asking, wouldLose, playable, session, unpaid, lessonId, dispatch, navigate]);

  if (asking && wouldLose) {
    // Se reemplaza la entrada: "atrás" no vuelve a la que no quiso empezar.
    const resume = () =>
      navigate(other.lessonId === REVIEW_ID ? { name: 'review' } : { name: 'lesson', lessonId: other.lessonId }, {
        replace: true,
      });
    return (
      <ConfirmDialog
        question="Tienes una lección a medias. Si partes otra, se pierde."
        cancelLabel="Seguir la que tenía"
        confirmLabel="Empezar la otra"
        cancelFirst
        ignoreTapsMs={DISCARD_IGNORE_TAPS_MS}
        onCancel={resume}
        onConfirm={() => setAsking(false)}
      />
    );
  }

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
