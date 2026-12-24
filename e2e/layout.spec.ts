// Contra `npm run preview`: nada se sale a lo ancho, los controles miden 48 px o más y la letra, 17 px o más.
import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, finishWelcome } from './helpers';

// Recorren lecciones enteras: con un servidor lento, los 30 segundos de siempre no alcanzan.
const WHOLE_LESSONS_MS = 90_000;

const HOME = '/polilingo/?debug=1&seed=1';
const ME = `${HOME}#/yo`;
const LESSON = `${HOME}#/leccion/u01-l1`;

const fits = async (page: Page, width: number, where?: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(width);
// Hay una nota o un ejercicio a la vista
const lessonShown = (page: Page) => expect(page.getByRole('button', { name: /^(Entendido|Comprobar)$/ })).toBeVisible();

for (const width of [360, 412]) {
  test(`sin desplazamiento horizontal a ${width} px`, async ({ page }) => {
    test.setTimeout(WHOLE_LESSONS_MS);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(HOME);
    await finishWelcome(page);
    await fits(page, width); // Aprender
    await page.goto(ME);
    await expect(page.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
    await fits(page, width); // Yo
    await page.goto(LESSON);
    await lessonShown(page);
    for (let i = 0; i < 15; i++) {
      await fits(page, width); // la nota y cada ejercicio de la lección
      await answerCurrent(page, 'right');
    }
    await expect(page.getByText('Lección terminada')).toBeVisible();
    await fits(page, width); // Resultado
  });
}
// Con la letra grande del teléfono nada puede empujar la pantalla. Se recorren enteras dos lecciones, la primera y una
// con nota, midiendo la nota, cada ejercicio y el resultado.
for (const width of [360, 412]) {
  test(`con la letra al 200 % las lecciones no se salen a lo ancho a ${width} px`, async ({ page }) => {
    test.setTimeout(WHOLE_LESSONS_MS);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(HOME);
    await finishWelcome(page);
    const understood = page.getByRole('button', { name: 'Entendido' });
    let notes = 0;
    for (const lessonId of ['u01-l1', 'u01-l2']) {
      await page.goto(`${HOME}#/leccion/${lessonId}`);
      await lessonShown(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      while (await understood.isVisible()) {
        await fits(page, width, `${lessonId}, nota`);
        notes++;
        await understood.click();
        await lessonShown(page);
      }
      for (let i = 1; i <= 15; i++) {
        await fits(page, width, `${lessonId}, ejercicio ${i}`);
        await answerCurrent(page, 'right');
      }
      await expect(page.getByText('Lección terminada')).toBeVisible();
      await fits(page, width, `${lessonId}, resultado`);
    }
    expect(notes).toBeGreaterThan(0); // que la nota se haya medido de verdad
  });
}
test('controles de al menos 48 px y letra de al menos 17 px', async ({ page }) => {
  test.setTimeout(90_000); // mide cada pantalla con tres tamaños de letra
  const bodyFont = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  // La letra base va en rem (tarea 1.1) y sigue el tamaño de letra del navegador. Aquí se emula con el font-size del elemento raíz
  const sizes = async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    const base = await bodyFont();
    expect(base).toBeGreaterThanOrEqual(17);
    for (const percent of [100, 130, 200]) {
      await page.evaluate((p) => {
        document.documentElement.style.fontSize = `${p}%`;
      }, percent);
      expect(await bodyFont()).toBeCloseTo((base * percent) / 100, 1); // con 17 px de base: 22,1 px al 130 % y 34 px al 200 %
      // todo control que se toca: botones y opciones, enlaces de la barra e interruptores
      for (const role of ['button', 'link', 'switch', 'checkbox', 'radio'] as const)
        for (const control of await page.getByRole(role).all()) {
          if (!(await control.isVisible())) continue;
          const box = (await control.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(48);
          expect(box.width).toBeGreaterThanOrEqual(48);
        }
    }
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    }); // deja el tamaño de letra como estaba
  };
  await page.goto(HOME);
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
  await sizes(); // la bienvenida
  await finishWelcome(page);
  await sizes(); // Aprender
  await page.goto(ME);
  await expect(page.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
  await sizes(); // Yo
  await page.goto(LESSON);
  await lessonShown(page);
  const understood = page.getByRole('button', { name: 'Entendido' });
  while (await understood.isVisible()) {
    await sizes(); // cada nota del principio
    await understood.click();
    await lessonShown(page);
  }
  for (let i = 0; i < 15; i++) {
    await lessonShown(page);
    await sizes(); // cada ejercicio
    await answerCurrent(page, 'right');
  }
  await expect(page.getByText('Lección terminada')).toBeVisible();
  await sizes(); // Resultado
});
