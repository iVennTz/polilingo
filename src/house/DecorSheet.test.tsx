// Decorar: los puntos de cada lugar abierto y la hoja para elegir, comprar, poner y quitar.
import { expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { onboarded, renderApp } from '../test/render';
import { testContent } from '../test/helpers';
import { initialState, type AppState } from '../storage/state';
import type { Content } from '../content/schema';
import { parseRoute, type Route } from '../app/router';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/house.css';

const HOME: Route = { name: 'home' };

/** La casa de prueba con un segundo punto de planta, en la entrada. */
const content: Content = {
  ...testContent,
  house: {
    ...testContent.house,
    plan: {
      ...testContent.house.plan,
      slots: [
        { id: 'tmp-d-entrada', roomId: 'tmp-entrada', kind: 'plant', pos: { x: 1, z: 1 }, y: 0, rotY: 0 },
        ...testContent.house.plan.slots,
      ],
    },
  },
};

/** Con la etapa 1 saltada la sala está abierta. */
function house(over: { materials?: Record<string, number>; owned?: string[] } = {}): AppState {
  const base = onboarded(initialState());
  return {
    ...base,
    houseMode: 'list', // la hoja es la misma; así no se dibuja el 3D detrás
    events: [{ type: 'stageSkipped', stage: 1, day: '2026-12-21', seq: 1 }],
    wallet: { ...base.wallet, materials: over.materials ?? {} },
    house: { ...base.house, owned: over.owned ?? [] },
  };
}

async function open(state: AppState, point: RegExp = /^Planta de Sala/) {
  const app = await renderApp({ state, route: HOME, content });
  await app.screen.getByRole('button', { name: point }).click();
  const sheet = app.screen.getByRole('dialog');
  await expect.element(sheet.first()).toBeVisible();
  return { ...app, sheet };
}

const left = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().x;

const pause = () => new Promise((resolve) => setTimeout(resolve, 600));

/** Un toque con el dedo sobre ese botón. */
function tap(element: Element) {
  const { x, y, width, height } = element.getBoundingClientRect();
  const at = { clientX: x + width / 2, clientY: y + height / 2 };
  element.dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: 'touch', ...at }));
}

test('un lugar cerrado no tiene puntos que decorar', async () => {
  const { screen } = await renderApp({ state: onboarded(initialState()), route: HOME, content });
  await expect.element(screen.getByRole('button', { name: /^Planta de Entrada/ })).toBeVisible();
  await expect.element(screen.getByRole('button', { name: /^Planta de Sala/ })).not.toBeInTheDocument();
  await expect.element(screen.getByRole('button', { name: /^Color de Sala/ })).not.toBeInTheDocument();
});

test('dos puntos del mismo tipo en un lugar se distinguen por su número', async () => {
  const { plan } = content.house;
  const second = { ...plan.slots[1], id: 'tmp-d-planta-2' };
  const twice = { ...content, house: { ...content.house, plan: { ...plan, slots: [...plan.slots, second] } } };
  const { screen } = await renderApp({ state: house(), route: HOME, content: twice });
  await expect.element(screen.getByRole('button', { name: /^Planta 1 de Sala/ })).toBeVisible();
  await screen.getByRole('button', { name: /^Planta 2 de Sala/ }).click();
  await expect.element(screen.getByRole('dialog', { name: 'Planta 2 en Sala' })).toBeVisible();
});

test('tocar un punto muestra solo objetos de su tipo', async () => {
  const { sheet } = await open(house());
  await expect.element(sheet.getByRole('heading', { name: 'Planta en Sala' })).toBeVisible();
  await expect.element(sheet.getByText('Pianta', { exact: true })).toBeVisible();
  await expect.element(sheet.getByText('Rara', { exact: true }).first()).toBeVisible();
  await expect.element(sheet.getByText('Verde', { exact: true })).not.toBeInTheDocument();
});

