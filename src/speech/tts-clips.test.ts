// `speak` con audios grabados: primero el archivo, después la voz del teléfono.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { playClip, type AudioIndex } from './audio';
import { clipUrl, ensureClip, releaseClip } from './audio-cache';
import { canSpeak, setAudioIndex, speak, stopSpeaking, ttsReady } from './tts';

vi.mock('./audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./audio')>()),
  playClip: vi.fn(),
}));
vi.mock('./audio-cache', () => ({ clipUrl: vi.fn(), ensureClip: vi.fn(), releaseClip: vi.fn() }));

const INDEX: AudioIndex = { voice: 'prueba', clips: { ciao: { file: 'audio/s1/a.opus', stage: 1, ms: 900 } } };
/** Lo que dice la voz del teléfono, que termina de inmediato. */
function stubPhone(lang: string) {
  const said: string[] = [];
  class Utterance extends EventTarget {
    constructor(readonly text: string) {
      super();
    }
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ lang, name: lang, localService: true }],
    cancel: () => {},
    speak: (utterance: Utterance) => {
      said.push(utterance.text);
      utterance.dispatchEvent(new Event('end'));
    },
  });
  return said;
}

beforeEach(() => {
  setAudioIndex(INDEX);
  vi.mocked(clipUrl).mockImplementation(async (key) => (key === 'ciao' ? 'blob:ciao' : null));
  vi.mocked(playClip).mockResolvedValue('played');
  vi.mocked(ensureClip).mockResolvedValue(false);
});
afterEach(() => {
  setAudioIndex(null);
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test('con archivo lo reproduce, suelta su dirección y no usa la voz del teléfono', async () => {
  const said = stubPhone('it-IT');
  await speak('Ciao.', { slow: true });
  expect(playClip).toHaveBeenCalledExactlyOnceWith('blob:ciao', { slow: true });
  expect(releaseClip).toHaveBeenCalledWith('blob:ciao');
  expect(said).toEqual([]);
});
test('sin archivo, o si el archivo falla, usa la voz italiana del teléfono', async () => {
  const said = stubPhone('it-IT');
  await speak('Buonasera');
  vi.mocked(playClip).mockResolvedValue('failed');
  await speak('Ciao');
  expect(said).toEqual(['Buonasera', 'Ciao']);
});
test('sin archivo y sin voz italiana no suena nada, ni con voz de otro idioma, y no lanza', async () => {
  const said = stubPhone('en-US');
  await expect(speak('Buonasera')).resolves.toBeUndefined();
  expect(said).toEqual([]);
  vi.unstubAllGlobals();
  await expect(speak('Buonasera')).resolves.toBeUndefined(); // tampoco sin síntesis de voz
});
test('callar, o pedir otra frase, mientras busca el archivo descarta la primera', async () => {
  const said = stubPhone('it-IT');
  const search: ((url: string) => void)[] = [];
  vi.mocked(clipUrl).mockImplementationOnce(() => new Promise((resolve) => search.push(resolve)));
  const first = speak('Ciao');
  await speak('Buonasera');
  search[0]('blob:tarde');
  await first;
  expect(playClip).not.toHaveBeenCalled();
  expect(releaseClip).toHaveBeenCalledWith('blob:tarde');
  vi.mocked(clipUrl).mockImplementationOnce(() => new Promise((resolve) => search.push(resolve)));
  const waiting = speak('Ciao');
  stopSpeaking();
  search[1]('blob:tarde');
  await waiting;
  expect(playClip).not.toHaveBeenCalled();
  expect(said).toEqual(['Buonasera']);
});
test('con índice se puede escuchar sin voz del teléfono; sin índice, no', async () => {
  expect(await ttsReady()).toBe(true);
  setAudioIndex(null);
  expect(await ttsReady()).toBe(false);
});
test('un texto puede sonar si su audio está o se pudo bajar', async () => {
  stubPhone('en-US');
  expect(await canSpeak('Ciao.')).toBe(false);
  vi.mocked(ensureClip).mockResolvedValueOnce(true);
  expect(await canSpeak('Ciao.')).toBe(true);
  expect(ensureClip).toHaveBeenLastCalledWith('ciao', INDEX);
});
test('sin índice, un texto puede sonar solo si hay voz italiana, y no se busca ningún audio', async () => {
  setAudioIndex(null);
  stubPhone('en-US');
  expect(await canSpeak('Ciao.')).toBe(false);
  const said = stubPhone('it-IT');
  expect(await canSpeak('Ciao.')).toBe(true);
  await speak('Ciao.');
  expect(said).toEqual(['Ciao.']);
  expect(ensureClip).not.toHaveBeenCalled();
  expect(clipUrl).not.toHaveBeenCalled();
});
test('con voz italiana en el teléfono puede sonar sin esperar el audio, también si la lista de voces llega tarde', async () => {
  vi.mocked(ensureClip).mockReturnValue(new Promise(() => {})); // mala señal: no responde
  stubPhone('it-IT');
  expect(await canSpeak('Ciao.')).toBe(true);
  expect(ensureClip).not.toHaveBeenCalled();

  let voices: { lang: string; name: string; localService: boolean }[] = [];
  const phone = Object.assign(new EventTarget(), { getVoices: () => voices, cancel: () => {} });
  vi.stubGlobal('speechSynthesis', phone);
  const answer = canSpeak('Ciao.');
  voices = [{ lang: 'it-IT', name: 'Voce', localService: true }];
  phone.dispatchEvent(new Event('voiceschanged'));
  expect(await answer).toBe(true);
});
