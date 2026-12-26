// Escucha y repite, para cuando no se puede reconocer la voz: oye el modelo, lo repite, si quiere se graba para
// compararse y se marca sola. Nunca termina en 'wrong'. La grabación vive en memoria mientras dura el ejercicio.
import { useEffect, useRef, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { playClip } from '../../speech/audio';
import { startRecording, type Recording } from '../../speech/recorder';
import { canSpeak, stopSpeaking } from '../../speech/tts';
import { Button } from '../components/Button';
import { FeedbackSheet, type Graded } from '../components/FeedbackSheet';
import { Icon } from '../components/Icon';
import { ReportButton } from '../components/ReportButton';
import { isHastyTouch, tapOf, type Tap } from '../components/tap';
import type { ExerciseProps } from './ExerciseView';
import { AudioButtons, PauseVoiceButton } from './voice';

const NOT_RECORDED = 'No se pudo grabar. Repítela igual y sigue.';

export function SpeakRepeat({ exercise, speaking, onDone }: ExerciseProps<Extract<Exercise, { kind: 'speak' }>>) {
  const { target, es } = exercise;
  const [audible, setAudible] = useState<boolean>(); // sin valor: aún no se sabe si el modelo puede sonar
  const [mic, setMic] = useState<'idle' | 'asking' | 'recording'>('idle');
  const [take, setTake] = useState(''); // la dirección de su última grabación
  const [failed, setFailed] = useState(false);
  const [denied, setDenied] = useState(false);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [tap, setTap] = useState<Tap>(); // dónde marcó: ahí aparece "Continuar"
  const current = useRef<Recording>(null); // la grabación en curso
  const saved = useRef(''); // la dirección de `take`, para revocarla
  const changed = useRef(Number.NEGATIVE_INFINITY); // cuándo cambió lo que hace el botón de grabar
  const gone = useRef(false);
  const busy = mic !== 'idle';

  useEffect(() => {
    let here = true;
    void canSpeak(target).then((can) => {
      if (here) setAudible(can);
    });
    return () => {
      here = false;
    };
  }, [target]);

  // Al salir del ejercicio el micrófono se apaga y lo grabado se borra. StrictMode monta dos veces.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      current.current?.cancel();
      if (saved.current) URL.revokeObjectURL(saved.current);
    };
  }, []);

  function recorder(next: typeof mic) {
    changed.current = performance.now();
    setMic(next);
  }

  async function record() {
    stopSpeaking(); // que el modelo no se cuele en la grabación
    recorder('asking');
    setFailed(false);
    const result = await startRecording();
    // El permiso puede llegar cuando ella ya salió.
    if (gone.current) {
      if (result.ok) result.recording.cancel();
      return;
    }
    if (!result.ok) {
      recorder('idle');
      if (result.reason === 'failed') setFailed(true);
      else {
        setDenied(true);
        speaking?.onMicProblem('denied');
      }
      return;
    }
    current.current = result.recording;
    recorder('recording');
    const audio = await result.recording.finished;
    current.current = null;
    if (gone.current) return;
    recorder('idle');
    if (!audio) {
      setFailed(true);
      return;
    }
    // La anterior se borra recién ahora: si esta no hubiera llegado, seguiría sirviendo.
    if (saved.current) URL.revokeObjectURL(saved.current);
    saved.current = URL.createObjectURL(audio);
    setTake(saved.current);
  }

  function hearMyself() {
    stopSpeaking(); // lo que `speak` tenga por sonar no puede hablarle encima
    void playClip(take);
  }

  function mark(result: 'correct' | 'skipped', event: React.MouseEvent) {
    setTap(tapOf(event));
    setGraded({ result, expected: <span lang="it">{target}</span> });
  }

  return (
    <>
      <p className="prompt" lang="it">
        {target}
      </p>
      <p className="translation">{es}</p>
      {audible && <AudioButtons text={target} disabled={busy} />}
      {graded ? (
        <FeedbackSheet
          graded={graded}
          exercise={exercise}
          userAnswer=""
          tap={tap}
          onContinue={() => onDone(graded.result, '')}
        />
      ) : (
        <>
          {/* Dos columnas fijas: «Oírme» no se mueve cuando el botón de al lado cambia de texto. */}
          <div className="record">
            {/* Espera a saber si hay modelo: apareciendo después, sonaría dentro de la grabación. */}
            {audible !== undefined && speaking?.canRecord && !denied && (
              <Button
                disabled={mic === 'asking'}
                onClick={(event) => {
                  // El segundo toque de un doble toque no corta la grabación recién abierta ni abre otra.
                  if (isHastyTouch(event, changed.current)) return;
                  if (mic === 'recording') current.current?.stop();
                  else void record();
                }}
              >
                <Icon name="mic" />
                {mic === 'recording' ? 'Ya la dije' : take ? 'Grabarme otra vez' : 'Grabarme'}
              </Button>
            )}
            {take && (
              <Button disabled={busy} onClick={hearMyself}>
                Oírme
              </Button>
            )}
          </div>
          {/* Con un espacio cuando no hay nada que decir, lo de abajo no salta al empezar a grabar. */}
          <p role="status">{mic === 'recording' ? 'Te estoy grabando…' : failed ? NOT_RECORDED : '\u00a0'}</p>
          <div className="dock check-dock">
            <div className="actions">
              <Button primary disabled={busy} onClick={(event) => mark('correct', event)}>
                Me salió
              </Button>
              <Button disabled={busy} onClick={(event) => mark('skipped', event)}>
                Todavía no
              </Button>
            </div>
            <div className="links">
              <PauseVoiceButton onPause={() => onDone('skipped', '')}>Ahora no puedo hablar</PauseVoiceButton>
              <ReportButton exercise={exercise} userAnswer="" />
            </div>
          </div>
        </>
      )}
    </>
  );
}
