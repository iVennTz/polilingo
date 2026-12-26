// Grabarse para oírse. El audio queda en memoria: no sale del teléfono ni se guarda.

export type MicPermission = 'granted' | 'denied' | 'prompt' | 'unknown';
export interface Recording {
  finished: Promise<Blob | null>; // null si se canceló o no quedó nada
  stop: () => void;
  cancel: () => void; // también se cancela sola si la página pasa a segundo plano
}
export type StartResult = { ok: true; recording: Recording } | { ok: false; reason: 'denied' | 'failed' };

export const RECORD_MAX_MS = 10_000;

/** Lo que el navegador dice del permiso, sin pedirlo. Nunca lanza: `unknown` vale como no pedido. */
export async function micPermission(): Promise<MicPermission> {
  try {
    return (await navigator.permissions.query({ name: 'microphone' })).state;
  } catch {
    return 'unknown';
  }
}

// Con las pistas detenidas se apaga el indicador del micrófono.
const release = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop();
};

/** Graba en el formato que el navegador elija, hasta `stop`, `cancel` o el plazo. */
function record(stream: MediaStream): Recording {
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  let cancelled = false;

  const halt = () => {
    if (recorder.state !== 'inactive') recorder.stop();
    release(stream);
  };
  const cancel = () => {
    cancelled = true;
    halt();
  };
  const cancelIfHidden = () => {
    if (document.hidden) cancel();
  };

  recorder.addEventListener('dataavailable', ({ data }) => chunks.push(data));
  recorder.addEventListener('error', cancel);
  recorder.start();
  const limit = setTimeout(halt, RECORD_MAX_MS);
  // `stop` llega también cuando la grabación se corta sola, por ejemplo si se desconecta el micrófono.
  const finished = new Promise<Blob | null>((resolve) => {
    recorder.addEventListener('stop', () => {
      clearTimeout(limit);
      document.removeEventListener('visibilitychange', cancelIfHidden);
      release(stream);
      const audio = new Blob(chunks, { type: recorder.mimeType });
      resolve(cancelled || audio.size === 0 ? null : audio);
    });
  });
  document.addEventListener('visibilitychange', cancelIfHidden);
  // El permiso pudo llegar cuando ella ya se había ido.
  cancelIfHidden();

  return { finished, stop: halt, cancel };
}

/** Pide el micrófono, si hace falta, y empieza a grabar. Nunca lanza. */
export async function startRecording(): Promise<StartResult> {
  let stream: MediaStream | undefined;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { ok: true, recording: record(stream) };
  } catch (error) {
    if (stream) release(stream);
    const name = error instanceof DOMException ? error.name : '';
    return { ok: false, reason: name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'failed' };
  }
}
