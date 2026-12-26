// La Casa: el inicio, con el plano, las cajas y la lista de lugares.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import rawPlan from '../../../content/casa.json';
import type { Content } from '../../content/schema';
import { begin3d, crashedIn3d, forgetCrash } from '../../house/attempt';
import { detectCapability } from '../../house/capability';
import type { HouseViewProps } from '../../house/HouseView';
import { parseHousePlan } from '../../house/schema';
import { play, testContent } from '../../test/helpers';
import { onboarded, renderApp } from '../../test/render';
import { initialState, type AppState, type HouseMode } from '../../storage/state';
import { reduce } from '../reducer';
import { parseRoute, type Route } from '../router';
import '../../styles/tokens.css';
import '../../styles/base.css';
import '../../styles/house.css';

const HOME: Route = { name: 'home' };
const LEARN: Route = { name: 'learn' };

const NAMES: Record<string, [string, string]> = {
  'tmp-perchero': ['Perchero', 'Appendiabiti'],
  'tmp-banca': ['Banca', 'Panca'],
  'tmp-zapatero': ['Zapatero', 'Scarpiera'],
  'tmp-mesa': ['Mesa', 'Tavolo'],
  'tmp-piano': ['Piano', 'Pianoforte'],
};

/** El contenido de prueba con nombres de muebles de verdad: en el de prueba son su identificador. */
const content: Content = {
  ...testContent,
  house: {
    ...testContent.house,
    plan: {
      ...testContent.house.plan,
      furniture: testContent.house.plan.furniture.map((piece) => ({
        ...piece,
        nameEs: NAMES[piece.id][0],
        nameIt: NAMES[piece.id][1],
      })),
    },
  },
};

/** La casa en 3D de mentira: la de verdad se prueba en `HouseView.test.tsx`. */
vi.mock('../../house/HouseView', () => ({
  HouseView: ({ measure, onVerdict, onFail }: HouseViewProps) => (
    <div data-testid="casa-3d" data-measure={measure}>
      <button onClick={() => onVerdict('slow')}>lenta</button>
      <button onClick={() => onVerdict('steady')}>fluida</button>
      <button onClick={onFail}>falla</button>
    </div>
  ),
}));
vi.mock('../../house/capability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../house/capability')>()),
  detectCapability: vi.fn(() => 'full'),
}));
afterEach(() => {
  vi.mocked(detectCapability).mockReturnValue('full');
  forgetCrash();
});

const inMode = (houseMode: HouseMode, state = onboarded(initialState())): AppState => ({ ...state, houseMode });
const fresh = () => inMode('list');

/** Todas las lecciones de esas unidades, hechas en ese orden: queda el resultado de la última. */
function playUnits(...unitIds: string[]): AppState {
  let state = fresh();
  for (const unitId of unitIds) {
    for (let n = 1; n <= 5; n += 1) {
      const lessonId = `${unitId}-l${n}`;
      state = reduce(state, { type: 'lessonStarted', lessonId, seed: n, now: 0 }, content);
      state = reduce(play(state, 'correct'), { type: 'sessionFinished', today: '2026-12-21' }, content);
    }
  }
  return state;
}

const home = (state: AppState = fresh()) => renderApp({ state, route: HOME, content });

const rect = (element: Element) => element.getBoundingClientRect();

/** Un toque con el dedo en esas coordenadas. */
const touch = (x: number, y: number) =>
  new PointerEvent('click', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y });

test('la primera visita cuenta la historia y muestra la entrada', async () => {
  const { screen } = await home();
  await expect.element(screen.getByText('Poli se mudó.')).toBeVisible();
  await expect.element(screen.getByRole('heading', { name: /^Entrada/ })).toBeVisible();
  // Los muebles que aún no llegan se cuentan, no se nombran.
  await expect.element(screen.getByText('3 cajas cerradas. La próxima llega con «u01titulo».')).toBeVisible();
  await expect.element(screen.getByText('Appendiabiti')).not.toBeInTheDocument();
});

test('un lugar cerrado dice qué etapa lo abre', async () => {
  const { screen } = await home();
  await expect.element(screen.getByRole('heading', { name: /^Sala/ })).toBeVisible();
  await expect.element(screen.getByText('Se abre al terminar la etapa 1: Etapa 1.')).toBeVisible();
});

