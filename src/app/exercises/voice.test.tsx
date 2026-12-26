// Escuchar, hablar y diálogo, dentro de la lección. Con renderApp y withQueue de 'src/test/render'; la voz y el
// micrófono son los simulados: speak, canSpeak, ttsReady, listenOnce, sttSupported y startRecording.
import { beforeEach, expect, test, vi } from 'vitest';
import type { Exercise } from '../../engine/exercises';
import { SPEAK_ATTEMPTS } from '../../engine/spoken';
import { playClip } from '../../speech/audio';
import { micPermission, startRecording, type Recording } from '../../speech/recorder';
import { listenOnce, sttSupported } from '../../speech/stt';
import { canSpeak, speak, ttsReady, voiceStatus } from '../../speech/tts';
import type { AppState } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { renderApp, withQueue } from '../../test/render';
import type { Route } from '../router';

vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(),
  canSpeak: vi.fn(),
  ttsReady: vi.fn(),
  voiceStatus: vi.fn(),
}));
vi.mock('../../speech/audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio')>()),
  playClip: vi.fn(async () => 'played'),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn() }));
vi.mock('../../speech/recorder', () => ({ micPermission: vi.fn(), startRecording: vi.fn() }));

const LESSON_2: Route = { name: 'lesson', lessonId: 'u01-l2' };
const NO_VOICE =
  'Este teléfono no tiene voz italiana instalada. Las lecciones siguen sin ejercicios de escuchar. Puedes instalarla en los ajustes de voz del teléfono y activarlos de nuevo en Yo.';
const choose = (n: number): Exercise => ({
  kind: 'choose',
  id: `u01-l2#${n}`,
  itemId: 'u01-w11',
  direction: 'it-es',
  prompt: 'ciao',
  options: ['hola', 'pan', 'casa', 'sol'],
  answer: 0,
});
const listenChoose = (n: number): Exercise => ({
  kind: 'listenChoose',
  id: `u01-l2#${n}`,
  itemId: 'u01-w11',
  audioText: 'Buongiorno',
  options: ['buenos días', 'pan', 'casa', 'sol'],
  answer: 0,
});
const listenWrite = (n: number): Exercise => ({
  kind: 'listenWrite',
  id: `u01-l2#${n}`,
  itemId: 'u01-p07',
  audioText: 'Buongiorno',
  accepts: ['Buongiorno'],
});
const say = (n: number): Exercise => ({
  kind: 'speak',
  id: `u01-l2#${n}`,
  itemId: 'u01-p07',
  target: 'Buongiorno',
  es: 'Buenos días',
});
const firstTry = (state: () => AppState) => state().activeSession!.firstTry;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(speak).mockResolvedValue(undefined);
  vi.mocked(canSpeak).mockResolvedValue(true);
  vi.mocked(ttsReady).mockResolvedValue(true);
  vi.mocked(voiceStatus).mockReturnValue('missing'); // vale cuando ttsReady dice que no
  vi.mocked(sttSupported).mockReturnValue(true);
  vi.mocked(micPermission).mockResolvedValue('granted');
});

