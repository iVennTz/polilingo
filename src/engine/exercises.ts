// Tipos de ejercicio y generador de lecciones desde el contenido de una unidad.
import type { DialogueQuestion, LessonPlan, Phrase, Trap, Unit, Word } from '../content/schema';
import { normalize, tokens } from './normalize';
import type { Rng } from './rng';

export type Direction = 'it-es' | 'es-it';
export type Exercise = (
  | {
      kind: 'choose';
      id: string;
      itemId: string;
      direction: Direction;
      prompt: string;
      options: string[];
      answer: number;
    }
  | { kind: 'match'; id: string; pairs: { itemId: string; it: string; es: string }[] }
  | {
      kind: 'order';
      id: string;
      itemId: string;
      promptEs: string;
      tokens: string[];
      solution: string[];
      accepts: string[][];
    }
  | {
      kind: 'fill';
      id: string;
      itemId: string;
      before: string;
      after: string;
      answer: string;
      options: string[];
      es: string;
      traps?: Trap[]; // `it` es lo que la trampa pone en el espacio, y está entre las alternativas
    }
  | {
      kind: 'write';
      id: string;
      itemId: string;
      direction: Direction;
      prompt: string;
      accepts: string[];
      traps?: Trap[]; // solo de español a italiano
    }
  | { kind: 'listenChoose'; id: string; itemId: string; audioText: string; options: string[]; answer: number }
  | { kind: 'listenWrite'; id: string; itemId: string; audioText: string; accepts: string[]; traps?: Trap[] }
  | { kind: 'speak'; id: string; itemId: string; target: string; es: string }
  | { kind: 'dialogue'; id: string; dialogueId: string; question: DialogueQuestion }
) & { noteId?: string }; // la nota de gramática de su palabra o frase; 'match' y 'dialogue' no la llevan
export type Skill = 'read' | 'write' | 'listen' | 'speak';
export interface BuildContext {
  unit: Unit;
  pool: Word[];
  rng: Rng;
  listen: boolean;
  speak: boolean;
}

// Topes de una lección de contenido: cuántas palabras y frases distintas alcanzan a tener su ejercicio.
export const LESSON_MAX_WORDS = 12; // 4 choose + 5 pares de match + 2 fill + 1 listenChoose
export const LESSON_MAX_WORDS_DIALOGUE = 11; // con diálogo hay un choose menos: 3 + 5 + 2 + 1
export const LESSON_MAX_PHRASES = 7; // 2 order + 2 write + 1 listenWrite + 2 speak
export const LESSON_MAX_PHRASES_DIALOGUE = 7; // el diálogo no le quita lugar a las frases

const MATCH_PAIRS = 5;
const FILLS = 2;
const DISTRACTOR_OPTIONS = 3;
const DISTRACTOR_TOKENS = 2;
const ORDER_MIN_WORDS = 3;

type ItemKind = Exclude<Exercise['kind'], 'match' | 'dialogue'>;
interface Slot {
  kind: ItemKind;
  direction?: Direction;
}

// Los ejercicios de cada tipo de lección, fuera de los `fill`, el `match` y el diálogo. Los `order` van aparte y
// primero entre los de frase, porque no toda frase sirve.
const ORDERS: Slot[] = [{ kind: 'order' }, { kind: 'order' }];
const CONTENT_WORDS: Slot[] = [
  { kind: 'choose', direction: 'it-es' },
  { kind: 'choose', direction: 'it-es' },
  { kind: 'choose', direction: 'es-it' },
  { kind: 'listenChoose' },
];
const CONTENT_PHRASES: Slot[] = [
  { kind: 'write', direction: 'es-it' },
  { kind: 'write', direction: 'it-es' },
  { kind: 'listenWrite' },
  { kind: 'speak' },
  { kind: 'speak' },
];
const REVIEW_WORDS: Slot[] = [
  { kind: 'choose', direction: 'it-es' },
  { kind: 'choose', direction: 'es-it' },
];
const REVIEW_PHRASES: Slot[] = [
  { kind: 'write', direction: 'es-it' },
  { kind: 'write', direction: 'es-it' },
  { kind: 'write', direction: 'it-es' },
  { kind: 'listenWrite' },
  { kind: 'speak' },
];

// El orden de una lección: reconocer, armar, producir y, al final, el diálogo.
const GROUP: Record<Exercise['kind'], number> = {
  choose: 0,
  match: 0,
  listenChoose: 0,
  order: 1,
  fill: 1,
  write: 2,
  listenWrite: 2,
  speak: 2,
  dialogue: 3,
};

