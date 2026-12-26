// Comparación de lo dicho en voz alta con la frase pedida.
import { normalize, stripAccents, tokens } from './normalize';

// Parte de las palabras del objetivo que tiene que quedar en pie.
export const SPOKEN_THRESHOLD = 0.75;
// Intentos de un ejercicio de hablar antes de saltarlo.
export const SPEAK_ATTEMPTS = 3;

const UP_TO_TWENTY =
  'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove venti';
const TENS_FROM_THIRTY = 'trenta quaranta cinquanta sessanta settanta ottanta novanta cento';

const NUMBER_WORDS = new Map([
  ...UP_TO_TWENTY.split(' ').map((word, n) => [String(n), word] as const),
  ...TENS_FROM_THIRTY.split(' ').map((word, i) => [String((i + 3) * 10), word] as const),
]);

/** El reconocimiento suele devolver «2» donde se dijo «due». */
export function numbersToWords(text: string): string {
  return text.replace(/\d+/g, (digits) => NUMBER_WORDS.get(digits) ?? digits);
}

const words = (text: string) => tokens(numbersToWords(stripAccents(normalize(text))));
const negations = (said: string[]) => said.filter((word) => word === 'non').length;

/** Acierta si alguna de las alternativas que entendió el reconocimiento vale por el objetivo. */
export function spokenMatches(alternatives: string[], target: string): boolean {
  const want = words(target);
  return alternatives.some((alternative) => {
    const got = words(alternative);
    // Un `non` de más o de menos da vuelta la frase, por mucho que calce el resto.
    if (negations(got) !== negations(want)) return false;
    // El reconocimiento parte y junta palabras a su manera: `buon giorno` por `buongiorno`.
    if (got.join('') === want.join('')) return true;
    return 1 - wordDistance(got, want) / want.length >= SPOKEN_THRESHOLD;
  });
}

/** Distancia de Levenshtein por palabras: cuántas hay que cambiar, agregar o quitar. */
function wordDistance(got: string[], want: string[]): number {
  let row = Array.from({ length: want.length + 1 }, (_, i) => i);
  for (const word of got) {
    const next = [row[0] + 1];
    for (const [i, expected] of want.entries()) {
      next.push(Math.min(next[i] + 1, row[i + 1] + 1, row[i] + (word === expected ? 0 : 1)));
    }
    row = next;
  }
  return row[want.length];
}

// El reconocimiento de voz se puede apagar en toda la app, si en el teléfono no resulta. El tipo va escrito: sin él,
// TypeScript da por muertas las otras ramas.
export const USE_RECOGNITION: boolean = true;

/** Cómo se hace hablar: el navegador reconoce lo dicho, o ella repite y se marca sola. */
export type SpeakMode = 'recognize' | 'repeat';

/** Se reconoce la voz solo con reconocimiento, conexión y micrófono. */
export function speakMode(
  sttOk: boolean,
  online: boolean,
  micDenied: boolean,
  useRecognition: boolean = USE_RECOGNITION,
): SpeakMode {
  return useRecognition && sttOk && online && !micDenied ? 'recognize' : 'repeat';
}
