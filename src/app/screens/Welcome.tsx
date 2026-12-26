// La primera vez: la carta, la meta diaria y las pruebas de escuchar y de hablar.
import { useEffect, useRef, useState } from 'react';
import letters from '../../../content/letters.json';
import uiAudio from '../../../content/ui-audio.json';
import { PLACEMENT_MAX_STAGE, testableStage } from '../../engine/placement';
import { spokenMatches, USE_RECOGNITION } from '../../engine/spoken';
import { audioKey, playClip } from '../../speech/audio';
import { clipUrl, releaseClip } from '../../speech/audio-cache';
import { listenOnce, sttSupported } from '../../speech/stt';
import { getAudioIndex, speak, stopSpeaking } from '../../speech/tts';
import { Button } from '../components/Button';
import { GoalChoices } from '../components/GoalChoices';
import { Icon } from '../components/Icon';
import { Notice } from '../components/Notice';
import { Poli } from '../components/Poli';
import { useRoute } from '../router';
import { useApp } from '../store';

const NO_LETTER = 'Bienvenida a Polilingo, Poli.';
const NO_LISTEN = 'Seguimos sin ejercicios de escuchar. Puedes activarlos después en Yo.';
const NO_SPEAK = 'Seguimos sin ejercicios de hablar. Puedes activarlos después en Yo.';
const REPEAT = 'Vas a practicar hablar repitiendo lo que oyes.';
const IN_CHROME = 'Si abres Polilingo en Chrome, además puede escucharte y corregirte.';
const NOTHING_HEARD = 'No se oyó nada. Prueba otra vez.';
const NOT_UNDERSTOOD = 'No te entendí bien. Prueba otra vez.';

export function Welcome() {
  const { dispatch } = useApp();
  const [step, setStep] = useState<'letter' | 'goal' | 'listen' | 'speak'>('letter');
  const [noListen, setNoListen] = useState(false);

  function heard(yes: boolean) {
    // Se guarda también el «Sí»: en una bienvenida repetida escuchar puede venir apagado.
    dispatch({ type: 'settingsChanged', patch: { listen: yes } });
    setNoListen(!yes);
    setStep('speak');
  }

  return (
    <main className="screen welcome">
      {/* Una decisión por paso. Poli acompaña las dos primeras; en las pruebas de voz no le quita lugar al botón. */}
      {step === 'letter' && (
        <>
          <Poli mood="alegre" size={160} title="" />
          <p className="letter">{letters.welcome || NO_LETTER}</p>
          <div className="dock check-dock">
            <Button primary className="check" onClick={() => setStep('goal')}>
              Empezar
            </Button>
          </div>
        </>
      )}
      {step === 'goal' && (
        <>
          <Poli mood="neutral" size={160} title="" />
          <h2>Meta diaria</h2>
          <GoalChoices />
          <div className="dock check-dock">
            <Button primary className="check" onClick={() => setStep('listen')}>
              Seguir
            </Button>
          </div>
        </>
      )}
      {step === 'listen' && <ListenStep onAnswer={heard} />}
      {step === 'speak' && (
        <>
          {noListen && <Notice>{NO_LISTEN}</Notice>}
          <SpeakStep />
        </>
      )}
    </main>
  );
}

interface Phrase {
  turn: number; // sube cada vez que se pide, y al salir: lo pedido antes ya no suena
}

/** Dice la frase con su audio grabado. Sin él, con la voz del teléfono. */
async function playPhrase(phrase: Phrase): Promise<void> {
  const turn = ++phrase.turn;
  const index = getAudioIndex();
  const url = index && (await clipUrl(audioKey(uiAudio.welcomeListen), index));
  let outcome: 'played' | 'failed' = 'failed';
  if (url && turn === phrase.turn) {
    stopSpeaking(); // lo que `speak` tenga por sonar no puede hablarle encima
    outcome = await playClip(url);
  }
  if (url) releaseClip(url);
  if (outcome === 'failed' && turn === phrase.turn) await speak(uiAudio.welcomeListen);
}

