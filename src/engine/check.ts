// Corrección de respuestas escritas.
import type { Trap, Unit } from '../content/schema';
import { normalize, stripAccents, tokens } from './normalize';

export type Lang = 'it' | 'es';
export interface Verdict {
  result: 'correct' | 'almost' | 'wrong';
  expected: string;
  issue?: 'accent' | 'typo' | 'double';
  note?: string; // por qué está mal, cuando lo escrito es una trampa de la frase
}

// Una errata solo se perdona en palabras de este largo o más: en las cortas, una letra hace otra palabra.
const TYPO_MIN_LETTERS = 5;
// Y solo antes de la terminación: en las últimas letras cambian género, número y persona.
const ENDING_LETTERS = 2;

const plain = (text: string) => stripAccents(normalize(text));
const sameWords = ({ got, want }: { got: string[]; want: string[] }) => got.join(' ') === want.join(' ');

/** Las palabras del curso en ese idioma, sin tildes: escribir otra de ellas no es una errata. */
export function buildLexicon(units: Unit[], lang: Lang): Set<string> {
  const texts = units.flatMap((unit) => [
    ...unit.words.map((word) => word[lang]),
    ...unit.phrases.flatMap((phrase) => [phrase[lang], ...(lang === 'it' ? phrase.acceptsIt : phrase.acceptsEs)]),
  ]);
  return new Set(texts.flatMap((text) => tokens(plain(text))));
}

/**
 * Compara lo escrito con las respuestas aceptadas. `lexicon` es el del idioma en que se escribe. Cada regla se prueba
 * contra todas las aceptadas antes de pasar a la siguiente. Las `traps` son los errores típicos de esa frase.
 */
export function checkText(
  input: string,
  accepts: string[],
  lang: Lang,
  lexicon: ReadonlySet<string>,
  traps: Trap[] = [],
): Verdict {
  const wrong: Verdict = { result: 'wrong', expected: accepts[0] };
  const written = normalize(input);
  if (written === '') return wrong;

  const exact = accepts.find((accept) => normalize(accept) === written);
  if (exact !== undefined) return { result: 'correct', expected: exact };

  // Desde aquí se comparan las palabras sin tildes, contra cada aceptada.
  const against = (text: string) => {
    const wanted = tokens(normalize(text));
    let typed = tokens(written);
    if (lang === 'it')
      typed = typed.map((word, i) => withoutAccentApostrophe(withPoApostrophe(word, wanted[i]), wanted[i]));
    return { got: typed.map(stripAccents), want: wanted.map(stripAccents) };
  };
  const compared = accepts.map((accept) => ({ accept, ...against(accept) }));

  const unaccented = compared.find(sameWords);
  if (unaccented) {
    return lang === 'it'
      ? { result: 'almost', expected: unaccented.accept, issue: 'accent' }
      : { result: 'correct', expected: unaccented.accept };
  }

  // La trampa va antes que la doble y la errata: explica ese error en particular.
  const trap = traps.find((candidate) => sameWords(against(candidate.it)));
  if (trap) return { ...wrong, note: trap.noteEs };

  // Las reglas que siguen solo miran las aceptadas que difieren en una sola palabra.
  const near = compared.flatMap(({ accept, got, want }) => {
    const change = singleChange(got, want);
    return change ? [{ accept, ...change }] : [];
  });
  // La consonante doble va primero: cambia el significado y no puede pasar como errata.
  if (lang === 'it') {
    const double = near.find(({ got, want }) => isDoubleSlip(got, want));
    if (double) return { result: 'wrong', expected: double.accept, issue: 'double' };
  }
  const typo = near.find(({ got, want }) => isTypo(got, want, lexicon));
  return typo ? { result: 'almost', expected: typo.accept, issue: 'typo' } : wrong;
}

/**
 * `po'` es `poco` cortado y su apóstrofo no es una tilde, pero escribir `po` o `pò` se perdona igual que una tilde
 * faltante: se completa aquí. Ninguna otra palabra cortada (`va'`, `da'`) entra en esta regla.
 */
function withPoApostrophe(got: string, want = ''): string {
  return want === "po'" && (got === 'po' || got === 'pò') ? want : got;
}

/**
 * `perche'` por `perché` es la tilde escrita como apóstrofo: se le quita, y queda como una tilde faltante. Solo si la
 * palabra esperada termina en esa vocal con tilde.
 */
function withoutAccentApostrophe(got: string, want = ''): string {
  const ending = want.slice(-1);
  const vowel = stripAccents(ending);
  return vowel !== ending && got.endsWith(`${vowel}'`) ? got.slice(0, -1) : got;
}

/** La palabra escrita y la esperada, si hay la misma cantidad de palabras y exactamente una es distinta. */
function singleChange(written: string[], expected: string[]) {
  if (written.length !== expected.length) return undefined;
  const changes = written.flatMap((got, i) => (got === expected[i] ? [] : [{ got, want: expected[i] }]));
  return changes.length === 1 ? changes[0] : undefined;
}

/**
 * Consonante doble de más o de menos. `cq` es la q doble del italiano (`aqua` por `acqua`), y las palabras se miran
 * de las dos maneras: como se escriben, y con `cq` como `qq`. Convertirlas sin más desharía la `cc` de `accqua`.
 */
function isDoubleSlip(got: string, want: string): boolean {
  return isPairSlip(got, want) || isPairSlip(doubledQ(got), doubledQ(want));
}

const doubledQ = (word: string) => word.replaceAll('cq', 'qq');

/** Una letra de más o de menos en un par de consonantes iguales: `nono` por `nonno`, `cassa` por `casa`. */
function isPairSlip(got: string, want: string): boolean {
  const [longer, shorter] = got.length > want.length ? [got, want] : [want, got];
  for (let i = 1; i < longer.length; i += 1) {
    const paired = longer[i] === longer[i - 1] && /(?![aeiou])\p{L}/u.test(longer[i]);
    if (paired && longer.slice(0, i) + longer.slice(i + 1) === shorter) return true;
  }
  return false;
}

function isTypo(got: string, want: string, lexicon: ReadonlySet<string>): boolean {
  const letters = want.match(/\p{L}/gu)?.length ?? 0;
  return letters >= TYPO_MIN_LETTERS && !lexicon.has(got) && isSlipBeforeEnding(got, want);
}

/**
 * Distancia de Damerau-Levenshtein 1 (una letra cambiada, de más, de menos, o dos vecinas invertidas) sin tocar la
 * terminación de ninguna de las dos palabras. Recibe dos palabras distintas.
 */
function isSlipBeforeEnding(got: string, want: string): boolean {
  // Primera posición en que difieren. Si sobra o falta una letra repetida, es la más a la derecha que puede ser.
  let i = 0;
  while (i < want.length && got[i] === want[i]) i += 1;
  const ending = Math.max(got.length, want.length) - ENDING_LETTERS;

  if (got.length !== want.length) {
    const [longer, shorter] = got.length > want.length ? [got, want] : [want, got];
    return i < ending && longer.slice(i + 1) === shorter.slice(i);
  }
  if (got.slice(i + 1) === want.slice(i + 1)) return i < ending;
  const swapped = got[i] === want[i + 1] && got[i + 1] === want[i] && got.slice(i + 2) === want.slice(i + 2);
  return swapped && i + 1 < ending;
}
