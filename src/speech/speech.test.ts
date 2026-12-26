import { afterEach, expect, test, vi } from 'vitest';
import { listenOnce, listenReason, sttSupported } from './stt';
import { listVoices, pickItalianVoice, speak, stopSpeaking, ttsReady, voiceStatus, type VoiceInfo } from './tts';

const v = (lang: string, localService = false): VoiceInfo => ({ lang, name: lang, localService });
test('prefiere it-IT', () => {
  expect(pickItalianVoice([v('es-ES'), v('it-CH'), v('it-IT')])).toBe(2);
});
test('acepta otra variante italiana', () => {
  expect(pickItalianVoice([v('es-ES'), v('it-CH')])).toBe(1);
});
test('a igualdad prefiere la local', () => {
  expect(pickItalianVoice([v('it-IT'), v('it-IT', true)])).toBe(1);
});
test('sin voz italiana', () => {
  expect(pickItalianVoice([v('es-ES'), v('en-US')])).toBe(-1);
});
test('sin reconocimiento en el navegador', async () => {
  expect(sttSupported()).toBe(false); // Node no lo trae
  expect(await listenOnce()).toEqual({ ok: false, reason: 'unsupported' });
});
test('cada código de error del navegador va a su motivo', () => {
  const reasons = {
    'not-allowed': 'denied',
    'service-not-allowed': 'unsupported', // el teléfono no trae el servicio: no es un permiso que ella negó
    network: 'offline',
    'no-speech': 'no-speech',
    'language-not-supported': 'unsupported',
    'audio-capture': 'aborted',
    aborted: 'aborted',
    'otro-codigo': 'aborted',
  };
  for (const [code, reason] of Object.entries(reasons)) expect(listenReason(code)).toBe(reason);
});
test('sin síntesis de voz en el navegador', async () => {
  expect(await ttsReady()).toBe(false);
  await expect(speak('ciao')).resolves.toBeUndefined(); // no lanza
});

// Un navegador falso. emit() avisa por `on<tipo>` y por addEventListener: la prueba no depende de cómo se escuche
class FakeTarget extends EventTarget {
  emit(type: string, extra: object = {}) {
    const event = Object.assign(new Event(type), extra);
    const handler: unknown = Reflect.get(this, `on${type}`);
    if (typeof handler === 'function') handler.call(this, event);
    this.dispatchEvent(event);
  }
}
class FakeUtterance extends FakeTarget {
  text: string;
  lang = '';
  rate = 1;
  voice: VoiceInfo | null = null;
  constructor(text = '') {
    super();
    this.text = text;
  }
}
class FakeSynth extends FakeTarget {
  voices: VoiceInfo[];
  spoken: FakeUtterance[] = [];
  cancel = vi.fn();
  constructor(voices: VoiceInfo[]) {
    super();
    this.voices = voices;
  }
  get speaking() {
    return this.spoken.length > 0;
  }
  getVoices() {
    return this.voices;
  }
  speak(utterance: FakeUtterance) {
    this.spoken.push(utterance);
  }
}
class FakeRecognition extends FakeTarget {
  static last: FakeRecognition;
  lang = '';
  maxAlternatives = 1;
  continuous = false;
  interimResults = false;
  constructor() {
    super();
    FakeRecognition.last = this;
  }
  start() {}
  stop() {
    this.emit('end');
  }
  abort() {
    this.emit('end');
  }
}
const stubSynth = (voices: VoiceInfo[]) => {
  const synth = new FakeSynth(voices);
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return synth;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0)); // deja correr lo que esté pendiente
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('hablar usa la voz italiana y la velocidad pedida, y se resuelve al terminar', async () => {
  const voice = v('it-IT');
  const synth = stubSynth([v('es-ES'), voice]);
  let done = false;
  const speaking = speak('ciao', { slow: true }).then(() => {
    done = true;
  });
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(1));
  expect(synth.spoken[0]).toMatchObject({ text: 'ciao', lang: 'it-IT', rate: 0.7 });
  expect(synth.spoken[0].voice).toBe(voice);
  await settle();
  expect(done).toBe(false); // todavía está sonando
  synth.spoken[0].emit('end');
  await speaking;
  expect(done).toBe(true);
});
test('hablar de nuevo corta lo anterior, y un error también la resuelve', async () => {
  const synth = stubSynth([v('it-IT')]);
  const first = speak('uno');
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(1));
  const cancels = synth.cancel.mock.calls.length;
  const second = speak('due');
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(2));
  expect(synth.cancel.mock.calls.length).toBeGreaterThan(cancels);
  synth.spoken[0].emit('error', { error: 'interrupted' }); // lo que avisa el navegador cuando se corta
  await expect(first).resolves.toBeUndefined();
  synth.spoken[1].emit('error', { error: 'synthesis-failed' });
  await expect(second).resolves.toBeUndefined();
});
test('si las voces llegan tarde, las espera', async () => {
  const synth = stubSynth([]);
  const listed = listVoices();
  await settle();
  synth.voices = [v('it-IT')];
  synth.emit('voiceschanged');
  expect(await listed).toEqual([v('it-IT')]);
});
test('escuchar entrega las alternativas', async () => {
  vi.stubGlobal('SpeechRecognition', FakeRecognition);
  const listening = listenOnce();
  await settle();
  expect(FakeRecognition.last).toMatchObject({ lang: 'it-IT', maxAlternatives: 3 });
  const result = Object.assign([{ transcript: 'buongiorno' }, { transcript: 'buon giorno' }], { isFinal: true });
  FakeRecognition.last.emit('result', { resultIndex: 0, results: [result] });
  FakeRecognition.last.emit('end');
  expect(await listening).toEqual({ ok: true, alternatives: ['buongiorno', 'buon giorno'] });
});
test('un error entrega su motivo y su código, y el silencio es no-speech', async () => {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition); // el nombre con prefijo, si el otro no existe
  const failed = listenOnce();
  await settle();
  FakeRecognition.last.emit('error', { error: 'network' });
  FakeRecognition.last.emit('end');
  expect(await failed).toEqual({ ok: false, reason: 'offline', detail: 'network' });

  const silent = listenOnce();
  await settle();
  FakeRecognition.last.emit('end'); // termina sin resultado y sin error
  expect(await silent).toEqual({ ok: false, reason: 'no-speech' });

  vi.useFakeTimers();
  const waiting = listenOnce();
  FakeRecognition.last.emit('audiostart'); // el micrófono empieza a oír
  await vi.advanceTimersByTimeAsync(8000); // nadie dice nada
  expect(await waiting).toEqual({ ok: false, reason: 'no-speech' });
});

