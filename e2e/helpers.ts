// Pasos compartidos de las pruebas de punta a punta. Cada ejercicio se responde leyendo `currentExercise()` (con
// `?debug=1`): así se conoce la respuesta correcta sin depender del texto del contenido.
import { expect, type Locator, type Page } from '@playwright/test';
import type { Exercise } from '../src/engine/exercises';
import { SPEAK_ATTEMPTS } from '../src/engine/spoken';

type How = 'right' | 'wrong';

declare global {
  interface Window {
    spoken?: string[]; // lo que se le mandó decir a la voz simulada del teléfono
  }
}

/**
 * Un teléfono con una sola voz, la de ese idioma; lo que dice queda en `window.spoken`. El Chrome de las pruebas puede no
 * traer voces, o traer las del computador: así todas corren igual. Se llama antes de la primera visita.
 */
export async function phoneVoice(page: Page, lang = 'it-IT'): Promise<void> {
  await page.addInitScript((voiceLang) => {
    const spoken: string[] = [];
    class Utterance extends EventTarget {
      constructor(readonly text: string) {
        super();
      }
    }
    const synthesis = Object.assign(new EventTarget(), {
      getVoices: () => [{ lang: voiceLang, name: voiceLang, localService: true }],
      cancel: () => {},
      speak: (utterance: Utterance) => {
        spoken.push(utterance.text);
        setTimeout(() => utterance.dispatchEvent(new Event('end')), 0);
      },
    });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synthesis });
    Object.assign(window, { SpeechSynthesisUtterance: Utterance, spoken });
  }, lang);
}

// Sin voz que reconocer, `listenOnce` responde a más tardar a los 8 segundos.
const SPEAK_TIMEOUT_MS = 15_000;

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });

// Una nota trae "Entendido"; un ejercicio, "Comprobar", o el de decir la frase, "Hablar" o "Todavía no".
export const lessonShown = (page: Page) =>
  expect(page.getByRole('button', { name: /^(Entendido|Comprobar|Hablar|Todavía no)$/ })).toBeVisible();

/**
 * Recorre la bienvenida y deja escuchar encendido y hablar apagado. No toca "No", porque apaga escuchar solo si el
 * audio alcanzó a sonar antes del toque, y eso es una carrera. La prueba que necesite escuchar apagado siembra el estado
 * con `seedState`.
 */
export async function finishWelcome(page: Page): Promise<void> {
  for (const name of ['Empezar', 'Seguir', 'Sí', 'Ahora no', 'Listo']) await button(page, name).click();
  await expect(page.getByRole('link', { name: 'Casa' })).toHaveAttribute('aria-current', 'page');
}

/** Responde el ejercicio a la vista, pasando antes las notas que haya, y sigue. */
export async function answerCurrent(page: Page, how: How): Promise<void> {
  await lessonShown(page);
  const understood = button(page, 'Entendido');
  while (await understood.isVisible()) {
    await understood.click();
    await lessonShown(page);
  }
  const exercise = await page.evaluate(() => window.__polilingo!.currentExercise());
  if (!exercise) throw new Error('No hay un ejercicio que responder');
  await respond(page, exercise, how);
  // El de hablar se corrige solo: no tiene "Comprobar".
  if (exercise.kind !== 'speak') await button(page, 'Comprobar').click();
  const next = button(page, 'Continuar');
  await next.click();
  await expect(next).toBeHidden();
}

/** Juega la sesión hasta el final. `how` vale la primera vez de cada ejercicio; al volver se responde bien. */
export async function playLesson(page: Page, how: How): Promise<void> {
  const seen = new Set<string>();
  // La sesión parte después de cambiar de ruta: sin esperarla no habría ejercicio que leer.
  await lessonShown(page);
  for (;;) {
    const id = await page.evaluate(() => window.__polilingo!.currentExercise()?.id ?? null);
    if (id === null) return;
    await answerCurrent(page, seen.has(id) ? 'right' : how);
    seen.add(id);
  }
}

/**
 * Espera a que lo guardado en IndexedDB sea lo que la app tiene en memoria. La app escribe sin que nadie la espere:
 * recargar justo después de un cambio puede perderlo. Se llama antes de cada recarga que dependa de lo guardado.
 * Necesita `?debug=1`.
 */
