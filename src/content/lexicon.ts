// El léxico italiano con que se comprueba que las palabras existan. Solo se usa al revisar: sus datos, sacados de
// Morph-it!, no viajan en la app ni se copian a content/.
import { pieces } from './italian-rules';
import { plannedWordId, type ContentPlan } from './plan';
import type { CourseContent } from './schema';
import type { Issue } from './validate';

// Los diccionarios traen `null` en lo que no saben: un plural, un género o una forma que la palabra no tiene.
export interface RawDictionaries {
  nouns: Record<string, { G: string | null; P: string | null }>;
  /** Infinitivo → árbol cuyas hojas son formas. */
  verbs: Record<string, unknown>;
  /** La clave es el masculino singular. */
  adjectives: Record<string, { MP: string | null; FS: string | null; FP: string | null }>;
}

export interface Lexicon {
  has(form: string): boolean;
  lemmas(form: string): string[];
  gender(noun: string): 'm' | 'f' | null;
}

const PRONOUNS = ['mi', 'ti', 'si', 'ci', 'vi', 'lo', 'la', 'li', 'le', 'ne', 'gli'];
const BEFORE_A_PRONOUN = ['me', 'te', 'ce', 've', 'glie'];
const SUFFIXES = [...PRONOUNS, ...BEFORE_A_PRONOUN.flatMap((first) => PRONOUNS.map((second) => first + second))];
const GERUND = /(ando|endo)$/;
const IMPERATIVE = /(a|i|iamo|ate|ete|ite)$/;
// El diccionario trae el gerundio de muchos verbos solo con pronombre («parlandosi», «standosene»).
const PRONOMINAL_GERUND = /^(.+(?:ando|endo))(?:me|te|ce|se|ve|glie)?(?:mi|ti|si|ci|vi|lo|la|li|le|ne|gli)$/;
const VOWELS = ['a', 'e', 'i', 'o'];
// Estos imperativos doblan la consonante del pronombre («dammi», «dillo»); sin doblarla solo admiten `gli`.
const SHORT_IMPERATIVES = ['da', 'fa', 'sta', 'di', 'va'];

const clean = (form: string) => form.normalize('NFC').toLowerCase();

function leaves(tree: unknown): string[] {
  if (typeof tree === 'string') return [tree];
  if (typeof tree !== 'object' || tree === null) return [];
  return Object.values(tree).flatMap(leaves);
}

/** Las formas de un verbo, con el gerundio sin pronombre aunque el diccionario no lo traiga así. */
function verbForms(tree: unknown): string[] {
  const gerunds = typeof tree === 'object' && tree !== null && 'ger' in tree ? leaves(tree.ger) : [];
  return [...leaves(tree), ...gerunds.flatMap((gerund) => PRONOMINAL_GERUND.exec(gerund)?.[1] ?? [])];
}

export function italianLexicon(raw: RawDictionaries, alsoKnown: Iterable<string> = []): Lexicon {
  const known = new Set([...alsoKnown].map(clean));
  const lemmasByForm = new Map<string, Set<string>>();
  const add = (form: string | null, lemma: string) => {
    if (!form) return;
    const key = clean(form);
    lemmasByForm.set(key, (lemmasByForm.get(key) ?? new Set()).add(lemma));
  };
  for (const [noun, { P }] of Object.entries(raw.nouns)) for (const form of [noun, P]) add(form, noun);
  for (const [adjective, { MP, FS, FP }] of Object.entries(raw.adjectives)) {
    for (const form of [adjective, MP, FS, FP]) add(form, adjective);
  }
  const verbal = new Set<string>();
  for (const [infinitive, tree] of Object.entries(raw.verbs)) {
    for (const form of [infinitive, ...verbForms(tree)]) {
      add(form, infinitive);
      verbal.add(clean(form));
    }
  }

  /** Si lo que queda al quitar un pronombre pegado es de un verbo que admite llevarlo. */
  const takesPronoun = (rest: string, suffix: string) => {
    const gli = suffix.startsWith('gli');
    if (SHORT_IMPERATIVES.includes(rest)) return gli;
    if (!gli && rest.endsWith(suffix[0]) && SHORT_IMPERATIVES.includes(rest.slice(0, -1))) return true;
    // El infinitivo pierde la «e» (`parlar-`) o «re» (`por-`): en los dos casos lo que queda termina en «r».
    if (rest.endsWith('r') && (Object.hasOwn(raw.verbs, `${rest}e`) || Object.hasOwn(raw.verbs, `${rest}re`))) {
      return true;
    }
    return verbal.has(rest) && (GERUND.test(rest) || IMPERATIVE.test(rest));
  };

  return {
    has(form) {
      const key = clean(form);
      if (lemmasByForm.has(key) || known.has(key)) return true;
      return SUFFIXES.some((suffix) => key.endsWith(suffix) && takesPronoun(key.slice(0, -suffix.length), suffix));
    },
    lemmas: (form) => [...(lemmasByForm.get(clean(form)) ?? [])],
    gender(noun) {
      const gender = raw.nouns[clean(noun)]?.G;
      return gender === 'M' ? 'm' : gender === 'F' ? 'f' : null;
    },
  };
}

/** Un texto italiano y de dónde sale. */
interface Source {
  unitId: string;
  itemId: string;
  texts: string[];
}

