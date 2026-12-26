import { afterEach, expect, test, vi } from 'vitest';
import { audioKey, clipFor, playClip, stopClip, type AudioIndex } from './audio';

test.each([
  ['Va bene.', 'va bene'],
  ['va bene', 'va bene'],
  ['Va bene?', 'va bene?'],
  ['Ciao!', 'ciao!'],
  ['  Va   bene,  ', 'va bene'],
  ["È un po' tardi.", "è un po' tardi"],
  ['Che bel nome! Come stai?', 'che bel nome! come stai?'],
])('la clave de "%s" es "%s"', (text, key) => {
  expect(audioKey(text)).toBe(key); // la misma tabla que tools/voz/test_textos.py
});
test('clipFor da el archivo del texto, o null', () => {
  const index: AudioIndex = { voice: 'prueba', clips: { 'va bene': { file: 'audio/s1/a.opus', stage: 1, ms: 900 } } };
  expect(clipFor('Va bene.', index)).toBe('audio/s1/a.opus');
  expect(clipFor('Va bene?', index)).toBeNull();
  expect(clipFor('constructor', index)).toBeNull();
});

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  static refuse = false;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
  duration = 2;
  pause = vi.fn();
  constructor(readonly src: string) {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    return FakeAudio.refuse ? Promise.reject(new DOMException('sin permiso', 'NotAllowedError')) : Promise.resolve();
  }
  emit(type: string) {
    this.dispatchEvent(new Event(type));
  }
}
const stubAudio = (refuse = false) => {
  FakeAudio.all = [];
  FakeAudio.refuse = refuse;
  vi.stubGlobal('Audio', FakeAudio);
};
afterEach(() => {
  stopClip();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('se resuelve al terminar, a velocidad normal o a 0,75 sin cambiar el tono', async () => {
  stubAudio();
  for (const [slow, rate] of [
    [false, 1],
    [true, 0.75],
  ] as const) {
    const playing = playClip('a.opus', { slow });
    const audio = FakeAudio.all.at(-1)!;
    expect(audio).toMatchObject({ src: 'a.opus', playbackRate: rate, preservesPitch: true });
    audio.emit('playing');
    audio.emit('ended');
    expect(await playing).toBe('played');
  }
});
test('uno nuevo corta el anterior; cortado cuando ya sonaba cuenta como que sonó', async () => {
  stubAudio();
  const first = playClip('a.opus');
  FakeAudio.all[0].emit('playing');
  const second = playClip('b.opus');
  expect(await first).toBe('played');
  expect(FakeAudio.all[0].pause).toHaveBeenCalled();
  stopClip(); // el segundo no alcanzó a sonar
  expect(await second).toBe('failed');
});
test('si no carga, no lo dejan sonar o no hay reproductor, falla sin lanzar', async () => {
  stubAudio();
  const broken = playClip('a.opus');
  FakeAudio.all[0].emit('error');
  expect(await broken).toBe('failed');
  stubAudio(true);
  expect(await playClip('a.opus')).toBe('failed');
  vi.stubGlobal('Audio', undefined);
  expect(await playClip('a.opus')).toBe('failed');
});
test('una llamada que lo pausa no deja la lección esperando', async () => {
  stubAudio();
  const playing = playClip('a.opus');
  FakeAudio.all[0].emit('playing');
  FakeAudio.all[0].emit('pause');
  expect(await playing).toBe('played');
});
test('si el reproductor no avisa nada, termina igual y no queda ningún temporizador', async () => {
  vi.useFakeTimers();
  stubAudio();
  const silent = playClip('a.opus');
  await vi.advanceTimersByTimeAsync(5000); // no empezó a sonar
  expect(await silent).toBe('failed');
  const endless = playClip('a.opus');
  FakeAudio.all[1].emit('playing');
  await vi.advanceTimersByTimeAsync(5000); // 2 s de audio y 3 de margen
  expect(await endless).toBe('played');
  expect(vi.getTimerCount()).toBe(0);
});