test('comprar pide confirmar con el precio a la vista, y un doble toque no compra', async () => {
  const { sheet, state, screen } = await open(house({ materials: { plant: 5 } }));
  await expect.element(sheet.getByText('Cuesta 2 de plantas.')).toBeVisible();
  await expect.element(sheet.getByText('Tienes 5 de plantas.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Comprar Planta' }).click();
  await expect.element(screen.getByText('¿Comprar Planta por 2 de plantas?')).toBeVisible();
  const confirm = screen.getByRole('button', { name: 'Comprar', exact: true });
  tap(confirm.element()); // recién abierto: todavía no hace caso. Un clic de Playwright puede tardar más que esa espera
  expect(state().house.owned).toEqual([]);
  await pause();
  await screen.getByRole('button', { name: 'Cancelar' }).click();
  expect(state().house.owned).toEqual([]);
  expect(state().wallet.materials).toEqual({ plant: 5 });

  await sheet.getByRole('button', { name: 'Comprar Planta' }).click();
  await pause();
  await confirm.click();
  await expect.poll(() => state().house.owned).toEqual(['planta']);
  expect(state().wallet.materials).toEqual({ plant: 3 });
  await expect.element(sheet.getByRole('button', { name: 'Poner Planta' })).toBeVisible();
});

test('sin materiales, el botón explica cómo se ganan', async () => {
  const { sheet, state, screen } = await open(house({ materials: { plant: 1 } }));
  await expect.element(sheet.getByText('Los materiales se ganan en los juegos.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Comprar Planta' }).click();
  await expect.element(sheet.getByText('Te falta 1 de plantas. Los materiales se ganan en los juegos.')).toBeVisible();
  await expect.element(screen.getByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  expect(state().house.owned).toEqual([]);
});

test('si faltan materiales, desde la hoja se va a Juegos', async () => {
  const { sheet, screen } = await open(house({ materials: { plant: 1 } }));
  await expect.element(sheet.getByRole('button', { name: 'Ir a Juegos' })).not.toBeInTheDocument();
  await sheet.getByRole('button', { name: 'Comprar Planta' }).click();
  await pause();
  await sheet.getByRole('button', { name: 'Ir a Juegos' }).click();
  await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'games' });
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
});

test('un objeto raro dice que llega por la ruleta y no se compra', async () => {
  const { sheet } = await open(house({ materials: { plant: 9 } }));
  await expect.element(sheet.getByText('Llega por la ruleta.')).toBeVisible();
  await expect.element(sheet.getByRole('button', { name: 'Comprar Rara' })).not.toBeInTheDocument();
});

test('se pone, se cambia y se quita', async () => {
  const { sheet, state, screen } = await open(house({ owned: ['planta', 'rara'] }));
  await sheet.getByRole('button', { name: 'Poner Planta' }).click();
  await expect.poll(() => state().house.placed).toEqual({ 'tmp-d-planta': 'planta' });
  await expect.element(sheet.getByText('Puesto aquí')).toBeVisible();
  await sheet.getByRole('button', { name: 'Poner Rara' }).click();
  await expect.poll(() => state().house.placed).toEqual({ 'tmp-d-planta': 'rara' });
  await sheet.getByRole('button', { name: 'Quitar Rara' }).click();
  await expect.poll(() => state().house.placed).toEqual({});
  await sheet.getByRole('button', { name: 'Poner Planta' }).click();
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  // En la lista se ve lo puesto, con su traducción.
  const point = screen.getByRole('button', { name: /^Planta de Sala/ });
  await expect.poll(() => point.element().textContent).toContain('PiantaPlanta');
});

test('lo que está en otro punto dice dónde, y se puede traer', async () => {
  const state = house({ owned: ['planta'] });
  const elsewhere = { ...state, house: { ...state.house, placed: { 'tmp-d-entrada': 'planta' } } };
  const app = await open(elsewhere);
  await expect.element(app.sheet.getByText('Está en Entrada.')).toBeVisible();
  await app.sheet.getByRole('button', { name: 'Poner Planta' }).click();
  await expect.poll(() => app.state().house.placed).toEqual({ 'tmp-d-planta': 'planta' });
});

test('un doble toque sobre "Poner" no quita lo recién puesto', async () => {
  const { sheet, state } = await open(house({ owned: ['planta'] }));
  await pause();
  const button = sheet.getByRole('button', { name: 'Poner Planta' }).element();
  tap(button);
  await expect.element(sheet.getByText('Puesto aquí')).toBeVisible();
  tap(button); // ya dice «Quitar», en el mismo lugar
  expect(state().house.placed).toEqual({ 'tmp-d-planta': 'planta' });
});

test('el segundo toque del doble toque que abre la hoja no la cierra', async () => {
  const { sheet } = await open(house());
  tap(sheet.getByRole('button', { name: 'Cerrar' }).element());
  await expect.element(sheet.getByRole('heading', { name: 'Planta en Sala' })).toBeVisible();
});

