// Decir la frase en voz alta. Nunca termina en 'wrong': si no sale, se sigue sin que cuente como error.
import { useEffect, useRef, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { SPEAK_ATTEMPTS, spokenMatches } from '../../engine/spoken';
import { listenOnce, type ListenReason } from '../../speech/stt';
import { Button } from '../components/Button';
import { FeedbackSheet, type Graded } from '../components/FeedbackSheet';
import { Icon } from '../components/Icon';
import { ReportButton } from '../components/ReportButton';
import type { ExerciseProps } from './ExerciseView';
import { PauseVoiceButton } from './voice';

// Con estas fallas repetir sí sirve: sin reconocimiento en italiano, sin conexión o con el reconocimiento cortado.
const REPEAT_INSTEAD: ListenReason[] = ['unsupported', 'offline', 'aborted'];

export function Speak({ exercise, speaking, onDone }: ExerciseProps<Extract<Exercise, { kind: 'speak' }>>) {
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(0); // intentos fallidos
  const [retry, setRetry] = useState(''); // por qué hay que probar otra vez
  const [heard, setHeard] = useState(''); // lo primero que se entendió en el último intento
  const [graded, setGraded] = useState<Graded | null>(null);
  const { target, es } = exercise;
  const expected = <span lang="it">{target}</span>;
  const mic = useRef<AbortController>(null);
  // Al salir del ejercicio, o con "Ahora no puedo hablar", que lo quita de la pantalla, el micrófono se apaga.
  useEffect(() => () => mic.current?.abort(), []);

  async function listen() {
    setListening(true);
    setRetry('');
    mic.current = new AbortController();
    const { signal } = mic.current;
    const result = await listenOnce(signal);
    if (signal.aborted) return;
    setListening(false);
    const alternatives = result.ok ? result.alternatives : [];
    setHeard(alternatives[0] ?? '');
    if (spokenMatches(alternatives, target)) {
      setGraded({ result: 'correct', expected });
      return;
    }
    // Lo que no calza y el silencio gastan un intento; cualquier otra falla no se arregla repitiendo.
    if ((result.ok || result.reason === 'no-speech') && failed + 1 < SPEAK_ATTEMPTS) {
      setFailed(failed + 1);
      setRetry(result.ok ? 'No te entendí bien. Prueba otra vez.' : 'No se oyó nada. Prueba otra vez.');
      return;
    }
    // Sin micrófono, o sin italiano en el reconocimiento, desde el ejercicio que sigue ella repite.
    if (!result.ok && (result.reason === 'denied' || result.reason === 'unsupported'))
      speaking?.onMicProblem(result.reason);
    // Y este mismo no se pierde: pasa a «escucha y repite».
    if (!result.ok && speaking && REPEAT_INSTEAD.includes(result.reason)) speaking.onRepeat();
    else setGraded({ result: 'skipped', expected });
  }

  return (
    <>
      <p className="prompt" lang="it">
        {target}
      </p>
      <p className="translation">{es}</p>
      {graded ? (
        <FeedbackSheet
          graded={graded}
          exercise={exercise}
          userAnswer={heard}
          onContinue={() => onDone(graded.result, heard)}
        />
      ) : (
        <div className="dock check-dock">
          {retry && <p role="status">{retry}</p>}
          <Button primary className="check" disabled={listening} onClick={() => void listen()}>
            <Icon name="mic" />
            {listening ? 'Te escucho…' : 'Hablar'}
          </Button>
          <div className="links">
            <PauseVoiceButton onPause={() => onDone('skipped', heard)}>Ahora no puedo hablar</PauseVoiceButton>
            <ReportButton exercise={exercise} userAnswer={heard} />
          </div>
        </div>
      )}
    </>
  );
}
