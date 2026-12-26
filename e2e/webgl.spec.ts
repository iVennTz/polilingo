// La Casa en 3D sobre lo compilado. Necesita WebGL 2: corre solo en este computador (`npm run e2e:webgl`), no al
// publicar.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { HousePlan } from '../src/house/schema';
import type { Content } from '../src/content/schema';
import { initialState, type AppState } from '../src/storage/state';
import { seedState } from './helpers';

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

const HOME = '/polilingo/?debug=1';

function ready(): AppState {
  const base = initialState();
  return { ...base, settings: { ...base.settings, onboarded: true } };
}
const stats = (page: Page) => page.evaluate(() => window.__casa!.stats());
const canvas = (page: Page) => page.locator('.house-3d canvas');
const drawn = async (page: Page) => {
  await expect(canvas(page)).toBeVisible();
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(0);
};
/** Espera a que termine la medida del principio. */
const still = async (page: Page) =>
  expect
    .poll(
      async () => {
        const before = (await stats(page)).frames;
        await page.waitForTimeout(400);
        return (await stats(page)).frames - before;
      },
      { timeout: 20_000 },
    )
    .toBe(0);

const read = (name: string) => JSON.parse(readFileSync(`content/${name}`, 'utf8'));

/** Todo el curso saltado, todas las cajas abiertas y algo en cada punto. */
function complete(): AppState {
  const plan: HousePlan = read('casa.json');
  const catalog: Content['house']['catalog'] = read('catalog.json');
  const course: Content['course'] = read('course.json');
  const base = ready();
  const placed = plan.slots.map((slot) => [slot.id, catalog.find((item) => item.kind === slot.kind)!.id] as const);
  return {
    ...base,
    events: course.stages.map(({ id }, seq) => ({ type: 'stageSkipped', stage: id, day: '2026-12-01', seq })),
    house: {
      openedBoxes: plan.furniture.map(({ id }) => id),
      owned: placed.map(([, itemId]) => itemId),
      placed: Object.fromEntries(placed),
    },
  };
}

const controlled = async (page: Page) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
};

test('con todo puesto está bajo el presupuesto y, quieta, no dibuja cuadros nuevos', async ({ page }) => {
  await seedState(page, complete());
  await page.goto(HOME);
  await drawn(page);
  await still(page);
  const { triangles, calls } = await stats(page);
  expect(triangles).toBeGreaterThan(10_000);
  expect(triangles).toBeLessThanOrEqual(100_000);
  expect(calls).toBeLessThanOrEqual(60);
  await expect(page.getByTestId('fps')).toHaveText(/^\d+ cuadros por segundo$/);
});

test('sin la bandera no se ve el contador', async ({ page }) => {
  await seedState(page, ready());
  await page.goto('/polilingo/');
  await expect(canvas(page)).toBeVisible();
  await expect(page.getByTestId('fps')).toHaveCount(0);
});

test('si se pierde el contexto gráfico y vuelve, se dibuja de nuevo', async ({ page }) => {
  await seedState(page, ready());
  await page.goto(HOME);
  await drawn(page);
  await still(page);
  const { frames } = await stats(page);
  await page.evaluate(() => window.__casa!.loseContext());
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__casa!.restoreContext());
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(frames);
  await expect(canvas(page)).toBeVisible();
});

test('si el contexto no vuelve, queda el plano y el modo no cambia', async ({ page }) => {
  await seedState(page, ready());
  await page.goto(HOME);
  await drawn(page);
  await page.evaluate(() => window.__casa!.loseContext());
  await expect(page.getByRole('group', { name: 'Plano de la casa' })).toBeVisible({ timeout: 8000 });
  await expect(canvas(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__polilingo!.state().houseMode)).toBe('auto');
});

test('si el 3D tumba la pestaña, al abrir de nuevo va el plano y el modo simple queda guardado', async ({
  page,
  context,
}) => {
  await seedState(page, ready());
  await page.goto(HOME);
  await drawn(page);
  const crash = page.waitForEvent('crash');
  const devtools = await context.newCDPSession(page);
  devtools.send('Page.crash').catch(() => {}); // no responde: se cae
  await crash;

  const again = await context.newPage();
  await again.goto(HOME);
  await expect(again.getByRole('group', { name: 'Plano de la casa' })).toBeVisible();
  await expect(canvas(again)).toHaveCount(0);
  await expect.poll(() => again.evaluate(() => window.__polilingo!.state().houseMode)).toBe('list');
});

test('entrar y salir diez veces no deja nada en la memoria gráfica', async ({ page }) => {
  test.setTimeout(90_000);
  await seedState(page, complete());
  await page.goto(HOME);
  for (let i = 0; i < 10; i++) {
    await drawn(page);
    await page.getByRole('link', { name: 'Yo' }).click();
    await expect(page.getByRole('heading', { name: 'Meta diaria' })).toBeVisible();
    expect(await stats(page)).toMatchObject({ geometries: 0, textures: 0 });
    await page.getByRole('link', { name: 'Casa' }).click();
  }
  await drawn(page);
});

test('después de instalarla, la Casa abre en 3D sin internet', async ({ page, context }) => {
  await seedState(page, ready());
  await page.goto('/polilingo/?debug=1#/yo'); // sin haber abierto antes la Casa
  await controlled(page);
  await context.setOffline(true);
  await page.goto(HOME);
  await page.reload();
  await drawn(page);
});

test.describe('sin service worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('la app abre sin pedir Three.js, y si el módulo de la casa no carga queda el plano', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await page.route('**/assets/HouseView-*.js', (route) => route.abort());
    await seedState(page, ready());
    await page.goto('/polilingo/?debug=1#/yo');
    await expect(page.getByRole('heading', { name: 'Meta diaria' })).toBeVisible();
    expect(asked.filter((url) => /three-|HouseView-/.test(url))).toEqual([]);
    await page.getByRole('link', { name: 'Casa' }).click();
    await expect(page.getByRole('group', { name: 'Plano de la casa' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar', exact: true })).toBeVisible();
    expect(asked.some((url) => url.includes('HouseView-'))).toBe(true);
  });
});
