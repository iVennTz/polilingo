// La escena en un Chrome de verdad: necesita WebGL 2.
import { WebGLRenderer } from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { loadContent } from '../../content/load';
import { emptyHouse, type FurnitureState, type HouseState, type HouseStatus } from '../unlocks';
import { buildScene, type HouseScene, type SceneEvents } from './build';

// Las pruebas esperan cuadros, y sin tarjeta gráfica uno solo puede tardar más de un segundo.
vi.setConfig({ testTimeout: 90_000 });

const data = loadContent().house;
const { plan, catalog } = data;

function statusOf(open: boolean, state: FurnitureState): HouseStatus {
  return {
    rooms: Object.fromEntries(plan.rooms.map(({ id }) => [id, open])),
    furniture: Object.fromEntries(plan.furniture.map(({ id }) => [id, state])),
  };
}
const full = statusOf(true, 'placed');

/** Un objeto en cada punto de decoración, colores incluidos. */
const decorated: HouseState = {
  ...emptyHouse,
  placed: Object.fromEntries(plan.slots.map((slot) => [slot.id, catalog.find((item) => item.kind === slot.kind)!.id])),
};
const painted = (model: string): HouseState => {
  const color = catalog.find((item) => item.model === model)!;
  const slots = plan.slots.filter((slot) => slot.kind === 'color');
  return { ...emptyHouse, placed: Object.fromEntries(slots.map((slot) => [slot.id, color.id])) };
};

const scenes: HouseScene[] = [];
const canvases: HTMLCanvasElement[] = [];

function mount(canvas = document.createElement('canvas'), events: SceneEvents = {}) {
  if (!canvas.isConnected) {
    canvas.style.cssText = 'width:320px;height:240px;display:block';
    document.body.append(canvas);
    canvases.push(canvas);
  }
  const scene = buildScene(canvas, data, events);
  scenes.push(scene);
  scene.resize(320, 240, 1);
  return { canvas, scene };
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const scene of scenes.splice(0)) scene.dispose();
  for (const canvas of canvases.splice(0)) canvas.remove();
});

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
async function settle(frames = 3) {
  for (let i = 0; i < frames; i++) await nextFrame();
}

/** Lo que quedó dibujado: se lee en el mismo cuadro, antes de que el navegador limpie el lienzo. */
async function pixels({ canvas, scene }: { canvas: HTMLCanvasElement; scene: HouseScene }) {
  scene.invalidate();
  await nextFrame();
  const gl = canvas.getContext('webgl2')!;
  const bytes = new Uint8Array(canvas.width * canvas.height * 4);
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  return bytes;
}

/** Cuántos tonos distintos hay: un lienzo en negro o solo con el fondo tiene uno. */
const tones = (bytes: Uint8Array) => new Set(new Uint32Array(bytes.buffer)).size;
const differing = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, value, i) => sum + (value === b[i] ? 0 : 1), 0);

describe('el dibujo a demanda', () => {
  test('quieta no dibuja cuadros nuevos', async () => {
    const { scene } = mount();
    scene.update(full, decorated);
    await settle();
    const { frames } = scene.stats();
    expect(frames).toBe(1);
    await settle(20);
    expect(scene.stats().frames).toBe(frames);
  });

  test('animada dibuja cada cuadro y avisa; al parar, uno más y se queda quieta', async () => {
    const seen: boolean[] = [];
    const { scene } = mount(undefined, { onFrame: (_at, animating) => seen.push(animating) });
    await settle();
    expect(seen).toEqual([false]);
    scene.animate(true);
    await settle(6);
    expect(seen.length).toBeGreaterThanOrEqual(5);
    expect(seen.slice(1).every(Boolean)).toBe(true);
    scene.animate(false);
    await settle();
    const { length } = seen;
    await settle(10);
    expect(seen).toHaveLength(length);
  });

  test('varios pedidos en el mismo instante son un solo cuadro', async () => {
    const { scene } = mount();
    await settle();
    const { frames } = scene.stats();
    scene.invalidate();
    scene.invalidate();
    scene.update(full, emptyHouse);
    await settle();
    expect(scene.stats().frames).toBe(frames + 1);
  });

  test('cada cambio de tamaño dibuja, con el pixelRatio topado en 2, y un tamaño cero se ignora', async () => {
    const { canvas, scene } = mount();
    await settle();
    scene.resize(300, 200, 3.5);
    expect([canvas.width, canvas.height]).toEqual([600, 400]);
    scene.resize(0, 200, 1);
    expect([canvas.width, canvas.height]).toEqual([600, 400]);
    await settle();
    expect(scene.stats().frames).toBe(2);
  });
});

