// Contra `npm run preview`: nada se sale a lo ancho, los controles miden 48 px o más y la letra, 17 px o más.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { initialState } from '../src/storage/state';
import { answerCurrent, finishWelcome, lessonShown, phoneVoice, respond, seedState } from './helpers';
import { openScene, scenes, withGames } from './scenes';

// Recorren lecciones enteras midiendo cada pantalla. Solas tardan hasta 40 segundos; con el servidor cargado, más del
// doble.
const WHOLE_LESSONS_MS = 240_000;

const HOME = '/polilingo/?debug=1&seed=1';
const LEARN = `${HOME}#/aprender`;
const ME = `${HOME}#/yo`;
const LESSON = `${HOME}#/leccion/u01-l1`;

/** El avance con esas unidades hechas enteras. */
const allLessons = (unitIds: string[]) => ({
  ...initialState().progress,
  lessons: Object.fromEntries(
    unitIds.flatMap((id) => [1, 2, 3, 4, 5].map((n) => [`${id}-l${n}`, { day: '2026-01-01', perfect: true }])),
  ),
});
const scene = (name: string) => scenes().find((one) => one.name === name)!;
const setFont = (page: Page, percent: number) =>
  page.evaluate((size) => {
    document.documentElement.style.fontSize = `${size}%`;
  }, percent);
/**
 * Con el elemento a la vista, nada lo tapa: arriba, al medio y abajo, lo que se toca es él. Desplazar y medir van en un
 * solo paso: el aviso de «lista sin internet» llega cuando llega y entre dos pasos lo empujaba fuera.
 */
const uncovered = (element: Locator) =>
  element.evaluate((node) => {
    node.scrollIntoView({ block: 'nearest' });
    const { top, bottom, left, width } = node.getBoundingClientRect();
    return [top + 3, (top + bottom) / 2, bottom - 3].every((y) =>
      node.contains(document.elementFromPoint(left + width / 2, y)),
    );
  });
/** Las palabras del elemento que quedaron partidas en dos líneas. */
const brokenWords = (element: Locator) =>
  element.evaluate((node) => {
    const broken: string[] = [];
    const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode())
      for (const { 0: word, index } of text.textContent!.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        if (new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size > 1) broken.push(word);
      }
    return broken;
  });

test.beforeEach(({ page }) => phoneVoice(page));

