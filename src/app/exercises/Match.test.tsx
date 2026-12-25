// Lo que emparejar muestra al unir mal. Sus reglas de desaciertos están en exercises.test.tsx. Aquí van los estilos:
// la marca tiene que verse sin depender del color, y lo que oye el lector de pantalla no se tiene que ver.
//
// El reloj es falso y solo lo mueve `pass`. Por eso no se usan `locator.click()` ni `expect.poll`: con el reloj falso,
// Vitest lo adelanta por su cuenta mientras esperan, y una marca de 800 ms se vencería sola a mitad de la prueba.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Exercise } from '../../engine/exercises';
import '../../styles/tokens.css';
import '../../styles/base.css';
import { ExerciseView } from './ExerciseView';

const MARK_MS = 800;
const match: Exercise = {
  kind: 'match',
  id: 'x#1',
  pairs: [
    { itemId: 'u01-w01', it: 'ciao', es: 'hola' },
    { itemId: 'u01-w02', it: 'pane', es: 'pan' },
    { itemId: 'u01-w03', it: 'sole', es: 'sol' },
  ],
};

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Adelanta el reloj y deja que React redibuje: sin esperarlo, «sigue marcada» pasaría siempre. */
async function pass(ms: number) {
  vi.advanceTimersByTime(ms);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function renderMatch() {
  const screen = await render(<ExerciseView exercise={match} lexicon={new Set()} onDone={vi.fn()} />);
  function card(column: 'it' | 'es', text: string): HTMLButtonElement {
    const element = screen.getByTestId(`match-${column}`).getByText(text, { exact: true }).element();
    if (!(element instanceof HTMLButtonElement)) throw new Error(`«${text}» no es una ficha`);
    return element;
  }
  async function tap(column: 'it' | 'es', text: string) {
    card(column, text).click();
    await pass(0);
  }
  /** Las fichas marcadas, por su texto. */
  const marked = () =>
    [...screen.container.querySelectorAll('button')]
      .filter((button) => getComputedStyle(button).outlineStyle === 'dashed')
      .map((button) => button.textContent);
  const announcer = () => screen.container.querySelector('[aria-live]')!;
  return { screen, card, tap, marked, announcer };
}

test('al unir mal, las dos fichas tocadas quedan marcadas durante 800 ms y vuelven a la normalidad', async () => {
  const { tap, marked } = await renderMatch();
  expect(marked()).toEqual([]);
  await tap('it', 'ciao');
  await tap('es', 'pan');
  expect(marked()).toEqual(['ciao', 'pan']);
  await pass(MARK_MS - 1);
  expect(marked()).toEqual(['ciao', 'pan']);
  await pass(1);
  expect(marked()).toEqual([]);
});

test('empezando por la columna española también se marcan las dos', async () => {
  const { tap, marked } = await renderMatch();
  await tap('es', 'sol');
  await tap('it', 'pane');
  expect(marked()).toEqual(['pane', 'sol']);
});

test('unir mal se anuncia al lector de pantalla, sin texto visible nuevo', async () => {
  const { tap, announcer } = await renderMatch();
  // La región está antes de que haya algo que decir: una que aparece junto con el texto no se anuncia.
  expect(announcer().getAttribute('aria-live')).toBe('polite');
  expect(announcer().textContent).toBe('');
  await tap('it', 'ciao');
  await tap('es', 'pan');
  expect(announcer().textContent).toBe('No es pareja');
  const box = announcer().getBoundingClientRect();
  expect(Math.max(box.width, box.height)).toBeLessThanOrEqual(1);
});

test('tocar otra ficha quita la marca de inmediato y cuenta ese toque', async () => {
  const { card, tap, marked, announcer } = await renderMatch();
  await tap('it', 'ciao');
  await tap('es', 'pan');
  expect(marked()).toEqual(['ciao', 'pan']);

  await tap('it', 'sole'); // sin que pase el tiempo
  expect(marked()).toEqual([]);
  expect(announcer().textContent).toBe('');
  expect(card('it', 'sole').getAttribute('aria-pressed')).toBe('true');
  await tap('es', 'sol');
  expect(card('it', 'sole').disabled).toBe(true); // el par se formó
});

test('un segundo desacierto tiene sus propios 800 ms', async () => {
  const { tap, marked } = await renderMatch();
  await tap('it', 'ciao');
  await tap('es', 'pan');
  await pass(MARK_MS - 100);
  await tap('it', 'sole');
  await tap('es', 'hola');
  expect(marked()).toEqual(['sole', 'hola']);
  await pass(MARK_MS - 1); // el temporizador del primero ya habría vencido
  expect(marked()).toEqual(['sole', 'hola']);
  await pass(1);
  expect(marked()).toEqual([]);
});

test('al salir del ejercicio no queda ningún temporizador de la marca', async () => {
  const { screen, tap, marked } = await renderMatch();
  await tap('it', 'ciao');
  await tap('es', 'pan');
  expect(marked()).toEqual(['ciao', 'pan']);
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  await screen.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
