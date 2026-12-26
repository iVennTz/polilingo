// Hablar: el reconocimiento de voz del navegador. El audio puede salir del teléfono: solo se llama cuando ella lo pide.

export type ListenReason = 'unsupported' | 'denied' | 'offline' | 'no-speech' | 'aborted';
export type ListenResult = { ok: true; alternatives: string[] } | { ok: false; reason: ListenReason; detail?: string };

// Cuánto se escucha desde que el micrófono oye, y otra vez desde que ella empieza a hablar.
const LISTEN_WINDOW_MS = 8000;
// Tope de toda la espera, con el permiso incluido, por si el navegador no avisa nada.
const LISTEN_MAX_MS = 60_000;
const MAX_ALTERNATIVES = 3;

// Los códigos que no están aquí dan `aborted`.
const REASONS = new Map<string, ListenReason>([
  ['not-allowed', 'denied'],
  // El teléfono no trae el servicio de reconocimiento: no es un permiso que ella haya negado.
  ['service-not-allowed', 'unsupported'],
  ['network', 'offline'],
  ['no-speech', 'no-speech'],
  ['language-not-supported', 'unsupported'],
]);

export function listenReason(code: string): ListenReason {
  return REASONS.get(code) ?? 'aborted';
}

// Los tipos del DOM traen los eventos del reconocimiento, pero no el reconocimiento. Aquí va lo que se usa.
interface Recognition {
  lang: string;
  maxAlternatives: number;
  addEventListener(type: 'result', listener: (event: SpeechRecognitionEvent) => void): void;
  addEventListener(type: 'error', listener: (event: SpeechRecognitionErrorEvent) => void): void;
  addEventListener(type: 'audiostart' | 'speechstart' | 'end', listener: () => void): void;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;

// Se lee en cada llamada. Chrome la ofrece con prefijo.
function recognitionConstructor(): RecognitionConstructor | undefined {
  const scope: typeof globalThis & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  } = globalThis;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

// Si el reconocimiento dijo que no puede con el italiano, no se vuelve a ofrecer mientras la app esté abierta.
let noItalian = false;

export function sttSupported(): boolean {
  return !noItalian && recognitionConstructor() !== undefined;
}

/**
 * Escucha una frase en italiano. Un silencio, o pasarse de plazo, es `no-speech`. Con `signal` abortada el micrófono se
 * apaga y lo oído se descarta.
 */
export function listenOnce(signal?: AbortSignal): Promise<ListenResult> {
  const Constructor = recognitionConstructor();
  if (!Constructor) return Promise.resolve({ ok: false, reason: 'unsupported' });
  const aborted: ListenResult = { ok: false, reason: 'aborted' };
  if (signal?.aborted) return Promise.resolve(aborted);

  return new Promise((resolve) => {
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let cancel: (() => void) | undefined;
    // Vale el primer desenlace: una promesa ignora los que lleguen después.
    const finish = (result: ListenResult) => {
      clearTimeout(deadline);
      clearTimeout(limit);
      if (cancel) signal?.removeEventListener('abort', cancel);
      resolve(result);
    };
    const silence: ListenResult = { ok: false, reason: 'no-speech' };

    // El constructor y start() pueden lanzar en vez de avisar con `error`.
    try {
      const recognition = new Constructor();
      recognition.lang = 'it-IT';
      recognition.maxAlternatives = MAX_ALTERNATIVES;
      /** Cumplido el plazo deja de grabar con `stop()`, que entrega lo oído; `abort()` lo botaría. */
      const listenOn = () => {
        clearTimeout(deadline);
        deadline = setTimeout(() => recognition.stop(), LISTEN_WINDOW_MS);
      };
      const giveUp = (result: ListenResult) => {
        finish(result);
        recognition.abort();
      };
      recognition.addEventListener('audiostart', listenOn);
      recognition.addEventListener('speechstart', listenOn);
      recognition.addEventListener('result', ({ results, resultIndex }) => {
        finish({ ok: true, alternatives: Array.from(results[resultIndex], (heard) => heard.transcript) });
      });
      recognition.addEventListener('error', ({ error }) => {
        const reason = listenReason(error);
        if (reason === 'unsupported') noItalian = true;
        finish({ ok: false, reason, detail: error });
      });
      recognition.addEventListener('end', () => finish(silence));
      cancel = () => giveUp(aborted);
      signal?.addEventListener('abort', cancel);
      limit = setTimeout(() => giveUp(silence), LISTEN_MAX_MS);
      recognition.start();
    } catch {
      finish(aborted);
    }
  });
}