test('una caja lista se abre con un toque y muestra el nombre en italiano y en español', async () => {
  const { screen, state } = await home(playUnits('u01'));
  await screen.getByRole('button', { name: /^Abrir caja/ }).click();
  await expect.element(screen.getByText('Appendiabiti', { exact: true })).toBeVisible();
  await expect.element(screen.getByText('Perchero', { exact: true })).toBeVisible();
  expect(document.querySelector('[lang="it"].thing-it')?.textContent).toBe('Appendiabiti');
  expect(state().house.openedBoxes).toEqual(['tmp-perchero']);
  // La historia se va con la primera caja.
  await expect.element(screen.getByText('Poli se mudó.')).not.toBeInTheDocument();
});

test('un doble toque no abre dos cajas; un toque aparte, sí', async () => {
  const { screen, state } = await home(playUnits('u01', 'u02'));
  const open = () => screen.getByRole('button', { name: /^Abrir caja/ }).elements();
  await expect.poll(() => open().length).toBe(2);
  const at = rect(open()[0]);
  open()[0].dispatchEvent(touch(at.x + 10, at.y + 10));
  await expect.poll(() => open().length).toBe(1);
  // Lo que se corrió deja otra caja bajo el dedo: el segundo toque llega al mismo punto.
  open()[0].dispatchEvent(touch(at.x + 12, at.y + 11));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(state().house.openedBoxes).toEqual(['tmp-perchero']);
  open()[0].dispatchEvent(touch(at.x + 200, at.y + 300));
  await expect.poll(() => state().house.openedBoxes).toEqual(['tmp-perchero', 'tmp-banca']);
});

test('al volver de la lección que terminó una unidad, su caja se destaca y queda a la vista', async () => {
  await page.viewport(360, 640);
  const { screen } = await home(playUnits('u01', 'u02'));
  await expect.element(screen.getByText('Caja nueva')).toBeVisible();
  expect(screen.getByText('Caja nueva').elements()).toHaveLength(1);
  const box = document.querySelector('.box-new button')!;
  expect(box.textContent).toContain('Abrir caja');
  await expect.poll(() => rect(box).bottom <= innerHeight && rect(box).top >= 0).toBe(true);
  // La de la unidad anterior, sin abrir, no se destaca.
  expect(document.querySelectorAll('.box-ready')).toHaveLength(2);
});

test.each([
  ['la primera lección abierta', () => playUnits('u01'), 'u02-l1'],
  [
    'la que quedó a medias',
    () => reduce(playUnits('u01'), { type: 'lessonStarted', lessonId: 'u02-l1', seed: 9, now: Date.now() }, content),
    'u02-l1',
  ],
] as const)('"Continuar" lleva en la Casa a %s, la misma que en Aprender', async (_case, state, lessonId) => {
  for (const route of [HOME, LEARN]) {
    const { screen } = await renderApp({ state: state(), route, content });
    await screen.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect.poll(() => parseRoute(location.hash)).toEqual({ name: 'lesson', lessonId });
    await screen.unmount();
  }
});

test('el plano nombra cada lugar, dice si está abierto sin depender del color y lleva a él', async () => {
  const { screen } = await home(playUnits('u01'));
  const entrance = screen.getByRole('button', { name: 'Entrada, lugar abierto, 1 caja por abrir' });
  const hall = screen.getByRole('button', { name: 'Sala, lugar cerrado' });
  await expect.element(entrance).toBeVisible();
  await expect.element(hall).toBeVisible();
  // Además del color: un candado en el cerrado, y una caja con su número donde hay por abrir.
  expect(hall.element().querySelector('[data-mark="lock"]')).not.toBeNull();
  expect(entrance.element().querySelector('[data-mark="lock"]')).toBeNull();
  expect(entrance.element().querySelector('[data-mark="box"]')?.textContent).toBe('1');
  await hall.click();
  await expect.poll(() => document.activeElement?.textContent).toContain('Sala');
  expect(document.activeElement?.tagName).toBe('H3');
});

test('el plano también responde al teclado', async () => {
  const { screen } = await home();
  const hall = screen.getByRole('button', { name: 'Sala, lugar cerrado' }).element();
  hall.focus();
  hall.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await expect.poll(() => document.activeElement?.tagName).toBe('H3');
});

