// La primera vez y la prueba de voz. Con renderApp de 'src/test/render'; la voz y el micrófono son simulados.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import uiAudio from '../../../content/ui-audio.json';
import { listenOnce, sttSupported, type ListenResult } from '../../speech/stt';
import { playClip, type AudioIndex } from '../../speech/audio';
import { clipUrl } from '../../speech/audio-cache';
import { listVoices, setAudioIndex, speak, ttsReady } from '../../speech/tts';
import { openStore } from '../../storage/db';
import { initialState } from '../../storage/state';
import { fakeStore, renderApp } from '../../test/render';
import { parseRoute, type Route } from '../router';
import { startFrom } from '../store';

vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(),
  ttsReady: vi.fn(),
  listVoices: vi.fn(),
}));
vi.mock('../../speech/audio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio')>()),
  playClip: vi.fn(),
}));
vi.mock('../../speech/audio-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/audio-cache')>()),
  clipUrl: vi.fn(),
  downloadStage: vi.fn(async () => 'ready'),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn() }));

const WELCOME: Route = { name: 'welcome' };
const NO_LISTEN = 'Seguimos sin ejercicios de escuchar. Puedes activarlos después en Yo.';
const NO_SPEAK = 'Seguimos sin ejercicios de hablar. Puedes activarlos después en Yo.';
const REPEAT = 'Vas a practicar hablar repitiendo lo que oyes.';
const REPEAT_CHROME =
  'Vas a practicar hablar repitiendo lo que oyes. Si abres Polilingo en Chrome, además puede escucharte y corregirte.';
