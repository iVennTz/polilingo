// Juega la sesión activa. Lo usan la lección y el repaso.
import { useEffect, useId, useRef, useState } from 'react';
import { buildLexicon } from '../../engine/check';
import { current, type Outcome } from '../../engine/session';
import { today } from '../clock';
import { ExerciseView, hasView } from '../exercises/ExerciseView';
import { REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { useApp } from '../store';
import { Button } from './Button';
import { ProgressBar } from './ProgressBar';

/** La semilla de una sesión nueva: la de `?seed=N`, que fija el azar, o la hora. */
export function sessionSeed(search = location.search): number {
  const given = new URLSearchParams(search).get('seed');
  return given && Number.isSafeInteger(Number(given)) ? Number(given) : Date.now();
}

/**
 * La salida de una lección o de un repaso: cuando la sesión activa deja de ser la suya, va al resultado o, si no hay
 * ninguno, a Aprender.
 */
export function useLeaveWhenOver(lessonId: string): void {
  const { state } = useApp();
  const [, navigate] = useRoute();
  const mine = state.activeSession?.lessonId === lessonId;
  const hasResult = state.lastResult !== null;
  const had = useRef(false); // antes de tener su sesión no hay de dónde salir

  useEffect(() => {
    if (mine) had.current = true;
    else if (had.current) navigate({ name: hasResult ? 'result' : 'learn' }, { replace: true });
  }, [mine, hasResult, navigate]);
}

export function SessionPlayer() {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const session = state.activeSession;
  const exercise = session ? current(session) : null;
  // Cada presentación monta el ejercicio de nuevo: si ella falla el último pendiente, el que sigue es el mismo.
  const [presented, setPresented] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [lexicons] = useState(() => ({
    it: buildLexicon(content.units, 'it'),
    es: buildLexicon(content.units, 'es'),
  }));

  // Provisional hasta la tarea 1.13: lo que todavía no tiene componente se omite.
  const skipped = exercise && !hasView(exercise) ? exercise.id : null;
  useEffect(() => {
    if (skipped !== null) dispatch({ type: 'answered', exerciseId: skipped, outcome: 'skipped' });
  }, [skipped, dispatch]);

  const finished = session?.phase === 'done';
  useEffect(() => {
    if (finished) dispatch({ type: 'sessionFinished', today: today() });
  }, [finished, dispatch]);

  if (!session || !exercise) return null;

  const total = session.queue.length;
  const note = content.units.flatMap((unit) => unit.notes).find(({ id }) => id === exercise.noteId);
  const word =
    exercise.kind === 'choose' || exercise.kind === 'fill' || exercise.kind === 'listenChoose'
      ? content.units.flatMap((unit) => unit.words).find(({ id }) => id === exercise.itemId)
      : undefined;
  // Solo "escribir" del italiano al español se responde en español.
  const answeredInSpanish = exercise.kind === 'write' && exercise.direction === 'it-es';
  const review = session.lessonId === REVIEW_ID;

  function done(exerciseId: string, outcome: Outcome) {
    setPresented(presented + 1);
    dispatch({ type: 'answered', exerciseId, outcome });
  }

  function leave() {
    setLeaving(false);
    // El repaso se descarta y la regla de salida lleva a Aprender. La lección queda guardada, y su entrada del historial
    // se reemplaza: volver "atrás" a ella empezaría la lección de nuevo, encima de la que esté a medias.
    if (review) dispatch({ type: 'sessionAbandoned' });
    else navigate({ name: 'learn' }, { replace: true });
  }

  return (
    <>
      <div className="session-top">
        <Button onClick={() => setLeaving(true)}>Salir</Button>
        <ProgressBar current={Math.min(Object.keys(session.firstTry).length + 1, total)} total={total} />
      </div>
      <ExerciseView
        key={`${exercise.id}:${presented}`}
        exercise={exercise}
        lexicon={answeredInSpanish ? lexicons.es : lexicons.it}
        note={note}
        gender={word?.gender}
        onDone={(outcome) => done(exercise.id, outcome)}
      />
      {leaving && (
        <ConfirmExit
          question={
            review
              ? '¿Salir del repaso? Lo que respondiste no se guarda.'
              : '¿Salir de la lección? Queda guardada por un día, o hasta que empieces otra.'
          }
          onConfirm={leave}
          onCancel={() => setLeaving(false)}
        />
      )}
    </>
  );
}

/** Un diálogo de la app, no el del navegador. El gesto "atrás" de Android sobre él lo cierra. */
function ConfirmExit({
  question,
  onConfirm,
  onCancel,
}: {
  question: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const questionId = useId();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={questionId} onCancel={onCancel}>
      <p id={questionId}>{question}</p>
      <Button onClick={onConfirm}>Sí, salir</Button>
      <Button onClick={onCancel}>Cancelar</Button>
    </dialog>
  );
}
