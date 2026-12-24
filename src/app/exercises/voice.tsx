// Lo que comparten los ejercicios de escuchar y de hablar.
import { useEffect } from 'react';
import { speak } from '../../speech/tts';
import { now } from '../clock';
import { Button } from '../components/Button';
import { VOICE_PAUSE_MS } from '../reducer';
import { useApp } from '../store';

/** Reproduce el texto al aparecer y deja oírlo otra vez, también más lento. */
export function AudioButtons({ text }: { text: string }) {
  useEffect(() => {
    void speak(text);
  }, [text]);

  return (
    <div className="audio">
      <Button onClick={() => void speak(text)}>Escuchar otra vez</Button>
      <Button onClick={() => void speak(text, { slow: true })}>Más lento</Button>
    </div>
  );
}

/** "Ahora no puedo…": pausa la voz un rato y omite el ejercicio, sin mostrar la respuesta. */
export function PauseVoiceButton({ children, onPause }: { children: React.ReactNode; onPause: () => void }) {
  const { dispatch } = useApp();

  function pause() {
    dispatch({ type: 'voicePaused', until: now() + VOICE_PAUSE_MS });
    onPause();
  }

  return (
    <Button className="pause-voice" onClick={pause}>
      {children}
    </Button>
  );
}