test('hablar: acierta y entrega correct', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: true, alternatives: ['buongiorno'] });
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});
test('hablar: tres intentos fallidos entregan skipped y dicen que no cuenta como error', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: true, alternatives: ['altro'] });
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('No te entendí bien. Prueba otra vez.')).toBeVisible();
  for (let i = 1; i < SPEAK_ATTEMPTS; i++) await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
  expect(listenOnce).toHaveBeenCalledTimes(3);
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
});
test('hablar: no oír nada gasta un intento y deja probar otra vez', async () => {
  vi.mocked(listenOnce)
    .mockResolvedValueOnce({ ok: false, reason: 'no-speech' })
    .mockResolvedValueOnce({ ok: true, alternatives: ['buongiorno'] });
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('No se oyó nada. Prueba otra vez.')).toBeVisible();
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});
test('hablar: sin permiso de micrófono entrega skipped', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'denied' });
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
});
test('hablar: con el micrófono negado, el que sigue es «escucha y repite», sin aviso y sin apagar hablar', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'denied', detail: 'not-allowed' });
  const { screen, state } = await renderApp({ state: withQueue([say(1), say(2), choose(3)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  await expect.element(screen.getByText('2 de 3')).toBeVisible();
  expect(document.querySelector('.notice')).toBeNull();
  await expect.element(screen.getByRole('button', { name: 'Grabarme' })).not.toBeInTheDocument(); // no se vuelve a pedir
  expect(state().settings.speak).toBe(true);
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
  expect(listenOnce).toHaveBeenCalledTimes(1);
});
test('ahora no puedo escuchar pausa la voz 15 minutos y omite', async () => {
  const before = Date.now();
  const { screen, state } = await renderApp({ state: withQueue([listenChoose(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Ahora no puedo escuchar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
  const until = state().settings.voicePausedUntil;
  expect(until).toBeGreaterThanOrEqual(before + 15 * 60 * 1000);
  expect(until).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000);
});
test('con la voz en pausa, los ejercicios de escuchar y de hablar que quedan se omiten solos', async () => {
  const { screen, state } = await renderApp({
    state: withQueue([listenChoose(1), say(2), listenWrite(3), choose(4)]),
    route: LESSON_2,
  });
  await screen.getByRole('button', { name: 'Ahora no puedo escuchar' }).click();
  await expect.element(screen.getByText('4 de 4')).toBeVisible();
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped', 'u01-l2#2': 'skipped', 'u01-l2#3': 'skipped' });
});
test('escuchar: reproduce el audio al aparecer, y más lento si se pide', async () => {
  const { screen } = await renderApp({ state: withQueue([listenChoose(1), choose(2)]), route: LESSON_2 });
  await expect.poll(() => vi.mocked(speak).mock.calls.map((call) => call[0])).toContain('Buongiorno');
  await screen.getByRole('button', { name: 'Más lento' }).click();
  expect(speak).toHaveBeenLastCalledWith('Buongiorno', { slow: true });
});
test('sin voz italiana, el aviso aparece una sola vez en la lección y lo de escuchar se omite solo', async () => {
  vi.mocked(ttsReady).mockResolvedValue(false);
  const { screen, state } = await renderApp({
    state: withQueue([listenChoose(1), choose(2), choose(3)]),
    route: LESSON_2,
  });
  await expect.element(screen.getByText(NO_VOICE)).toBeVisible();
  await expect.element(screen.getByText('2 de 3')).toBeVisible(); // el de escuchar se resolvió solo
  expect(state().settings).toMatchObject({ listen: false, speak: true });
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('3 de 3')).toBeVisible();
  await expect.element(screen.getByText(NO_VOICE)).not.toBeInTheDocument(); // no se repite en cada ejercicio
});
test('con la lista de voces sin llegar, lo de escuchar se omite en esa lección sin tocar los ajustes', async () => {
  vi.mocked(ttsReady).mockResolvedValue(false);
  vi.mocked(voiceStatus).mockReturnValue('unknown');
  const lesson = withQueue([listenChoose(1), choose(2), listenWrite(3)]);
  const { screen, state } = await renderApp({ state: lesson, route: LESSON_2 });
  await expect.element(screen.getByText('2 de 3')).toBeVisible();
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
  expect(state().settings.listen).toBe(true);
  await expect.element(screen.getByText(NO_VOICE)).not.toBeInTheDocument();
  await screen.unmount();

  // En la siguiente vuelve a mirar, y con la voz ya cargada se escucha.
  vi.mocked(ttsReady).mockResolvedValue(true);
  const next = await renderApp({ state: lesson, route: LESSON_2 });
  await expect.element(next.screen.getByRole('button', { name: 'Más lento' })).toBeVisible();
});
test('sin reconocimiento de voz no hay aviso, hablar sigue encendido y es «escucha y repite»', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  expect(document.querySelector('.notice')).toBeNull();
  expect(state().settings).toMatchObject({ listen: true, speak: true });
});
test('escuchar y escribir: la respuesta correcta da correct', async () => {
  const { screen, state } = await renderApp({ state: withQueue([listenWrite(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('textbox').fill('Buongiorno');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});
test('diálogo: elegir la respuesta correcta da correct', async () => {
  const dialogue = testContent.units[0].dialogue;
  const question = dialogue.questions[0];
  const ask: Exercise = { kind: 'dialogue', id: 'u01-l2#1', dialogueId: dialogue.id, question };
  const { screen, state } = await renderApp({ state: withQueue([ask, choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText(dialogue.lines[0].it, { exact: true })).toBeVisible();
  await expect.element(screen.getByText(dialogue.lines[0].es, { exact: true })).not.toBeInTheDocument(); // la traducción espera a que compruebe
  await screen.getByRole('button', { name: question.options[question.answer], exact: true }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText(dialogue.lines[0].es, { exact: true })).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});
test('diálogo: oírlo dice cada línea por separado y en orden', async () => {
  const dialogue = testContent.units[0].dialogue;
  const ask: Exercise = { kind: 'dialogue', id: 'u01-l2#1', dialogueId: dialogue.id, question: dialogue.questions[0] };
  const { screen } = await renderApp({ state: withQueue([ask, choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Oír el diálogo' }).click();
  await expect
    .poll(() => vi.mocked(speak).mock.calls.map((call) => call[0]))
    .toEqual(dialogue.lines.map((line) => line.it));
});
test('diálogo: sin con qué oírlo no hay botón, y la pregunta se responde igual', async () => {
  vi.mocked(canSpeak).mockResolvedValue(false);
  const { id: dialogueId, lines, questions } = testContent.units[0].dialogue;
  const dialogueAsk: Exercise = { kind: 'dialogue', id: 'u01-l2#1', dialogueId, question: questions[0] };
  const { screen } = await renderApp({ state: withQueue([dialogueAsk, choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText(lines[0].it, { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Oír el diálogo' })).not.toBeInTheDocument();
  await expect.element(screen.getByRole('button', { name: questions[0].options[0], exact: true })).toBeVisible();
});
test('el botón "Esto está mal" arma el reporte del ejercicio en pantalla y confirma que quedó copiado', async () => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); // sin compartir: el reporte va al portapapeles
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const { screen } = await renderApp({ state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Esto está mal' }).click();
  await expect.element(screen.getByText('Copiado. Pégalo en un mensaje para Pablo.')).toBeVisible();
  const report = writeText.mock.calls[0][0];
  for (const part of ['Polilingo: esto está mal', __APP_VERSION__, 'u01-l2#1', 'ciao', 'hola'])
    expect(report).toContain(part);
});

// Propias.
const ask = (n: number): Exercise => {
  const { id: dialogueId, questions } = testContent.units[0].dialogue;
  return { kind: 'dialogue', id: `u01-l2#${n}`, dialogueId, question: questions[0] };
};
/** Sin hoja de compartir: el reporte va al portapapeles, que hace lo que la prueba le diga. */
function stubClipboard(result: () => Promise<void> = async () => {}) {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  return vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(result);
}
/** Un `speak` o un `listenOnce` que queda en curso hasta que la prueba lo termine. */
function pending<T>() {
  let finish!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    finish = resolve;
  });
  return { promise, finish: (value: T) => finish(value) };
}

test.each([
  ['Escucha y elige qué significa', listenChoose(1)],
  ['Escucha y escribe en italiano', listenWrite(1)],
  ['Di la frase en voz alta', say(1)],
  ['Lee el diálogo y responde', ask(1)],
])('arriba del ejercicio dice "%s", con el estilo de las demás', async (instruction, exercise) => {
  const { screen } = await renderApp({ state: withQueue([exercise, choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText(instruction, { exact: true })).toHaveClass('instruction');
});

test('"Esto está mal" sigue después de comprobar, con lo que ella escribió', async () => {
  const writeText = stubClipboard();
  const { screen } = await renderApp({ state: withQueue([listenWrite(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('textbox').fill('Buonasera');
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await expect.element(screen.getByText('La respuesta es: BuongiornoEscribiste: Buonasera')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Ahora no puedo escuchar' })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Esto está mal' }).click(); // hay uno solo
  await expect.element(screen.getByText('Copiado. Pégalo en un mensaje para Pablo.')).toBeVisible();
  expect(writeText.mock.calls[0][0].split('\n')).toContain('Respuesta: Buonasera');
});

test('si no se pudo copiar el reporte, lo dice; si se abrió la hoja de compartir, no dice nada', async () => {
  stubClipboard(() => Promise.reject(new Error('sin permiso')));
  const { screen } = await renderApp({ state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  const report = screen.getByRole('button', { name: 'Esto está mal' });
  await report.click();
  await expect.element(screen.getByText('No se pudo copiar el reporte.')).toBeVisible();

  const share = vi.fn(async () => {});
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  await report.click();
  await expect.element(screen.getByText('No se pudo copiar el reporte.')).not.toBeInTheDocument();
  await expect.element(screen.getByText('Copiado. Pégalo en un mensaje para Pablo.')).not.toBeInTheDocument();
  expect(share).toHaveBeenCalledTimes(1);
});

test('hablar: mientras escucha, el botón queda deshabilitado y lo dice', async () => {
  const heard = pending<Awaited<ReturnType<typeof listenOnce>>>();
  vi.mocked(listenOnce).mockReturnValue(heard.promise);
  const { screen } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByRole('button', { name: 'Te escucho…' })).toBeDisabled();
  heard.finish({ ok: true, alternatives: ['buongiorno'] });
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Ahora no puedo hablar' })).not.toBeInTheDocument();
});

test.each(['offline', 'aborted'] as const)(
  'hablar: con "%s" no se pierde el ejercicio: pasa a «escucha y repite» y hablar sigue encendido',
  async (reason) => {
    vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason });
    const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
    await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
    await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
    await expect.element(screen.getByText('1 de 2')).toBeVisible(); // el mismo ejercicio
    expect(firstTry(state)).toEqual({});
    expect(document.querySelector('.notice')).toBeNull();
    expect(state().settings.speak).toBe(true);
    await screen.getByRole('button', { name: 'Me salió' }).click();
    await screen.getByRole('button', { name: 'Continuar' }).click();
    await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
  },
);

test('hablar: el reporte lleva lo que se oyó en el último intento', async () => {
  const writeText = stubClipboard();
  vi.mocked(listenOnce).mockResolvedValue({ ok: true, alternatives: ['buonanotte', 'altro'] });
  const { screen } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('No te entendí bien. Prueba otra vez.')).toBeVisible();
  await screen.getByRole('button', { name: 'Esto está mal' }).click();
  await expect.element(screen.getByText('Copiado. Pégalo en un mensaje para Pablo.')).toBeVisible();
  expect(writeText.mock.calls[0][0].split('\n')).toContain('Respuesta: buonanotte');
});

test('ahora no puedo hablar pausa la voz y omite', async () => {
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Ahora no puedo hablar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'skipped' });
  expect(state().settings.voicePausedUntil).toBeGreaterThan(Date.now());
  expect(state().settings).toMatchObject({ listen: true, speak: true }); // la pausa no apaga nada
  expect(listenOnce).not.toHaveBeenCalled();
});

test('cuando la pausa vence, los ejercicios siguientes vuelven a mostrarse', async () => {
  const base = withQueue([listenChoose(1), choose(2), listenChoose(3)]);
  const until = Date.now() + 1500;
  const { screen, state } = await renderApp({
    state: { ...base, settings: { ...base.settings, voicePausedUntil: until } },
    route: LESSON_2,
  });
  await expect.element(screen.getByText('2 de 3')).toBeVisible(); // en pausa: el primero se omitió
  await expect.poll(() => Date.now(), { timeout: 5000 }).toBeGreaterThan(until);
  await screen.getByRole('button', { name: 'hola' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByRole('button', { name: 'Más lento' })).toBeVisible();
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped', 'u01-l2#2': 'correct' });
});

test('sin voz ni reconocimiento sale solo el aviso de la voz, y lo que se omite solo no lo quita', async () => {
  vi.mocked(ttsReady).mockResolvedValue(false);
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({
    state: withQueue([listenChoose(1), listenWrite(2), say(3)]),
    route: LESSON_2,
  });
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  await expect.element(screen.getByText(NO_VOICE)).toBeVisible();
  expect(document.querySelectorAll('.notice')).toHaveLength(1);
  expect(state().settings).toMatchObject({ listen: false, speak: true });
});

test('con escuchar y hablar ya apagados no hay avisos, y sus ejercicios se omiten', async () => {
  vi.mocked(ttsReady).mockResolvedValue(false);
  vi.mocked(sttSupported).mockReturnValue(false);
  const base = withQueue([listenChoose(1), say(2), choose(3)]);
  const { screen } = await renderApp({
    state: { ...base, settings: { ...base.settings, listen: false, speak: false } },
    route: LESSON_2,
  });
  await expect.element(screen.getByText('3 de 3')).toBeVisible();
  expect(document.querySelector('.notice')).toBeNull();
});

test('diálogo: mientras suena el botón queda deshabilitado, y si ella sigue no dice la línea siguiente', async () => {
  const line = pending<void>();
  vi.mocked(speak).mockReturnValue(line.promise);
  const { screen } = await renderApp({ state: withQueue([ask(1), choose(2)]), route: LESSON_2 });
  const listen = screen.getByRole('button', { name: 'Oír el diálogo' });
  await listen.click();
  await expect.element(listen).toBeDisabled();
  await screen
    .getByRole('button', { name: testContent.units[0].dialogue.questions[0].options[0], exact: true })
    .click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  line.finish();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(speak).toHaveBeenCalledTimes(1);
});

test('diálogo: si ya no está en el contenido, la pregunta guardada se puede responder igual', async () => {
  const { id: dialogueId, questions } = testContent.units[0].dialogue;
  const gone: Exercise = {
    kind: 'dialogue',
    id: 'u01-l2#1',
    dialogueId: `${dialogueId}-fuera`,
    question: questions[0],
  };
  const { screen, state } = await renderApp({ state: withQueue([gone, choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText(questions[0].promptEs, { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Oír el diálogo' })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: questions[0].options[0], exact: true }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});

test('"Ahora no puedo hablar" y salir del ejercicio apagan el micrófono y callan el audio', async () => {
  const signals: AbortSignal[] = [];
  vi.mocked(listenOnce).mockImplementation((signal) => {
    signals.push(signal!);
    return new Promise(() => {});
  });
  const cancel = vi.spyOn(speechSynthesis, 'cancel');
  const lesson = withQueue([say(1), choose(2)]);
  for (const [first, second] of [['Ahora no puedo hablar'], ['Salir', 'Sí, salir']] as const) {
    const { screen } = await renderApp({ state: lesson, route: LESSON_2 });
    await screen.getByRole('button', { name: 'Hablar' }).click();
    const signal = signals.at(-1)!;
    expect(signal.aborted).toBe(false);
    cancel.mockClear();
    await screen.getByRole('button', { name: first, exact: true }).click();
    if (second) await screen.getByRole('button', { name: second, exact: true }).click();
    await expect.poll(() => signal.aborted).toBe(true);
    expect(cancel).toHaveBeenCalled();
    await screen.unmount();
  }
});

// «Escucha y repite».
/** Una grabación que termina cuando ella toca «Ya la dije». */
function stubRecording() {
  const finish = pending<Blob | null>();
  const recording: Recording = {
    finished: finish.promise,
    stop: vi.fn(() => finish.finish(new Blob(['OggS'], { type: 'audio/webm' }))),
    cancel: vi.fn(() => finish.finish(null)),
  };
  vi.mocked(startRecording).mockResolvedValue({ ok: true, recording });
  return recording;
}
const button = (screen: Awaited<ReturnType<typeof renderApp>>['screen'], name: string) =>
  screen.getByRole('button', { name, exact: true });
const repeatFirst = () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  return renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
};

test.each([
  ['sin reconocimiento de voz', () => vi.mocked(sttSupported).mockReturnValue(false)],
  ['sin conexión', () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)],
  ['con el micrófono negado', () => vi.mocked(micPermission).mockResolvedValue('denied')],
])('%s, hablar es «escucha y repite»', async (_case, arrange) => {
  arrange();
  const { screen } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  await expect.element(button(screen, 'Hablar')).not.toBeInTheDocument();
  vi.restoreAllMocks();
});
test('si el reconocimiento no trae el italiano, ese mismo ejercicio y los que siguen son «escucha y repite»', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'unsupported' });
  const { screen, state } = await renderApp({ state: withQueue([say(1), say(2)]), route: LESSON_2 });
  await button(screen, 'Hablar').click();
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  await expect.element(screen.getByText('1 de 2')).toBeVisible();
  await expect.element(button(screen, 'Grabarme')).toBeVisible(); // el micrófono sí se puede usar
  await button(screen, 'Me salió').click();
  await button(screen, 'Continuar').click();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  await expect.element(screen.getByText('Escucha y repite')).toBeVisible();
  expect(listenOnce).toHaveBeenCalledTimes(1);
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'correct' });
});
test.each([
  ['Me salió', 'Bien', 'correct'],
  ['Todavía no', 'Sigamos. Esto no cuenta como error.', 'skipped'],
])('repetir: "%s" entrega %s', async (mark, message, outcome) => {
  const { screen, state } = await repeatFirst();
  await button(screen, mark).click();
  await expect.element(screen.getByText(message, { exact: true })).toBeVisible();
  await button(screen, 'Continuar').click();
  await expect.poll(() => firstTry(state)).toEqual({ 'u01-l2#1': outcome });
  expect(startRecording).not.toHaveBeenCalled(); // marcar no pide grabarse
});
test('repetir: suena el modelo al aparecer; tras grabarse se pueden oír los dos', async () => {
  const recording = stubRecording();
  const { screen } = await repeatFirst();
  await expect.poll(() => vi.mocked(speak).mock.calls.map((call) => call[0])).toContain('Buongiorno');
  await button(screen, 'Grabarme').click();
  await expect.element(screen.getByText('Te estoy grabando…')).toBeVisible();
  for (const name of ['Escuchar otra vez', 'Más lento', 'Me salió', 'Todavía no'])
    await expect.element(button(screen, name)).toBeDisabled();
  await button(screen, 'Ya la dije').click();
  expect(recording.stop).toHaveBeenCalled();
  await button(screen, 'Oírme').click();
  const mine = vi.mocked(playClip).mock.calls[0][0];
  expect(mine).toMatch(/^blob:/);
  vi.mocked(speak).mockClear();
  await button(screen, 'Escuchar otra vez').click();
  expect(speak).toHaveBeenCalledExactlyOnceWith('Buongiorno');
  await expect.element(button(screen, 'Grabarme otra vez')).toBeEnabled();

  // Al pasar al siguiente, la grabación ya no existe.
  await button(screen, 'Me salió').click();
  await button(screen, 'Continuar').click();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  await expect(fetch(mine)).rejects.toThrow();
});
test('repetir: con el micrófono negado no graba ni ofrece grabarse, y deja marcar igual', async () => {
  vi.mocked(micPermission).mockResolvedValue('denied');
  const { screen } = await repeatFirst();
  await expect.element(button(screen, 'Me salió')).toBeEnabled();
  await expect.element(button(screen, 'Grabarme')).not.toBeInTheDocument();
  expect(startRecording).not.toHaveBeenCalled();
});
test.each(['prompt', 'unknown'] as const)(
  'repetir: con el permiso en "%s" lo pide solo «Grabarme»; tras un no, el botón no vuelve',
  async (permission) => {
    vi.mocked(sttSupported).mockReturnValue(false);
    vi.mocked(micPermission).mockResolvedValue(permission);
    vi.mocked(startRecording).mockResolvedValue({ ok: false, reason: 'denied' });
    const { screen } = await renderApp({ state: withQueue([say(1), say(2)]), route: LESSON_2 });
    await expect.element(button(screen, 'Grabarme')).toBeVisible();
    expect(startRecording).not.toHaveBeenCalled();
    await button(screen, 'Grabarme').click();
    await expect.element(button(screen, 'Grabarme')).not.toBeInTheDocument();
    await button(screen, 'Todavía no').click();
    await button(screen, 'Continuar').click();
    await expect.element(screen.getByText('2 de 2')).toBeVisible();
    await expect.element(button(screen, 'Me salió')).toBeEnabled();
    await expect.element(button(screen, 'Grabarme')).not.toBeInTheDocument();
    expect(startRecording).toHaveBeenCalledTimes(1);
  },
);
test('repetir: si no se pudo grabar lo dice, y deja marcar', async () => {
  vi.mocked(startRecording).mockResolvedValue({ ok: false, reason: 'failed' });
  const { screen } = await repeatFirst();
  await button(screen, 'Grabarme').click();
  await expect.element(screen.getByText('No se pudo grabar. Repítela igual y sigue.')).toBeVisible();
  await expect.element(button(screen, 'Me salió')).toBeEnabled();
  await expect.element(button(screen, 'Grabarme')).toBeEnabled(); // no fue un no: puede probar otra vez
});
test('repetir: mientras se da el permiso no se puede pedir otra grabación, oír ni marcar', async () => {
  const recording = stubRecording();
  const permission = pending<Awaited<ReturnType<typeof startRecording>>>();
  vi.mocked(startRecording).mockReturnValue(permission.promise);
  const { screen } = await repeatFirst();
  await expect.element(button(screen, 'Grabarme')).toBeVisible();
  await button(screen, 'Grabarme').dblClick();
  for (const name of ['Grabarme', 'Escuchar otra vez', 'Más lento', 'Me salió', 'Todavía no'])
    await expect.element(button(screen, name)).toBeDisabled();
  expect(startRecording).toHaveBeenCalledTimes(1);
  permission.finish({ ok: true, recording });
  await expect.element(button(screen, 'Ya la dije')).toBeEnabled();
});
test('repetir: «Grabarme» espera a saber si el modelo puede sonar', async () => {
  const model = pending<boolean>();
  vi.mocked(canSpeak).mockReturnValue(model.promise);
  const { screen } = await repeatFirst();
  await expect.element(button(screen, 'Me salió')).toBeEnabled();
  await expect.element(button(screen, 'Grabarme')).not.toBeInTheDocument();
  model.finish(true);
  await expect.element(button(screen, 'Grabarme')).toBeVisible();
  await expect.poll(() => vi.mocked(speak).mock.calls).toEqual([['Buongiorno']]);
});
test('repetir: si el modelo no puede sonar, muestra la frase y no ofrece oírlo', async () => {
  vi.mocked(canSpeak).mockResolvedValue(false);
  const { screen } = await repeatFirst();
  await expect.element(screen.getByText('Buongiorno', { exact: true })).toBeVisible();
  await expect.element(button(screen, 'Grabarme')).toBeVisible();
  await expect.element(button(screen, 'Escuchar otra vez')).not.toBeInTheDocument();
  await expect.element(button(screen, 'Más lento')).not.toBeInTheDocument();
  expect(speak).not.toHaveBeenCalled();
});
test('repetir: salir mientras graba, o mientras se da el permiso, apaga el micrófono', async () => {
  const recording = stubRecording();
  const first = await repeatFirst();
  await button(first.screen, 'Grabarme').click();
  await expect.element(button(first.screen, 'Ya la dije')).toBeVisible();
  await button(first.screen, 'Ahora no puedo hablar').click();
  await expect.poll(() => vi.mocked(recording.cancel).mock.calls.length).toBe(1);
  await first.screen.unmount();

  const late = stubRecording();
  const permission = pending<Awaited<ReturnType<typeof startRecording>>>();
  vi.mocked(startRecording).mockReturnValue(permission.promise);
  const second = await repeatFirst();
  await button(second.screen, 'Grabarme').click();
  await button(second.screen, 'Ahora no puedo hablar').click();
  permission.finish({ ok: true, recording: late });
  await expect.poll(() => vi.mocked(late.cancel).mock.calls.length).toBe(1);
});

test('hablar: cuando el mismo ejercicio pasa a repetir, el foco va a la instrucción nueva', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'offline' });
  const { screen } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Escucha y repite')).toHaveFocus();
});
