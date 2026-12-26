// Las pantallas con audios grabados: qué se baja, qué se avisa y qué pasa cuando no hay cómo escuchar.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Exercise } from '../../engine/exercises';
import type { AudioIndex } from '../../speech/audio';
import { clipUrl, downloadStage, dropOldClips, ensureClip, stageAudioStatus } from '../../speech/audio-cache';
import { listVoices, setAudioIndex } from '../../speech/tts';
import { initialState } from '../../storage/state';
import { renderApp, withQueue } from '../../test/render';
import type { Route } from '../router';

vi.mock('../../speech/audio-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio-cache')>()),
  clipUrl: vi.fn(async () => null),
  downloadStage: vi.fn(),
  dropOldClips: vi.fn(async () => {}),
  ensureClip: vi.fn(),
  stageAudioStatus: vi.fn(),
}));

vi.mock('../../speech/audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio')>()),
  playClip: vi.fn(async () => 'played'),
}));

const INDEX: AudioIndex = { voice: 'prueba', clips: { ciao: { file: 'audio/s1/a.opus', stage: 1, ms: 900 } } };
const NOTICE = 'Faltan los audios de esta etapa. Se bajan cuando tengas internet.';
const LESSON_1: Route = { name: 'lesson', lessonId: 'u01-l1' };
const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
const listens = (queue: Exercise[]) => queue.filter(({ kind }) => kind === 'listenChoose' || kind === 'listenWrite');

beforeEach(() => {
  setAudioIndex(INDEX);
  vi.mocked(downloadStage).mockResolvedValue('ready');
  vi.mocked(stageAudioStatus).mockResolvedValue('missing');
  vi.mocked(ensureClip).mockResolvedValue(true);
  // El Chrome de las pruebas no trae voces: así no se espera la lista.
  vi.spyOn(speechSynthesis, 'getVoices').mockReturnValue([
    { lang: 'es-ES', name: 'Voz', localService: true, default: true, voiceURI: 'es' },
  ]);
});
afterEach(() => {
  setAudioIndex(null);
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test('al abrir baja los audios de su etapa, y otra vez cuando vuelve la conexión; limpia los viejos solo al abrir', async () => {
  await renderApp();
  await expect.poll(() => vi.mocked(downloadStage).mock.calls).toEqual([[1, INDEX]]);
  dispatchEvent(new Event('online'));
  await expect
    .poll(() => vi.mocked(downloadStage).mock.calls)
    .toEqual([
      [1, INDEX],
      [1, INDEX],
    ]);
  expect(vi.mocked(dropOldClips).mock.calls).toEqual([[INDEX]]);
});
test('sin conexión y con audios por bajar, Aprender lo avisa; al volver la conexión el aviso se va', async () => {
  online(false);
  const { screen } = await renderApp();
  await expect.element(screen.getByText(NOTICE)).toBeVisible();
  online(true);
  dispatchEvent(new Event('online'));
  await expect.element(screen.getByText(NOTICE)).not.toBeInTheDocument();
});
test('cada vez que se queda sin conexión vuelve a mirar qué audios hay', async () => {
  const connection = online(false);
  const { screen } = await renderApp();
  await expect.element(screen.getByText(NOTICE)).toBeVisible();
  connection.mockReturnValue(true);
  dispatchEvent(new Event('online'));
  await expect.element(screen.getByText(NOTICE)).not.toBeInTheDocument();
  const reads = vi.mocked(stageAudioStatus).mock.calls.length;
  vi.mocked(stageAudioStatus).mockResolvedValue('ready'); // entretanto se bajaron
  connection.mockReturnValue(false);
  dispatchEvent(new Event('offline'));
  await expect.poll(() => vi.mocked(stageAudioStatus).mock.calls.length).toBeGreaterThan(reads);
  await expect.element(screen.getByText(NOTICE)).not.toBeInTheDocument();
});
test('sin conexión y con los audios ya guardados no hay aviso', async () => {
  online(false);
  vi.mocked(stageAudioStatus).mockResolvedValue('ready');
  const { screen } = await renderApp();
  await expect.element(screen.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect.element(screen.getByText(NOTICE)).not.toBeInTheDocument();
});
test('sin conexión, sin audios y sin voz italiana, la lección se arma sin ejercicios de escuchar', async () => {
  online(false);
  expect((await listVoices()).length).toBe(1);
  const { state } = await renderApp({ route: LESSON_1 });
  await expect.poll(() => state().activeSession?.queue.length).toBe(15);
  expect(listens(state().activeSession!.queue)).toEqual([]);
  expect(state().settings.listen).toBe(true);
});
test.each([
  ['hay conexión', true, 'missing'],
  ['hay parte de los audios', false, 'partial'],
] as const)('si %s, la lección trae ejercicios de escuchar', async (_case, connected, status) => {
  online(connected);
  vi.mocked(stageAudioStatus).mockResolvedValue(status);
  const { state } = await renderApp({ route: LESSON_1 });
  await expect.poll(() => state().activeSession?.queue.length).toBe(15);
  expect(listens(state().activeSession!.queue)).toHaveLength(2);
});
test('un ejercicio de escuchar cuyo audio no está ni se puede bajar se omite solo, sin contar como error', async () => {
  vi.mocked(ensureClip).mockResolvedValue(false);
  const listen: Exercise = {
    kind: 'listenChoose',
    id: 'u01-l2#1',
    itemId: 'u01-w11',
    audioText: 'Ciao',
    options: ['hola', 'pan', 'casa', 'sol'],
    answer: 0,
  };
  const choose: Exercise = {
    kind: 'choose',
    id: 'u01-l2#2',
    itemId: 'u01-w11',
    direction: 'it-es',
    prompt: 'ciao',
    options: ['hola', 'pan', 'casa', 'sol'],
    answer: 0,
  };
  const { screen, state } = await renderApp({
    state: withQueue([listen, choose]),
    route: { name: 'lesson', lessonId: 'u01-l2' },
  });
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  expect(state().activeSession!.firstTry).toEqual({ 'u01-l2#1': 'skipped' });
  expect(state().settings.listen).toBe(true);
});
test('sin voz italiana pero con el audio de la bienvenida, un «Sí» deja escuchar encendido y la lección no avisa nada', async () => {
  vi.mocked(clipUrl).mockResolvedValue('blob:poli');
  const { screen, state } = await renderApp({ state: initialState(), route: { name: 'welcome' } });
  for (const name of ['Empezar', 'Seguir', 'Sí', 'Ahora no', 'Listo', 'Continuar', 'Entendido'])
    await screen.getByRole('button', { name, exact: true }).click();
  await expect.poll(() => state().activeSession?.lessonId).toBe('u01-l1');
  expect(listens(state().activeSession!.queue)).toHaveLength(2);
  await expect.element(screen.getByText('1 de 15')).toBeVisible();
  expect(document.querySelector('.notice')).toBeNull();
  expect(state().settings.listen).toBe(true);
});
