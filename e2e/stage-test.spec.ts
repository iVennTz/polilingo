// La prueba de una etapa, contra el contenido real: se deja a medias, se retoma y se aprueba.
import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, finishWelcome, lessonShown, phoneVoice, waitForSave } from './helpers';

// Como la abre el ícono de la app: sin ruta.
const HOME = '/polilingo/?debug=1';
const LEARN = `${HOME}#/aprender`;

const cursor = (page: Page) => page.evaluate(() => window.__polilingo!.state().activeSession?.cursor ?? null);
const exerciseId = (page: Page) => page.evaluate(() => window.__polilingo!.currentExercise()?.id);
const fits = async (page: Page, where: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(360);
};
const largeFont = (page: Page) => page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

test('la prueba de etapa se deja a medias, se retoma donde iba y al aprobarla se sigue en la etapa 2', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await phoneVoice(page);
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LEARN);
  await page.getByRole('button', { name: 'Ya sé esto' }).click();
  await expect(page.getByRole('heading', { name: 'Prueba: Primeros pasos' })).toBeVisible();
  await lessonShown(page);
  while ((await cursor(page))! < 8) await answerCurrent(page, 'right');
  await lessonShown(page);
  const id = await exerciseId(page);
  await waitForSave(page);

  await page.goto('about:blank');
  await page.goto(HOME);
  // En la Casa, que es el inicio.
  await page.getByRole('button', { name: 'Seguir la prueba' }).click();
  await lessonShown(page);
  expect(await exerciseId(page)).toBe(id);
  const done = page.getByRole('heading', { name: 'Etapa lista: Primeros pasos' });
  while ((await cursor(page)) !== null) await answerCurrent(page, 'right');
  await expect(done).toBeVisible();
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/#\/leccion\/u06-l1$/);
});

test('a 360 px y con la letra al 200 % la prueba no se sale a lo ancho', async ({ page }) => {
  test.setTimeout(240_000);
  await phoneVoice(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(LEARN);
  await largeFont(page);
  await fits(page, 'Aprender');
  await page.getByRole('button', { name: 'Ya sé esto' }).click();
  await lessonShown(page);
  for (let at = await cursor(page); at !== null; at = await cursor(page)) {
    await fits(page, `ejercicio ${at + 1}`);
    await answerCurrent(page, 'right');
  }
  await expect(page.getByRole('heading', { name: 'Etapa lista: Primeros pasos' })).toBeVisible();
  await fits(page, 'resultado');
});

test('sin voz italiana ni audios grabados, la prueba se aprueba sin botones que no suenen', async ({ page }) => {
  test.setTimeout(240_000);
  await phoneVoice(page, 'es-CL');
  await page.goto(HOME);
  await finishWelcome(page);
  await page.goto(`${HOME}#/prueba/1`);
  await lessonShown(page);
  await expect(page.getByText(/^Este teléfono no tiene voz italiana instalada\./)).toBeVisible();
  while ((await cursor(page)) !== null) {
    await expect(page.locator('.turn .audio')).toHaveCount(0);
    await answerCurrent(page, 'right');
  }
  await expect(page.getByRole('heading', { name: 'Etapa lista: Primeros pasos' })).toBeVisible();
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
});