const INDEX: AudioIndex = {
  voice: 'prueba',
  clips: { 'buongiorno, poli': { file: 'audio/ui/a.opus', stage: 0, ms: 900 } },
};
const TEN = [
  'Buongiorno, come sta?',
  'Vorrei un caffè, per favore.',
  'Quanto costa questo?',
  "Dov'è la fermata dell'autobus?",
  'Mi chiamo Poli, piacere.',
  'Ho due figli e tre fratelli.',
  'Posso pagare con la carta?',
  'Ho bisogno di una farmacia.',
  'A che ora apre il mercato?',
  'Grazie mille, arrivederci.',
];
type Screen = Awaited<ReturnType<typeof renderApp>>['screen'];
// Pasa la carta y la meta diaria: deja la bienvenida en la prueba de escuchar
const toListenStep = async (screen: Screen) => {
  await screen.getByRole('button', { name: 'Empezar' }).click();
  await screen.getByRole('button', { name: 'Seguir' }).click();
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(speak).mockResolvedValue(undefined);
  vi.mocked(ttsReady).mockResolvedValue(true);
  vi.mocked(listVoices).mockResolvedValue([]);
  vi.mocked(sttSupported).mockReturnValue(true);
});
afterEach(() => {
  setAudioIndex(null);
  vi.restoreAllMocks();
});
test('sin bienvenida hecha, aprender lleva a la bienvenida', async () => {
  const { screen } = await renderApp({ state: initialState(), route: { name: 'learn' } });
  await expect.element(screen.getByRole('button', { name: 'Empezar' })).toBeVisible();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'welcome' });
});
test('la página de prueba de voz se abre sin bienvenida', async () => {
  const { screen } = await renderApp({ state: initialState(), route: { name: 'voiceTest' } });
  for (const phrase of TEN) await expect.element(screen.getByText(phrase, { exact: true })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Decir' }).elements()).toHaveLength(10);
  expect(parseRoute(location.hash)).toEqual({ name: 'voiceTest' });
});
test('responder que no escuchó apaga escuchar y lo dice', async () => {
  setAudioIndex(INDEX);
  vi.mocked(clipUrl).mockResolvedValue('blob:poli');
  vi.mocked(playClip).mockResolvedValue('played');
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await expect.poll(() => vi.mocked(playClip).mock.calls.length).toBeGreaterThan(0);
  expect(vi.mocked(clipUrl).mock.calls[0]).toEqual(['buongiorno, poli', INDEX]);
  await screen.getByRole('button', { name: 'No', exact: true }).click();
  await expect.element(screen.getByText(NO_LISTEN)).toBeVisible();
  expect(state().settings).toMatchObject({ listen: false, speak: true, onboarded: false });
  expect(speak).not.toHaveBeenCalled(); // la voz del teléfono no hizo falta
});
test('micrófono negado no apaga hablar, explica que va a repetir y deja terminar', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'denied' });
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'Sí', exact: true }).click();
  await screen.getByRole('button', { name: 'Hablar', exact: true }).click();
  await expect.element(screen.getByText(REPEAT, { exact: true })).toBeVisible();
  expect(state().settings).toMatchObject({ listen: true, speak: true, onboarded: false });
  const entries = history.length;
  await screen.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(() => state().settings.onboarded).toBe(true);
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'home' });
  expect(history.length).toBe(entries); // la Casa ocupa la entrada de la bienvenida
});
test('con la bienvenida ya hecha, su dirección lleva a la Casa', async () => {
  const { screen } = await renderApp({ route: WELCOME }); // el estado por defecto ya la trae hecha
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'home' });
  await expect.element(screen.getByRole('button', { name: 'Empezar' })).not.toBeInTheDocument();
});
test('carta vacía muestra el texto neutro', async () => {
  const { screen } = await renderApp({ state: initialState(), route: WELCOME }); // en la Etapa 1, letters.json trae la carta vacía
  await expect.element(screen.getByText('Bienvenida a Polilingo, Poli.')).toBeVisible();
});
test('copiar resultado incluye las voces y lo reconocido', async () => {
  vi.mocked(listVoices).mockResolvedValue([{ lang: 'it-IT', name: 'Voce di prova', localService: true }]);
  vi.mocked(listenOnce).mockResolvedValue({ ok: true, alternatives: ['buon giorno come sta', 'buongiorno come stai'] });
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const { screen } = await renderApp({ state: initialState(), route: { name: 'voiceTest' } });
  await screen.getByRole('button', { name: 'Decir' }).first().click();
  await expect.element(screen.getByText('buon giorno come sta', { exact: true })).toBeVisible(); // se ven todas las alternativas, no solo la primera
  await expect.element(screen.getByText('buongiorno come stai', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('Sí', { exact: true })).toBeVisible(); // el veredicto: sin espacios, la primera alternativa es igual a la frase
  await screen.getByRole('button', { name: 'Copiar resultado' }).click();
  await expect.poll(() => writeText.mock.calls.length).toBe(1);
  const report = writeText.mock.calls[0][0];
  for (const part of ['Voce di prova', 'it-IT', navigator.userAgent]) expect(report).toContain(part);
  const line = report.split('\n').find((l) => l.includes('Buongiorno, come sta?'))!; // la línea de la primera frase
  for (const part of ['buon giorno come sta', 'buongiorno come stai', 'Sí']) expect(line).toContain(part);
});
test('un intento sin resultado no es un "No": la fila dice por qué y el informe lo lleva', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: false, reason: 'offline', detail: 'network' });
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const { screen } = await renderApp({ state: initialState(), route: { name: 'voiceTest' } });
  await screen.getByRole('button', { name: 'Decir' }).first().click();
  await expect.element(screen.getByText('Sin resultado: offline (network)', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('No', { exact: true })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Copiar resultado' }).click();
  await expect.poll(() => writeText.mock.calls.length).toBe(1);
  const report = writeText.mock.calls[0][0];
  const line = report.split('\n').find((l) => l.includes('Buongiorno, come sta?'))!; // la línea de la primera frase
  for (const part of ['Sin resultado', 'offline', 'network']) expect(line).toContain(part);
  for (const part of [
    'sttSupported: true',
    `onLine: ${navigator.onLine}`,
    `fontSize: ${getComputedStyle(document.body).fontSize}`,
  ])
    expect(report).toContain(part);
});
test('la página de prueba de voz tiene un campo para escribir, y lo escrito va en el informe', async () => {
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const { screen } = await renderApp({ state: initialState(), route: { name: 'voiceTest' } });
  await expect.element(screen.getByText('Escribe: Buongiorno, come stai?', { exact: true })).toBeVisible();
  const field = screen.getByRole('textbox');
  for (const [name, value] of [
    ['autocapitalize', 'off'],
    ['autocorrect', 'off'],
    ['spellcheck', 'false'],
    ['lang', 'it'],
  ])
    expect(field.element().getAttribute(name)).toBe(value); // los mismos atributos de Write
  await field.fill('buongiorno come stai'); // distinto de la consigna, para saber que es lo escrito
  await screen.getByRole('button', { name: 'Copiar resultado' }).click();
  await expect.poll(() => writeText.mock.calls.length).toBe(1);
  expect(writeText.mock.calls[0][0]).toContain('buongiorno come stai');
});
test('sin reconocimiento de voz explica que va a repetir y que en Chrome hay más', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'Sí', exact: true }).click();
  await expect.element(screen.getByText(REPEAT_CHROME, { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Hablar', exact: true })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(() => state().settings).toMatchObject({ listen: true, speak: true, onboarded: true });
  expect(listenOnce).not.toHaveBeenCalled();
});
test('ui-audio.json declara los textos fijos que la interfaz dice en voz alta', () => {
  expect(uiAudio).toEqual({ welcomeListen: 'Buongiorno, Poli', welcomeSpeak: 'Buongiorno', voiceTest: TEN });
});

// Propias: lo que el encargo describe y sus pruebas no cubren.

// Pasa también la prueba de escuchar: deja la bienvenida en la de hablar.
const toSpeakStep = async (screen: Screen) => {
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'Sí', exact: true }).click();
};
/** El micrófono queda escuchando hasta que la prueba responde. */
const holdMic = () => {
  const mic = { answer: (_result: ListenResult) => {} };
  vi.mocked(listenOnce).mockImplementation(
    () =>
      new Promise((resolve) => {
        mic.answer = resolve;
      }),
  );
  return mic;
};

