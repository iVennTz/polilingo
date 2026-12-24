// Escuchar, hablar y diálogo, dentro de la lección. Con renderApp y withQueue de 'src/test/render'; la voz y el
// micrófono son los simulados: speak, ttsReady, listenOnce y sttSupported.
import { beforeEach, expect, test, vi } from 'vitest';
import type { Exercise } from '../../engine/exercises';
import { SPEAK_ATTEMPTS } from '../../engine/spoken';
import { listenOnce, sttSupported } from '../../speech/stt';
import { speak, ttsReady, voiceStatus } from '../../speech/tts';
import type { AppState, Settings } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { renderApp, withQueue } from '../../test/render';
import type { Route } from '../router';

vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(),
  ttsReady: vi.fn(),
  voiceStatus: vi.fn(),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn() }));

const LESSON_2: Route = { name: 'lesson', lessonId: 'u01-l2' };
const NO_VOICE =
  'Este teléfono no tiene voz italiana instalada. Las lecciones siguen sin ejercicios de escuchar. Puedes instalarla en los ajustes de voz del teléfono y activarlos de nuevo en Yo.';
const NO_STT = 'Este navegador no reconoce la voz. Las lecciones siguen sin ejercicios de hablar.';
const NO_MIC =
  'Sin permiso de micrófono. Las lecciones siguen sin ejercicios de hablar. Puedes activarlos de nuevo en Yo. Antes, permite el micrófono en los ajustes de Chrome.';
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
  vi.mocked(ttsReady).mockResolvedValue(true);
  vi.mocked(voiceStatus).mockReturnValue('missing'); // vale cuando ttsReady dice que no
  vi.mocked(sttSupported).mockReturnValue(true);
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
test('hablar: sin permiso de micrófono apaga hablar, lo avisa y lo que queda de hablar se omite solo', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'denied', detail: 'not-allowed' });
  const { screen, state } = await renderApp({ state: withQueue([say(1), say(2), choose(3)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
  expect(state().settings.speak).toBe(true); // todavía no: se apaga al tocar "Continuar"
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText(NO_MIC)).toBeVisible();
  await expect.element(screen.getByText('3 de 3')).toBeVisible(); // el otro de hablar se resolvió solo
  expect(state().settings).toMatchObject({ listen: true, speak: false });
  expect(firstTry(state)).toEqual({ 'u01-l2#1': 'skipped', 'u01-l2#2': 'skipped' });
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
test('sin reconocimiento de voz, el aviso habla de hablar y no de la voz italiana', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({ state: withQueue([choose(1), choose(2)]), route: LESSON_2 });
  await expect.element(screen.getByText(NO_STT)).toBeVisible();
  await expect.element(screen.getByText(NO_VOICE)).not.toBeInTheDocument();
  expect(state().settings).toMatchObject({ listen: true, speak: false });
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
  await expect.element(screen.getByText('La respuesta es: Buongiorno')).toBeVisible();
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

test('hablar: otra falla no gasta intentos, omite de inmediato y deja hablar encendido', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'offline' });
  const { screen, state } = await renderApp({ state: withQueue([say(1), choose(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText('2 de 2')).toBeVisible();
  await expect.element(screen.getByText(NO_MIC)).not.toBeInTheDocument();
  expect(state().settings.speak).toBe(true);
});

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

test('sin voz ni reconocimiento salen los dos avisos, y lo que se omite solo no los quita', async () => {
  vi.mocked(ttsReady).mockResolvedValue(false);
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({
    state: withQueue([listenChoose(1), say(2), listenWrite(3), choose(4)]),
    route: LESSON_2,
  });
  await expect.element(screen.getByText('4 de 4')).toBeVisible();
  await expect.element(screen.getByText(NO_VOICE)).toBeVisible();
  await expect.element(screen.getByText(NO_STT)).toBeVisible();
  await expect.element(screen.getByText(NO_MIC)).not.toBeInTheDocument(); // no fue por el permiso
  expect(state().settings).toMatchObject({ listen: false, speak: false });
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
  for (const notice of [NO_VOICE, NO_STT, NO_MIC]) {
    await expect.element(screen.getByText(notice)).not.toBeInTheDocument();
  }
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

// El aviso del micrófono negado se ve siempre, y una sola vez.
/** Cuenta los avisos con ese texto que llegan a la pantalla, aunque duren un instante. */
function countNotices(text: string) {
  const seen = new Set<Element>();
  const scan = (records: MutationRecord[]) => {
    const added = records.flatMap((record) => [...record.addedNodes]).filter((node) => node instanceof Element);
    for (const element of added.flatMap((node) => [node, ...node.querySelectorAll('.notice')])) {
      if (element.matches('.notice') && element.textContent === text) seen.add(element);
    }
  };
  const observer = new MutationObserver(scan);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    scan(observer.takeRecords());
    return seen.size;
  };
}
/** Toca "Hablar" con el micrófono negado y queda en la hoja del ejercicio. */
async function deny(screen: Awaited<ReturnType<typeof renderApp>>['screen']) {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'denied' });
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText('Sigamos. Esto no cuenta como error.')).toBeVisible();
}

const NOTHING_AFTER: [string, Exercise[], Partial<Settings>][] = [
  ['solo queda el otro de hablar', [say(1), say(2)], {}],
  ['no queda ninguno', [say(1)], {}],
  ['lo que queda es de escuchar, que está apagado', [say(1), listenChoose(2)], { listen: false }],
];
test.each(NOTHING_AFTER)(
  'micrófono negado y %s: el aviso sale en la hoja, antes de "Continuar"',
  async (_case, queue, settings) => {
    const times = countNotices(NO_MIC);
    const base = withQueue(queue);
    const { screen, state } = await renderApp({
      state: { ...base, settings: { ...base.settings, ...settings } },
      route: LESSON_2,
    });
    await deny(screen);
    const notice = screen.getByText(NO_MIC);
    await expect.element(notice).toBeVisible();
    const next = screen.getByRole('button', { name: 'Continuar' });
    expect(notice.element().compareDocumentPosition(next.element())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await next.click();
    await expect.poll(() => state().activeSession).toBeNull(); // no quedaba nada: la lección terminó
    expect(state().settings.speak).toBe(false);
    await expect.element(screen.getByText(NO_MIC)).not.toBeInTheDocument();
    expect(times()).toBe(1);
  },
);

const SOMETHING_AFTER: [string, Exercise[], string][] = [
  ['queda uno de leer', [say(1), choose(2)], '2 de 2'],
  ['queda uno de escuchar', [say(1), say(2), listenChoose(3)], '3 de 3'],
];
test.each(SOMETHING_AFTER)(
  'micrófono negado y %s: el aviso sale con ese, no en la hoja',
  async (_case, queue, place) => {
    const times = countNotices(NO_MIC);
    const { screen } = await renderApp({ state: withQueue(queue), route: LESSON_2 });
    await deny(screen);
    await expect.element(screen.getByText(NO_MIC)).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Continuar' }).click();
    await expect.element(screen.getByText(place)).toBeVisible();
    await expect.element(screen.getByText(NO_MIC)).toBeVisible();
    expect(times()).toBe(1);
  },
);

test('micrófono negado y solo queda repetir un fallado: el aviso sale con la repetición', async () => {
  const times = countNotices(NO_MIC);
  const { screen, state } = await renderApp({ state: withQueue([choose(1), say(2)]), route: LESSON_2 });
  await screen.getByRole('button', { name: 'pan' }).click();
  await screen.getByRole('button', { name: 'Comprobar' }).click();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await deny(screen);
  await expect.element(screen.getByText(NO_MIC)).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Continuar' }).click();
  await expect.element(screen.getByText(NO_MIC)).toBeVisible();
  expect(state().activeSession!.phase).toBe('retry');
  expect(times()).toBe(1);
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
