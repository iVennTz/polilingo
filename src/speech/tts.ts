// Escuchar: la voz italiana del teléfono.

export interface VoiceInfo {
  lang: string;
  name: string;
  localService: boolean;
}

const VOICES_TIMEOUT_MS = 2000;
const NORMAL_RATE = 1;
const SLOW_RATE = 0.7;
// Plazo de resguardo de una frase: una base más un tanto por letra, que crece si se habla lento.
const GUARD_BASE_MS = 5000;
const GUARD_PER_CHAR_MS = 150;

// Da por terminada la frase en curso. El motor no siempre avisa cuando se la corta.
let finishCurrent: (() => void) | undefined;

// Sube cada vez que se manda callar: lo pedido antes ya no suena.
let round = 0;

// Se lee en cada llamada: no todos los navegadores la traen.
const synthesis = (): SpeechSynthesis | undefined => globalThis.speechSynthesis;

/** Índice de la mejor voz italiana, o -1. Primero `it-IT`; a igualdad, la que está en el teléfono. */
export function pickItalianVoice(voices: readonly VoiceInfo[]): number {
  const scores = voices.map(({ lang, localService }) => {
    // Chrome en Android escribe `it_IT`.
    const tag = lang.replace('_', '-');
    return tag.startsWith('it') ? 1 + (tag === 'it-IT' ? 2 : 0) + (localService ? 1 : 0) : 0;
  });
  const best = Math.max(0, ...scores);
  return best > 0 ? scores.indexOf(best) : -1;
}

export function listVoices(timeoutMs = VOICES_TIMEOUT_MS): Promise<VoiceInfo[]> {
  const synth = synthesis();
  if (!synth) return Promise.resolve([]);
  const loaded = synth.getVoices();
  if (loaded.length > 0) return Promise.resolve(loaded);
  // El navegador las carga aparte: la primera consulta puede venir vacía.
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', done);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, timeoutMs);
    synth.addEventListener('voiceschanged', done);
  });
}

export async function ttsReady(): Promise<boolean> {
  return pickItalianVoice(await listVoices()) >= 0;
}

/**
 * Lo que se sabe ahora mismo de la voz italiana. `unknown`: la lista de voces no ha llegado, y puede tardar más que el
 * plazo de `listVoices`; no es que falte.
 */
export function voiceStatus(): 'ready' | 'missing' | 'unknown' {
  const voices = synthesis()?.getVoices() ?? [];
  if (voices.length === 0) return 'unknown';
  return pickItalianVoice(voices) >= 0 ? 'ready' : 'missing';
}

/** Se resuelve cuando el texto termina de sonar, se corta o falla. Sin voz italiana, no habla. */
export async function speak(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  const synth = synthesis();
  if (!synth) return;
  const asked = round;
  await listVoices();
  if (asked !== round) return;
  const voices = synth.getVoices();
  const voice = voices[pickItalianVoice(voices)];
  if (!voice) return;

  const utterance = new globalThis.SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  const rate = opts.slow ? SLOW_RATE : NORMAL_RATE;
  utterance.rate = rate;
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    // Si el motor no avisa nada, la pantalla que espera no puede quedar trabada.
    const timer = setTimeout(finish, GUARD_BASE_MS + (text.length * GUARD_PER_CHAR_MS) / rate);
    utterance.addEventListener('end', finish);
    utterance.addEventListener('error', finish);

    finishCurrent?.();
    finishCurrent = finish;
    synth.cancel();
    synth.speak(utterance);
  });
}

/** Calla lo que está sonando y descarta lo que estaba por sonar. */
export function stopSpeaking(): void {
  round += 1;
  finishCurrent?.();
  synthesis()?.cancel();
}
