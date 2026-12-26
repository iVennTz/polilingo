// El movimiento: nada dura de más, y con movimiento reducido solo quedan fundidos.
import { expect, test, type Page } from '@playwright/test';
import { answerCurrent, finishWelcome, phoneVoice, playLesson } from './helpers';
import { openScene, scenes } from './scenes';

const HOME = '/polilingo/?debug=1&seed=1';

test.beforeEach(({ page }) => phoneVoice(page));

interface Motion {
  ms: number; // con su espera incluida
  changes: string[]; // las propiedades que mueve
}

/** Anota cada animación y transición que parte en la página. */
async function watchMotion(page: Page): Promise<() => Promise<Motion[]>> {
  await page.addInitScript(() => {
    const seen: Motion[] = [];
    Object.assign(window, { motionSeen: seen });
    const notProperties = ['offset', 'computedOffset', 'easing', 'composite'];
    const note = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      for (const { effect } of event.target.getAnimations({ subtree: true })) {
        if (!(effect instanceof KeyframeEffect)) continue;
        const keys = effect.getKeyframes().flatMap((frame) => Object.keys(frame));
        const changes = keys.filter((key) => !notProperties.includes(key));
        seen.push({ ms: Number(effect.getComputedTiming().endTime), changes });
      }
    };
    for (const type of ['animationstart', 'transitionrun']) document.addEventListener(type, note, true);
  });
  return () => page.evaluate<Motion[]>('motionSeen');
}

for (const [reducedMotion, limit] of [
  ['reduce', 120],
  ['no-preference', 600],
] as const) {
  test(`una lección entera con movimiento "${reducedMotion}": nada dura más de ${limit} ms`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion });
    const seen = await watchMotion(page);
    await page.goto(HOME);
    await finishWelcome(page);
    await page.goto(`${HOME}#/leccion/u01-l1`);
    await answerCurrent(page, 'wrong');
    await page.getByRole('button', { name: 'Salir' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await playLesson(page, 'right');
    await expect(page.getByText('Lección terminada')).toBeVisible();

    const motions = await seen();
    expect(motions.length).toBeGreaterThan(0);
    expect(Math.max(...motions.map(({ ms }) => ms))).toBeLessThanOrEqual(limit);
    const changes = new Set(motions.flatMap((motion) => motion.changes));
    if (reducedMotion === 'reduce') expect([...changes]).toEqual(['opacity']);
    else expect([...changes]).toEqual(expect.arrayContaining(['opacity', 'translate', 'scale']));
  });
}

test('con movimiento reducido, un botón presionado no se achica', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HOME);
  const start = page.getByRole('button', { name: 'Empezar' });
  await start.hover();
  await page.mouse.down();
  await expect(start).toHaveCSS('scale', 'none');
  await expect(start).toHaveCSS('transform', 'none');
});

test('"Continuar" responde mientras la hoja de corrección todavía entra', async ({ page }) => {
  await openScene(
    page,
    scenes().find(({ name }) => name === 'elegir')!,
  );
  const id = () => page.evaluate(() => window.__polilingo!.currentExercise()?.id);
  const before = await id();
  await page.getByRole('button', { name: 'arrivederci' }).click();
  await page.getByRole('button', { name: 'Comprobar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click({ force: true });
  await expect.poll(id).not.toBe(before);
});
