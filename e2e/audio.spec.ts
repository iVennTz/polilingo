// Contra `npm run preview`: lo que se escucha. Sin voces grabadas (`voice: null` en content/audio.json) suena la voz
// italiana del teléfono; con ellas, los audios se guardan por etapa del curso y suenan sin internet. Corre lo que vale
// para lo que haya en el índice.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { AudioIndex } from '../src/speech/audio';
import { initialState } from '../src/storage/state';
import { answerCurrent, phoneVoice, playLesson, seedState } from './helpers';

declare global {
  interface Window {
    played?: string[];
  }
}

const HOME = '/polilingo/?debug=1&seed=1';
const index: Omit<AudioIndex, 'voice'> & { voice: string | null } = JSON.parse(
  readFileSync('content/audio.json', 'utf8'),
);
const recorded = index.voice !== null;
const files = (stage: number) => Object.values(index.clips).filter((clip) => clip.stage === stage);
const saved = (page: Page) => page.evaluate(async () => (await (await caches.open('polilingo-audio')).keys()).length);

/** Con la bienvenida hecha, escuchar encendido y hablar apagado, y con la instalación terminada. */
async function open(page: Page) {
  const base = initialState();
  await seedState(page, { ...base, settings: { ...base.settings, onboarded: true, listen: true, speak: false } });
  await page.goto(HOME);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

test('sin voces grabadas, la lección suena con la voz del teléfono, también sin internet y sin pedir audios', async ({
  page,
  context,
}) => {
  test.skip(recorded, 'hay voces grabadas');
  test.setTimeout(60_000); // recorre la lección entera
  const asked: string[] = [];
  context.on('request', (request) => asked.push(request.url()));
  await phoneVoice(page);
  await open(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect(page.getByText(/Faltan los audios/)).toHaveCount(0);
  await page.goto(`${HOME}#/leccion/u01-l1`);
  const expected: string[] = [];
  for (let i = 0; i < 15; i++) {
    await expect(page.getByRole('button', { name: /^(Entendido|Comprobar)$/ })).toBeVisible();
    const exercise = await page.evaluate(() => window.__polilingo!.currentExercise());
    if (exercise && 'audioText' in exercise) {
      expected.push(exercise.audioText);
      await expect.poll(() => page.evaluate(() => window.spoken)).toEqual(expected);
      await page.getByRole('button', { name: 'Más lento' }).click();
      expected.push(exercise.audioText);
      await expect.poll(() => page.evaluate(() => window.spoken)).toEqual(expected);
    }
    await answerCurrent(page, 'right');
  }
  expect(expected).toHaveLength(4); // los dos de escuchar, dos veces cada uno
  await expect(page.getByText('15 de 15', { exact: true })).toBeVisible(); // ninguno se omitió
  expect(asked.filter((url) => url.includes('/audio/'))).toEqual([]);
  expect(await page.evaluate(() => caches.has('polilingo-audio'))).toBe(false);
});
test('sin voces grabadas ni voz italiana, la lección lo avisa y sigue sin ejercicios de escuchar', async ({ page }) => {
  test.skip(recorded, 'hay voces grabadas');
  test.setTimeout(60_000); // recorre la lección entera
  await phoneVoice(page, 'es-CL');
  await open(page);
  await page.goto(`${HOME}#/leccion/u01-l1`);
  await expect(page.getByText(/^Este teléfono no tiene voz italiana instalada\./)).toBeVisible();
  await playLesson(page, 'right');
  await expect(page.getByText('Lección terminada')).toBeVisible();
  expect(await page.evaluate(() => window.spoken)).toEqual([]);
  expect(await page.evaluate(() => window.__polilingo!.state().settings.listen)).toBe(false);
});
test('sin internet, una lección de la etapa que ya se bajó suena completa', async ({ page, context }) => {
  test.skip(!recorded, 'todavía no hay voces grabadas');
  // Anota cada audio que se manda a sonar y si pudo.
  await page.addInitScript(() => {
    window.played = [];
    HTMLMediaElement.prototype.play = new Proxy(Reflect.get(HTMLMediaElement.prototype, 'play'), {
      async apply(play, element: HTMLMediaElement) {
        await Reflect.apply(play, element, []);
        window.played!.push(element.src);
      },
    });
  });
  await open(page);
  await expect.poll(() => saved(page), { timeout: 20_000 }).toBe(files(1).length);
  await context.setOffline(true);
  await page.reload();
  await page.goto(`${HOME}#/leccion/u01-l1`);
  // El primer audio de la página tarda en arrancar y el robot responde antes: a lo de escuchar se le deja sonar, como
  // hace ella.
  let listening = 0;
  for (let i = 0; i < 15; i++) {
    await expect(page.getByRole('button', { name: /^(Entendido|Comprobar)$/ })).toBeVisible();
    if (await page.getByText(/^Escucha y /).isVisible()) {
      listening++;
      await expect.poll(() => page.evaluate(() => window.played!.length)).toBeGreaterThanOrEqual(listening);
    }
    await answerCurrent(page, 'right');
  }
  expect(listening).toBe(2);
  await expect(page.getByText('15 de 15', { exact: true })).toBeVisible(); // ninguno de escuchar se omitió
  const played = await page.evaluate(() => window.played!);
  expect(played.length).toBeGreaterThanOrEqual(2); // los dos de escuchar de la lección
  for (const src of played) expect(src).toMatch(/^blob:/);
  await expect(page.getByText('Faltan los audios de esta etapa.')).toHaveCount(0);
});
test('una bajada a medias se avisa sin internet y se completa al volver la conexión', async ({ page, context }) => {
  test.skip(!recorded, 'todavía no hay voces grabadas');
  await open(page);
  await expect.poll(() => saved(page), { timeout: 20_000 }).toBe(files(1).length);
  await context.setOffline(true);
  await page.evaluate(async () => {
    const cache = await caches.open('polilingo-audio');
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, 40).map((key) => cache.delete(key)));
  });
  await page.reload();
  await expect(page.getByText('Faltan los audios de esta etapa. Se bajan cuando tengas internet.')).toBeVisible();
  expect(await saved(page)).toBe(files(1).length - 40);
  await context.setOffline(false);
  await expect.poll(() => saved(page), { timeout: 20_000 }).toBe(files(1).length);
  await expect(page.getByText('Faltan los audios de esta etapa. Se bajan cuando tengas internet.')).toBeHidden();
});
test('la instalación guarda los audios de la interfaz que haya y ninguno de las etapas', async ({ page }) => {
  const res = await page.goto('/polilingo/sw.js');
  const urls = [...(await res!.text()).matchAll(/["']?url["']?\s*:\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const audios = urls.filter((url) => url.endsWith('.opus')).toSorted();
  expect(audios).toEqual(
    files(0)
      .map(({ file }) => file)
      .toSorted(),
  );
});
