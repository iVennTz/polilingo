// La Casa sobre lo compilado y con el contenido real: lo que se gana con el curso, puesto y guardado.
import { expect, test } from '@playwright/test';
import { initialState, type AppState } from '../src/storage/state';
import { playLesson, seedState, waitForSave } from './helpers';
import { withGames } from './scenes';

// Sin WebGL: la Casa con su plano, como en un teléfono que no da para el 3D.
test.use({ launchOptions: { args: ['--disable-3d-apis'] } });

const HOME = '/polilingo/?debug=1&seed=1';

/** La primera unidad con sus cuatro primeras lecciones hechas: falta la última, que trae la caja. */
function almostFirstUnit(): AppState {
  const base = initialState();
  const lessons = [1, 2, 3, 4].map((n) => [`u01-l${n}`, { day: '2026-01-01', perfect: true }] as const);
  return {
    ...base,
    settings: { ...base.settings, onboarded: true, listen: false, speak: false },
    progress: { ...base.progress, lessons: Object.fromEntries(lessons) },
  };
}

test('terminar una unidad, abrir su caja, recargar y verla puesta', async ({ page }) => {
  test.setTimeout(90_000);
  await seedState(page, almostFirstUnit());
  await page.goto(HOME);
  await expect(page.getByText('Poli se mudó.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Plano de la casa' })).toBeVisible();
  await expect(page.locator('.house-3d')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Abrir caja/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await playLesson(page, 'right');
  await page.getByRole('button', { name: 'Seguir' }).click();

  const box = page.getByRole('button', { name: /^Abrir caja/ });
  await expect(page.getByText('Caja nueva')).toBeVisible();
  await expect(box).toBeInViewport();
  await box.tap();
  const name = page.locator('.thing-it', { hasText: 'Pannello di legno' });
  await expect(name).toBeVisible();
  await expect(page.getByText('Panel de listones', { exact: true })).toBeVisible();

  await waitForSave(page);
  await page.reload();
  await expect(name).toBeVisible();
  await expect(box).toHaveCount(0);
});

test('con materiales, comprar un objeto, ponerlo, recargar y verlo', async ({ page }) => {
  const base = initialState();
  await seedState(page, {
    ...base,
    settings: { ...base.settings, onboarded: true, listen: false, speak: false },
    wallet: { ...base.wallet, materials: { plant: 100, tile: 100 } },
  } satisfies AppState);
  await page.goto(HOME);

  const point = page.getByRole('button', { name: /^Planta de Recibidor/ });
  await point.tap();
  const sheet = page.getByRole('dialog', { name: 'Planta en Recibidor' });
  // Recién abierta, la hoja no hace caso a un segundo toque.
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Comprar Albahaca' }).tap();
  const confirm = page.getByRole('dialog', { name: /^¿Comprar Albahaca/ });
  await page.waitForTimeout(600); // y el «sí», tampoco
  await confirm.getByRole('button', { name: 'Comprar', exact: true }).tap();
  await expect(confirm).toBeHidden();
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Poner Albahaca' }).tap();
  await expect(sheet.getByText('Puesto aquí')).toBeVisible();
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Cerrar' }).tap();
  await expect(sheet).toBeHidden();
  await expect(point).toContainText('Basilico');

  await waitForSave(page);
  await page.reload();
  await expect(point).toContainText('Basilico');
  await expect(point).toContainText('Albahaca');
});

test('faltan materiales: de la hoja a Juegos, ganarlos, volver, comprar y colocar', async ({ page }) => {
  test.setTimeout(90_000);
  // A una letra de ganar los 2 de pintura que le faltan para el color.
  const active = {
    itemId: 'u01-w07',
    answer: 'gatto',
    hintEs: 'gato',
    guessed: ['g', 'a', 't'],
    misses: 0,
    status: 'playing' as const,
  };
  const state = withGames({ hidden: { active, solved: 0 } });
  await seedState(page, { ...state, wallet: { ...state.wallet, materials: { paint: 18 } } } satisfies AppState);
  await page.goto(HOME);

  const point = page.getByRole('button', { name: /^Color de Recibidor/ });
  const sheet = page.getByRole('dialog', { name: 'Color en Recibidor' });
  await point.tap();
  await page.waitForTimeout(600); // recién abierta, la hoja no hace caso a un segundo toque
  await sheet.getByRole('button', { name: 'Comprar Lino' }).tap();
  await expect(sheet.getByText('Te faltan 2 de pintura. Los materiales se ganan en los juegos.')).toBeVisible();
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Ir a Juegos' }).tap();
  await expect(page).toHaveURL(/#\/juegos$/);

  await page.getByRole('link', { name: /Tras la persiana/ }).click();
  await page.getByRole('button', { name: 'o', exact: true }).click();
  await expect(page.getByText('La descubriste. Ganaste 2 de pintura.')).toBeVisible();
  await page.getByRole('button', { name: 'Juegos' }).click();
  await page.getByRole('link', { name: 'Casa' }).click();

  await point.tap();
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Comprar Lino' }).tap();
  const confirm = page.getByRole('dialog', { name: /^¿Comprar Lino/ });
  await page.waitForTimeout(600);
  await confirm.getByRole('button', { name: 'Comprar', exact: true }).tap();
  await expect(confirm).toBeHidden();
  await page.waitForTimeout(600);
  await sheet.getByRole('button', { name: 'Poner Lino' }).tap();
  await expect(sheet.getByText('Puesto aquí')).toBeVisible();
  await waitForSave(page);
  await page.reload();
  await expect(point).toContainText('Lino');
  expect(await page.evaluate(() => window.__polilingo!.state().wallet.materials.paint)).toBe(0);
});
