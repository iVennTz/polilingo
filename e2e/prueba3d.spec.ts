// La página suelta de la prueba 3D.
import { expect, test } from '@playwright/test';

// Sin tarjeta gráfica (un servidor) Chrome solo dibuja en 3D si se le permite hacerlo por software.
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

declare global {
  interface Window {
    stall?: (ms: number) => void; // el reloj de los cuadros salta, como con otra aplicación encima
  }
}

test('un corte de más de un segundo entre dos cuadros reinicia la medida', async ({ page }) => {
  // Por software un cuadro puede tardar más de un segundo, que la página cuenta como corte: con el reloj del computador
  // no terminaría nunca de medir. Cada cuadro llega medio segundo después del anterior, tarde lo que tarde.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    let clock = 0;
    window.requestAnimationFrame = (callback) => request(() => callback((clock += 500)));
    window.stall = (ms) => void (clock += ms);
  });
  await page.goto('/polilingo/pruebas/3d.html');
  await page.getByRole('button', { name: '30.000' }).click(); // la más liviana
  const fps = page.getByTestId('fps');
  await expect(fps).toContainText('(medido)', { timeout: 60_000 });
  const afterStall = await page.evaluate(async () => {
    window.stall!(1500);
    for (let i = 0; i < 2; i += 1) await new Promise((resolve) => setTimeout(() => requestAnimationFrame(resolve)));
    return document.querySelector('[data-testid="fps"]')!.textContent;
  });
  expect(afterStall).toContain('midiendo…');
});