// Ajustes de la revisión. FakeSynth no avisa nada por su cuenta: es el motor que se queda callado.
test('el teléfono escribe it_IT, y vale igual que it-IT', () => {
  expect(pickItalianVoice([v('it_CH'), v('it_IT')])).toBe(1);
});
test('si el motor no avisa nada, hablar de nuevo resuelve la frase anterior', async () => {
  const synth = stubSynth([v('it-IT')]);
  let done = false;
  void speak('uno').then(() => {
    done = true;
  });
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(1));
  const second = speak('due');
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(2));
  await settle();
  expect(done).toBe(true);
  synth.spoken[1].emit('end');
  await second;
});
test.each([
  { text: 'buongiorno', slow: false, deadline: 6500 }, // 5000 + 10 × 150 / 1
  { text: 'come stai oggi', slow: true, deadline: 8000 }, // 5000 + 14 × 150 / 0,7
])('si el motor no avisa nada, "$text" se da por terminada a los $deadline ms', async ({ text, slow, deadline }) => {
  vi.useFakeTimers();
  stubSynth([v('it-IT')]);
  let done = false;
  void speak(text, { slow }).then(() => {
    done = true;
  });
  await vi.advanceTimersByTimeAsync(deadline - 1);
  expect(done).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(done).toBe(true);
});
test('al terminar de sonar no queda el temporizador de resguardo', async () => {
  vi.useFakeTimers();
  const synth = stubSynth([v('it-IT')]);
  const speaking = speak('ciao');
  await vi.advanceTimersByTimeAsync(0);
  expect(vi.getTimerCount()).toBe(1);
  synth.spoken[0].emit('end');
  await speaking;
  expect(vi.getTimerCount()).toBe(0);
});
test('si start() o el constructor lanzan, es aborted y no queda ningún temporizador', async () => {
  vi.useFakeTimers();
  class CannotStart extends FakeRecognition {
    override start() {
      throw new Error('InvalidStateError');
    }
  }
  class CannotBuild extends FakeRecognition {
    constructor() {
      super();
      throw new Error('NotSupportedError');
    }
  }
  for (const broken of [CannotStart, CannotBuild]) {
    vi.stubGlobal('SpeechRecognition', broken);
    await expect(listenOnce()).resolves.toEqual({ ok: false, reason: 'aborted' });
    expect(vi.getTimerCount()).toBe(0);
  }
});
test('la voz italiana falta solo si la lista llegó; vacía, todavía no se sabe', () => {
  expect(voiceStatus()).toBe('unknown'); // sin síntesis de voz
  const synth = new FakeSynth([]);
  vi.stubGlobal('speechSynthesis', synth);
  expect(voiceStatus()).toBe('unknown');
  synth.voices = [v('es-ES')];
  expect(voiceStatus()).toBe('missing');
  synth.voices = [v('es-ES'), v('it-IT')];
  expect(voiceStatus()).toBe('ready');
});