test('a 360 px cabe a lo ancho y todo lo que se toca mide 48 px o más', async () => {
  await page.viewport(360, 740);
  const { screen } = await home(playUnits('u01', 'u02'));
  screen.container.id = 'root'; // como en la app: la columna, la barra y sus medidas cuelgan de ahí
  await expect.element(screen.getByRole('link', { name: 'Casa' })).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  const controls = [...screen.getByRole('button').elements(), ...screen.getByRole('link').elements()];
  expect(controls.length).toBeGreaterThan(5);
  for (const control of controls) {
    const { width, height } = rect(control);
    expect(Math.min(width, height), control.textContent ?? '').toBeGreaterThanOrEqual(47.9);
  }
  // Las tres secciones, en este orden y en una sola fila.
  expect(
    screen
      .getByRole('link')
      .elements()
      .map((link) => link.textContent),
  ).toEqual(['Casa', 'Aprender', 'Juegos', 'Yo']);
  const tabs = screen
    .getByRole('link')
    .elements()
    .map((link) => rect(link).top);
  expect(tabs).toHaveLength(4);
  expect(new Set(tabs).size).toBe(1);
});

test('como es el inicio, la Casa también recuerda guardar un respaldo', async () => {
  const { screen } = await home(playUnits('u01'));
  await expect.element(screen.getByText('Guarda un respaldo de tu avance.')).toBeVisible();
});

test.each([320, 360])('a %i px los nombres del plano se leen a 17 px o más', async (width) => {
  await page.viewport(width, 640);
  // Con el plano de la app: el de prueba tiene dos lugares y todo se ve grande.
  const real = { ...content, house: { ...content.house, plan: parseHousePlan(rawPlan) } };
  const { screen } = await renderApp({ state: fresh(), route: HOME, content: real });
  screen.container.id = 'root';
  await expect.element(screen.getByRole('group', { name: 'Plano de la casa' })).toBeVisible();
  const plan = document.querySelector<SVGSVGElement>('.plan')!;
  const scale = plan.getScreenCTM()!.a;
  for (const label of plan.querySelectorAll('text')) {
    expect(parseFloat(getComputedStyle(label).fontSize) * scale, label.textContent ?? '').toBeGreaterThanOrEqual(17);
  }
});

const start = async (state: AppState, seen = content) => {
  const app = await renderApp({ state, route: HOME, content: seen });
  const { screen } = app;
  return {
    ...app,
    view: screen.getByTestId('casa-3d'),
    plan: screen.getByRole('group', { name: 'Plano de la casa' }),
    say: (name: string) => screen.getByRole('button', { name, exact: true }).click(),
  };
};

/** Sale de la Casa y vuelve, sin cerrar la app. */
const comeBack = async ({ screen }: Awaited<ReturnType<typeof start>>) => {
  await screen.getByRole('link', { name: 'Yo' }).click();
  await expect.element(screen.getByRole('heading', { name: 'Meta diaria' })).toBeVisible();
  await screen.getByRole('link', { name: 'Casa' }).click();
  await expect.element(screen.getByRole('heading', { name: 'La casa de Poli' })).toBeVisible();
};

