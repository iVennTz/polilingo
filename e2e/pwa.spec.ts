// Contra `npm run preview`: la app instalable y sin internet.
import { expect, test } from '@playwright/test';

test('funciona sin internet después de la primera carga', async ({ page, context }) => {
  await page.goto('/polilingo/?debug=1');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible(); // no depende del texto de la carta, que cambia en la Etapa 6
});

test('el manifiesto declara la app', async ({ page, request }) => {
  const res = await page.goto('/polilingo/manifest.webmanifest');
  const manifest = await res!.json();
  expect(manifest).toMatchObject({
    name: 'Polilingo',
    display: 'standalone',
    orientation: 'portrait',
    start_url: '/polilingo/',
    scope: '/polilingo/',
  });
  expect(manifest.icons).toHaveLength(3);
  const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons;
  expect(icons.map((icon) => icon.sizes).toSorted()).toEqual(['192x192', '512x512', '512x512']);
  expect(icons.filter((icon) => icon.purpose === 'maskable')).toHaveLength(1);
  for (const icon of icons) expect((await request.get(new URL(icon.src, res!.url()).href)).status()).toBe(200); // cada ícono existe
});

test('la hora se le pide al servidor, no a lo guardado', async ({ page, context }) => {
  await page.goto('/polilingo/?debug=1');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  // La misma petición que hace `syncClock` (src/app/clock.ts).
  const askTime = () =>
    page.evaluate(() =>
      fetch('/polilingo/', { method: 'HEAD', cache: 'no-store' }).then(
        (response) => response.status,
        () => 'sin red',
      ),
    );

  const [response] = await Promise.all([page.waitForResponse((r) => r.request().method() === 'HEAD'), askTime()]);
  expect(response.fromServiceWorker()).toBe(false);

  await context.setOffline(true);
  // Lo guardado sí se entrega: lo que sigue no falla por no tener service worker.
  expect(await page.evaluate(() => fetch('/polilingo/').then((r) => r.status))).toBe(200);
  expect(await askTime()).toBe('sin red');
});
test('la página de la prueba 3D abre con el service worker activo y no recibe la app', async ({ page }) => {
  await page.goto('/polilingo/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.goto('/polilingo/pruebas/3d.html');
  await expect(page.getByTestId('fps')).toBeVisible();
  await expect(page.locator('#root')).toHaveCount(0); // no es el index.html de la app
});
test('la lista de instalación no trae la página de la prueba 3D ni Three.js', async ({ page }) => {
  const res = await page.goto('/polilingo/sw.js');
  // las direcciones de la lista que la compilación inyecta en sw.js. No se busca en todo el archivo: la excepción de las navegaciones nombra `pruebas/`
  const urls = [...(await res!.text()).matchAll(/["']?url["']?\s*:\s*["']([^"']+)["']/g)].map((m) => m[1]);
  expect(urls.some((u) => u.endsWith('index.html'))).toBe(true); // la lista se leyó
  for (const url of urls) expect(url).not.toMatch(/pruebas\/|prueba3d|three/);
});
test('los avisos de las librerías van publicados y se pueden abrir con la app instalada', async ({ page }) => {
  await page.goto('/polilingo/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const response = await page.goto('/polilingo/LICENSES.md');
  expect(await response!.text()).toContain('# Licencias');
});
