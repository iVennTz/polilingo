import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { Poli, type PoliMood } from './Poli';

const ALT: Record<PoliMood, string> = {
  neutral: 'Poli',
  alegre: 'Poli contenta',
  celebra: 'Poli celebra',
  piensa: 'Poli piensa',
  animo: 'Poli te da ánimo',
  descansa: 'Poli descansa',
};
const MOODS: PoliMood[] = ['neutral', 'alegre', 'celebra', 'piensa', 'animo', 'descansa'];

test.each(MOODS)('%s se dibuja y tiene su texto alternativo', async (mood) => {
  const screen = await render(<Poli mood={mood} size={64} />);
  const drawing = screen.getByRole('img', { name: ALT[mood], exact: true });
  await expect.element(drawing).toBeVisible();
  expect(drawing.element().getBoundingClientRect().width).toBe(64);
  expect(drawing.element().getAttribute('data-mood')).toBe(mood);
});
test('las seis expresiones son distintas y comparten el pelo, el pañuelo y el lienzo', async () => {
  const screen = await render(MOODS.map((mood) => <Poli key={mood} mood={mood} />));
  const drawings = Array.from(screen.container.querySelectorAll('svg'));
  const versions = (read: (svg: SVGSVGElement) => string | null | undefined) => new Set(drawings.map(read)).size;
  expect(versions((svg) => svg.innerHTML)).toBe(6);
  expect(versions((svg) => svg.getAttribute('viewBox'))).toBe(1);
  for (const part of ['pelo', 'pelo-atras', 'panuelo']) {
    expect(drawings[0].querySelector(`[data-part="${part}"]`)).not.toBeNull();
    expect(versions((svg) => svg.querySelector(`[data-part="${part}"]`)?.outerHTML)).toBe(1);
  }
});
test('con el texto vacío es un adorno: el lector de pantalla no lo nombra', async () => {
  const screen = await render(<Poli mood="alegre" title="" />);
  await expect.element(screen.getByRole('img')).not.toBeInTheDocument();
  expect(screen.container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
});