const fits = async (page: Page, width: number, where?: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(width);

for (const width of [360, 412]) {
  test(`sin desplazamiento horizontal a ${width} px`, async ({ page }) => {
    test.setTimeout(WHOLE_LESSONS_MS);
    await page.setViewportSize({ width, height: 800 });
    await page.goto(HOME);
    await finishWelcome(page);
    await fits(page, width); // la Casa
    await page.goto(LEARN);
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await fits(page, width); // Aprender
    await page.goto(ME);
    await expect(page.getByRole('button', { name: 'Guardar respaldo' })).toBeVisible();
    await fits(page, width); // Yo
    await page.goto(`${HOME}#/juegos`);
    await expect(page.getByRole('heading', { name: 'Juegos' })).toBeVisible();
    await fits(page, width); // Juegos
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
/** Cada control de la pantalla mide 48 px o más, con la letra de siempre, al 130 % y al 200 %. */
async function measureSizes(page: Page): Promise<void> {
  const bodyFont = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  // La letra base va en rem (tarea 1.1) y sigue el tamaño de letra del navegador. Aquí se emula con el font-size del elemento raíz
  // Con la pantalla ya quieta: a medio entrar, un control de 48 px se mide como 47,9999.
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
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
    // Las fichas de emparejar y la barra de abajo tampoco bajan de los 17 px.
    for (const small of await page.locator('.match .button, .tab-bar a').all())
      expect(await small.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(17);
  }
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '';
  }); // deja el tamaño de letra como estaba
}

test('controles de al menos 48 px y letra de al menos 17 px', async ({ page }) => {
  test.setTimeout(WHOLE_LESSONS_MS); // mide cada pantalla con tres tamaños de letra
  const sizes = () => measureSizes(page);
  await page.goto(HOME);
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeVisible();
  await sizes(); // la bienvenida
  await finishWelcome(page);
  await sizes(); // la Casa
  await page.goto(LEARN);
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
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
test('«escucha y repite» no se sale a lo ancho a 360 px con la letra al 200 %, y sus botones miden 48 px o más', async ({
  page,
}) => {
  test.setTimeout(WHOLE_LESSONS_MS);
  // Sin reconocimiento de voz, hablar es siempre repitiendo.
  await page.addInitScript(() => {
    for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) Reflect.deleteProperty(window, name);
  });
  await page.setViewportSize({ width: 360, height: 800 });
  const base = initialState();
  await seedState(page, { ...base, settings: { ...base.settings, onboarded: true, listen: false, speak: true } });
  await page.goto(LESSON);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  const notYet = page.getByRole('button', { name: 'Todavía no' });
  let measured = 0;
  for (let i = 0; i < 15; i++) {
    await expect(page.getByRole('button', { name: /^(Entendido|Comprobar|Todavía no)$/ })).toBeVisible();
    if (await notYet.isVisible()) {
      await expect(page.getByRole('button', { name: 'Grabarme' })).toBeVisible();
      await fits(page, 360);
      for (const control of await page.getByRole('button').all()) {
        const box = (await control.boundingBox())!;
        expect(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(48);
      }
      measured++;
    }
    await answerCurrent(page, 'right');
  }
  expect(measured).toBe(2);
});
for (const [lessonId, mustSee] of [
  ['u01-l1', 'match'],
  ['u01-l2', 'nota abierta'],
  ['u01-l4', 'dialogue'],
] as const) {
  test(`tras fallar, "Continuar" queda a la vista y un doble toque no se salta la corrección: ${lessonId}`, async ({
    page,
  }) => {
    test.setTimeout(WHOLE_LESSONS_MS);
    await page.setViewportSize({ width: 360, height: 640 });
    const base = initialState();
    const done = ['u01-l1', 'u01-l2', 'u01-l3'].map((id) => [id, { day: '2026-01-01', perfect: true }]);
    await seedState(page, {
      ...base,
      settings: { ...base.settings, onboarded: true, listen: false, speak: false },
      progress: { ...base.progress, lessons: Object.fromEntries(done) },
    });
    await page.goto(`${HOME}#/leccion/${lessonId}`);
    const next = page.getByRole('button', { name: 'Continuar', exact: true });
    const understood = page.getByRole('button', { name: 'Entendido' });
    const note = page.getByRole('button', { name: 'Ver la nota' });
    const seen = new Set<string>();
    await lessonShown(page);
    while (await understood.isVisible()) await understood.click();
    while (await page.evaluate(() => window.__polilingo!.state().activeSession?.phase === 'main')) {
      await lessonShown(page);
      const exercise = (await page.evaluate(() => window.__polilingo!.currentExercise()))!;
      await respond(page, exercise, 'wrong');
      const check = page.getByRole('button', { name: 'Comprobar' });
      await check.scrollIntoViewIfNeeded(); // fuera de la vista, el toque no llega a ningún botón
      const box = (await check.boundingBox())!;
      // Con el dedo, no con el mouse, y con la pausa de un doble toque de verdad. El segundo sale a los 100 ms del
      // primero sin esperar a que la página lo procese: con la máquina cargada, esa espera lo sacaba de un doble toque.
      const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await Promise.all([tap(), page.waitForTimeout(100).then(tap)]);
      await expect(next, exercise.kind).toBeInViewport({ ratio: 1 });
      if (exercise.kind !== 'match' || exercise.pairs.length === 5) seen.add(exercise.kind);
      if (await note.isVisible()) {
        await note.click();
        await expect(next, `${exercise.kind}, con la nota abierta`).toBeInViewport({ ratio: 1 });
        seen.add('nota abierta');
      }
      await next.click();
      await expect(next).toBeHidden();
    }
    expect([...seen]).toContain(mustSee); // que el caso largo se haya medido de verdad
  });
}
// Con el teclado abierto queda la mitad del alto: se ven a la vez lo que se pide, el campo y el botón.
test('escribir con el teclado abierto: se ven el enunciado, el campo y "Comprobar"', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 460 });
  await openScene(page, scene('escribir'));
  await page.getByRole('textbox').fill('Buongiorno');
  for (const shown of [
    page.getByText('¡Buenos días, señora!', { exact: true }),
    page.getByRole('textbox'),
    page.getByRole('button', { name: 'Comprobar' }),
  ])
    await expect(shown).toBeInViewport({ ratio: 1 });
});
// Con el teclado abierto en un teléfono chico, el pie deja de flotar: flotando tapaba el campo.
for (const height of [360, 420, 500])
  for (const percent of [100, 115, 130])
    test(`con el teclado abierto el pie no tapa el campo: 360 × ${height} al ${percent} %`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height });
      await openScene(page, scene('escribir'));
      await setFont(page, percent);
      const field = page.getByRole('textbox');
      await field.fill('Buongiorno');
      expect(await uncovered(field)).toBe(true);
    });

