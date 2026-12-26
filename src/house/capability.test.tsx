import { afterEach, describe, expect, test, vi } from 'vitest';
import { createFpsWatch, detectCapability, nextHouseMode, type FpsWatch } from './capability';

afterEach(() => vi.restoreAllMocks());

test('con WebGL 2 hay 3D, y la sonda devuelve su contexto', () => {
  const release = vi.spyOn(WebGL2RenderingContext.prototype, 'getExtension');
  expect(detectCapability()).toBe('full');
  expect(release).toHaveBeenCalledWith('WEBGL_lose_context');
});

test('sin WebGL 2 no hay 3D', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  expect(detectCapability()).toBe('none');
});

test('si pedir el contexto falla, tampoco', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    throw new Error('bloqueado');
  });
  expect(detectCapability()).toBe('none');
});

/** Dibuja `ms` milisegundos a esos cuadros por segundo desde `from`; dice los veredictos que hubo y dónde quedó. */
function run(watch: FpsWatch, fps: number, ms: number, from = 0, animating = true) {
  const verdicts: string[] = [];
  let at = from;
  for (; at <= from + ms; at += 1000 / fps) {
    const verdict = watch.frame(at, animating);
    if (verdict !== 'ok') verdicts.push(verdict);
  }
  return { verdicts, at };
}

describe('los cuadros por segundo', () => {
  test.each([
    [60, 'steady'],
    [20, 'steady'],
    [19, 'slow'],
    [5, 'slow'],
  ])('a %i por segundo durante 3 segundos: %s', (fps, verdict) => {
    expect(run(createFpsWatch(), fps, 2900).verdicts).toEqual([]);
    expect(run(createFpsWatch(), fps, 3300).verdicts).toEqual([verdict]);
  });

  test('quieta no se mide, aunque pasen los segundos', () => {
    expect(run(createFpsWatch(), 5, 20_000, 0, false).verdicts).toEqual([]);
  });

  test('lo que pasa entre dos animaciones no cuenta', () => {
    const watch = createFpsWatch();
    const { at } = run(watch, 60, 2000);
    watch.frame(at, false);
    expect(run(watch, 60, 1200, at + 900).verdicts).toEqual(['steady']);
  });

  test('un hueco de más de un segundo, con otra app encima, se descarta', () => {
    const watch = createFpsWatch();
    const { at } = run(watch, 60, 1500);
    expect(run(watch, 60, 1700, at + 60_000).verdicts).toEqual(['steady']);
  });
});

test.each([
  ['auto', 'slow', 'retry'],
  ['auto', 'steady', 'auto'],
  ['retry', 'slow', 'list'],
  ['retry', 'steady', 'auto'],
  ['list', 'slow', 'list'],
  ['list', 'steady', 'list'],
] as const)('en "%s" y "%s", la casa queda en "%s"', (mode, verdict, next) => {
  expect(nextHouseMode(mode, verdict)).toBe(next);
});
