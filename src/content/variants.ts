// Las variantes de una respuesta que se pueden sacar solas: sin el pronombre, con «Ud.», con «acá» y con «chau».
// Solo se usa al revisar el contenido.
import { normalize } from '../engine/normalize';
import type { Phrase } from './schema';

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));

// Ante estas palabras el pronombre se queda. Son dos listas: `siete` es verbo en italiano y número en español.
const KEEP_IT = words(
  'e ed o no sì anche invece che neanche nemmeno neppure pure stesso stessa stessi stesse tutto tutta tutti tutte due tre quattro cinque sette otto nove dieci',
);
const KEEP_ES = words(
  'y e o sí también que tampoco mismo misma mismos mismas todo toda todos todas dos tres cuatro cinco seis siete ocho nueve diez',
);
// Lo que puede ir entre el pronombre y su verbo.
const SKIP = words(
  'non no ci vi si mi ti lo la li le gli ne già sempre mai nos os me te se los las les ya siempre nunca',
);
const BEFORE_USTED = words(
  'a ante con contra de desde en entre hacia hasta para por según sin sobre y e o u ni como menos salvo',
);

// Ante un signo no hay verbo que siga, y estas palabras solo terminan como uno: «¿Solo usted?», «¿Justo usted?».
const NOT_VERB_BEFORE_SIGN = words('solo sólo pero primero ahora también bien tampoco justo todavía');
// «es» sí es verbo («¿De dónde es usted?»), pero solo o tras un demostrativo quedaría colgando: «¿Este es?».
const DEMONSTRATIVE = words('este esta esto ese esa eso aquel aquella aquello éste ésta ése ésa aquél aquélla');

// Cómo termina el verbo de cada pronombre que pide verlo antes de dejarse quitar.
const HE = /[aeoáéó]$|^es$/;
const THEY = /n$/;
const WE = /mos$/;