test.each([
  [320, 320],
  [320, 240],
  [200, 400],
])('a %i × %i la casa entra entera y llena el lienzo', async (width, height) => {
  const view = mount();
  view.scene.resize(width, height, 1);
  view.scene.update(full, emptyHouse);
  const image = new Uint32Array((await pixels(view)).buffer);
  const xs: number[] = [];
  const ys: number[] = [];
  image.forEach((tone, i) => {
    if (tone === image[0]) return;
    xs.push(i % width);
    ys.push(Math.floor(i / width));
  });
  const [left, right, bottom, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  expect(left).toBeGreaterThan(0);
  expect(bottom).toBeGreaterThan(0);
  expect(right).toBeLessThan(width - 1);
  expect(top).toBeLessThan(height - 1);
  expect(Math.max((right - left) / width, (top - bottom) / height)).toBeGreaterThan(0.75);
});

async function trianglesOf(status: HouseStatus, house: HouseState) {
  const { scene } = mount();
  scene.update(status, house);
  await settle();
  return scene.stats().triangles;
}

describe('lo que se ve', () => {
  test('con todo puesto está bajo el presupuesto', async () => {
    const { scene } = mount();
    scene.update(full, decorated);
    await settle();
    const { triangles, calls } = scene.stats();
    expect(triangles).toBeGreaterThan(1000);
    expect(triangles).toBeLessThanOrEqual(100_000);
    expect(calls).toBeLessThanOrEqual(60);
  });

  test('en un lugar cerrado no se ven muebles, ni cajas, ni decoración', async () => {
    const bare = await trianglesOf(statusOf(false, 'hidden'), emptyHouse);
    expect(await trianglesOf(statusOf(false, 'hidden'), decorated)).toBe(bare);
  });

  test('un mueble por llegar es una caja y uno puesto, su forma', async () => {
    const bare = await trianglesOf(statusOf(true, 'hidden'), emptyHouse);
    const sealed = await trianglesOf(statusOf(true, 'sealed'), emptyHouse);
    // Cada caja son dos piezas de 12 caras.
    expect(sealed - bare).toBe(plan.furniture.length * 24);
    expect(await trianglesOf(statusOf(true, 'ready'), emptyHouse)).toBe(sealed);
    expect(await trianglesOf(statusOf(true, 'placed'), emptyHouse)).toBeGreaterThan(sealed);
  });

  test('una caja lista se distingue de una cerrada', async () => {
    const view = mount();
    view.scene.update(statusOf(true, 'sealed'), emptyHouse);
    const sealed = await pixels(view);
    view.scene.update(statusOf(true, 'ready'), emptyHouse);
    expect(differing(sealed, await pixels(view))).toBeGreaterThan(0);
  });

  test('un color pinta los muros de su lugar, y sacarlo los devuelve', async () => {
    const view = mount();
    view.scene.update(full, emptyHouse);
    const lime = await pixels(view);
    view.scene.update(full, painted('#b4573f'));
    expect(differing(lime, await pixels(view))).toBeGreaterThan(1000);
    view.scene.update(full, emptyHouse);
    expect(differing(lime, await pixels(view))).toBe(0);
  });

  test('un color en un lugar cerrado no pinta nada', async () => {
    const view = mount();
    view.scene.update(statusOf(false, 'hidden'), emptyHouse);
    const closed = await pixels(view);
    view.scene.update(statusOf(false, 'hidden'), painted('#b4573f'));
    expect(differing(closed, await pixels(view))).toBe(0);
  });

  test('ignora lo guardado que ya no existe o que no va en ese punto', async () => {
    const slot = plan.slots.find((one) => one.kind === 'plant')!;
    const bare = await trianglesOf(full, emptyHouse);
    const house = {
      ...emptyHouse,
      placed: { [slot.id]: 'color-rosa', 'punto-que-no-existe': 'planta-albahaca' },
    };
    expect(await trianglesOf(full, house)).toBe(bare);
    expect(await trianglesOf(full, { ...emptyHouse, placed: { [slot.id]: 'objeto-que-no-existe' } })).toBe(bare);
  });
});

describe('cuando Android quita el contexto', () => {
  test('al recuperarlo vuelve a dibujar lo mismo, sin quedar en negro', async () => {
    const view = mount();
    view.scene.update(full, decorated);
    const before = await pixels(view);
    expect(tones(before)).toBeGreaterThan(10);

    const extension = view.canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    const lost = new Promise((resolve) => view.canvas.addEventListener('webglcontextlost', resolve, { once: true }));
    extension.loseContext();
    await lost;
    const { frames } = view.scene.stats();
    view.scene.invalidate();
    await settle();
    expect(view.scene.stats().frames).toBe(frames);

    const restored = new Promise((resolve) =>
      view.canvas.addEventListener('webglcontextrestored', resolve, { once: true }),
    );
    extension.restoreContext();
    await restored;
    await settle();
    // Se redibuja sola, sin que nadie lo pida.
    expect(view.scene.stats().frames).toBe(frames + 1);
    const after = await pixels(view);
    expect(tones(after)).toBeGreaterThan(10);
    expect(differing(before, after) / before.length).toBeLessThan(0.01);

    view.scene.dispose();
    expect(view.scene.stats()).toMatchObject({ geometries: 0, textures: 0 });
  });
});

test('con el contexto ya perdido, armarla falla con un error que se puede atrapar', async () => {
  const canvas = document.createElement('canvas');
  const lost = new Promise((resolve) => canvas.addEventListener('webglcontextlost', resolve, { once: true }));
  canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  await lost;
  expect(() => buildScene(canvas, data)).toThrow();
});

describe('al salir', () => {
  // `renderer.info.memory` cuenta lo que Three.js cree tener; esto, lo que de verdad pidió y soltó.
  test('todo lo que se crea en la memoria gráfica se borra', async () => {
    const gl = WebGL2RenderingContext.prototype;
    const spies = {
      buffers: [vi.spyOn(gl, 'createBuffer'), vi.spyOn(gl, 'deleteBuffer')],
      textures: [vi.spyOn(gl, 'createTexture'), vi.spyOn(gl, 'deleteTexture')],
      programs: [vi.spyOn(gl, 'createProgram'), vi.spyOn(gl, 'deleteProgram')],
      shaders: [vi.spyOn(gl, 'createShader'), vi.spyOn(gl, 'deleteShader')],
      vertexArrays: [vi.spyOn(gl, 'createVertexArray'), vi.spyOn(gl, 'deleteVertexArray')],
      framebuffers: [vi.spyOn(gl, 'createFramebuffer'), vi.spyOn(gl, 'deleteFramebuffer')],
    };
    const left = () =>
      Object.fromEntries(
        Object.entries(spies).map(([kind, [create, remove]]) => {
          const removed = new Set<unknown>(remove.mock.calls.map(([thing]) => thing));
          const kept = create.mock.results.filter(({ value }) => !removed.has(value)).length;
          for (const spy of [create, remove]) spy.mockClear();
          return [kind, kept];
        }),
      );
    // Un renderizador vacío ya se queda con unas texturas de un píxel: se van con el contexto, que suelta `HouseView`.
    new WebGLRenderer({ canvas: document.createElement('canvas') }).dispose();
    const own = left();
    expect(own).toMatchObject({ buffers: 0, programs: 0, shaders: 0, vertexArrays: 0 });

    const { scene } = mount();
    scene.update(full, decorated);
    await settle();
    expect(spies.buffers[0]).toHaveBeenCalled();
    scene.dispose();
    expect(left()).toEqual(own);
  });

  test('entrar y salir diez veces deja en cero las geometrías y las texturas', async () => {
    for (let i = 0; i < 10; i++) {
      const { scene } = mount();
      scene.update(full, decorated);
      await settle(2);
      expect(scene.stats().geometries).toBeGreaterThan(0);
      expect(scene.stats().textures).toBeGreaterThan(0);
      scene.dispose();
      expect(scene.stats()).toMatchObject({ geometries: 0, textures: 0 });
    }
  });

  test('el mismo lienzo sirve para armarla de nuevo', async () => {
    const first = mount();
    await settle();
    first.scene.dispose();
    const second = mount(first.canvas);
    second.scene.update(full, decorated);
    expect(tones(await pixels(second))).toBeGreaterThan(10);
  });

  test('soltada, no dibuja más ni falla si le siguen hablando', async () => {
    const { scene } = mount();
    await settle();
    const { frames } = scene.stats();
    scene.dispose();
    scene.update(full, decorated);
    scene.resize(100, 100, 1);
    scene.invalidate();
    scene.dispose();
    await settle();
    expect(scene.stats().frames).toBe(frames);
  });
});