const makeSource = (unitId: string, itemId: string, texts: string[]): Source => ({ unitId, itemId, texts });

/** Todo el italiano de las unidades y del reparto, sin trampas. Primero lo escrito: ahí se informa cada forma. */
function italianSources({ units }: CourseContent, plan: ContentPlan): Source[] {
  const written = units.flatMap((unit) => [
    makeSource(unit.id, unit.id, [unit.titleIt, ...Object.values(unit.newForms ?? {}).flat()]),
    ...unit.words.map((word) => makeSource(unit.id, word.id, [word.it, ...(word.forms ?? [])])),
    ...unit.phrases.map((phrase) => makeSource(unit.id, phrase.id, [phrase.it, ...phrase.acceptsIt])),
    makeSource(
      unit.id,
      unit.dialogue.id,
      unit.dialogue.lines.map((line) => line.it),
    ),
    ...unit.notes.map((note) =>
      makeSource(
        unit.id,
        note.id,
        note.examples.map((example) => example.it),
      ),
    ),
  ]);
  const planned = plan.syllabus.units.flatMap((unit) => [
    makeSource(unit.id, unit.id, [unit.titleIt, ...unit.glosses]),
    ...unit.words.map((word, i) => makeSource(unit.id, plannedWordId(unit.id, i), [word.it])),
  ]);
  return [...written, ...planned];
}

/** Una pieza cortada por el apóstrofo (`dov'`) vale si con una vocal en su lugar da una forma conocida. */
function spellings(form: string): string[] {
  return form.endsWith("'") ? [form, ...VOWELS.map((vowel) => form.slice(0, -1) + vowel)] : [form];
}

/** Las formas que no están en el léxico ni justificadas, cada una con el primer lugar donde sale. */
function unknownForms(
  content: CourseContent,
  plan: ContentPlan,
  lexicon: Lexicon,
  ok: Record<string, string>,
): Map<string, Source> {
  const { family, people, places } = plan.names;
  const skipped = new Set([...plan.functionWords, ...family, ...people, ...places].flatMap(pieces));
  const justified = new Set(Object.keys(ok).map(clean));
  const unknown = new Map<string, Source>();
  for (const source of italianSources(content, plan)) {
    for (const form of source.texts.flatMap(pieces)) {
      if (unknown.has(form) || skipped.has(form) || justified.has(form) || /^\p{N}+$/u.test(form)) continue;
      if (!spellings(form).some((spelling) => lexicon.has(spelling))) unknown.set(form, source);
    }
  }
  return unknown;
}

/** Lo que hay que preguntarle al segundo diccionario. */
export function formsToAsk(
  content: CourseContent,
  plan: ContentPlan,
  lexicon: Lexicon,
  ok: Record<string, string>,
): string[] {
  return [...unknownForms(content, plan, lexicon, ok).keys()].flatMap(spellings);
}

export function lexiconIssues(
  content: CourseContent,
  plan: ContentPlan,
  lexicon: Lexicon,
  ok: Record<string, string>,
): Issue[] {
  const notAWord = [...unknownForms(content, plan, lexicon, ok)].map(([form, { unitId, itemId }]): Issue => ({
    unitId,
    itemId,
    code: 'not-a-word',
    message: `«${form}» no está en ningún diccionario`,
  }));
  return [...notAWord, ...formLemmaIssues(content, plan, lexicon), ...genderIssues(plan, lexicon)];
}

/** Una forma declarada que el diccionario conoce como de otra palabra. */
function formLemmaIssues({ units }: CourseContent, plan: ContentPlan, lexicon: Lexicon): Issue[] {
  const lemmas = (text: string) => pieces(text).flatMap((piece) => lexicon.lemmas(piece));
  // Las palabras de una hermana sin escribir solo están en el reparto.
  const words = new Map([
    ...plan.syllabus.units.flatMap((unit) =>
      unit.words.map((word, i) => [plannedWordId(unit.id, i), word.it] as const),
    ),
    ...units.flatMap((unit) => unit.words.map((word) => [word.id, word.it] as const)),
  ]);
  return units.flatMap((unit) => {
    const declared = [
      ...unit.words.map((word) => [word.id, word.forms ?? []] as const),
      ...Object.entries(unit.newForms ?? {}),
    ];
    return declared.flatMap(([wordId, forms]) => {
      const word = words.get(wordId) ?? '';
      const own = new Set(lemmas(word));
      return forms
        .filter((form) => {
          const found = lemmas(form);
          return found.length > 0 && !found.some((lemma) => own.has(lemma));
        })
        .map((form): Issue => ({
          unitId: unit.id,
          itemId: wordId,
          form,
          code: 'form-lemma',
          message: `"${form}" no es una forma de "${word}": el diccionario la da como de ${lemmas(form).join(', ')}`,
          level: 'warning',
        }));
    });
  });
}

function genderIssues(plan: ContentPlan, lexicon: Lexicon): Issue[] {
  return plan.syllabus.units.flatMap((unit) =>
    unit.words.flatMap((word, i): Issue[] => {
      const found = lexicon.gender(word.it);
      if (!word.gender || !found || found === word.gender) return [];
      const message = `"${word.it}" va como "${word.gender}" en el reparto y como "${found}" en el diccionario`;
      return [{ unitId: unit.id, itemId: plannedWordId(unit.id, i), code: 'gender', message, level: 'warning' }];
    }),
  );
}