// En el diálogo y al repetir, el pie va después del contenido: flotando escondía la pregunta y los botones de grabar.
for (const [name, targets] of [
  ['dialogo', ['¿De dónde es Anna?', 'De Roma', 'De Milán']],
  ['hablar-repetir', ['Escuchar otra vez', 'Más lento', 'Grabarme']],
] as const)
  for (const percent of [100, 130])
    test(`el pie no tapa nada de ${name} a 360 × 640 al ${percent} %`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await openScene(page, scene(name));
      await setFont(page, percent);
      for (const target of targets) {
        const element = page.getByText(target, { exact: true });
        const control = (await element.locator('xpath=ancestor-or-self::button').count())
          ? element.locator('xpath=ancestor-or-self::button')
          : element;
        await control.evaluate((node) => node.scrollIntoView({ block: 'end' }));
        expect(await uncovered(control), target).toBe(true);
      }
    });

// Con la letra grande o la pantalla baja el pie de Aprender no flota: «Continuar» va arriba, no después de las unidades.
for (const [height, percent] of [
  [640, 150],
  [640, 200],
  [420, 100],
])
  test(`en Aprender «Continuar» se ve al entrar: 360 × ${height} al ${percent} %`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height });
    await openScene(page, scene('aprender'));
    await setFont(page, percent);
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeInViewport({ ratio: 1 });
  });
test('emparejar a 360 px: las palabras largas van en una línea, también con la letra al 130 %', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openScene(page, scene('emparejar'));
  const card = (name: string) => page.getByRole('button', { name, exact: true });
  expect(await brokenWords(card('centoventicinque'))).toEqual([]);
  await setFont(page, 130);
  // La de dieciséis letras no cabe en una columna a ese tamaño.
  for (const name of ['arrivederci', 'buonanotte', 'appuntamento']) expect(await brokenWords(card(name))).toEqual([]);
});

test('«Grabarme» no se parte al agrandar la letra', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openScene(page, scene('hablar-repetir'));
  for (const percent of [100, 115, 130, 150, 200]) {
    await setFont(page, percent);
    expect(await brokenWords(page.getByRole('button', { name: 'Grabarme' })), `al ${percent} %`).toEqual([]);
  }
});

