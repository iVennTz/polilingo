// Contra `npm run preview`: cada pantalla, con el contraste medido y con la letra grande del teléfono.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openScene, scenes } from './scenes';

// Sin service worker no aparece el aviso de que quedó lista sin internet.
test.use({ serviceWorkers: 'block' });

for (const scene of scenes()) {
  test(`contraste AA: ${scene.name}`, async ({ page }) => {
    await openScene(page, scene);
    const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    expect(violations.flatMap(({ nodes }) => nodes.map((node) => node.failureSummary))).toEqual([]);
  });
  test(`Poli sale con la expresión que toca, y solo donde toca: ${scene.name}`, async ({ page }) => {
    await openScene(page, scene);
    const moods = page.locator('svg[data-mood]').evaluateAll((all) => all.map((svg) => svg.getAttribute('data-mood')));
    expect(await moods).toEqual([scene.mood ?? []].flat());
  });
  test(`con letra grande nada se corta ni queda tapado: ${scene.name}`, async ({ page }) => {
    await openScene(page, scene);
    for (const [width, height] of [
      [360, 640],
      [412, 915],
    ])
      for (const percent of [130, 200]) {
        await page.setViewportSize({ width, height });
        const seen = await page.evaluate((size) => {
          document.documentElement.style.fontSize = `${size}%`;
          // Al final de la página: lo que ahí siga bajo la hoja o la barra no se puede ver de ninguna forma.
          window.scrollTo(0, document.documentElement.scrollHeight);
          const all = [...document.querySelectorAll('body *')].filter((element) => !element.closest('.sr-only'));
          const texts = all.filter((element) => element.matches('button, a, p, h2, h3, li, label'));
          const overs = [...document.querySelectorAll('.feedback, .tab-bar, .dock')];
          const isCovered = (element: Element) =>
            !element.closest('dialog') &&
            overs.some((over) => {
              if (over.contains(element)) return false;
              const [a, b] = [element.getBoundingClientRect(), over.getBoundingClientRect()];
              return a.bottom > b.top + 1 && a.top < b.bottom - 1;
            });
          const wide = texts.filter(
            (element) =>
              getComputedStyle(element).display !== 'inline' && element.scrollWidth > element.clientWidth + 1,
          );
          // Un control más bajo que su texto, o una caja que esconde lo que no le cabe.
          const tall = all.filter(
            (element) =>
              (element.matches('button, a') || ['hidden', 'clip'].includes(getComputedStyle(element).overflowY)) &&
              element.scrollHeight > element.clientHeight + 1,
          );
          return {
            wide: wide.map((element) => element.textContent),
            tall: tall.map((element) => element.textContent),
            covered: texts.filter(isCovered).map((element) => element.textContent),
            page: document.documentElement.scrollWidth,
          };
        }, percent);
        const where = `${width} × ${height} al ${percent} %`;
        expect(seen, where).toEqual({ wide: [], tall: [], covered: [], page: width });
        if (!(await page.locator('.feedback').isVisible())) continue;
        await expect(page.getByRole('button', { name: 'Continuar', exact: true }), where).toBeInViewport({ ratio: 1 });
        // Lo que se desplaza deja ver al menos dos líneas, o todo si es más corto.
        const room = await page.locator('.feedback-body').evaluate((body) => {
          const twoLines = 2 * Number.parseFloat(getComputedStyle(body).lineHeight);
          return body.clientHeight - Math.min(body.scrollHeight, twoLines);
        });
        expect(room, where).toBeGreaterThanOrEqual(-1);
        // Al abrirse, el mensaje se lee hasta el final. Con la letra al 200 % los cinco pares de emparejar no caben: ahí se desplaza.
        if (scene.name === 'correccion-emparejar' && percent === 200) continue;
        const cut = await page.locator('.feedback-body').evaluate((body) => {
          body.scrollTop = 0; // en `correccion-nota` queda desplazado al tocar "Ver la nota"
          const message = body.querySelector('[role="status"]')!;
          return message.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
        });
        expect(cut, where).toBeLessThanOrEqual(1);
      }
  });
}
