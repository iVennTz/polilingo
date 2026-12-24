// El mensaje de "esto está mal": lo que hace falta para corregir el contenido. No lleva datos de ella ni del teléfono.
import { itemIdsOf, type Exercise } from '../engine/exercises';

/** El reporte de un ejercicio, en texto plano. */
export function buildReport(ex: Exercise, userAnswer: string, appVersion: string): string {
  const { shown, expected } = shownAndExpected(ex);
  return [
    'Polilingo: esto está mal',
    `Versión: ${appVersion}`,
    `Ejercicio: ${ex.id}`,
    `Ítem: ${(ex.kind === 'dialogue' ? [ex.question.id] : itemIdsOf(ex)).join(', ')}`,
    `Tipo: ${ex.kind}`,
    `Mostrado: ${shown}`,
    `Esperado: ${expected}`,
    `Respuesta: ${userAnswer}`,
  ].join('\n');
}

/** Abre la hoja de compartir del teléfono y, sin ella o si falla, copia el reporte. Cerrarla no es una falla. */
export async function sendReport(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

const list = (texts: string[]) => `[${texts.join(' / ')}]`;

/** Lo que ella vio u oyó y lo que se esperaba que respondiera. */
function shownAndExpected(ex: Exercise): { shown: string; expected: string } {
  switch (ex.kind) {
    case 'choose':
      return { shown: `${ex.prompt} ${list(ex.options)}`, expected: ex.options[ex.answer] };
    case 'match':
      return {
        shown: `${list(ex.pairs.map((pair) => pair.it))} ${list(ex.pairs.map((pair) => pair.es))}`,
        expected: ex.pairs.map((pair) => `${pair.it} = ${pair.es}`).join('; '),
      };
    case 'order':
      return { shown: `${ex.promptEs} ${list(ex.tokens)}`, expected: ex.solution.join(' ') };
    case 'fill': {
      const sentence = [ex.before, '_____', ex.after].filter(Boolean).join(' ');
      return { shown: `${sentence} (${ex.es}) ${list(ex.options)}`, expected: ex.answer };
    }
    case 'write':
      return { shown: ex.prompt, expected: ex.accepts[0] };
    case 'listenChoose':
      return { shown: `audio "${ex.audioText}" ${list(ex.options)}`, expected: ex.options[ex.answer] };
    case 'listenWrite':
      return { shown: `audio "${ex.audioText}"`, expected: ex.accepts[0] };
    case 'speak':
      return { shown: `${ex.target} (${ex.es})`, expected: ex.target };
    case 'dialogue': {
      const { promptEs, options, answer } = ex.question;
      return { shown: `${promptEs} ${list(options)}`, expected: options[answer] };
    }
    default:
      // Si aparece un tipo sin su caso, falla el chequeo de tipos.
      return ex satisfies never;
  }
}
