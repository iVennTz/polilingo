// En el navegador, con MediaRecorder de verdad y un tono en vez del micrófono.
import { afterEach, expect, test, vi } from 'vitest';
import { micPermission, RECORD_MAX_MS, startRecording, type Recording } from './recorder';

/** Un micrófono que suena siempre. */
function fakeMic() {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const mic = audio.createMediaStreamDestination();
  tone.connect(mic);
  tone.start();
  vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockResolvedValue(mic.stream);
  return mic.stream.getTracks()[0];
}
async function record(): Promise<Recording> {
  const result = await startRecording();
  if (!result.ok) throw new Error(result.reason);
  return result.recording;
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('graba, y al detenerla entrega el audio y apaga el micrófono', async () => {
  const track = fakeMic();
  const recording = await record();
  await wait(300);
  expect(track.readyState).toBe('live');
  recording.stop();
  const blob = await recording.finished;
  expect(blob!.size).toBeGreaterThan(0);
  expect(blob!.type).toMatch(/^audio\//);
  expect(track.readyState).toBe('ended');
});
test('cancelar apaga el micrófono y no entrega nada', async () => {
  const track = fakeMic();
  const recording = await record();
  await wait(100);
  recording.cancel();
  expect(await recording.finished).toBeNull();
  expect(track.readyState).toBe('ended');
});
test('si la página queda en segundo plano, cancela y apaga el micrófono', async () => {
  const track = fakeMic();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const recording = await record();
  await wait(100);
  document.dispatchEvent(new Event('visibilitychange')); // sigue a la vista
  expect(track.readyState).toBe('live');
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(await recording.finished).toBeNull();
  expect(track.readyState).toBe('ended');
});
test('si el permiso llega con la página en segundo plano, no graba', async () => {
  const track = fakeMic();
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  expect(await (await record()).finished).toBeNull();
  expect(track.readyState).toBe('ended');
});
test('se detiene sola en el plazo', async () => {
  fakeMic();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const recording = await record();
  await vi.advanceTimersByTimeAsync(RECORD_MAX_MS);
  await recording.finished; // si no se detuviera, la prueba no terminaría
  expect(vi.getTimerCount()).toBe(0);
});
test.each([
  ['NotAllowedError', 'denied'],
  ['NotFoundError', 'failed'],
])('si el navegador responde %s, el motivo es %s', async (name, reason) => {
  vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(new DOMException('', name));
  expect(await startRecording()).toEqual({ ok: false, reason });
});
test('el permiso es el que dice el navegador, y si no responde es desconocido', async () => {
  const query = vi.spyOn(navigator.permissions, 'query');
  const status = await navigator.permissions.query({ name: 'geolocation' });
  vi.spyOn(status, 'state', 'get').mockReturnValue('denied');
  query.mockResolvedValue(status);
  expect(await micPermission()).toBe('denied');
  query.mockRejectedValue(new TypeError('no se conoce'));
  expect(await micPermission()).toBe('unknown');
});
