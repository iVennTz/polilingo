// La primera vez: la carta, la meta diaria y las pruebas de escuchar y de hablar.
import { useEffect, useRef, useState } from 'react';
import letters from '../../../content/letters.json';
import uiAudio from '../../../content/ui-audio.json';
import { spokenMatches } from '../../engine/spoken';
import { listenOnce, sttSupported } from '../../speech/stt';
import { speak } from '../../speech/tts';
import { Button } from '../components/Button';
import { GoalChoices } from '../components/GoalChoices';
import { Notice } from '../components/Notice';
import { useApp } from '../store';

const NO_LETTER = 'Bienvenida a Polilingo, Poli.';
const NO_LISTEN = 'Seguimos sin ejercicios de escuchar. Puedes activarlos después en Yo.';
const NO_SPEAK = 'Seguimos sin ejercicios de hablar. Puedes activarlos después en Yo.';
const NEEDS_CHROME = 'Para practicar hablar, abre Polilingo en Chrome.';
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
    <main className="screen">
      {step === 'letter' && (
        <>
          <p>{letters.welcome || NO_LETTER}</p>
          <Button primary className="check" onClick={() => setStep('goal')}>
            Empezar
          </Button>
        </>
      )}
      {step === 'goal' && (
        <>
          <h2>Meta diaria</h2>
          <GoalChoices />
          <Button primary className="check" onClick={() => setStep('listen')}>
            Seguir
          </Button>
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

/** Dice la frase al entrar y pregunta si la escuchó. */
function ListenStep({ onAnswer }: { onAnswer: (heard: boolean) => void }) {
  useEffect(() => {
    void speak(uiAudio.welcomeListen);
  }, []);

  return (
    <>
      <div className="audio">
        <Button onClick={() => void speak(uiAudio.welcomeListen)}>Escuchar otra vez</Button>
      </div>
      <p>¿La escuchaste en italiano?</p>
      <div className="actions">
        <Button onClick={() => onAnswer(true)}>Sí</Button>
        <Button onClick={() => onAnswer(false)}>No</Button>
      </div>
    </>
  );
}

/** Pide decir la frase. Sin reconocimiento de voz no pide el micrófono: apaga hablar y deja seguir. */
function SpeakStep() {
  const { dispatch } = useApp();
  const [supported] = useState(sttSupported);
  const [talk, setTalk] = useState<'ask' | 'listening' | 'good' | 'off'>('ask');
  const [retry, setRetry] = useState('');
  const declined = useRef(false);
  const mic = useRef<AbortController>(null);
  useEffect(() => () => mic.current?.abort(), []);

  useEffect(() => {
    if (!supported) dispatch({ type: 'settingsChanged', patch: { speak: false } });
  }, [supported, dispatch]);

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
    } else if (!result.ok && (result.reason === 'denied' || result.reason === 'unsupported')) turnOff();
    else {
      setTalk('ask');
      setRetry(!result.ok && result.reason === 'no-speech' ? NOTHING_HEARD : NOT_UNDERSTOOD);
    }
  }

  // Con la bienvenida hecha, App lleva a Aprender ocupando su entrada del historial.
  const finish = (
    <Button primary className="check" onClick={() => dispatch({ type: 'settingsChanged', patch: { onboarded: true } })}>
      Listo
    </Button>
  );

  if (!supported) {
    return (
      <>
        <Notice>{NEEDS_CHROME}</Notice>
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
        <>
          <div className="actions">
            <Button primary disabled={talk === 'listening'} onClick={() => void listen()}>
              {talk === 'listening' ? 'Te escucho…' : 'Hablar'}
            </Button>
            <Button onClick={turnOff}>Ahora no</Button>
          </div>
          {retry && <p role="status">{retry}</p>}
        </>
      )}
    </>
  );
}
