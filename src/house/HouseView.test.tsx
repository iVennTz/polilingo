// La casa en 3D montada de verdad, en un Chrome con WebGL 2.
import { StrictMode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { loadContent } from '../content/load';
import { HouseView, type HouseViewProps } from './HouseView';
import type { HouseScene } from './scene/build';
import { emptyHouse, type HouseStatus } from './unlocks';
import '../styles/house.css';

// Sin tarjeta gráfica, como en el servidor de GitHub, un solo cuadro puede tardar más de un segundo.
const SLOW = { timeout: 30_000 };
vi.setConfig({ testTimeout: 90_000 });

/**
 * La última escena armada, y si armarla falla. Con `step`, los cuadros llegan con un reloj de mentira que avanza eso en
 * cada uno: lo que se mide no depende de cuánto tarde en dibujar este computador. `clock` es la hora del último.
 */
const built = vi.hoisted((): { last?: HouseScene; broken: boolean; step: number; clock: number } => ({
  broken: false,
  step: 0,
  clock: 0,
}));
vi.mock('./scene/build', async (importOriginal) => {
  const { buildScene } = await importOriginal<typeof import('./scene/build')>();
  return {
    buildScene(...[canvas, houseData, events]: Parameters<typeof buildScene>) {
      if (built.broken) throw new TypeError("Cannot read properties of null (reading 'precision')");
      built.clock = 0;
      const onFrame = (at: number, animating: boolean) => {
        built.clock = built.step ? built.clock + built.step : at;
        events?.onFrame?.(built.clock, animating);
      };
      return (built.last = buildScene(canvas, houseData, { ...events, onFrame }));
    },
  };
});
afterEach(() => {
  built.broken = false;
  built.step = 0;
});

const data = loadContent().house;
const status: HouseStatus = {
  rooms: Object.fromEntries(data.plan.rooms.map(({ id }) => [id, true])),
  furniture: Object.fromEntries(data.plan.furniture.map(({ id }) => [id, 'placed'])),
};

async function mount(over: Partial<HouseViewProps> = {}) {
  const onVerdict = vi.fn();
  const onFail = vi.fn();
  const props = { data, status, house: emptyHouse, measure: false, onVerdict, onFail, ...over };
  const screen = await render(
    <StrictMode>
      <HouseView {...props} />
    </StrictMode>,
  );
  return { screen, onVerdict, onFail };
}
const canvases = () => document.querySelectorAll('canvas');
const scene = () => built.last!;
const context = () => canvases()[0].getContext('webgl2')!;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Espera cuadros y no milisegundos: lo pedido alcanza a dibujarse aunque sea lento. */
async function settle(frames = 5) {
  for (let i = 0; i < frames; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
}
/** Quita el contexto y espera el aviso. */
async function loseContext() {
  const extension = context().getExtension('WEBGL_lose_context')!;
  const lost = new Promise((resolve) => canvases()[0].addEventListener('webglcontextlost', resolve, { once: true }));
  extension.loseContext();
  await lost;
  return extension;
}

test('dibuja la casa en un solo lienzo del tamaño de su lugar, y sin medir se queda quieta', async () => {
  const { screen } = await mount();
  await expect.element(screen.getByRole('img', { name: /^La casa de Poli/ })).toBeVisible();
  await expect.poll(() => scene().stats().triangles, SLOW).toBeGreaterThan(1000);
  expect(canvases()).toHaveLength(1);
  const { width, height } = canvases()[0].getBoundingClientRect();
  expect(canvases()[0].width / canvases()[0].height).toBeCloseTo(width / height, 1);
  await settle();
  const { frames } = scene().stats();
  await settle(20);
  expect(scene().stats().frames).toBe(frames);
  // Sin `?debug=1` no se ve el contador ni queda nada en `window`.
  expect(document.querySelector('[data-testid="fps"]')).toBeNull();
  expect(window.__casa).toBeUndefined();
});

test('al medir da un solo veredicto a los 3 segundos y vuelve a quedarse quieta', async () => {
  built.step = 500;
  const at: number[] = [];
  const onVerdict = vi.fn(() => void at.push(built.clock));
  await mount({ measure: true, onVerdict });
  await expect.poll(() => onVerdict.mock.calls.length, { timeout: 60_000 }).toBe(1);
  // El primer cuadro (500) trae la carga; se mide desde el segundo (1000) y durante 3 segundos.
  expect(at).toEqual([4000]);
  expect(onVerdict).toHaveBeenCalledWith('slow'); // 2 cuadros por segundo
  await settle();
  const { frames } = scene().stats();
  await settle(20);
  expect(scene().stats().frames).toBe(frames);
  expect(onVerdict).toHaveBeenCalledOnce();
});

test('al salir suelta el contexto gráfico y no avisa de una falla', async () => {
  const { screen, onFail } = await mount();
  await expect.poll(() => scene().stats().frames, SLOW).toBeGreaterThan(0);
  const gl = context();
  await screen.unmount();
  await expect.poll(() => gl.isContextLost(), SLOW).toBe(true);
  expect(canvases()).toHaveLength(0);
  expect(scene().stats()).toMatchObject({ geometries: 0, textures: 0 });
  await wait(100);
  expect(onFail).not.toHaveBeenCalled();
});

test('si armarla lanza un error, avisa en vez de romper la pantalla', async () => {
  built.broken = true;
  const { onFail } = await mount();
  await expect.poll(() => onFail.mock.calls.length, SLOW).toBeGreaterThan(0);
  expect(canvases()).toHaveLength(0);
});

test('si el contexto se pierde y vuelve, sigue en 3D', async () => {
  const { onFail } = await mount();
  await expect.poll(() => scene().stats().frames, SLOW).toBeGreaterThan(0);
  const extension = await loseContext();
  await settle();
  const { frames } = scene().stats();
  extension.restoreContext();
  await expect.poll(() => scene().stats().frames, SLOW).toBeGreaterThan(frames);
  await wait(3200);
  expect(onFail).not.toHaveBeenCalled();
});

test('si el contexto no vuelve en 3 segundos, avisa', async () => {
  let failedAt = 0;
  const onFail = vi.fn(() => void (failedAt = performance.now()));
  await mount({ onFail });
  await expect.poll(() => scene().stats().frames, SLOW).toBeGreaterThan(0);
  await loseContext();
  const lostAt = performance.now();
  await expect.poll(() => onFail.mock.calls.length, SLOW).toBe(1);
  expect(failedAt - lostAt).toBeGreaterThan(2900);
});