export async function waitForSave(page: Page): Promise<void> {
  await expect(async () => {
    const saved = await page.evaluate(
      () =>
        new Promise<unknown>((resolve, reject) => {
          const open = indexedDB.open('polilingo', 1);
          open.addEventListener('error', () => reject(open.error));
          open.addEventListener('success', () => {
            const db = open.result;
            // Una lectura pedida después de una escritura espera a que ella termine.
            const read = db.transaction('kv', 'readonly').objectStore('kv').get('state');
            read.addEventListener('error', () => reject(read.error));
            read.addEventListener('success', () => {
              db.close();
              resolve(read.result);
            });
          });
        }),
    );
    expect(saved).toEqual(await page.evaluate(() => window.__polilingo!.state()));
  }).toPass({ timeout: 10_000 });
}

/**
 * Deja `state` guardado tal cual, sin pasar por `migrate`, antes de que la app arranque. Se llama antes de la primera
 * visita a la app. El manifiesto es del mismo origen y no la carga.
 */
export async function seedState(page: Page, state: unknown, origin = ''): Promise<void> {
  await page.goto(`${origin}/polilingo/manifest.webmanifest`);
  await page.evaluate(
    (saved) =>
      new Promise<void>((resolve, reject) => {
        // La misma base y el mismo almacén que crea `openStore` (src/storage/db.ts).
        const open = indexedDB.open('polilingo', 1);
        open.addEventListener('upgradeneeded', () => open.result.createObjectStore('kv'));
        open.addEventListener('error', () => reject(open.error));
        open.addEventListener('success', () => {
          const db = open.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(saved, 'state');
          tx.addEventListener('error', () => reject(tx.error));
          tx.addEventListener('complete', () => {
            db.close();
            resolve();
          });
        });
      }),
    state,
  );
}

/** Responde un ejercicio sin comprobarlo ni seguir. */
export async function respond(page: Page, exercise: Exercise, how: How): Promise<void> {
  const right = how === 'right';
  switch (exercise.kind) {
    case 'choose':
    case 'listenChoose':
      return pick(page, exercise.options, exercise.answer, how);
    case 'dialogue':
      return pick(page, exercise.question.options, exercise.question.answer, how);
    case 'fill':
      return pick(page, exercise.options, exercise.options.indexOf(exercise.answer), how);
    case 'write':
    case 'listenWrite':
      return page.getByRole('textbox').fill(right ? exercise.accepts[0] : 'zzz');
    case 'order': {
      const bank = page.getByTestId('order-bank');
      const words = right ? exercise.solution : [spare(exercise), ...exercise.solution];
      // Una palabra repetida son dos fichas iguales: se toma la primera que quede.
      for (const word of words) await button(bank, word).first().click();
      return;
    }
    case 'match': {
      const tap = async (it: string, es: string) => {
        await button(page.getByTestId('match-it'), it).click();
        await button(page.getByTestId('match-es'), es).click();
      };
      const [first, second] = exercise.pairs;
      // Con dos desaciertos cuenta como fallado.
      if (!right) {
        await tap(first.it, second.es);
        await tap(first.it, second.es);
      }
      for (const pair of exercise.pairs) await tap(pair.it, pair.es);
      return;
    }
    case 'speak':
      return sayIt(page);
    default:
      return exercise satisfies never;
  }
}

/** Toca la alternativa correcta o, para fallar, otra. */
async function pick(page: Page, options: string[], answer: number, how: How): Promise<void> {
  await button(page, options[how === 'right' ? answer : (answer + 1) % options.length]).click();
}

/** Una ficha del banco que sobra al quitar las de la solución. */
function spare({ tokens, solution }: Extract<Exercise, { kind: 'order' }>): string {
  const left = [...tokens];
  for (const word of solution) left.splice(left.indexOf(word), 1);
  return left[0];
}

/** En un navegador automatizado no hay voz que reconocer: intenta hasta que se sigue sin que cuente como error. */
async function sayIt(page: Page): Promise<void> {
  const skipped = page.getByText('Sigamos. Esto no cuenta como error.');
  // En «escucha y repite» no se intenta: ella se marca.
  const notYet = button(page, 'Todavía no');
  if (await notYet.isVisible()) {
    await notYet.click();
    await expect(skipped).toBeVisible();
    return;
  }
  const talk = page.getByRole('button', { name: 'Hablar', exact: true, disabled: false });
  for (let attempt = 0; attempt < SPEAK_ATTEMPTS && !(await skipped.isVisible()); attempt++) {
    await talk.click();
    await expect(skipped.or(talk)).toBeVisible({ timeout: SPEAK_TIMEOUT_MS });
  }
  await expect(skipped).toBeVisible();
}
