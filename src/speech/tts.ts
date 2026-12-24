// Escuchar: la voz italiana del teléfono.

export interface VoiceInfo {
  lang: string;
  name: string;
  localService: boolean;
}

const VOICES_TIMEOUT_MS = 2000;
const NORMAL_RATE = 1;
const SLOW_RATE = 0.7;

// Se lee en cada llamada: no todos los navegadores la traen.
const synthesis = (): SpeechSynthesis | undefined => globalThis.speechSynthesis;

/** Índice de la mejor voz italiana, o -1. Primero `it-IT`; a igualdad, la que está en el teléfono. */
export function pickItalianVoice(voices: readonly VoiceInfo[]): number {
  const scores = voices.map(({ lang, localService }) =>
    lang.startsWith('it') ? 1 + (lang === 'it-IT' ? 2 : 0) + (localService ? 1 : 0) : 0,
  );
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

/** Se resuelve cuando el texto termina de sonar, se corta o falla. Sin voz italiana, no habla. */
export async function speak(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  const synth = synthesis();
  if (!synth) return;
  await listVoices();
  const voices = synth.getVoices();
  const voice = voices[pickItalianVoice(voices)];
  if (!voice) return;

  const utterance = new globalThis.SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = opts.slow ? SLOW_RATE : NORMAL_RATE;
  await new Promise<void>((resolve) => {
    utterance.addEventListener('end', () => resolve());
    utterance.addEventListener('error', () => resolve());
    synth.cancel();
    synth.speak(utterance);
  });
}
