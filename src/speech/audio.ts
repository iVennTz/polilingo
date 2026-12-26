// Los audios grabados: con qué clave se guarda cada texto y cómo se reproduce un archivo.

export interface AudioIndex {
  voice: string;
  clips: Record<string, { file: string; stage: number; ms: number }>; // por `audioKey`; stage 0: texto de la interfaz
}

const NORMAL_RATE = 1;
const SLOW_RATE = 0.75;
// Plazos de resguardo, para que la pantalla que espera no quede trabada si el reproductor no avisa.
const START_TIMEOUT_MS = 5000;
const END_MARGIN_MS = 3000;
// Una grabación recién hecha informa duración infinita.
const UNKNOWN_LENGTH_MS = 30_000;

// Corta el audio en curso, si hay uno.
let stopCurrent: (() => void) | undefined;

/** La misma regla que `audio_key` en tools/voz/textos.py. */
export function audioKey(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[\s.,]+$/, '');
}

/** El archivo del texto, o null si no está grabado. */
export function clipFor(text: string, index: AudioIndex): string | null {
  const key = audioKey(text);
  return Object.hasOwn(index.clips, key) ? index.clips[key].file : null;
}

/**
 * Reproduce un archivo y corta el anterior. Nunca lanza. `played`: terminó, o se cortó cuando ya sonaba; `failed`: no
 * llegó a sonar o dio error.
 */
export function playClip(url: string, opts: { slow?: boolean } = {}): Promise<'played' | 'failed'> {
  stopClip();
  return new Promise((resolve) => {
    let audio: HTMLAudioElement;
    try {
      audio = new globalThis.Audio(url);
    } catch {
      resolve('failed');
      return;
    }
    const rate = opts.slow ? SLOW_RATE : NORMAL_RATE;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    audio.preservesPitch = true;

    let started = false;
    const listening = new AbortController();
    const finish = (outcome: 'played' | 'failed') => {
      clearTimeout(timer);
      listening.abort();
      if (stopCurrent === cut) stopCurrent = undefined;
      audio.pause();
      resolve(outcome);
    };
    const cut = () => finish(started ? 'played' : 'failed');
    let timer = setTimeout(cut, START_TIMEOUT_MS);
    const on = (type: string, listener: () => void) =>
      audio.addEventListener(type, listener, { signal: listening.signal });

    on('playing', () => {
      started = true;
      clearTimeout(timer);
      const length = Number.isFinite(audio.duration)
        ? (audio.duration * 1000) / rate + END_MARGIN_MS
        : UNKNOWN_LENGTH_MS;
      timer = setTimeout(cut, length);
    });
    on('ended', () => finish('played'));
    on('error', () => finish('failed'));
    // Una llamada lo pausa sin que llegue `ended`.
    on('pause', cut);

    stopCurrent = cut;
    audio.play().catch(() => finish('failed'));
  });
}

/** Corta lo que `playClip` tenga sonando. */
export function stopClip(): void {
  stopCurrent?.();
}
