// Hablar: el reconocimiento de voz del navegador. El audio puede salir del teléfono: solo se llama cuando ella lo pide.

export type ListenReason = 'unsupported' | 'denied' | 'offline' | 'no-speech' | 'aborted';
export type ListenResult = { ok: true; alternatives: string[] } | { ok: false; reason: ListenReason; detail?: string };

const LISTEN_TIMEOUT_MS = 8000;
const MAX_ALTERNATIVES = 3;

// Los códigos que no están aquí dan `aborted`.
const REASONS = new Map<string, ListenReason>([
  ['not-allowed', 'denied'],
  ['service-not-allowed', 'denied'],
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
  addEventListener(type: 'end', listener: () => void): void;
  start(): void;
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

export function sttSupported(): boolean {
  return recognitionConstructor() !== undefined;
}

/** Escucha una frase en italiano. Un silencio, o pasarse de plazo, es `no-speech`. */
export function listenOnce(timeoutMs = LISTEN_TIMEOUT_MS): Promise<ListenResult> {
  const Constructor = recognitionConstructor();
  if (!Constructor) return Promise.resolve({ ok: false, reason: 'unsupported' });

  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Vale el primer desenlace: una promesa ignora los que lleguen después.
    const finish = (result: ListenResult) => {
      clearTimeout(timer);
      resolve(result);
    };
    const silence: ListenResult = { ok: false, reason: 'no-speech' };

    // El constructor y start() pueden lanzar en vez de avisar con `error`.
    try {
      const recognition = new Constructor();
      recognition.lang = 'it-IT';
      recognition.maxAlternatives = MAX_ALTERNATIVES;
      recognition.addEventListener('result', ({ results, resultIndex }) => {
        finish({ ok: true, alternatives: Array.from(results[resultIndex], (heard) => heard.transcript) });
      });
      recognition.addEventListener('error', ({ error }) => {
        finish({ ok: false, reason: listenReason(error), detail: error });
      });
      recognition.addEventListener('end', () => finish(silence));
      timer = setTimeout(() => {
        finish(silence);
        recognition.abort();
      }, timeoutMs);
      recognition.start();
    } catch {
      finish({ ok: false, reason: 'aborted' });
    }
  });
}
