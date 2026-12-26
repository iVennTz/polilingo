// La bienvenida si la prueba en el teléfono obliga a poner USE_RECOGNITION en falso.
import { expect, test, vi } from 'vitest';
import { listenOnce, sttSupported } from '../../speech/stt';
import { initialState } from '../../storage/state';
import { renderApp } from '../../test/render';

vi.mock('../../engine/spoken', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../engine/spoken')>()),
  USE_RECOGNITION: false,
}));
vi.mock('../../speech/tts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../speech/tts')>()),
  speak: vi.fn(async () => {}),
}));
vi.mock('../../speech/stt', () => ({ listenOnce: vi.fn(), sttSupported: vi.fn() }));

test.each([true, false])(
  'con USE_RECOGNITION en falso no pide el micrófono (reconocimiento: %s)',
  async (supported) => {
    vi.mocked(sttSupported).mockReturnValue(supported);
    const { screen, state } = await renderApp({ state: initialState(), route: { name: 'welcome' } });
    await screen.getByRole('button', { name: 'Empezar' }).click();
    await screen.getByRole('button', { name: 'Seguir' }).click();
    await screen.getByRole('button', { name: 'Sí', exact: true }).click();
    await expect
      .element(screen.getByText('Vas a practicar hablar repitiendo lo que oyes.', { exact: true })) // sin nombrar Chrome
      .toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Hablar', exact: true })).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Listo' }).click();
    await expect.poll(() => state().settings).toMatchObject({ speak: true, onboarded: true });
    expect(listenOnce).not.toHaveBeenCalled();
  },
);