// Quien tiene un avance que no se pudo leer no es nueva, y lo que respondiera ahí podría quedar encima de lo suyo.
const UNREAD: [string, () => Promise<ReturnType<typeof fakeStore>>][] = [
  [
    'no se pudo leer',
    async () => (await startFrom(fakeStore({ load: () => Promise.reject(new Error('ilegible')) }))).store,
  ],
  ['es de una versión más nueva', async () => fakeStore({ hadNewerState: true })],
  ['está dañado', async () => fakeStore({ hadCorruptState: true })],
];
test.each(UNREAD)('si lo guardado %s, no hay bienvenida', async (_case, open) => {
  const { screen } = await renderApp({ store: await open(), state: initialState(), route: WELCOME });
  await expect.element(screen.getByRole('button', { name: 'Continuar' })).toBeVisible();
  expect(parseRoute(location.hash)).toEqual({ name: 'home' });
  await expect.element(screen.getByRole('button', { name: 'Empezar' })).not.toBeInTheDocument();
});
const NOT_READ = 'No se pudo leer tu avance. La app no lo ha borrado: ciérrala y ábrela de nuevo.';
test('si la base no se deja abrir, no parece recién instalada: sin bienvenida, con aviso y sin "Recuperar"', async () => {
  vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('no se pudo abrir', 'UnknownError');
  });
  const { store, initial } = await startFrom(await openStore());
  const { screen } = await renderApp({ store, state: initial, route: WELCOME });
  await expect.element(screen.getByText(NOT_READ)).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Continuar' })).toBeVisible();
  expect(parseRoute(location.hash)).toEqual({ name: 'home' });
  await screen.getByRole('link', { name: 'Yo' }).click();
  await expect.element(screen.getByText(NOT_READ)).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Recuperar respaldo' })).toBeDisabled();
});
test('si leer falla al arrancar, avisa que el avance no se ha borrado', async () => {
  const { store, initial } = await startFrom(fakeStore({ load: () => Promise.reject(new Error('ilegible')) }));
  const { screen } = await renderApp({ store, state: initial });
  await expect.element(screen.getByText(NOT_READ)).toBeVisible();
});
test('con lo guardado dañado se puede entrar a Yo a recuperar un respaldo', async () => {
  const store = fakeStore({ hadCorruptState: true });
  const { screen } = await renderApp({ store, state: initialState(), route: { name: 'me' } });
  await expect.element(screen.getByRole('button', { name: 'Recuperar respaldo' })).toBeEnabled();
  expect(parseRoute(location.hash)).toEqual({ name: 'me' });
});
test('sin bienvenida hecha, la dirección de una lección no la empieza', async () => {
  const { screen, state } = await renderApp({ state: initialState(), route: { name: 'lesson', lessonId: 'u01-l1' } });
  await expect.element(screen.getByRole('button', { name: 'Empezar' })).toBeVisible();
  expect(state().activeSession).toBeNull();
});
test('la meta diaria elegida queda guardada', async () => {
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await screen.getByRole('button', { name: 'Empezar' }).click();
  await screen.getByRole('button', { name: '2 lecciones' }).click();
  await expect.element(screen.getByRole('button', { name: '2 lecciones' })).toHaveAttribute('aria-pressed', 'true');
  expect(state().settings).toMatchObject({ dailyGoal: 2, onboarded: false });
});
test('la frase de la prueba de escuchar se puede oír otra vez', async () => {
  const { screen } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'Escuchar otra vez' }).click();
  expect(vi.mocked(speak).mock.calls.map((call) => call[0])).toEqual(['Buongiorno, Poli', 'Buongiorno, Poli']);
});
test('al hablar espera, dice por qué probar otra vez y con un acierto deja terminar', async () => {
  const mic = holdMic();
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toSpeakStep(screen);
  const talk = screen.getByRole('button', { name: 'Hablar' });
  await talk.click();
  await expect.element(screen.getByRole('button', { name: 'Te escucho…' })).toBeDisabled();
  mic.answer({ ok: false, reason: 'no-speech' });
  await expect.element(screen.getByText('No se oyó nada. Prueba otra vez.')).toBeVisible();
  await talk.click();
  mic.answer({ ok: false, reason: 'offline', detail: 'network' });
  await expect.element(screen.getByText('No te entendí bien. Prueba otra vez.')).toBeVisible();
  await talk.click();
  mic.answer({ ok: true, alternatives: ['arrivederci'] });
  await expect.element(screen.getByText('No te entendí bien. Prueba otra vez.')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Listo' })).not.toBeInTheDocument();
  await talk.click();
  mic.answer({ ok: true, alternatives: ['buon giorno'] });
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Ahora no' })).not.toBeInTheDocument();
  await screen.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(() => state().settings).toMatchObject({ listen: true, speak: true, onboarded: true });
});
test('"Ahora no" mientras escucha apaga hablar, y lo que llegue después no cuenta', async () => {
  const mic = holdMic();
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toSpeakStep(screen);
  await screen.getByRole('button', { name: 'Hablar' }).click();
  await screen.getByRole('button', { name: 'Ahora no' }).click();
  await expect.element(screen.getByText(NO_SPEAK)).toBeVisible();
  expect(vi.mocked(listenOnce).mock.calls[0][0]?.aborted).toBe(true); // el micrófono se apaga
  mic.answer({ ok: true, alternatives: ['buongiorno'] });
  await new Promise((resolve) => setTimeout(resolve, 100)); // que la respuesta alcance a llegar a la pantalla
  await expect.element(screen.getByText('Bien', { exact: true })).not.toBeInTheDocument();
  await expect.element(screen.getByText(NO_SPEAK)).toBeVisible();
  expect(state().settings).toMatchObject({ speak: false, onboarded: false });
});
test('en la prueba de voz, "Oír" dice la frase y los diez "Decir" esperan mientras escucha', async () => {
  const mic = holdMic();
  const { screen } = await renderApp({ state: initialState(), route: { name: 'voiceTest' } });
  await screen.getByRole('button', { name: 'Oír' }).nth(1).click();
  expect(vi.mocked(speak).mock.calls.map((call) => call[0])).toEqual([TEN[1]]);
  const say = screen.getByRole('button', { name: 'Decir' });
  await say.first().click();
  await expect.element(say.first()).toBeDisabled();
  expect(say.elements().filter((button) => button.matches(':disabled'))).toHaveLength(10);
  mic.answer({ ok: true, alternatives: ['ciao'] });
  await expect.element(say.first()).toBeEnabled();
  await expect.element(screen.getByText('No', { exact: true })).toBeVisible();
});
const openVoiceTest = () => renderApp({ state: initialState(), route: { name: 'voiceTest' } });
test('las voces que llegan tarde aparecen en la prueba de voz', async () => {
  const { screen } = await openVoiceTest(); // la lista parte vacía
  await expect.element(screen.getByRole('button', { name: 'Copiar resultado' })).toBeVisible();
  vi.mocked(listVoices).mockResolvedValue([{ lang: 'it-IT', name: 'Voce tardiva', localService: true }]);
  speechSynthesis.dispatchEvent(new Event('voiceschanged'));
  await expect.element(screen.getByText('Voce tardiva, it-IT, local', { exact: true })).toBeVisible();
});
test('en la prueba de voz no se puede oír mientras escucha, ni decir mientras suena', async () => {
  const mic = holdMic();
  const sounds: (() => void)[] = [];
  vi.mocked(speak).mockImplementation(() => new Promise<void>((resolve) => sounds.push(resolve)));
  const { screen } = await openVoiceTest();
  const hear = screen.getByRole('button', { name: 'Oír' });
  const say = screen.getByRole('button', { name: 'Decir' });
  await say.first().click();
  await expect.element(hear.first()).toBeDisabled();
  mic.answer({ ok: false, reason: 'no-speech' });
  await expect.element(hear.first()).toBeEnabled();
  await hear.first().click();
  await hear.nth(1).click(); // corta la primera y suena la segunda
  await expect.element(say.first()).toBeDisabled();
  sounds[0]();
  await new Promise((resolve) => setTimeout(resolve, 50));
  await expect.element(say.first()).toBeDisabled();
  sounds[1]();
  await expect.element(say.first()).toBeEnabled();
});
test('copiar el resultado confirma «Copiado»', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const { screen } = await openVoiceTest();
  await screen.getByRole('button', { name: 'Copiar resultado' }).click();
  await expect.element(screen.getByText('Copiado', { exact: true })).toBeVisible();
});
test('si no se pudo copiar el resultado, lo dice y deja el texto para seleccionarlo', async () => {
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('sin permiso', 'NotAllowedError'));
  const { screen } = await openVoiceTest();
  await screen.getByRole('button', { name: 'Copiar resultado' }).click();
  await expect.element(screen.getByText('No se pudo copiar. Selecciona el texto de abajo.')).toBeVisible();
  expect(document.querySelector('pre')?.textContent).toContain(`userAgent: ${navigator.userAgent}`);
});
test('al repetir la bienvenida, contestar «Sí» y lograr «Bien» vuelven a encender escuchar y hablar', async () => {
  vi.mocked(listenOnce).mockResolvedValue({ ok: true, alternatives: ['buongiorno'] });
  const fresh = initialState();
  const off = { ...fresh, settings: { ...fresh.settings, listen: false, speak: false } };
  const { screen, state } = await renderApp({ state: off, route: WELCOME });
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'Sí', exact: true }).click();
  expect(state().settings).toMatchObject({ listen: true, speak: false });
  await screen.getByRole('button', { name: 'Hablar' }).click();
  await expect.element(screen.getByText('Bien', { exact: true })).toBeVisible();
  await expect.poll(() => state().settings).toMatchObject({ listen: true, speak: true });
});

