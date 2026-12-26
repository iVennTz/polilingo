// Escuchar: el audio grabado y, de respaldo, la voz italiana del teléfono.
import { audioKey, playClip, stopClip, type AudioIndex } from './audio';
import { clipUrl, ensureClip, releaseClip } from './audio-cache';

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

// Los audios grabados. Con null no hay, y todo sale de la voz del teléfono.
let audioIndex: AudioIndex | null = null;

export function setAudioIndex(index: AudioIndex | null): void {
  audioIndex = index;
}

export function getAudioIndex(): AudioIndex | null {
  return audioIndex;
}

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

export async function hasItalianVoice(): Promise<boolean> {
  return pickItalianVoice(await listVoices()) >= 0;
}

/** Hay con qué escuchar: audios grabados o voz italiana. */
export async function ttsReady(): Promise<boolean> {
  return audioIndex !== null || hasItalianVoice();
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

/**
 * Este texto puede sonar ahora: hay voz italiana, o su audio está o se pudo bajar. La voz se mira primero, porque con
 * mala señal bajar el audio demora. Sin audios grabados, solo cuenta la voz.
 */
export async function canSpeak(text: string): Promise<boolean> {
  if (voiceStatus() === 'ready') return true;
  // Lo que responda primero que sí.
  const voice = hasItalianVoice();
  if (audioIndex === null) return voice;
  const clip = ensureClip(audioKey(text), audioIndex);
  return (await Promise.race([voice, clip])) || (await voice) || clip;
}

/** Se resuelve cuando el texto termina de sonar, se corta o falla. Sin audio ni voz italiana, no suena nada. */
export async function speak(text: string, opts: { slow?: boolean } = {}): Promise<void> {
  stopSpeaking();
  const asked = round;
  if (audioIndex) {
    const url = await clipUrl(audioKey(text), audioIndex);
    if (url) {
      const outcome = asked === round ? await playClip(url, opts) : 'failed';
      releaseClip(url);
      if (outcome === 'played') return;
    }
    if (asked !== round) return;
  }
  await speakWithPhone(text, asked, opts);
}

async function speakWithPhone(text: string, asked: number, opts: { slow?: boolean }): Promise<void> {
  const synth = synthesis();
  if (!synth) return;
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
  stopClip();
  finishCurrent?.();
  synthesis()?.cancel();
}
