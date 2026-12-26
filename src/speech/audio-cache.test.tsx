// En el navegador, y no en Node, porque usa el Cache Storage de verdad. La red es simulada.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { AudioIndex } from './audio';
import {
  AUDIO_CACHE,
  clipUrl,
  downloadStage,
  dropOldClips,
  ensureClip,
  releaseClip,
  stageAudioStatus,
} from './audio-cache';

const clip = (name: string, stage: number) => ({ file: `audio/s${stage}/${name}.opus`, stage, ms: 900 });
const INDEX: AudioIndex = {
  voice: 'prueba',
  clips: { uno: clip('a', 1), due: clip('b', 1), tre: clip('c', 1), otto: clip('z', 2) },
};
const ogg = (name: string) => new Response(`OggS ${name}`);
const nameOf = (url: string) => url.split('/').at(-1)!;
/** La red: responde cada archivo, salvo lo que diga `reply`. */
const network = vi.fn(async (url: string) => ogg(nameOf(url)));
const asked = () => network.mock.calls.map(([url]) => nameOf(url)).toSorted();
const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);

beforeEach(async () => {
  await caches.delete(AUDIO_CACHE);
  network.mockReset().mockImplementation(async (url) => ogg(nameOf(url)));
  vi.stubGlobal('fetch', network);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('bajar una etapa la deja lista, avisa cómo va y no toca las otras', async () => {
  expect(await stageAudioStatus(1, INDEX)).toBe('missing');
  const progress: string[] = [];
  expect(await downloadStage(1, INDEX, (done, total) => progress.push(`${done}/${total}`))).toBe('ready');
  expect(progress).toEqual(['1/3', '2/3', '3/3']);
  expect(await stageAudioStatus(2, INDEX)).toBe('missing');
  expect(await stageAudioStatus(5, INDEX)).toBe('ready'); // no tiene audios en el índice
});
test('una bajada cortada queda parcial y se completa después sin bajar de nuevo lo que ya está', async () => {
  network.mockImplementation(async (url) => {
    if (nameOf(url) !== 'a.opus') throw new TypeError('sin red');
    return ogg('a.opus');
  });
  expect(await downloadStage(1, INDEX)).toBe('partial');
  network.mockReset().mockImplementation(async (url) => ogg(nameOf(url)));
  expect(await downloadStage(1, INDEX)).toBe('ready');
  expect(asked()).toEqual(['b.opus', 'c.opus']);
});
test('dos pedidos a la vez de la misma etapa bajan una sola vez', async () => {
  await Promise.all([downloadStage(1, INDEX), downloadStage(1, INDEX)]);
  expect(asked()).toEqual(['a.opus', 'b.opus', 'c.opus']);
});
test('sin conexión no pide nada', async () => {
  online(false);
  expect(await downloadStage(1, INDEX)).toBe('missing');
  expect(network).not.toHaveBeenCalled();
});
test('una página que responde 200 en vez del audio no se guarda', async () => {
  network.mockImplementation(async () => new Response('<!doctype html>Acepta las condiciones de la wifi'));
  expect(await downloadStage(1, INDEX)).toBe('missing');
});
const savedNames = async () => (await (await caches.open(AUDIO_CACHE)).keys()).map(({ url }) => nameOf(url)).toSorted();
test('con un índice nuevo baja el audio que cambió; el anterior lo borra solo la limpieza', async () => {
  await downloadStage(1, INDEX);
  const fixed: AudioIndex = { voice: 'prueba', clips: { ...INDEX.clips, due: clip('nuevo', 1) } };
  expect(await stageAudioStatus(1, fixed)).toBe('partial');
  network.mockClear();
  expect(await downloadStage(1, fixed)).toBe('ready');
  expect(asked()).toEqual(['nuevo.opus']);
  await downloadStage(1, INDEX); // una pestaña con la versión anterior, al volver la conexión
  expect(await savedNames()).toEqual(['a.opus', 'b.opus', 'c.opus', 'nuevo.opus']);
  await dropOldClips(fixed);
  expect(await savedNames()).toEqual(['a.opus', 'c.opus', 'nuevo.opus']);
});
test('la dirección de un audio: local si está guardado, de red si no, y null sin archivo en el índice', async () => {
  expect(await clipUrl('uno', INDEX)).toBe(`${import.meta.env.BASE_URL}audio/s1/a.opus`);
  expect(await clipUrl('quattro', INDEX)).toBeNull();
  await downloadStage(1, INDEX);
  network.mockRejectedValue(new TypeError('sin red'));
  const url = (await clipUrl('uno', INDEX))!;
  expect(url).toMatch(/^blob:/);
  vi.unstubAllGlobals();
  expect(await (await fetch(url)).text()).toBe('OggS a.opus');
  releaseClip(url);
  await expect(fetch(url)).rejects.toThrow();
});
test('un audio de la interfaz se pide siempre: lo entrega el service worker', async () => {
  const index: AudioIndex = {
    voice: 'prueba',
    clips: { ciao: { file: 'audio/ui/a.opus', stage: 0, ms: 900 } },
  };
  expect(await clipUrl('ciao', index)).toMatch(/^blob:/);
  expect(await ensureClip('ciao', index)).toBe(true);
  network.mockRejectedValue(new TypeError('sin red'));
  expect(await clipUrl('ciao', index)).toBe(`${import.meta.env.BASE_URL}audio/ui/a.opus`);
  expect(await ensureClip('ciao', index)).toBe(false);
});
test('asegurar un audio lo baja y lo deja guardado', async () => {
  expect(await ensureClip('uno', INDEX)).toBe(true);
  network.mockRejectedValue(new TypeError('sin red'));
  expect(await ensureClip('uno', INDEX)).toBe(true);
  expect(await ensureClip('due', INDEX)).toBe(false);
  expect(await ensureClip('quattro', INDEX)).toBe(false);
  expect(await stageAudioStatus(1, INDEX)).toBe('partial');
});
test('sin almacenamiento, suena desde la red', async () => {
  vi.spyOn(caches, 'open').mockRejectedValue(new DOMException('bloqueado', 'SecurityError'));
  await expect(dropOldClips(INDEX)).resolves.toBeUndefined();
  expect(await stageAudioStatus(1, INDEX)).toBe('missing');
  expect(await downloadStage(1, INDEX)).toBe('missing');
  expect(await clipUrl('uno', INDEX)).toBe(`${import.meta.env.BASE_URL}audio/s1/a.opus`);
  expect(await ensureClip('uno', INDEX)).toBe(true);
});
