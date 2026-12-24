// Juega la sesión activa. Lo usan la lección y el repaso.
import { useEffect, useRef, useState } from 'react';
import { buildLexicon } from '../../engine/check';
import { skillOf, type Exercise } from '../../engine/exercises';
import { current, type Outcome, type SessionState } from '../../engine/session';
import { sttSupported } from '../../speech/stt';
import { stopSpeaking, ttsReady, voiceStatus } from '../../speech/tts';
import type { Settings } from '../../storage/state';
import { now, today } from '../clock';
import { ExerciseView, type ExerciseProps } from '../exercises/ExerciseView';
import { isVoicePaused, REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { useApp } from '../store';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Notice } from './Notice';
import { ProgressBar } from './ProgressBar';

const NO_VOICE =
  'Este teléfono no tiene voz italiana instalada. Las lecciones siguen sin ejercicios de escuchar. Puedes instalarla en los ajustes de voz del teléfono y activarlos de nuevo en Yo.';
const NO_STT = 'Este navegador no reconoce la voz. Las lecciones siguen sin ejercicios de hablar.';
const NO_MIC =
  'Sin permiso de micrófono. Las lecciones siguen sin ejercicios de hablar. Puedes activarlos de nuevo en Yo. Antes, permite el micrófono en los ajustes de Chrome.';

/** Si con estos ajustes, y con la voz en pausa o no, el ejercicio se omite solo. */
function isSkipped(exercise: Exercise, settings: Settings, paused: boolean): boolean {
  const skill = skillOf(exercise);
  return (skill === 'listen' && (paused || !settings.listen)) || (skill === 'speak' && (paused || !settings.speak));
}

/** Lo que falta por presentar, con el actual primero: lo que no se ha respondido y lo que espera repetición. */
const pending = ({ queue, cursor, retry }: SessionState) => [...queue.slice(cursor), ...retry];

/**
 * Si alguno de esos ejercicios se va a mostrar con hablar apagado, como queda al negar el micrófono. Sin pausa: con
 * ella no se habría mostrado el de hablar.
 */
const anyShownWithoutMic = (exercises: Exercise[], settings: Settings) =>
  exercises.some((exercise) => !isSkipped(exercise, { ...settings, speak: false }, false));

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

  const { notices, dismiss, settings } = useVoiceNotices();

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
  // El aviso del micrófono sale con el ejercicio siguiente. Si no va a haber otro, sale en la hoja del que lo negó.
  const micNotice = anyShownWithoutMic(pending(session).slice(1), settings) ? undefined : NO_MIC;

  function done(exerciseId: string, outcome: Outcome) {
    dismiss(); // ella ya respondió: el aviso que hubiera se quita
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
      {notices.map((notice) => (
        <Notice key={notice}>{notice}</Notice>
      ))}
      <Turn
        key={`${exercise.id}:${presented}`}
        settings={settings}
        exercise={exercise}
        lexicon={answeredInSpanish ? lexicons.es : lexicons.it}
        note={note}
        gender={word?.gender}
        micNotice={micNotice}
        onDone={(outcome) => done(exercise.id, outcome)}
      />
      {leaving && (
        <ConfirmDialog
          question={
            review
              ? '¿Salir del repaso? Lo que respondiste no se guarda.'
              : '¿Salir de la lección? Queda guardada por un día, o hasta que empieces otra.'
          }
          confirmLabel="Sí, salir"
          onConfirm={leave}
          onCancel={() => setLeaving(false)}
        />
      )}
    </>
  );
}

/**
 * Al entrar mira una vez qué se puede usar: lo que falta se apaga en los ajustes, con su aviso. Cada aviso queda a la
 * vista hasta que ella responde un ejercicio, y como queda apagado no vuelve a salir.
 *
 * Si la lista de voces todavía no llega, no se sabe si falta la italiana: lo de escuchar se omite solo en esta vez, sin
 * tocar el ajuste. `settings` son los que valen aquí.
 */
function useVoiceNotices(): { notices: string[]; dismiss: () => void; settings: Settings } {
  const { state, dispatch } = useApp();
  const { listen, speak } = state.settings;
  const [atEntry] = useState({ listen, speak });
  const [noStt] = useState(() => speak && !sttSupported());
  const [notices, setNotices] = useState(noStt ? [NO_STT] : []);
  const [noVoiceList, setNoVoiceList] = useState(false);
  const settings = noVoiceList ? { ...state.settings, listen: false } : state.settings;

  useEffect(() => {
    if (noStt) dispatch({ type: 'settingsChanged', patch: { speak: false } });
  }, [noStt, dispatch]);

  useEffect(() => {
    let here = true;
    async function check() {
      if (!atEntry.listen || (await ttsReady())) return;
      // Si ya salió de la pantalla se deja como está: el aviso se daría sin que nadie lo vea.
      if (!here) return;
      const voice = voiceStatus();
      if (voice === 'unknown') setNoVoiceList(true);
      if (voice !== 'missing') return;
      dispatch({ type: 'settingsChanged', patch: { listen: false } });
      setNotices((shown) => [...shown, NO_VOICE]);
    }
    void check();
    return () => {
      here = false;
    };
  }, [atEntry, dispatch]);

  // Hablar que se apaga a mitad de la sesión, habiendo reconocimiento, es el micrófono que se negó.
  const [speakBefore, setSpeakBefore] = useState(speak);
  if (speakBefore !== speak) {
    setSpeakBefore(speak);
    // Si ya no se va a mostrar ningún ejercicio, el aviso salió en la hoja del que lo negó: aquí sería repetirlo.
    const { activeSession } = state;
    if (!speak && !noStt && activeSession && anyShownWithoutMic(pending(activeSession), settings)) {
      setNotices((shown) => [...shown, NO_MIC]);
    }
  }

  return { notices, dismiss: () => setNotices([]), settings };
}

/**
 * Una presentación de un ejercicio. Si pide una habilidad que en este momento no se puede usar, no se muestra y se
 * omite sola.
 */
function Turn({ settings, ...props }: ExerciseProps & { settings: Settings }) {
  const { dispatch } = useApp();
  // La pausa se mira al presentar el ejercicio: que pase la hora no vuelve a dibujar nada.
  const [paused] = useState(() => isVoicePaused(settings, now()));
  const unusable = isSkipped(props.exercise, settings, paused);
  const { id } = props.exercise;

  // Lo que estuviera sonando no sigue en el ejercicio que viene ni fuera de la lección.
  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (unusable) dispatch({ type: 'answered', exerciseId: id, outcome: 'skipped' });
  }, [unusable, id, dispatch]);

  return unusable ? null : <ExerciseView {...props} />;
}
