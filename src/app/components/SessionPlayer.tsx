// Juega la sesión activa. Lo usan la lección, el repaso y las pruebas.
import { useEffect, useRef, useState } from 'react';
import { buildLexicon } from '../../engine/check';
import { skillOf, type Exercise } from '../../engine/exercises';
import { testableStage } from '../../engine/placement';
import { current, isTest, type Outcome, type SessionState } from '../../engine/session';
import { speakMode, USE_RECOGNITION } from '../../engine/spoken';
import { micPermission, type MicPermission } from '../../speech/recorder';
import { sttSupported } from '../../speech/stt';
import { canSpeak, getAudioIndex, stopSpeaking, ttsReady, voiceStatus } from '../../speech/tts';
import type { Settings } from '../../storage/state';
import { now, today } from '../clock';
import { ExerciseView, type ExerciseProps, type MicProblem, type Speaking } from '../exercises/ExerciseView';
import { isVoicePaused, REVIEW_ID, type Action } from '../reducer';
import { useRoute, type Route } from '../router';
import { lessonHasAudio } from '../stage-audio';
import { useApp } from '../store';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Notice } from './Notice';
import { ProgressBar } from './ProgressBar';

const NO_VOICE =
  'Este teléfono no tiene voz italiana instalada. Las lecciones siguen sin ejercicios de escuchar. Puedes instalarla en los ajustes de voz del teléfono y activarlos de nuevo en Yo.';
// Cuánto ignora los toques la pregunta recién aparecida: un doble toque en el mapa la abre y la toca.
export const DISCARD_IGNORE_TAPS_MS = 500;

/** Si con estos ajustes, y con la voz en pausa o no, el ejercicio se omite solo. */
function isSkipped(exercise: Exercise, settings: Settings, paused: boolean): boolean {
  const skill = skillOf(exercise);
  return (skill === 'listen' && (paused || !settings.listen)) || (skill === 'speak' && (paused || !settings.speak));
}

/** La semilla de una sesión nueva: la de `?seed=N`, que fija el azar, o la hora. */
export function sessionSeed(search = location.search): number {
  const given = new URLSearchParams(search).get('seed');
  return given && Number.isSafeInteger(Number(given)) ? Number(given) : Date.now();
}

/** La pantalla de cualquier sesión guardada. */
export function routeOf(session: SessionState): Route {
  if (isTest(session)) {
    return session.mode === 'placement' ? { name: 'placement' } : { name: 'stageTest', stage: session.stage };
  }
  return session.lessonId === REVIEW_ID ? { name: 'review' } : { name: 'lesson', lessonId: session.lessonId };
}

/** Lo que cierra una sesión respondida entera. `audio` es para la prueba que la de nivel deje armada. */
export function finishAction(session: SessionState, day: string, time: number, audio?: boolean): Action {
  return isTest(session)
    ? { type: 'stageTestFinished', today: day, now: time, audio }
    : { type: 'sessionFinished', today: day };
}

/**
 * La salida de una lección, un repaso o una prueba: cuando la sesión activa deja de ser la suya (`mine`), va al
 * resultado o, si no hay ninguno, a Aprender.
 */
