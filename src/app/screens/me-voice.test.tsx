// Yo, según lo que el navegador y los audios permiten.
import { afterEach, expect, test, vi } from 'vitest';
import { sttSupported } from '../../speech/stt';
import { setAudioIndex } from '../../speech/tts';
import { initialState } from '../../storage/state';
import { onboarded, renderApp } from '../../test/render';

vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn() }));
const REPEAT = 'Sin reconocimiento de voz, practicas repitiendo.';
afterEach(() => setAudioIndex(null));

test('sin reconocimiento de voz, hablar se puede encender y dice que es repitiendo', async () => {
  vi.mocked(sttSupported).mockReturnValue(false);
  const base = onboarded(initialState());
  const { screen, state } = await renderApp({
    state: { ...base, settings: { ...base.settings, speak: false } },
    route: { name: 'me' },
  });
  await expect.element(screen.getByText(REPEAT)).not.toBeInTheDocument(); // apagado no explica nada
  await screen.getByLabelText('Ejercicios de hablar').click();
  await expect.element(screen.getByText(REPEAT)).toBeVisible();
  expect(state().settings.speak).toBe(true);
});
test.each([
  [
    'it_IT-paola-medium',
    'Voz en italiano: Paola, hecha con Piper a partir de una voz entrenada con Hi-Fi TTS, de Bakhturina, Lavrukhin, Ginsburg y Zhang (CC BY 4.0).',
  ],
  ['if_sara', 'Voz en italiano: Sara, hecha con Kokoro.'],
  ['prueba', 'Audios de prueba.'],
])('con la voz %s, da su crédito', async (voice, credit) => {
  vi.mocked(sttSupported).mockReturnValue(true);
  setAudioIndex({ voice, clips: {} });
  const { screen } = await renderApp({ route: { name: 'me' } });
  await expect.element(screen.getByText(credit)).toBeVisible();
  await expect.element(screen.getByText(REPEAT)).not.toBeInTheDocument();
});
