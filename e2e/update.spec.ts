// Actualizar sobre lo compilado y con el plugin real, con dos versiones de la app. Levanta su propio servidor
// (e2e/serve.mjs), que cambia de una carpeta a la otra; no usa el de `npm run preview`.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { addDays, dayKey } from '../src/engine/calendar';
import { initialState, type AppState } from '../src/storage/state';
import { seedState, waitForSave } from './helpers';

const PORT = 4174;
const ORIGIN = `http://localhost:${PORT}`;

/** Un estado con avance que se pueda perder: dos lecciones hechas, puntos y racha de dos días (ayer y anteayer). */
function startedState(): AppState {
  const base = initialState();
  const yesterday = addDays(dayKey(new Date()), -1);
  const dayBefore = addDays(yesterday, -1);
  const played = { lessons: 1, reviews: 0, goalRewarded: true };
  return {
    ...base,
    settings: { ...base.settings, onboarded: true },
    progress: {
      ...base.progress,
      lessons: { 'u01-l1': { day: dayBefore, perfect: true }, 'u01-l2': { day: yesterday, perfect: false } },
    },
    memory: {
      'u01-w01': {
        itemId: 'u01-w01',
        due: yesterday,
        last: dayBefore,
        stability: 1,
        stabilityFast: 1,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        failed: false,
      },
    },
    wallet: { ...base.wallet, points: 20, moves: 23 },
    activity: { [dayBefore]: played, [yesterday]: played },
  };
}
// El estado guardado de partida. Cada Etapa que sube su versión pone aquí `e2e/fixtures/state-vN.json` de la anterior.
// En la Etapa 1 no hay versión anterior: es un estado de la versión actual.
const START = startedState();
// Lo que no se puede perder. La racha la calcula la app al abrirse, a partir de los días jugados.
const AVANCE = {
  progress: { lessons: START.progress.lessons },
  memory: START.memory,
  wallet: { points: 20, moves: 23 },
  activity: START.activity,
  streak: { current: 2 },
};
let server: ChildProcess;

test.beforeAll(async () => {
  test.setTimeout(180_000); // son dos compilaciones
  // Salida capturada: si la compilación falla, el error la trae; si no, no ensucia la de las pruebas.
  for (const v of ['a', 'b'])
    execSync(`npx vite build --outDir dist-${v}`, { stdio: 'pipe', env: { ...process.env, APP_VERSION: v } }); // pasar la variable en env funciona igual en Windows y en GitHub
  // Con el puerto ocupado, las pruebas correrían contra lo que haya ahí.
  const busy = await fetch(`${ORIGIN}/polilingo/`).then(
    () => true,
    () => false,
  );
  expect(busy, `el puerto ${PORT} está ocupado`).toBe(false);
  server = spawn(process.execPath, ['e2e/serve.mjs', 'dist-a', String(PORT)]);
  await expect
    .poll(() =>
      fetch(`${ORIGIN}/polilingo/`).then(
        (r) => r.status,
        () => 0,
      ),
    )
    .toBe(200);
});
test.beforeEach(async ({ request }) => {
  await swap(request, 'dist-a');
});
test.afterAll(() => {
  server?.kill();
});

const swap = (request: APIRequestContext, dir: string) => request.post(`${ORIGIN}/__swap`, { data: { dir } });

/** Una ventana recién abierta, con la bienvenida hecha, en Yo y ya atendida por el service worker de la versión a. */
async function openVersionA(page: Page) {
  await page.goto(`${ORIGIN}/polilingo/?debug=1`);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.evaluate(() => window.__polilingo!.finishOnboarding());
  await page.goto(`${ORIGIN}/polilingo/?debug=1#/yo`);
  await expect(page.getByText('Versión a', { exact: true })).toBeVisible();
  await waitForSave(page); // lo que sigue recarga la página
}

/** Publica la versión b y la app la busca como al volver a primer plano, sin recargarse. */
async function publishVersionB(page: Page, request: APIRequestContext) {
  await swap(request, 'dist-b');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test('actualizar a una versión nueva no pierde el avance', async ({ page, request }) => {
  await seedState(page, START, ORIGIN);
  await page.goto(`${ORIGIN}/polilingo/?debug=1`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.evaluate(() => window.__polilingo!.finishOnboarding());
  await page.goto(`${ORIGIN}/polilingo/?debug=1#/yo`);
  await expect(page.getByText('Versión a', { exact: true })).toBeVisible();
  // La app recalcula la racha al abrirse, un instante después de mostrarse.
  await expect.poll(() => page.evaluate(() => window.__polilingo!.state().streak.current)).toBe(2);
  const before = await page.evaluate(() => window.__polilingo!.state());
  expect(before.settings.onboarded).toBe(true);
  expect(before).toMatchObject(AVANCE);

  await waitForSave(page);
  await request.post(`${ORIGIN}/__swap`, { data: { dir: 'dist-b' } });
  await page.reload();
  await expect(page.getByText('Hay una versión nueva')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Versión a', { exact: true })).toBeVisible(); // no se actualizó sola
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Versión b', { exact: true })).toBeVisible({ timeout: 15_000 });
  const after = await page.evaluate(() => window.__polilingo!.state());
  expect(after).toMatchObject(AVANCE);
  expect(after).toEqual(before);
});

// En la primera visita la página se abrió sin service worker, y el plugin no avisa del cambio de control.
test('en la primera visita, "Actualizar" recarga de verdad', async ({ page, request }) => {
  await openVersionA(page);
  await publishVersionB(page, request);
  await expect(page.getByText('Hay una versión nueva')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Versión b', { exact: true })).toBeVisible({ timeout: 15_000 });
});

test('con dos ventanas abiertas, actualizar en una no recarga la otra', async ({ page, context, request }) => {
  await openVersionA(page);
  // Recargada, ya no es la primera visita: así lo que esta prueba mide es solo lo que le pasa a la otra ventana.
  await page.reload();
  const other = await context.newPage();
  await other.goto(`${ORIGIN}/polilingo/?debug=1#/yo`);
  await expect(other.getByText('Versión a', { exact: true })).toBeVisible();

  await publishVersionB(page, request);
  await expect(page.getByText('Hay una versión nueva')).toBeVisible({ timeout: 15_000 });
  await expect(other.getByText('Hay una versión nueva')).toBeVisible({ timeout: 15_000 });
  // La marca de la ventana se pierde si se recarga; la de sessionStorage queda, y dice que cambió el control.
  await other.evaluate(() => {
    Object.assign(window, { sinRecargar: true });
    navigator.serviceWorker.addEventListener('controllerchange', () => sessionStorage.setItem('otroControl', '1'), {
      once: true,
    });
  });
  await page.getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.getByText('Versión b', { exact: true })).toBeVisible({ timeout: 15_000 });
  await other.waitForFunction(() => sessionStorage.getItem('otroControl') === '1');
  // Una recarga saldría apenas cambia el control: se le da un segundo para verse.
  await other.waitForTimeout(1_000);
  expect(await other.evaluate(() => 'sinRecargar' in window)).toBe(true);
  await expect(other.getByText('Versión a', { exact: true })).toBeVisible();

  // Cuando ella toca "Actualizar" en esa ventana, sí se recarga.
  await other.getByRole('button', { name: 'Actualizar' }).click();
  await expect(other.getByText('Versión b', { exact: true })).toBeVisible({ timeout: 15_000 });
});