/** Dice la frase al entrar y pregunta si la escuchó. */
function ListenStep({ onAnswer }: { onAnswer: (heard: boolean) => void }) {
  const phrase = useRef<Phrase>({ turn: 0 });

  useEffect(() => {
    // Uno por montaje: StrictMode monta dos veces.
    const current: Phrase = { turn: 0 };
    phrase.current = current;
    void playPhrase(current);
    return () => {
      current.turn++;
      stopSpeaking();
    };
  }, []);

  return (
    <>
      <div className="audio">
        <Button className="listen" onClick={() => void playPhrase(phrase.current)}>
          <Icon name="speaker" />
          Escuchar otra vez
        </Button>
      </div>
      <p className="question">¿La escuchaste en italiano?</p>
      <div className="dock">
        <div className="actions">
          <Button onClick={() => onAnswer(true)}>Sí</Button>
          <Button onClick={() => onAnswer(false)}>No</Button>
        </div>
      </div>
    </>
  );
}

/**
 * Pide decir la frase. Sin reconocimiento de voz, o sin micrófono, explica que va a repetir: hablar sigue encendido,
 * salvo que ella toque "Ahora no".
 */
function SpeakStep() {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const [supported] = useState(sttSupported);
  const canRecognize = USE_RECOGNITION && supported;
  const [talk, setTalk] = useState<'ask' | 'listening' | 'good' | 'off' | 'repeat'>(canRecognize ? 'ask' : 'repeat');
  const [retry, setRetry] = useState('');
  const declined = useRef(false);
  const mic = useRef<AbortController>(null);
  useEffect(() => () => mic.current?.abort(), []);

  function turnOff() {
    declined.current = true;
    mic.current?.abort();
    dispatch({ type: 'settingsChanged', patch: { speak: false } });
    setTalk('off');
  }

  async function listen() {
    setTalk('listening');
    setRetry('');
    mic.current = new AbortController();
    const { signal } = mic.current;
    const result = await listenOnce(signal);
    // "Ahora no" mientras escuchaba ya dejó resuelto el paso.
    if (declined.current || signal.aborted) return;
    if (result.ok && spokenMatches(result.alternatives, uiAudio.welcomeSpeak)) {
      dispatch({ type: 'settingsChanged', patch: { speak: true } });
      setTalk('good');
    } else if (!result.ok && (result.reason === 'denied' || result.reason === 'unsupported')) setTalk('repeat');
    else {
      setTalk('ask');
      setRetry(!result.ok && result.reason === 'no-speech' ? NOTHING_HEARD : NOT_UNDERSTOOD);
    }
  }

  // Con la bienvenida hecha, App lleva a la Casa ocupando su entrada del historial.
  const done = () => dispatch({ type: 'settingsChanged', patch: { speak: talk !== 'off', onboarded: true } });
  // Lo mismo, pero hacia la prueba de nivel: la ruta cambia en el mismo toque y App ya no la ve en la bienvenida.
  const testLevel = () => {
    done();
    navigate({ name: 'placement' }, { replace: true });
  };
  const testable = testableStage(content.course, content.units, state.progress);
  const level = testable !== null && testable <= PLACEMENT_MAX_STAGE && (
    <Button onClick={testLevel}>Ver cuánto sé (opcional)</Button>
  );
  const finish = (
    <div className="dock">
      <div className="actions">
        <Button primary onClick={done}>
          Listo
        </Button>
        {level}
      </div>
    </div>
  );

  if (talk === 'repeat') {
    return (
      <>
        <p className="question">{USE_RECOGNITION && !supported ? `${REPEAT} ${IN_CHROME}` : REPEAT}</p>
        <div className="dock">
          <div className="actions">
            <Button primary onClick={done}>
              Listo
            </Button>
            {level}
            <Button onClick={turnOff}>Ahora no</Button>
          </div>
        </div>
      </>
    );
  }
  // Sin reconocimiento nunca vio la frase: tras "Ahora no" tampoco se la muestra.
  if (talk === 'off' && !canRecognize) {
    return (
      <>
        <Notice>{NO_SPEAK}</Notice>
        {finish}
      </>
    );
  }

  return (
    <>
      <p className="instruction">Di la frase en voz alta</p>
      <p className="prompt" lang="it">
        {uiAudio.welcomeSpeak}
      </p>
      {talk === 'good' || talk === 'off' ? (
        <>
          {talk === 'good' ? <p role="status">Bien</p> : <Notice>{NO_SPEAK}</Notice>}
          {finish}
        </>
      ) : (
        <div className="dock check-dock">
          {retry && <p role="status">{retry}</p>}
          <div className="actions">
            <Button primary disabled={talk === 'listening'} onClick={() => void listen()}>
              <Icon name="mic" />
              {talk === 'listening' ? 'Te escucho…' : 'Hablar'}
            </Button>
            <Button onClick={turnOff}>Ahora no</Button>
          </div>
        </div>
      )}
    </>
  );
}
