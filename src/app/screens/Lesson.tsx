// Una lección: las notas del principio y después sus ejercicios.
import { useEffect, useRef, useState } from 'react';
import { lessonStatus } from '../../engine/progress';
import { isTest } from '../../engine/session';
import { now, today } from '../clock';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NoteCard } from '../components/NoteCard';
import {
  DISCARD_IGNORE_TAPS_MS,
  finishAction,
  routeOf,
  SessionPlayer,
  sessionSeed,
  useLeaveWhenOver,
} from '../components/SessionPlayer';
import { useRoute } from '../router';
import { lessonHasAudio } from '../stage-audio';
import { useApp } from '../store';

export function Lesson({ lessonId }: { lessonId: string }) {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const lessonUnit = content.units.find(({ lessons }) => lessons.some(({ id }) => id === lessonId));
  const lesson = lessonUnit?.lessons.find(({ id }) => id === lessonId);
  const stage = lessonUnit?.stage;
  const playable =
    lesson !== undefined && lessonStatus(content.course, content.units, state.progress, lessonId) !== 'locked';
  const session = state.activeSession?.lessonId === lessonId ? state.activeSession : null;
  const [notesSeen, setNotesSeen] = useState(0);
  useLeaveWhenOver(session !== null);

  // Otra lección, un repaso o una prueba a medias: empezar esta se lo haría perder.
  const other = state.activeSession;
  const wouldLose =
    playable && other !== null && other.lessonId !== lessonId && other.cursor > 0 && other.phase !== 'done';
  // Uno respondido entero que no alcanzó a cerrarse (la app se cerró justo ahí) no está a medias: falta cobrarlo.
  const unpaid = other?.phase === 'done' ? other : null;
  // Se le pregunta solo si ya estaba así al entrar, y hasta que ella elige.
  const [asking, setAsking] = useState(wouldLose);

  // Va antes del efecto de entrada, y se pone en cada montaje: StrictMode monta dos veces.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Qué hacer al entrar se decide una sola vez; mientras ella no elija, todavía no.
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || (asking && wouldLose)) return;
    entered.current = true;
    if (!playable) navigate({ name: 'learn' }, { replace: true });
    // Con su sesión guardada la retoma; si no, empieza una, que reemplaza la que haya.
    else if (!session) {
      // Se cobra antes de reemplazarlo, y sin pasar por el resultado: ella pidió la otra.
      if (unpaid) dispatch(finishAction(unpaid, today(), now()));
      const start = (audio: boolean) =>
        dispatch({ type: 'lessonStarted', lessonId, seed: sessionSeed(), now: now(), audio });
      // Sin conexión hay que mirar primero qué hay guardado. Si ella sale mientras tanto, no se empieza nada.
      const audio = lessonHasAudio(stage!); // jugable: está en una unidad
      if (audio === true) start(audio);
      else void audio.then((known) => mounted.current && start(known));
    }
  }, [asking, wouldLose, playable, session, unpaid, lessonId, stage, dispatch, navigate]);

  if (asking && wouldLose) {
    // Se reemplaza la entrada: "atrás" no vuelve a la que no quiso empezar.
    const resume = () => navigate(routeOf(other), { replace: true });
    return (
      <ConfirmDialog
        question={
          isTest(other)
            ? 'Tienes una prueba a medias. Si partes otra cosa, se pierde.'
            : 'Tienes una lección a medias. Si partes otra, se pierde.'
        }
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
          <div className="dock check-dock">
            <Button primary onClick={() => setNotesSeen(notesSeen + 1)}>
              Entendido
            </Button>
          </div>
        </>
      ) : (
        <SessionPlayer />
      )}
    </main>
  );
}