// Donde un ejercicio entrena dos habilidades, cuenta la primera.
const SKILL: Record<Exercise['kind'], Skill> = {
  choose: 'read',
  match: 'read',
  order: 'read',
  fill: 'read',
  dialogue: 'read',
  write: 'write',
  listenChoose: 'listen',
  listenWrite: 'listen',
  speak: 'speak',
};

export function buildLesson(lesson: LessonPlan, ctx: BuildContext): Exercise[] {
  const { unit, rng } = ctx;
  const review = lesson.kind === 'review';
  // El repaso practica toda la unidad; una lección de contenido, lo que lista.
  const words = review ? unit.words : unit.words.filter((word) => lesson.wordIds.includes(word.id));
  const phrases = review ? unit.phrases : unit.phrases.filter((phrase) => lesson.phraseIds.includes(phrase.id));
  const drafts: Exercise[] = [];
  const wordSlots = [...(review ? REVIEW_WORDS : CONTENT_WORDS)];
  if (!review && !lesson.withDialogue) wordSlots.push({ kind: 'choose', direction: 'it-es' });

  // Los `fill` van primero porque no toda palabra sirve. Los que falten pasan a `choose`.
  const filled: Word[] = [];
  for (const word of rng.shuffle(words)) {
    if (filled.length === FILLS) break;
    const fill = buildOne('fill', word.id, ctx, '');
    if (fill) {
      drafts.push(fill);
      filled.push(word);
    }
  }
  for (let n = filled.length; n < FILLS; n += 1) wordSlots.push({ kind: 'choose', direction: 'es-it' });

  // El `match` toma palabras sin `fill`, y recurre a las otras solo si no le alcanzan.
  const free = rng.shuffle(words.filter((word) => !filled.includes(word)));
  const matched = takeDistinct([...free, ...filled], MATCH_PAIRS, (word) => [
    `it ${normalize(word.it)}`,
    `es ${normalize(word.es)}`,
  ]);
  const pairs = rng.shuffle(matched).map((word) => ({ itemId: word.id, it: word.it, es: word.es }));
  drafts.push({ kind: 'match', id: '', pairs });

  // En los demás ejercicios van primero las palabras que aún no salen; después se repite.
  const wordQueue = [...free.filter((word) => !matched.includes(word)), ...matched, ...filled];
  wordSlots.forEach((slot, i) => {
    const { kind, direction } = adapt(slot, ctx);
    // `choose` y `listenChoose` se pueden armar con cualquier palabra de la unidad: nunca dan null.
    drafts.push(buildOne(kind, wordQueue[i % wordQueue.length].id, ctx, '', direction)!);
  });

  // Los `order` toman frases de tres palabras o más y, si no alcanzan, las más largas que queden.
  const ranked = rng.shuffle(phrases).toSorted((a, b) => orderRank(b) - orderRank(a));
  const phraseQueue = [...ranked.slice(0, ORDERS.length), ...rng.shuffle(ranked.slice(ORDERS.length))];
  [...ORDERS, ...(review ? REVIEW_PHRASES : CONTENT_PHRASES)].forEach((slot, i) => {
    const { kind, direction } = adapt(slot, ctx);
    const phrase = phraseQueue[i % phraseQueue.length];
    // Solo da null el `order` de una frase corta, que aquí se arma igual para completar la cantidad.
    drafts.push(buildOne(kind, phrase.id, ctx, '', direction) ?? orderExercise(phrase, ctx, ''));
  });

  if (lesson.withDialogue) {
    const { id: dialogueId, questions } = unit.dialogue;
    drafts.push({ kind: 'dialogue', id: '', dialogueId, question: questions[rng.int(questions.length)] });
  }

  return rng
    .shuffle(drafts)
    .toSorted((a, b) => GROUP[a.kind] - GROUP[b.kind])
    .map((exercise, i) => ({ ...exercise, id: `${lesson.id}#${i + 1}` }));
}

/** Un ejercicio de ese tipo para una palabra o frase de la unidad, o null si no se puede armar. */
export function buildOne(
  kind: ItemKind,
  itemId: string,
  ctx: BuildContext,
  id: string,
  direction: Direction = 'es-it',
): Exercise | null {
  if (kind === 'choose' || kind === 'listenChoose' || kind === 'fill') {
    const word = ctx.unit.words.find((w) => w.id === itemId);
    if (!word) return null;
    if (kind === 'fill') return fillExercise(word, ctx, id);
    if (kind === 'listenChoose') return listenChooseExercise(word, ctx, id);
    return chooseExercise(word, direction, ctx, id);
  }

  const phrase = ctx.unit.phrases.find((p) => p.id === itemId);
  if (!phrase) return null;
  const common = { id, itemId, noteId: phrase.noteId };
  const italian = [phrase.it, ...phrase.acceptsIt];
  const traps = phrase.traps?.length ? { traps: phrase.traps } : {};
  if (kind === 'order') return solutionOf(phrase).length < ORDER_MIN_WORDS ? null : orderExercise(phrase, ctx, id);
  if (kind === 'write') {
    return direction === 'es-it'
      ? { ...common, kind, direction, prompt: phrase.es, accepts: italian, ...traps }
      : { ...common, kind, direction, prompt: phrase.it, accepts: [phrase.es, ...phrase.acceptsEs] };
  }
  if (kind === 'listenWrite') return { ...common, kind, audioText: phrase.it, accepts: italian, ...traps };
  return { ...common, kind, target: phrase.it, es: phrase.es };
}