test('un doble toque en "Cerrar" no toca lo que queda debajo; un toque aparte, sí', async () => {
  const { sheet, screen } = await open(house());
  await pause();
  const close = sheet.getByRole('button', { name: 'Cerrar' }).element();
  const { x, y, width, height } = close.getBoundingClientRect();
  tap(close);
  await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  // Bajo «Cerrar» queda la barra: el segundo toque llega ahí, en el mismo punto.
  const tab = screen.getByRole('link', { name: 'Aprender' }).element();
  const second = () =>
    new PointerEvent('click', {
      bubbles: true,
      cancelable: true,
      pointerType: 'touch',
      clientX: x + width / 2,
      clientY: y + height / 2,
    });
  tab.dispatchEvent(second());
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(location.hash).toBe('#/');
  await pause();
  tab.dispatchEvent(second());
  await expect.poll(() => location.hash).toBe('#/aprender');
});

test('lo que falta para comprar queda a la vista', async () => {
  await page.viewport(320, 480);
  const { plan, catalog } = content.house;
  const plant = catalog.find(({ id }) => id === 'planta')!;
  const many = Array.from({ length: 6 }, (_, i) => ({ ...plant, id: `planta-${i}`, nameEs: `Planta ${i}` }));
  const { screen } = await renderApp({
    state: house(),
    route: HOME,
    content: { ...content, house: { ...content.house, plan, catalog: many } },
  });
  await screen.getByRole('button', { name: /^Planta de Sala/ }).click();
  await pause();
  const body = document.querySelector('.sheet-body')!;
  const buy = screen.getByRole('button', { name: 'Comprar Planta 3' }).element();
  // El botón, justo en el borde de abajo de lo que se ve.
  body.scrollTop += buy.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
  tap(buy);
  const missing = screen.getByText(/^Te faltan 2 de plantas/);
  await expect.element(missing).toBeInTheDocument();
  await expect
    .poll(() => missing.element().getBoundingClientRect().bottom - body.getBoundingClientRect().bottom)
    .toBeLessThanOrEqual(1);
});

test('al cerrar la hoja, el foco vuelve al punto que se tocó', async () => {
  const { sheet, screen } = await open(house());
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await expect.element(screen.getByRole('button', { name: /^Planta de Sala/ })).toHaveFocus();
});

test('a 360 px la hoja cabe y sus botones miden 48 px o más', async () => {
  await page.viewport(360, 640);
  await open(house({ materials: { paint: 1 } }), /^Color de Sala/);
  const dialog = document.querySelector('dialog')!;
  expect(dialog.getBoundingClientRect().width).toBeLessThanOrEqual(360);
  expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  // Las listas no traen la viñeta ni la sangría del navegador: cada objeto parte donde el título.
  expect(left('.decor-items li')).toBeCloseTo(left('dialog h2'), 0);
  expect(getComputedStyle(document.querySelector('.decor-points li')!).listStyleType).toBe('none');
  for (const button of dialog.querySelectorAll('button')) {
    // Sin la escala con que entra el diálogo.
    const { offsetWidth, offsetHeight } = button;
    expect(Math.min(offsetWidth, offsetHeight), button.textContent ?? '').toBeGreaterThanOrEqual(48);
  }
});

test.each(['auto', 'retry'] as const)(
  'en Yo, "Ver la casa en modo simple" guarda la lista (estando en %s)',
  async (from) => {
    const { screen, state } = await renderApp({
      state: { ...house(), houseMode: from },
      route: { name: 'me' },
      content,
    });
    const toggle = screen.getByRole('switch', { name: 'Ver la casa en modo simple' });
    await expect.element(toggle).not.toBeChecked();
    await toggle.click();
    await expect.poll(() => state().houseMode).toBe('list');
    await expect.element(toggle).toBeChecked();
    await toggle.click();
    await expect.poll(() => state().houseMode).toBe('auto');
  },
);

test('con la letra grande, el título baja con los objetos y solo "Cerrar" queda fijo', async () => {
  await page.viewport(320, 640);
  await open(house());
  const scrolls = document.querySelector('.sheet-body')!;
  expect(scrolls.contains(document.querySelector('dialog h2'))).toBe(true);
  expect(scrolls.contains(document.querySelector('dialog > .button'))).toBe(false);
});