export function useLeaveWhenOver(mine: boolean): void {
  const { state } = useApp();
  const [, navigate] = useRoute();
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
  const { activeSession: session, progress } = state;
  const exercise = session ? current(session) : null;
  // Cada presentación monta el ejercicio de nuevo: si ella falla el último pendiente, el que sigue es el mismo.
  const [presented, setPresented] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [lexicons] = useState(() => ({
    it: buildLexicon(content.units, 'it'),
    es: buildLexicon(content.units, 'es'),
  }));

  const { noVoice, dismiss, settings } = useVoiceNotices();
  const mic = useMic();

  const finished = session?.phase === 'done';
  const { course, units } = content;
  useEffect(() => {
    if (!finished) return;
    const finish = (audio: boolean) => dispatch(finishAction(session, today(), now(), audio));
    // La de nivel, aprobada, sigue con la etapa que viene: hay que saber si tiene con qué escuchar.
    const passed = { ...progress, skippedStages: [...progress.skippedStages, session.stage ?? 0] };
    const following = session.mode === 'placement' ? testableStage(course, units, passed) : null;
    const audio = following === null || lessonHasAudio(following);
    if (audio === true) finish(audio);
    // Si mientras tanto se cerró en otra parte, el reductor no la cierra dos veces.
    else void audio.then(finish);
  }, [finished, session, progress, course, units, dispatch]);

  if (!session || !exercise) return null;

  const total = session.queue.length;
  const note = content.units.flatMap((unit) => unit.notes).find(({ id }) => id === exercise.noteId);
  const word =
    exercise.kind === 'choose' || exercise.kind === 'fill' || exercise.kind === 'listenChoose'
      ? content.units.flatMap((unit) => unit.words).find(({ id }) => id === exercise.itemId)
      : undefined;
  // Solo "escribir" del italiano al español se responde en español.
  const answeredInSpanish = exercise.kind === 'write' && exercise.direction === 'it-es';
  // Un repaso o una prueba no se guardan al salir.
  const discarded = session.lessonId === REVIEW_ID || isTest(session);

  function done(exerciseId: string, outcome: Outcome) {
    dismiss(); // ella ya respondió: el aviso que hubiera se quita
    setPresented(presented + 1);
    dispatch({ type: 'answered', exerciseId, outcome });
  }

  function leave() {
    setLeaving(false);
    // El repaso y la prueba se descartan y la regla de salida lleva a Aprender. La lección queda guardada, y su entrada del historial
    // se reemplaza: volver "atrás" a ella empezaría la lección de nuevo, encima de la que esté a medias.
    if (discarded) dispatch({ type: 'sessionAbandoned' });
    else navigate({ name: 'learn' }, { replace: true });
  }

  return (
    <>
      <div className="session-top">
        <Button onClick={() => setLeaving(true)}>Salir</Button>
        <ProgressBar current={Math.min(Object.keys(session.firstTry).length + 1, total)} total={total} />
      </div>
      {noVoice && <Notice>{NO_VOICE}</Notice>}
      <Turn
        key={`${exercise.id}:${presented}`}
        settings={settings}
        exercise={exercise}
        lexicon={answeredInSpanish ? lexicons.es : lexicons.it}
        note={note}
        gender={word?.gender}
        mic={mic}
        onDone={(outcome) => done(exercise.id, outcome)}
      />
      {leaving && (
        <ConfirmDialog
          question={leaveQuestion(session)}
          confirmLabel="Sí, salir"
          onConfirm={leave}
          onCancel={() => setLeaving(false)}
        />
      )}
    </>
  );
}

function leaveQuestion(session: SessionState): string {
  if (isTest(session)) return '¿Salir de la prueba? Lo que respondiste no se guarda.';
  return session.lessonId === REVIEW_ID
    ? '¿Salir del repaso? Lo que respondiste no se guarda.'
    : '¿Salir de la lección? Queda guardada por un día, o hasta que empieces otra.';
}

/**
 * Al entrar mira una vez si hay con qué escuchar: sin voz, escuchar se apaga en los ajustes, con su aviso. El aviso
 * queda a la vista hasta que ella responde un ejercicio, y como queda apagado no vuelve a salir.
 *
 * Si la lista de voces todavía no llega, no se sabe si falta la italiana: lo de escuchar se omite solo en esta vez, sin
 * tocar el ajuste. `settings` son los que valen aquí.
 */
function useVoiceNotices(): { noVoice: boolean; dismiss: () => void; settings: Settings } {
  const { state, dispatch } = useApp();
  const [listenAtEntry] = useState(state.settings.listen);
  const [noVoice, setNoVoice] = useState(false);
  const [noVoiceList, setNoVoiceList] = useState(false);
  const settings = noVoiceList ? { ...state.settings, listen: false } : state.settings;

  useEffect(() => {
    let here = true;
    async function check() {
      if (!listenAtEntry || (await ttsReady())) return;
      // Si ya salió de la pantalla se deja como está: el aviso se daría sin que nadie lo vea.
      if (!here) return;
      const voice = voiceStatus();
      if (voice === 'unknown') setNoVoiceList(true);
      if (voice !== 'missing') return;
      dispatch({ type: 'settingsChanged', patch: { listen: false } });
      setNoVoice(true);
    }
    void check();
    return () => {
      here = false;
    };
  }, [listenAtEntry, dispatch]);

  return { noVoice, dismiss: () => setNoVoice(false), settings };
}