test('cada pantalla nueva abre arriba: desde la barra y al entrar a una lección con nota', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openScene(page, { ...scene('aprender'), state: { ...scene('aprender').state, progress: allLessons(['u01']) } });
  await setFont(page, 130);
  const at = () => page.evaluate(() => Math.round(window.scrollY));
  const goDown = () =>
    expect
      .poll(() => {
        // De nuevo en cada intento: la pantalla puede no haber terminado de crecer.
        return page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          return window.scrollY;
        });
      })
      .toBeGreaterThan(200);
  await goDown();
  await page.getByRole('link', { name: 'Casa' }).click();
  await expect(page.getByRole('heading', { name: 'La casa de Poli' })).toBeInViewport();
  expect(await at()).toBe(0);
  await page.getByRole('link', { name: 'Aprender' }).click();
  await expect(page.getByRole('link', { name: 'Aprender' })).toHaveAttribute('aria-current', 'page');
  await goDown();
  await page.evaluate(() => (location.hash = '#/leccion/u02-l1'));
  await expect(page.getByRole('button', { name: 'Entendido' })).toBeVisible();
  expect(await at()).toBe(0);
});

for (const kind of ['joker', 'moves'] as const)
  test(`la ruleta no ensancha la página y «Recibir» queda a la vista: ${kind}`, async ({ page }) => {
    const pending = kind === 'joker' ? { kind } : { kind, amount: 3 };
    await page.setViewportSize({ width: 360, height: 844 });
    await openScene(page, { ...scene('rosa-premio'), state: withGames({ wheel: { pending } }), shows: 'Recibir' });
    for (const percent of [100, 130]) {
      await setFont(page, percent);
      await fits(page, 360, `al ${percent} %`);
      await expect(page.getByRole('button', { name: 'Recibir' })).toBeInViewport({ ratio: 1 });
    }
  });

test('las metas y la barra no parten palabras con la letra al 130 %', async ({ page }) => {
  for (const [name, bar] of [
    ['yo', true],
    ['bienvenida-meta', false],
  ] as const) {
    await openScene(page, scene(name));
    for (const width of [360, 390, 412])
      for (const percent of [100, 115, 130]) {
        await page.setViewportSize({ width, height: 844 });
        await setFont(page, percent);
        const where = `${name} a ${width} px al ${percent} %`;
        await page.getByRole('button', { name: '3 lecciones' }).click(); // la elegida lleva además su marca
        expect(await brokenWords(page.locator('.goals')), where).toEqual([]);
        if (!bar) continue;
        for (const tab of ['Aprender', 'Yo']) {
          const link = page.getByRole('link', { name: tab });
          await link.click();
          await expect(link).toHaveAttribute('aria-current', 'page'); // la actual va más gruesa
          expect(await brokenWords(page.locator('.tab-bar')), where).toEqual([]);
        }
      }
  }
});

test('con letra grande o pantalla baja, el retrato se achica antes que la letra', async ({ page }) => {
  await openScene(page, scene('resultado'));
  const width = () => page.locator('.poli').evaluate((poli) => poli.getBoundingClientRect().width);
  expect(await width()).toBe(160);
  await page.setViewportSize({ width: 360, height: 640 });
  expect(await width()).toBe(120);
  await page.setViewportSize({ width: 360, height: 915 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(await width()).toBe(96);
});

test('la barra cabe a 360 px en una fila, y con la letra al 200 % pasa a dos columnas', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openScene(
    page,
    scenes().find(({ name }) => name === 'juegos')!,
  );
  const boxes = async () =>
    Promise.all((await page.getByRole('navigation').getByRole('link').all()).map((link) => link.boundingBox()));
  const rows = async () => new Set((await boxes()).map((box) => Math.round(box!.y))).size;
  expect(await rows()).toBe(1);
  for (const box of await boxes()) expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(48);
  await fits(page, 360);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(await rows()).toBeGreaterThan(1);
  await fits(page, 360);
});

test('las pantallas de juego: controles de al menos 48 px y letra de al menos 17 px', async ({ page }) => {
  test.setTimeout(WHOLE_LESSONS_MS);
  await openScene(
    page,
    scenes().find(({ name }) => name === 'juegos')!,
  );
  await measureSizes(page);
});
