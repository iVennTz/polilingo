// Capturas de referencia. Corren solo en este computador (`npm run e2e:visual`): nunca detienen una publicación.
import { expect, test } from '@playwright/test';
import { openScene, scenes } from './scenes';

test.use({ serviceWorkers: 'block' });

for (const width of [360, 412])
  for (const scene of scenes())
    test(`${scene.name} a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 915 });
      await openScene(page, scene);
      await expect(page).toHaveScreenshot(`${scene.name}-${width}.png`, { fullPage: true });
    });