/** Lo que se sabe del micrófono en la sesión: el permiso, leído al entrar, y el problema que aparezca al usarlo. */
interface Mic {
  permission?: MicPermission; // sin valor: todavía se está leyendo
  problem?: MicProblem;
  onMicProblem: (reason: MicProblem) => void;
}

function useMic(): Mic {
  const [permission, setPermission] = useState<MicPermission>();
  const [problem, setProblem] = useState<MicProblem>();

  useEffect(() => {
    let here = true;
    void micPermission().then((read) => {
      if (here) setPermission(read);
    });
    return () => {
      here = false;
    };
  }, []);

  return { permission, problem, onMicProblem: setProblem };
}

/**
 * Una presentación de un ejercicio. Si pide una habilidad que en este momento no se puede usar, o un audio que no
 * puede sonar, no se muestra y se omite sola.
 */
function Turn({ settings, mic, ...props }: ExerciseProps & { settings: Settings; mic: Mic }) {
  const { dispatch } = useApp();
  // La pausa se mira al presentar el ejercicio: que pase la hora no vuelve a dibujar nada.
  const [paused] = useState(() => isVoicePaused(settings, now()));
  const off = isSkipped(props.exercise, settings, paused);
  const { id } = props.exercise;
  // Con audios grabados, lo de escuchar espera a saber si el suyo puede sonar. Sin ellos no hay nada que esperar.
  const audioText = 'audioText' in props.exercise ? props.exercise.audioText : undefined;
  const toCheck = !off && getAudioIndex() !== null ? audioText : undefined;
  const [audible, setAudible] = useState<boolean>();
  const unusable = off || audible === false;

  useEffect(() => {
    if (toCheck === undefined) return undefined;
    let here = true;
    void canSpeak(toCheck).then((can) => {
      if (here) setAudible(can);
    });
    return () => {
      here = false;
    };
  }, [toCheck]);

  // Lo que estuviera sonando no sigue en el ejercicio que viene ni fuera de la lección.
  useEffect(() => () => stopSpeaking(), []);

  useEffect(() => {
    if (unusable) dispatch({ type: 'answered', exerciseId: id, outcome: 'skipped' });
  }, [unusable, id, dispatch]);

  const speaks = props.exercise.kind === 'speak';
  // Lo de hablar espera a saber qué permiso de micrófono hay.
  const waiting = (toCheck !== undefined && audible === undefined) || (speaks && mic.permission === undefined);
  if (unusable || waiting) return null;
  return <div className="turn">{speaks ? <SpeakTurn {...props} mic={mic} /> : <ExerciseView {...props} />}</div>;
}

/**
 * Cómo se hace un ejercicio de hablar queda fijado al mostrarlo: no cambia mientras ella lo hace, salvo que el
 * reconocimiento falle y ese mismo ejercicio pase a repetir.
 */
function SpeakTurn({ mic, ...props }: ExerciseProps & { mic: Mic }) {
  const [speaking, setSpeaking] = useState<Omit<Speaking, 'onRepeat'>>(() => {
    const canRecord = mic.permission !== 'denied' && mic.problem !== 'denied';
    const sttOk = sttSupported() && mic.problem !== 'unsupported';
    // La constante va como argumento: así una prueba que la simule cambia lo que hace la pantalla.
    const mode = speakMode(sttOk, navigator.onLine, !canRecord, USE_RECOGNITION);
    return { mode, canRecord, onMicProblem: mic.onMicProblem };
  });
  const onRepeat = () => setSpeaking((fixed) => ({ ...fixed, mode: 'repeat', switched: true }));
  return <ExerciseView {...props} speaking={{ ...speaking, onRepeat }} />;
}