export function skillOf(ex: Exercise): Skill {
  return SKILL[ex.kind];
}

export function itemIdsOf(ex: Exercise): string[] {
  if (ex.kind === 'match') return ex.pairs.map((pair) => pair.itemId);
  if (ex.kind === 'dialogue') return [];
  return [ex.itemId];
}

/** Sin voz para escuchar o sin micrófono, el ejercicio se cambia por otro del mismo tipo de ítem. */
function adapt(slot: Slot, ctx: BuildContext): Slot {
  if (!ctx.listen && slot.kind === 'listenChoose') return { kind: 'choose', direction: 'it-es' };
  if (!ctx.listen && slot.kind === 'listenWrite') return { kind: 'write', direction: 'es-it' };
  if (!ctx.speak && slot.kind === 'speak') return { kind: 'write', direction: 'es-it' };
  return slot;
}

function chooseExercise(word: Word, direction: Direction, ctx: BuildContext, id: string): Exercise {
  const toItalian = direction === 'es-it';
  return {
    kind: 'choose',
    id,
    itemId: word.id,
    noteId: word.noteId,
    direction,
    prompt: toItalian ? word.es : word.it,
    ...optionsFor(word, toItalian ? 'it' : 'es', ctx),
  };
}

function listenChooseExercise(word: Word, ctx: BuildContext, id: string): Exercise {
  return {
    kind: 'listenChoose',
    id,
    itemId: word.id,
    noteId: word.noteId,
    audioText: word.it,
    ...optionsFor(word, 'es', ctx),
  };
}

/** El espacio sale de una frase de la lección de la palabra; sin ninguna que la contenga, no hay ejercicio. */
function fillExercise(word: Word, ctx: BuildContext, id: string): Exercise | null {
  const gaps = gapsFor(word, ctx.unit);
  if (gaps.length === 0) return null;
  const { before, after, phrase } = gaps[ctx.rng.int(gaps.length)];
  const traps = gapTraps(phrase, before, word.it);
  return {
    kind: 'fill',
    id,
    itemId: word.id,
    noteId: word.noteId,
    before,
    after,
    answer: word.it,
    options: withTraps(optionsFor(word, 'it', ctx).options, word.it, traps),
    es: phrase.es,
    ...(traps.length ? { traps } : {}),
  };
}

/**
 * Lo que las trampas de la frase ponen en el espacio. Una calza si, fuera del espacio, dice lo mismo que la frase; las
 * que se equivocan en otra parte no sirven aquí.
 */
function gapTraps(phrase: Phrase, before: string, answer: string): Trap[] {
  const words = wordsOf(phrase.it);
  const at = wordsOf(before).length;
  const head = words.slice(0, at).join(' ');
  const tail = words.slice(at + 1);
  const found = new Map<string, Trap>();
  for (const { it, noteEs } of phrase.traps ?? []) {
    const wrong = wordsOf(it);
    const end = wrong.length - tail.length;
    if (end <= at || wrong.slice(0, at).join(' ') !== head || wrong.slice(end).join(' ') !== tail.join(' ')) continue;
    const middle = wrong.slice(at, end).join(' ');
    if (middle !== normalize(answer) && !found.has(middle)) found.set(middle, { it: middle, noteEs });
  }
  return [...found.values()].slice(0, DISTRACTOR_OPTIONS);
}

/** Cada trampa entra en el lugar de otra alternativa; si ya estaba entre ellas, se queda donde está. */
function withTraps(options: string[], answer: string, traps: Trap[]): string[] {
  const out = [...options];
  const isTrap = (option: string) => traps.some((trap) => trap.it === normalize(option));
  for (const trap of traps) {
    let at = out.findIndex((option) => normalize(option) === trap.it);
    if (at < 0) at = out.findIndex((option) => option !== answer && !isTrap(option));
    // Con muy pocas palabras de donde sacar alternativas, no queda ninguna que reemplazar.
    if (at < 0) out.push(trap.it);
    else out[at] = trap.it;
  }
  return out;
}

