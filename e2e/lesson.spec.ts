// Contra `npm run preview`, con el contenido real.
import { expect, test, type Page } from '@playwright/test';
import { initialState, type AppState } from '../src/storage/state';
import { answerCurrent, finishWelcome, playLesson, seedState, waitForSave } from './helpers';

const HOME = '/polilingo/?debug=1&seed=1';
const ME = `${HOME}#/yo`;
const LESSON = `${HOME}#/leccion/u01-l1`;
const state = (page: Page) => page.evaluate(() => window.__polilingo!.state());
const currentId = (page: Page) => page.evaluate(() => window.__polilingo!.currentExercise()?.id ?? null);

test('primera vez y una lección completa', async ({ page }) => {
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LESSON);
  await playLesson(page, 'right');
  await expect(page.getByText('Lección terminada')).toBeVisible();
  await expect(page.getByText('15 de 15', { exact: true })).toBeVisible();
  await expect(page.getByText('Racha: 1 día', { exact: true })).toBeVisible();
  await page.goBack(); // "atrás" desde Resultado: Aprender, y no una lección sin sesión
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
});
test('un error vuelve al final de la lección', async ({ page }) => {
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LESSON);
  await answerCurrent(page, 'wrong');
  const firstTry = (await state(page)).activeSession!.firstTry;
  const failed = Object.keys(firstTry)[0];
  expect(firstTry).toEqual({ [failed]: 'wrong' });
  for (let i = 1; i < 15; i++) await answerCurrent(page, 'right');
  expect((await state(page)).activeSession!.phase).toBe('retry');
  expect(await currentId(page)).toBe(failed); // tras el número 15 vuelve ese mismo ejercicio
  await answerCurrent(page, 'right');
  await expect(page.getByText('Lección terminada')).toBeVisible();
  await expect(page.getByText('14 de 15', { exact: true })).toBeVisible();
});
test('recargar a mitad de lección retoma en el mismo ejercicio', async ({ page }) => {
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LESSON);
  for (let i = 0; i < 4; i++) await answerCurrent(page, 'right');
  await expect(page.getByText('5 de 15', { exact: true })).toBeVisible();
  const before = await currentId(page);
  await waitForSave(page);
  await page.reload();
  await expect(page.getByText('5 de 15', { exact: true })).toBeVisible();
  expect(await currentId(page)).toBe(before);
});
test('sin internet se puede hacer una lección', async ({ page, context }) => {
  test.setTimeout(90_000); // cada ejercicio de hablar puede gastar tres intentos de hasta 8 segundos
  await page.goto(HOME);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await finishWelcome(page);
  await page.goto(ME);
  await page.getByLabel('Ejercicios de hablar').click(); // hablar encendido; escuchar sigue apagado
  await expect.poll(async () => (await state(page)).settings).toMatchObject({ listen: false, speak: true });
  await waitForSave(page);
  await context.setOffline(true);
  await page.reload();
  await page.goto(LESSON);
  await playLesson(page, 'right');
  await expect(page.getByText('Lección terminada')).toBeVisible();
  await expect(page.getByText('13 de 13', { exact: true })).toBeVisible(); // los dos de hablar se omitieron; no entran en la cuenta
  await context.setOffline(false); // vuelve la conexión
  await waitForSave(page);
  await page.reload();
  await page.goto(ME);
  await expect(page.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  expect(Object.keys((await state(page)).progress.lessons)).toEqual(['u01-l1']); // el avance sigue ahí
});
test('respaldo: exportar, borrar y recuperar', async ({ page }, testInfo) => {
  // Sin hoja de compartir, el respaldo se descarga
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
  });
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LESSON);
  await playLesson(page, 'right');
  await page.goto(ME);
  const before = await state(page);
  expect(Object.keys(before.progress.lessons)).toEqual(['u01-l1']);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Guardar respaldo' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^polilingo-respaldo-\d{4}-\d{2}-\d{2}\.txt$/);
  const file = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(file);

  // Borra lo guardado en el teléfono. Va por el protocolo de depuración de Chrome, que es el navegador de estas pruebas (tarea 1.1):
  // con la app abierta, indexedDB.deleteDatabase quedaría esperando a que ella cierre su conexión
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'indexeddb' });
  await page.goto(HOME); // sin '#', esta dirección recarga la página
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible(); // sin avance, vuelve la bienvenida
  await finishWelcome(page);
  expect((await state(page)).progress.lessons).toEqual({});

  await page.goto(ME);
  await page.getByTestId('backup-file').setInputFiles(file);
  await page.getByRole('button', { name: 'Reemplazar' }).click();
  await expect.poll(async () => (await state(page)).progress).toEqual(before.progress);
  const after = await state(page);
  expect(after.wallet).toEqual(before.wallet);
  expect(after.streak).toEqual(before.streak);
});
test('un estado sembrado antes de arrancar es el que carga la app', async ({ page }) => {
  const base = initialState();
  const seeded: AppState = {
    ...base,
    settings: { ...base.settings, onboarded: true },
    progress: { ...base.progress, lessons: { 'u01-l1': { day: '2026-12-21', perfect: true } } },
    wallet: { ...base.wallet, points: 10, moves: 12 },
  };
  await seedState(page, seeded); // antes de la primera visita a la app
  await page.goto(HOME);
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible(); // Aprender: la bienvenida ya venía hecha
  expect(await state(page)).toMatchObject({
    settings: { onboarded: true },
    progress: { lessons: { 'u01-l1': { day: '2026-12-21', perfect: true } } },
    wallet: { points: 10, moves: 12 },
  });
});
test('sin la bandera de depuración no hay nada expuesto', async ({ page }) => {
  await page.goto('/polilingo/');
  // Con la app ya dibujada: antes de eso no habría nada expuesto ni habiendo un error.
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
  expect(await page.evaluate(() => '__polilingo' in window)).toBe(false);
});
