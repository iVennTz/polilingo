// Lo que suena con `playClip` directo no deja que la voz del teléfono hable encima: un `speak` cortado antes de sonar
// la usaría de respaldo. Aquí `speak` y `stopSpeaking` son los de verdad.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Exercise } from '../../engine/exercises';
import { playClip, type AudioIndex } from '../../speech/audio';
import { startRecording } from '../../speech/recorder';
import { setAudioIndex } from '../../speech/tts';
import { initialState } from '../../storage/state';
import { renderApp, withQueue } from '../../test/render';

vi.mock('../../speech/audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio')>()),
  playClip: vi.fn(),
}));
vi.mock('../../speech/audio-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio-cache')>()),
  clipUrl: vi.fn(async () => '/modelo.opus'),
  downloadStage: vi.fn(async () => 'ready'),
  dropOldClips: vi.fn(async () => {}),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: () => false }));
vi.mock('../../speech/recorder', () => ({ micPermission: async () => 'granted', startRecording: vi.fn() }));

const INDEX: AudioIndex = { voice: 'prueba', clips: { buongiorno: { file: 'audio/s1/a.opus', stage: 1, ms: 900 } } };
const say: Exercise = {
  kind: 'speak',
  id: 'u01-l2#1',
  itemId: 'u01-p07',
  target: 'Buongiorno',
  es: 'Buenos días',
};

/** Como el de verdad, cada pedido corta el anterior, que aquí nunca alcanza a sonar. */
function stubPlayer() {
  const waiting: ((outcome: 'failed') => void)[] = [];
  vi.mocked(playClip).mockImplementation(() => {
    waiting.splice(0).forEach((cut) => cut('failed'));
    return new Promise((resolve) => waiting.push(resolve));
  });
}

/** La voz italiana del teléfono: anota lo que dice. */
function stubPhone() {
  const said: string[] = [];
  class Utterance extends EventTarget {
    constructor(readonly text: string) {
      super();
    }
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ lang: 'it-IT', name: 'Voce', localService: true }],
    cancel: () => {},
    speak: (utterance: Utterance) => {
      said.push(utterance.text);
      utterance.dispatchEvent(new Event('end'));
    },
  });
  return said;
}

/** Termina cuando la prueba la detiene, con algo grabado. */
function stubRecording() {
  let end!: () => void;
  const finished = new Promise<Blob>((resolve) => {
    end = () => resolve(new Blob(['OggS'], { type: 'audio/webm' }));
  });
  vi.mocked(startRecording).mockResolvedValue({ ok: true, recording: { finished, stop: end, cancel: end } });
}

const calls = () => vi.mocked(playClip).mock.calls.length;
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  vi.clearAllMocks();
  setAudioIndex(INDEX);
});
afterEach(() => {
  setAudioIndex(null);
  vi.unstubAllGlobals();
});

test('«Oírme» no deja que la voz del teléfono hable encima de su grabación', async () => {
  const said = stubPhone();
  stubPlayer();
  stubRecording();
  const { screen } = await renderApp({ state: withQueue([say]), route: { name: 'lesson', lessonId: 'u01-l2' } });
  const button = (name: string) => screen.getByRole('button', { name, exact: true });
  await button('Grabarme').click();
  await button('Ya la dije').click();
  await expect.element(button('Oírme')).toBeEnabled();
  const before = calls();
  await button('Escuchar otra vez').click();
  await expect.poll(calls).toBe(before + 1); // el modelo está por sonar
  await button('Oírme').click();
  await expect.poll(calls).toBe(before + 2);
  expect(vi.mocked(playClip).mock.calls.at(-1)![0]).toMatch(/^blob:/);
  await settle();
  expect(said).toEqual([]);
});

test('en la bienvenida, «Escuchar otra vez» no deja que el teléfono hable encima del audio grabado', async () => {
  const said = stubPhone();
  stubPlayer();
  vi.mocked(playClip).mockResolvedValueOnce('failed'); // el primero no suena: se prueba con `speak`
  const { screen } = await renderApp({ state: initialState(), route: { name: 'welcome' } });
  await screen.getByRole('button', { name: 'Empezar' }).click();
  await screen.getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(calls).toBe(2); // el de `speak` está por sonar
  await screen.getByRole('button', { name: 'Escuchar otra vez' }).click();
  await expect.poll(calls).toBe(3);
  await settle();
  expect(said).toEqual([]);
});