// El plazo del micrófono.
const heard = (transcript: string) => ({
  resultIndex: 0,
  results: [Object.assign([{ transcript }], { isFinal: true })],
});
/** Empieza a escuchar con un reconocimiento falso y el reloj detenido, y anota cómo se lo corta. */
function startListening(signal?: AbortSignal) {
  vi.useFakeTimers();
  vi.stubGlobal('SpeechRecognition', FakeRecognition);
  const seen: { result?: unknown } = {};
  void listenOnce(signal).then((result) => {
    seen.result = result;
  });
  const recognition = FakeRecognition.last;
  const stop = vi.spyOn(recognition, 'stop').mockImplementation(() => {});
  const abort = vi.spyOn(recognition, 'abort').mockImplementation(() => {});
  return { recognition, seen, stop, abort };
}
test('el plazo corre desde que el micrófono oye, no mientras ella da el permiso', async () => {
  const { recognition, seen, stop, abort } = startListening();
  await vi.advanceTimersByTimeAsync(20_000); // leyendo el permiso
  expect(seen.result).toBeUndefined();
  recognition.emit('audiostart');
  await vi.advanceTimersByTimeAsync(7999);
  expect(stop).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(abort).not.toHaveBeenCalled(); // abort() botaría lo oído
  recognition.emit('result', heard('buongiorno')); // lo que entrega stop()
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.result).toEqual({ ok: true, alternatives: ['buongiorno'] });
  expect(vi.getTimerCount()).toBe(0);
});
test('cuando ella empieza a hablar, el plazo se alarga', async () => {
  const { recognition, stop } = startListening();
  recognition.emit('audiostart');
  await vi.advanceTimersByTimeAsync(6000);
  recognition.emit('speechstart');
  await vi.advanceTimersByTimeAsync(7999);
  expect(stop).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(stop).toHaveBeenCalledTimes(1);
});
test('un reconocimiento que no avisa nada termina a los 60 segundos', async () => {
  const { seen, abort } = startListening();
  await vi.advanceTimersByTimeAsync(59_999);
  expect(seen.result).toBeUndefined();
  await vi.advanceTimersByTimeAsync(1);
  expect(seen.result).toEqual({ ok: false, reason: 'no-speech' });
  expect(abort).toHaveBeenCalledTimes(1);
});
test('con la señal abortada el micrófono se apaga, y abortada de antes ni se enciende', async () => {
  const controller = new AbortController();
  const { seen, abort } = startListening(controller.signal);
  controller.abort();
  await vi.advanceTimersByTimeAsync(0);
  expect(seen.result).toEqual({ ok: false, reason: 'aborted' });
  expect(abort).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
  const start = vi.spyOn(FakeRecognition.prototype, 'start');
  await expect(listenOnce(controller.signal)).resolves.toEqual({ ok: false, reason: 'aborted' });
  expect(start).not.toHaveBeenCalled();
});
test('callar corta lo que suena y descarta lo que estaba por sonar', async () => {
  const synth = stubSynth([v('it-IT')]);
  const playing = speak('uno');
  await vi.waitFor(() => expect(synth.spoken).toHaveLength(1));
  const cancels = synth.cancel.mock.calls.length;
  stopSpeaking();
  await expect(playing).resolves.toBeUndefined();
  expect(synth.cancel.mock.calls.length).toBeGreaterThan(cancels);

  synth.voices = [];
  const waiting = speak('due'); // todavía esperando las voces
  stopSpeaking();
  synth.voices = [v('it-IT')];
  synth.emit('voiceschanged');
  await waiting;
  expect(synth.spoken).toHaveLength(1);
});

test.each(['language-not-supported', 'service-not-allowed'])(
  'tras "%s" no se vuelve a ofrecer reconocer la voz mientras la app esté abierta',
  async (error) => {
    vi.stubGlobal('SpeechRecognition', FakeRecognition);
    vi.resetModules(); // una app recién abierta: nada recordado de otras pruebas
    const stt = await import('./stt');
    expect(stt.sttSupported()).toBe(true);
    const listened = stt.listenOnce();
    FakeRecognition.last.emit('error', { error });
    expect(await listened).toMatchObject({ reason: 'unsupported' });
    expect(stt.sttSupported()).toBe(false);
  },
);
test('otra falla del reconocimiento no se recuerda', async () => {
  vi.stubGlobal('SpeechRecognition', FakeRecognition);
  vi.resetModules();
  const stt = await import('./stt');
  const listened = stt.listenOnce();
  FakeRecognition.last.emit('error', { error: 'network' });
  await listened;
  expect(stt.sttSupported()).toBe(true);
});
