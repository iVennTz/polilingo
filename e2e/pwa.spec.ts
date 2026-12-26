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

const firstFamily = (family: string) => family.split(',')[0].replaceAll(/["']/g, '').trim();

test('la tipografía propia queda guardada y se ve sin internet', async ({ page, context }) => {
  await page.goto('/polilingo/?debug=1');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  expect(await (await page.request.get('/polilingo/sw.js')).text()).toMatch(/\.woff2/); // en la lista de instalación
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
  const { used, loaded } = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = Array.from(document.fonts).filter((face) => face.status === 'loaded');
    return { used: getComputedStyle(document.body).fontFamily, loaded: faces.map((face) => face.family) };
  });
  expect(loaded.map(firstFamily)).toContain(firstFamily(used));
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
test('la lista de instalación trae Three.js, que usa la Casa, y no la página de la prueba 3D', async ({ page }) => {
  const res = await page.goto('/polilingo/sw.js');
  // las direcciones de la lista que la compilación inyecta en sw.js. No se busca en todo el archivo: la excepción de las navegaciones nombra `pruebas/`
  const urls = [...(await res!.text()).matchAll(/["']?url["']?\s*:\s*["']([^"']+)["']/g)].map((m) => m[1]);
  expect(urls.some((u) => u.endsWith('index.html'))).toBe(true); // la lista se leyó
  expect(urls.some((u) => /assets\/three-/.test(u))).toBe(true);
  expect(urls.some((u) => /assets\/HouseView-/.test(u))).toBe(true);
  for (const url of urls) expect(url).not.toMatch(/pruebas\/|prueba3d/);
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

test('mientras carga, la app dice que se está abriendo', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/polilingo/');
  await expect(page.getByText('Abriendo Polilingo…')).toBeVisible();
});

test('el ícono enmascarable deja su dibujo dentro del círculo seguro', async ({ page }) => {
  await page.goto('/polilingo/manifest.webmanifest');
  const outside = await page.evaluate(async () => {
    const image = new Image();
    image.src = '/polilingo/icon-maskable-512.png';
    await image.decode();
    const context = new OffscreenCanvas(512, 512).getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, 512, 512);
    let count = 0;
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        if (Math.hypot(x - 255.5, y - 255.5) <= 0.4 * 512) continue;
        const at = (y * 512 + x) * 4;
        if ([0, 1, 2, 3].some((channel) => Math.abs(data[at + channel] - data[channel]) > 2)) count++;
      }
    return count;
  });
  expect(outside).toBe(0);
});

test('la barra del teléfono y la pantalla de inicio llevan el fondo de la app', async ({ page, request }) => {
  const manifest = await (await request.get('/polilingo/manifest.webmanifest')).json();
  await page.goto('/polilingo/');
  const colors = ['var(--color-bg)', manifest.theme_color, manifest.background_color];
  const [bg, theme, background] = await page.evaluate((list: string[]) => {
    const probe = document.body.appendChild(document.createElement('p'));
    return list.map((color) => {
      probe.style.color = color;
      return getComputedStyle(probe).color;
    });
  }, colors);
  expect([theme, background]).toEqual([bg, bg]);
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect((await request.get(new URL(icon!, page.url()).href)).headers()['content-type']).toBe('image/png');
});