describe('la casa en 3D', () => {
  test('si el teléfono puede, va en vez del plano, con la misma lista debajo', async () => {
    const { screen, view, plan } = await start(inMode('auto'));
    await expect.element(view).toBeVisible();
    await expect.element(plan).not.toBeInTheDocument();
    await expect.element(screen.getByRole('heading', { name: /^Entrada/ })).toBeVisible();
  });

  test('sin WebGL 2 va el plano, y se abren cajas y se decora igual', async () => {
    vi.mocked(detectCapability).mockReturnValue('none');
    const { plan: house } = content.house;
    const slots = [...house.slots, { ...house.slots[0], id: 'tmp-d-entrada', roomId: 'tmp-entrada' }];
    const withSlot = { ...content, house: { ...content.house, plan: { ...house, slots } } };
    const { screen, view, plan, state } = await start(inMode('auto', playUnits('u01')), withSlot);
    await expect.element(plan).toBeVisible();
    await expect.element(view).not.toBeInTheDocument();
    await screen.getByRole('button', { name: /^Abrir caja/ }).click();
    expect(state().house.openedBoxes).toEqual(['tmp-perchero']);
    await screen
      .getByRole('button', { name: /de Entrada: / })
      .first()
      .click();
    await expect.element(screen.getByRole('dialog')).toBeVisible();
    expect(state().houseMode).toBe('auto');
  });

  test('en modo simple ni se pregunta por WebGL', async () => {
    vi.mocked(detectCapability).mockClear();
    const { plan } = await start(inMode('list'));
    await expect.element(plan).toBeVisible();
    expect(detectCapability).not.toHaveBeenCalled();
  });

  test('si falla muestra el plano sin cambiar lo que ella eligió', async () => {
    const { view, plan, say, state } = await start(inMode('auto'));
    await expect.element(view).toBeVisible();
    await say('falla');
    await expect.element(plan).toBeVisible();
    expect(state().houseMode).toBe('auto');
  });

  test('la primera vez lenta queda para reintentar, y mientras no cierre la app sigue el plano', async () => {
    const app = await start(inMode('auto'));
    await app.say('lenta');
    await expect.element(app.plan).toBeVisible();
    expect(app.state().houseMode).toBe('retry');
    await comeBack(app);
    await expect.element(app.plan).toBeVisible();
    await expect.element(app.view).not.toBeInTheDocument();
    expect(app.state().houseMode).toBe('retry');
  });

  test.each([
    ['lenta', 'list'],
    ['fluida', 'auto'],
  ])('al abrir la app con el reintento pendiente se prueba el 3D: %s deja "%s"', async (verdict, mode) => {
    const { view, plan, say, state } = await start(inMode('retry'));
    await expect.element(view).toHaveAttribute('data-measure', 'true');
    await say(verdict);
    await expect.poll(() => state().houseMode).toBe(mode);
    await expect.element(mode === 'list' ? plan : view).toBeVisible();
  });

  test('si la app se cayó con el 3D a la vista, abre en modo simple y se queda ahí', async () => {
    begin3d(); // y nadie la cierra: la pestaña murió
    vi.mocked(detectCapability).mockClear();
    const app = await start(inMode('auto'));
    await expect.element(app.plan).toBeVisible();
    await expect.element(app.view).not.toBeInTheDocument();
    expect(detectCapability).not.toHaveBeenCalled();
    await expect.poll(() => app.state().houseMode).toBe('list');
    expect(crashedIn3d()).toBe(false);
    // Si ella pide de vuelta la casa completa, se prueba otra vez.
    await app.screen.getByRole('link', { name: 'Yo' }).click();
    await app.screen.getByRole('switch', { name: 'Ver la casa en modo simple' }).click();
    await app.screen.getByRole('link', { name: 'Casa' }).click();
    await expect.element(app.view).toBeVisible();
  });

  test('la marca está puesta solo con el 3D a la vista: ni al salir, ni al fallar, ni con la app tapada', async () => {
    const app = await start(inMode('auto'));
    await expect.element(app.view).toBeVisible();
    expect(crashedIn3d()).toBe(true);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(crashedIn3d()).toBe(false);
    hidden.mockRestore();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(crashedIn3d()).toBe(true);
    window.dispatchEvent(new Event('pagehide'));
    expect(crashedIn3d()).toBe(false);
    await comeBack(app);
    await expect.element(app.view).toBeVisible();
    expect(crashedIn3d()).toBe(true);
    await app.say('falla');
    await expect.element(app.plan).toBeVisible();
    expect(crashedIn3d()).toBe(false);
  });

  test('una vez fluida, no se mide de nuevo hasta abrir la app otra vez', async () => {
    const app = await start(inMode('auto'));
    await app.say('fluida');
    await comeBack(app);
    await expect.element(app.view).toHaveAttribute('data-measure', 'false');
  });

  test('si ella pide de vuelta la casa completa después de una caída, se prueba otra vez', async () => {
    const app = await start(inMode('auto'));
    await app.say('lenta');
    await app.screen.getByRole('link', { name: 'Yo' }).click();
    const simple = app.screen.getByRole('switch', { name: 'Ver la casa en modo simple' });
    await simple.click();
    await simple.click();
    await app.screen.getByRole('link', { name: 'Casa' }).click();
    await expect.element(app.view).toHaveAttribute('data-measure', 'true');
  });
});
