// La prueba de una etapa, para saltársela, y la de nivel, que prueba una etapa tras otra.
import { useEffect, useRef, useState } from 'react';
import {
  PLACEMENT_MAX_STAGE,
  PLACEMENT_SIZE,
  STAGE_TEST_PASS,
  STAGE_TEST_SIZE,
  testableStage,
} from '../../engine/placement';
import { isTest, type SessionState, type TestSession } from '../../engine/session';
import { now, today } from '../clock';
import { ConfirmDialog } from '../components/ConfirmDialog';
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

const INTRO = {
  stageTest: `Son ${STAGE_TEST_SIZE} preguntas. Con ${STAGE_TEST_PASS} buenas te saltas la etapa. Si no, todo queda igual.`,
  placement: `Son ${PLACEMENT_SIZE} preguntas por etapa. Sirve para saber dónde partir.`,
};

/** `stage` es la de la ruta; la de nivel no lleva: parte en la primera sin terminar. */
export function StageTest({ mode, stage }: { mode: TestSession['mode']; stage?: number }) {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const saved = state.activeSession;
  const isMine = (s: SessionState | null): s is TestSession =>
    isTest(s) && s.mode === mode && (stage === undefined || s.stage === stage);
  const session = isMine(saved) ? saved : null;
  useLeaveWhenOver(session !== null);

  // La etapa que se empezaría, o null si la pedida no corresponde.
  const testable = testableStage(content.course, content.units, state.progress);
  const fits = mode === 'placement' ? testable !== null && testable <= PLACEMENT_MAX_STAGE : testable === stage;
  const target = fits ? testable : null;

  // Una lección o un repaso a medias se perdería. Se pregunta solo si ya estaba así al entrar, y hasta que ella elige.
  const wouldLose = target !== null && saved !== null && !isTest(saved) && saved.cursor > 0 && saved.phase !== 'done';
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
    // Otra respondida entera y sin cerrar se cobra primero, y se decide de nuevo con lo que quede.
    if (!session && saved?.phase === 'done') {
      dispatch(finishAction(saved, today(), now()));
      return;
    }
    entered.current = true;
    if (session) return; // la retoma
    if (isTest(saved)) navigate(routeOf(saved), { replace: true });
    else if (target === null) navigate({ name: 'learn' }, { replace: true });
    else {
      const start = (audio: boolean) =>
        dispatch({ type: 'stageTestStarted', stage: target, mode, seed: sessionSeed(), now: now(), audio });
      // Como en una lección: sin conexión hay que mirar primero qué audios hay guardados.
      const audio = lessonHasAudio(target);
      if (audio === true) start(audio);
      else void audio.then((known) => mounted.current && start(known));
    }
  }, [asking, wouldLose, session, saved, target, mode, dispatch, navigate]);

  if (asking && wouldLose) {
    return (
      <ConfirmDialog
        question="Tienes una lección a medias. Si partes la prueba, se pierde."
        cancelLabel="Seguir la que tenía"
        confirmLabel="Empezar la prueba"
        cancelFirst
        ignoreTapsMs={DISCARD_IGNORE_TAPS_MS}
        // Se reemplaza la entrada: "atrás" no vuelve a la que no quiso empezar.
        onCancel={() => navigate(routeOf(saved), { replace: true })}
        onConfirm={() => setAsking(false)}
      />
    );
  }

  if (!session) return null;

  const title = content.course.stages.find(({ id }) => id === session.stage)?.titleEs;
  return (
    <main className="screen">
      <div className="test-head">
        <h2>{`${mode === 'placement' ? 'Prueba de nivel' : 'Prueba'}: ${title}`}</h2>
        {session.cursor === 0 && <p>{INTRO[mode]}</p>}
      </div>
      <SessionPlayer />
    </main>
  );
}
