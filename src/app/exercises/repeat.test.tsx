// «Escucha y repite» con los dedos: el doble toque sobre el botón de grabar, y que «Oírme» no cambie de lugar. Va con
// los estilos de la app, que son los que sostienen el lugar de los botones.
import { beforeEach, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import type { Exercise } from '../../engine/exercises';
import { startRecording, type Recording } from '../../speech/recorder';
import { memoryStore } from '../../storage/db';
import { initialState } from '../../storage/state';
import { testContent } from '../../test/helpers';
import { AppProvider } from '../store';
import { ExerciseView, type Speaking } from './ExerciseView';
import '../../styles/tokens.css';
import '../../styles/base.css';

vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
  canSpeak: vi.fn(async () => true),
}));
vi.mock('../../speech/recorder', () => ({ startRecording: vi.fn() }));

const say: Exercise = { kind: 'speak', id: 'x#1', itemId: 'u01-p07', target: 'Buongiorno', es: 'Buenos días' };
const speaking: Speaking = { mode: 'repeat', canRecord: true, onMicProblem: vi.fn(), onRepeat: vi.fn() };

/** Una grabación que termina al tocar «Ya la dije», con el permiso ya dado. */
function stubRecording() {
  let finish: (audio: Blob | null) => void;
  const finished = new Promise<Blob | null>((resolve) => (finish = resolve));
  const recording: Recording = {
    finished,
    stop: vi.fn(() => finish(new Blob(['OggS'], { type: 'audio/webm' }))),
    cancel: vi.fn(() => finish(null)),
  };
  vi.mocked(startRecording).mockResolvedValue({ ok: true, recording });
  return recording;
}

const view = () =>
  render(
    <AppProvider store={memoryStore()} content={testContent} initial={initialState()}>
      <ExerciseView exercise={say} lexicon={new Set()} speaking={speaking} onDone={vi.fn()} />
    </AppProvider>,
  );
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

beforeEach(async () => {
  vi.clearAllMocks();
  document.documentElement.style.fontSize = '';
  await page.viewport(360, 780);
});

test('un doble toque en «Grabarme» no corta la grabación, ni en «Ya la dije» abre otra', async () => {
  const recording = stubRecording();
  const screen = await view();
  const button = (name: string) => screen.getByRole('button', { name, exact: true });
  const touch = (name: string) =>
    button(name)
      .element()
      .dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: 'touch' }));

  await expect.element(button('Grabarme')).toBeVisible();
  touch('Grabarme');
  await expect.element(button('Ya la dije')).toBeVisible();
  touch('Ya la dije'); // el segundo toque del doble toque
  expect(recording.stop).not.toHaveBeenCalled();
  await wait(500);
  touch('Ya la dije');
  expect(recording.stop).toHaveBeenCalledTimes(1);

  await expect.element(button('Grabarme otra vez')).toBeVisible();
  touch('Grabarme otra vez'); // el segundo toque del doble toque
  expect(startRecording).toHaveBeenCalledTimes(1);
  await wait(500);
  touch('Grabarme otra vez');
  expect(startRecording).toHaveBeenCalledTimes(2);
});

test.each(['100%', '130%', '200%'])(
  '«Oírme» no se mueve cuando cambia el texto de al lado, con la letra al %s',
  async (size) => {
    document.documentElement.style.fontSize = size;
    stubRecording();
    const screen = await view();
    const button = (name: string) => screen.getByRole('button', { name, exact: true });
    await button('Grabarme').click();
    await button('Ya la dije').click();
    await expect.element(button('Grabarme otra vez')).toBeVisible();
    // En la página, no en la ventana: tocar un botón puede desplazarla.
    const place = () => {
      const { x, y, width } = button('Oírme').element().getBoundingClientRect();
      return { x, y: y + window.scrollY, width };
    };
    const before = place();
    stubRecording();
    await button('Grabarme otra vez').click();
    await expect.element(button('Ya la dije')).toBeVisible();
    expect(place()).toEqual(before);
  },
);