function orderExercise(phrase: Phrase, ctx: BuildContext, id: string): Exercise {
  const solution = solutionOf(phrase);
  const others = ctx.unit.phrases.filter((p) => p.id !== phrase.id).flatMap(solutionOf);
  const extras = takeDistinct(ctx.rng.shuffle(others), DISTRACTOR_TOKENS, (token) => [token], solution);
  const bank = ctx.rng.shuffle([...solution, ...extras]);
  // Vale toda variante que se pueda armar con esas fichas, menos la que ya es la solución.
  const accepts = phrase.acceptsIt
    .map(wordsOf)
    .filter((variant) => variant.join(' ') !== solution.join(' ') && canBuild(variant, bank));
  return {
    kind: 'order',
    id,
    itemId: phrase.id,
    noteId: phrase.noteId,
    promptEs: phrase.es,
    tokens: bank,
    solution,
    accepts,
  };
}

/** En minúsculas y sin puntuación. */
function wordsOf(text: string): string[] {
  return tokens(normalize(text));
}

function solutionOf(phrase: Phrase): string[] {
  return wordsOf(phrase.it);
}

/** Para elegir las frases de `order`: las de tres palabras o más empatan arriba y, debajo, gana la más larga. */
function orderRank(phrase: Phrase): number {
  return Math.min(solutionOf(phrase).length, ORDER_MIN_WORDS);
}

/** Cada palabra tiene su ficha: una repetida necesita tantas fichas como veces sale. */
function canBuild(words: string[], bank: string[]): boolean {
  const left = [...bank];
  return words.every((word) => {
    const at = left.indexOf(word);
    if (at < 0) return false;
    left.splice(at, 1);
    return true;
  });
}

/**
 * La respuesta y tres alternativas tomadas de `pool`, desordenadas. Ninguna alternativa traduce igual que la
 * respuesta, y entran primero las del mismo tipo de palabra.
 */
export function optionsFor(
  word: Word,
  side: 'it' | 'es',
  ctx: Pick<BuildContext, 'pool' | 'rng'>,
): { options: string[]; answer: number } {
  const translation = normalize(word.es);
  // El filtro también deja fuera a la propia palabra.
  const rivals = ctx.rng
    .shuffle(ctx.pool.filter((rival) => normalize(rival.es) !== translation))
    .toSorted((a, b) => Number(b.pos === word.pos) - Number(a.pos === word.pos));
  const picked = takeDistinct(rivals, DISTRACTOR_OPTIONS, (rival) => [normalize(rival[side])], [normalize(word[side])]);
  const options = ctx.rng.shuffle([word, ...picked].map((w) => w[side]));
  return { options, answer: options.indexOf(word[side]) };
}

/** Las frases de la lección de la palabra que la traen como un token, partidas a cada lado de ella. */
function gapsFor(word: Word, unit: Unit): { before: string; after: string; phrase: Phrase }[] {
  const lesson = unit.lessons.find((l) => l.kind === 'content' && l.wordIds.includes(word.id));
  const target = normalize(word.it);
  return unit.phrases
    .filter((phrase) => lesson?.phraseIds.includes(phrase.id))
    .flatMap((phrase) => {
      const { it } = phrase;
      const found = [...it.matchAll(/\S+/g)].find((match) => normalize(match[0]) === target);
      if (!found) return [];
      const [start, end] = bareRange(found[0]);
      const before = it.slice(0, found.index + start).trim();
      const after = it.slice(found.index + end).trim();
      return [{ before, after, phrase }];
    });
}

/** Dónde empieza y termina la palabra dentro de un token, sin la puntuación pegada. El apóstrofo es parte de ella. */
function bareRange(token: string): [start: number, end: number] {
  const isPunctuation = (at: number) => normalize(token[at]) === '';
  let start = 0;
  let end = token.length;
  while (start < end && isPunctuation(start)) start += 1;
  while (end > start && isPunctuation(end - 1)) end -= 1;
  return [start, end];
}

/** Los primeros `n` que no repiten ninguna clave, ni entre ellos ni con las de `taken`. */
function takeDistinct<T>(xs: readonly T[], n: number, keysOf: (x: T) => string[], taken: string[] = []): T[] {
  const seen = new Set(taken);
  const chosen: T[] = [];
  for (const x of xs) {
    if (chosen.length === n) break;
    const keys = keysOf(x);
    if (keys.some((key) => seen.has(key))) continue;
    for (const key of keys) seen.add(key);
    chosen.push(x);
  }
  return chosen;
}