test('si el audio grabado no suena, habla el teléfono', async () => {
  setAudioIndex(INDEX);
  vi.mocked(clipUrl).mockResolvedValue('/polilingo/audio/ui/a.opus');
  vi.mocked(playClip).mockResolvedValue('failed');
  const { screen } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await expect.poll(() => vi.mocked(speak).mock.calls.map((call) => call[0])).toContain('Buongiorno, Poli');
});
test('sin audios grabados, un «No» también apaga escuchar y lo dice', async () => {
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await screen.getByRole('button', { name: 'No', exact: true }).click();
  await expect.element(screen.getByText(NO_LISTEN)).toBeVisible();
  expect(state().settings.listen).toBe(false);
  await screen.getByRole('button', { name: 'Ahora no' }).click();
  await screen.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(() => state().settings).toMatchObject({ listen: false, onboarded: true });
});
test('sin reconocimiento de voz, «Ahora no» apaga hablar', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toSpeakStep(screen);
  await screen.getByRole('button', { name: 'Ahora no' }).click();
  await expect.element(screen.getByText(NO_SPEAK)).toBeVisible();
  await screen.getByRole('button', { name: 'Listo' }).click();
  await expect.poll(() => state().settings).toMatchObject({ speak: false, onboarded: true });
});
test('tocar «Escuchar otra vez» antes de que empiece a sonar no hace hablar al teléfono', async () => {
  setAudioIndex(INDEX);
  vi.mocked(clipUrl).mockResolvedValue('blob:poli');
  // El primero no alcanza a sonar: lo corta el segundo.
  const waiting: ((outcome: 'failed') => void)[] = [];
  vi.mocked(playClip).mockImplementation(() => {
    waiting.splice(0).forEach((cut) => cut('failed'));
    return new Promise((resolve) => waiting.push(resolve));
  });
  const { screen } = await renderApp({ state: initialState(), route: WELCOME });
  await toListenStep(screen);
  await expect.poll(() => waiting.length).toBe(1);
  const before = vi.mocked(playClip).mock.calls.length;
  await screen.getByRole('button', { name: 'Escuchar otra vez' }).click();
  await expect.poll(() => vi.mocked(playClip).mock.calls.length).toBe(before + 1);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(speak).not.toHaveBeenCalled();
});

test('la prueba de nivel es opcional y termina la bienvenida', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const { screen, state } = await renderApp({ state: initialState(), route: WELCOME });
  await toSpeakStep(screen);
  await expect.element(screen.getByRole('button', { name: 'Listo' })).toBeVisible();
  await screen.getByRole('button', { name: 'Ver cuánto sé (opcional)' }).click();
  await expect.poll(() => state().activeSession).toMatchObject({ mode: 'placement', stage: 1 });
  expect(state().settings.onboarded).toBe(true);
  expect(parseRoute(location.hash)).toEqual({ name: 'placement' });
});
