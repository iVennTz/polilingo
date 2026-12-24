// La página suelta de la prueba 3D.
import { expect, test } from '@playwright/test';

// Sin tarjeta gráfica (un servidor) Chrome solo dibuja en 3D si se le permite hacerlo por software.
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

test('un corte de más de un segundo entre dos cuadros reinicia la medida', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/polilingo/pruebas/3d.html');
  await page.getByRole('button', { name: '30.000' }).click(); // la más liviana
  const fps = page.getByTestId('fps');
  await expect(fps).toContainText('(medido)', { timeout: 30_000 });
  const afterStall = await page.evaluate(async () => {
    const end = performance.now() + 1500;
    while (performance.now() < end); // como con otra aplicación encima: no se dibuja nada
    for (let i = 0; i < 2; i += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
    return document.querySelector('[data-testid="fps"]')!.textContent;
  });
  expect(afterStall).toContain('midiendo…');
});
