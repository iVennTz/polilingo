// Los botones de un diálogo no se tocan, ni con la letra grande del teléfono, que los pone uno bajo otro.
import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import '../../styles/tokens.css';
import '../../styles/base.css';
import { ConfirmDialog } from './ConfirmDialog';

const nothing = () => {};

afterEach(() => void (document.documentElement.style.fontSize = ''));

test('con la letra al 200 % y el teléfono angosto, un botón queda bajo el otro y separado', async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = '200%';
  const screen = await render(
    <ConfirmDialog
      question="Tienes una lección a medias. Si partes otra, se pierde."
      cancelLabel="Seguir la que tenía"
      confirmLabel="Empezar la otra"
      cancelFirst
      onCancel={nothing}
      onConfirm={nothing}
    />,
  );
  const [first, second] = screen
    .getByRole('button')
    .elements()
    .map((button) => button.getBoundingClientRect());
  expect(second.top - first.bottom).toBeGreaterThanOrEqual(8);
});