interface Language {
  initial: RegExp;
  keep: ReadonlySet<string>;
  /** Nunca cuentan como verbo, aunque terminen como uno. */
  prepositions: ReadonlySet<string>;
  verbs: Record<string, RegExp>;
}
const ITALIAN: Language = {
  initial: /^([¿¡\s]*)(io|tu|lei|lui|noi|voi|loro)(?![\p{L}\p{M}'])\s*/iu,
  keep: KEEP_IT,
  prepositions: words('a di da in con senza secondo tra fra contro dentro'),
  verbs: { noi: /mo$/, voi: /te$/, loro: /(no|ro)$/, lui: /[aeàèòì]$/ },
};
// `tú` y `él` van con tilde: sin ella son el posesivo y el artículo.
const SPANISH: Language = {
  initial: /^([¿¡\s]*)(yo|tú|usted|ud\.|él|ella|nosotros|nosotras|ustedes|ellos|ellas)(?![\p{L}\p{M}])\s*/iu,
  keep: KEEP_ES,
  prepositions: words('a de en con sin según para desde entre hasta sobre'), // «da» aquí es verbo
  verbs: { nosotros: WE, nosotras: WE, ustedes: THEY, ellos: THEY, ellas: THEY, él: HE, ella: HE },
};

const capitalize = (text: string) => text.replace(/\p{L}/u, (letter) => letter.toUpperCase());

/** La palabra con que empieza el texto y lo que le sigue; nada si empieza con un signo o un número. */
function firstWord(text: string): { word: string; rest: string } | undefined {
  const match = /^\s*(\p{L}[\p{L}\p{M}']*)(.*)$/su.exec(text);
  return match ? { word: match[1].toLowerCase(), rest: match[2] } : undefined;
}

/** Si tras el pronombre viene una palabra que no lo necesita. Un «no» que no esté en la lista se salta. */
function goesOn(text: string, keep: ReadonlySet<string>): boolean {
  let next = firstWord(text);
  while (next?.word === 'no' && !keep.has('no')) next = firstWord(next.rest);
  return next !== undefined && !keep.has(next.word);
}

function verbFollows(text: string, ending: RegExp, { prepositions }: Language): boolean {
  let next = firstWord(text);
  while (next && SKIP.has(next.word)) next = firstWord(next.rest);
  return next !== undefined && !prepositions.has(next.word) && ending.test(next.word);
}

/** Sin el pronombre que abre el texto. */
function dropInitialPronoun(text: string, language: Language): string[] {
  const { initial, keep, verbs } = language;
  const match = initial.exec(text);
  if (!match) return [];
  const [whole, opening, pronoun] = match;
  const rest = text.slice(whole.length);
  const ending = verbs[pronoun.toLowerCase()];
  if (!goesOn(rest, keep) || (ending && !verbFollows(rest, ending, language))) return [];
  return [opening + capitalize(rest)];
}

/** Sin un «usted», «Ud.» o «ustedes» que va en medio, junto a su verbo. Una variante por cada uno. */
function dropInnerUsted(text: string): string[] {
  return [...text.matchAll(/(?<![\p{L}\p{M}])(?:ustedes|usted|ud\.)(?![\p{L}\p{M}])/giu)].flatMap((match) => {
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    // El que abre el texto se quita con las reglas de los demás pronombres.
    if (/^[¿¡\s]*$/.test(before)) return [];
    const ending = match[0].toLowerCase() === 'ustedes' ? THEY : HE;
    // Tras un signo no hay palabra anterior.
    const previous = /([\p{L}\p{M}']+)\s+$/u.exec(before)?.[1].toLowerCase();
    if (previous !== undefined && BEFORE_USTED.has(previous)) return [];
    const verbBefore = previous !== undefined && ending.test(previous);
    if (!verbBefore && !verbFollows(after, ending, SPANISH)) return [];
    const inQuestion = before.lastIndexOf('¿') > before.lastIndexOf('?');
    const subject = /([\p{L}\p{M}']+)\s+es\s+$/iu.exec(before)?.[1].toLowerCase();
    const dangling = previous === 'es' && (subject === undefined || DEMONSTRATIVE.has(subject));
    const closes = verbBefore && inQuestion && !NOT_VERB_BEFORE_SIGN.has(previous) && !dangling;
    if (!(firstWord(after) ? goesOn(after, KEEP_ES) : closes)) return [];

    const head = before.trimEnd();
    const tail = /[¿¡]$/.test(head) ? after.trimStart() : after;
    // Si «usted» abría una oración, la palabra que queda primera va en mayúscula.
    return [head + (/[.!?…][¿¡\s]*$/.test(before) ? capitalize(tail) : tail)];
  });
}

const italianVariants = (text: string) => dropInitialPronoun(text, ITALIAN);

// Lo que no cambia el texto se descarta después, por repetido.
const spanishVariants = (text: string) => [
  ...dropInitialPronoun(text, SPANISH),
  ...dropInnerUsted(text),
  // El punto de «Ud.» es también el de la oración: «usted.» queda «Ud.», sin dos puntos seguidos.
  text.replace(/(?<![\p{L}\p{M}])usted(?![\p{L}\p{M}])(?:\.(?!\.))?/giu, 'Ud.'),
  text.replace(/(?<![\p{L}\p{M}])aquí(?![\p{L}\p{M}])/giu, (word) => `${word[0]}cá`),
  text.replace(/(?<![\p{L}\p{M}])chao(?![\p{L}\p{M}])/giu, (word) => `${word.slice(0, 3)}u`),
];

/** Lo que falta para que las reglas no den nada nuevo, partiendo de las respuestas y de lo que se va agregando. */
function complete(answers: string[], derive: (text: string) => string[], excluded: string[]): string[] {
  const banned = new Set(excluded.map(normalize));
  const known = new Set(answers.map(normalize));
  const queue = answers.filter((text) => !banned.has(normalize(text)));
  const added: string[] = [];
  // La cola crece mientras se recorre.
  for (const text of queue) {
    for (const variant of derive(text.normalize('NFC'))) {
      const key = normalize(variant);
      if (known.has(key) || banned.has(key)) continue;
      known.add(key);
      queue.push(variant);
      added.push(variant);
    }
  }
  return added;
}

/** Las variantes mecánicas que no están entre las respuestas aceptadas de la frase ni entre sus `noVariants`. */
export function missingVariants(phrase: Phrase): { it: string[]; es: string[] } {
  const excluded = phrase.noVariants?.map((variant) => variant.text) ?? [];
  return {
    it: complete([phrase.it, ...phrase.acceptsIt], italianVariants, excluded),
    es: complete([phrase.es, ...phrase.acceptsEs], spanishVariants, excluded),
  };
}
