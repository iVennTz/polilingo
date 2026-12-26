import {
  LESSON_MAX_PHRASES,
  LESSON_MAX_PHRASES_DIALOGUE,
  LESSON_MAX_WORDS,
  LESSON_MAX_WORDS_DIALOGUE,
} from '../engine/exercises';
import { checkText } from '../engine/check';
import { normalize } from '../engine/normalize';
import { italianIssues } from './italian-rules';
import { doublePairIssues, plannedWordId, sameTranslationIssues, type ContentPlan } from './plan';
import type { Course, CourseContent, Phrase, Unit } from './schema';
import { planRuleIssues, unitIds, wordCount, type PendingWord } from './validate-plan';
import { missingVariants } from './variants';

export type IssueCode =
  | 'duplicate-id'
  | 'size'
  | 'lesson-coverage'
  | 'lesson-overflow'
  | 'unknown-ref'
  | 'note-unused'
  | 'vocab-not-introduced'
  | 'duplicate-text'
  | 'course-shape'
  | 'unknown-token'
  | 'ambiguous-prompt'
  | 'missing-variant'
  | 'id-removed'
  | 'trap-accepted'
  | 'uncontracted'
  | 'wrong-article'
  | 'wrong-auxiliary'
  | 'a-before-person'
  | 'bare-possessive'
  | 'double-pair'
  | 'same-translation'
  | 'few-long-phrases'
  | 'few-traps'
  | 'word-ids'
  | 'noun-gender'
  | 'plan-mismatch'
  | 'family-not-planned'
  | 'too-many-glosses'
  | 'not-playable'
  | 'not-a-word'
  | 'form-lemma'
  | 'gender';

/** `unitId` va vacío cuando la observación es del curso entero y no de una unidad. */
export interface Issue {
  unitId: string;
  itemId?: string;
  /** La forma señalada (`form-lemma`): se acepta una por una. */
  form?: string;
  code: IssueCode;
  message: string;
  /** Sin `level` es un error. Un aviso se puede aceptar con su motivo; un error, no. */
  level?: 'error' | 'warning';
}

const STAGES_IN_COURSE = 8;
const UNITS_PER_STAGE = 5;
const MIN_LONG_PHRASES = 4;
const LONG_PHRASE_WORDS = 3;

export interface ValidateOptions {
  complete: boolean;
  /** Con el reparto se revisa además el contenido contra él. */
  plan?: ContentPlan;
}

// Reglas entre unidades y dentro de cada una. La forma de cada archivo ya la revisó schema.ts.
export function validateCourse(course: Course, units: Unit[], opts: ValidateOptions): Issue[] {
  return validate(course, units, opts, []);
}

/**
 * Una sola unidad, junto con las ya cerradas y sin exigir que esté en `course.json`; si ya está entre ellas, la
 * reemplaza. Las palabras repartidas a una unidad con número menor cuentan como presentadas aunque su archivo
 * todavía no exista, así las etapas del curso se pueden redactar a la vez.
 */
export function validateUnit(unit: Unit, closed: CourseContent, plan: ContentPlan): Issue[] {
  // La pedida va al final: lo que comparta con otra se le atribuye a ella.
  const others = closed.units.filter((other) => other.id !== unit.id);
  const written = new Set([...others, unit].map((other) => other.id));
  const pending = plan.syllabus.units
    .filter((earlier) => earlier.id < unit.id && !written.has(earlier.id))
    .flatMap((earlier) =>
      earlier.words.map((word, i) => ({ id: plannedWordId(earlier.id, i), unitId: earlier.id, it: word.it })),
    );
  const course = withUnit(closed.course, unit);
  return validate(course, [...others, unit], { complete: false, plan }, pending).filter(
    (found) => found.unitId === unit.id,
  );
}

/** El curso con la unidad en su etapa, ordenada por su número. Si ya estaba, el curso queda igual. */
function withUnit(course: Course, unit: Unit): Course {
  if (course.stages.some((stage) => stage.unitIds.includes(unit.id))) return course;
  const stages = course.stages.some((stage) => stage.id === unit.stage)
    ? course.stages
    : [...course.stages, { id: unit.stage, titleEs: `Etapa ${unit.stage}`, unitIds: [] }];
  return {
    stages: stages.map((stage) =>
      stage.id === unit.stage ? { ...stage, unitIds: [...stage.unitIds, unit.id].toSorted() } : stage,
    ),
  };
}

function validate(course: Course, units: Unit[], opts: ValidateOptions, pending: PendingWord[]): Issue[] {
  const order = course.stages.flatMap((stage) => stage.unitIds);
  const position = (unit: Unit) => (order.includes(unit.id) ? order.indexOf(unit.id) : order.length);
  const ordered = units.toSorted((a, b) => position(a) - position(b));
  const words = units.flatMap((unit) => unit.words.map((word) => ({ ...word, unitId: unit.id })));
  return [
    ...courseShapeIssues(course, units, opts.complete),
    ...duplicateIdIssues(units),
    ...duplicateTextIssues(units),
    ...units.flatMap((unit) => [
      ...sizeIssues(unit),
      ...coverageIssues(unit),
      ...overflowIssues(unit),
      ...lessonRefIssues(unit),
      ...noteIssues(unit),
      ...variantIssues(unit),
      ...trapIssues(unit),
      ...italianTextIssues(unit, opts.plan),
      ...fewLongPhrasesIssues(unit),
    ]),
    ...ambiguousPromptIssues(units),
    ...sameTranslationIssues(words),
    ...doublePairIssues(words),
    ...vocabIssues(course, units, pending),
    ...(opts.plan ? planRuleIssues(ordered, opts.plan, pending) : []),
  ];
}

function issue(code: IssueCode, unitId: string, message: string, itemId?: string): Issue {
  return { unitId, itemId, code, message };
}

function courseShapeIssues(course: Course, units: Unit[], complete: boolean): Issue[] {
  const loaded = new Set(units.map((unit) => unit.id));
  const listed = new Set<string>();
  const issues: Issue[] = [];
  for (const stage of course.stages) {
    for (const unitId of stage.unitIds) {
      if (listed.has(unitId)) {
        issues.push(issue('course-shape', unitId, `La unidad ${unitId} está más de una vez en las etapas`));
      }
      listed.add(unitId);
      if (!loaded.has(unitId)) {
        issues.push(issue('course-shape', unitId, `La etapa ${stage.id} nombra ${unitId}, que no existe`));
      }
    }
  }
  for (const unit of units) {
    if (!listed.has(unit.id)) {
      issues.push(issue('course-shape', unit.id, `La unidad ${unit.id} no está en ninguna etapa`));
    }
  }
  if (!complete) return issues;

  if (course.stages.length !== STAGES_IN_COURSE) {
    const message = `El curso tiene ${course.stages.length} etapas y deben ser ${STAGES_IN_COURSE}`;
    issues.push(issue('course-shape', '', message));
  }
  for (const stage of course.stages) {
    if (stage.unitIds.length !== UNITS_PER_STAGE) {
      const message = `La etapa ${stage.id} tiene ${stage.unitIds.length} unidades y deben ser ${UNITS_PER_STAGE}`;
      issues.push(issue('course-shape', '', message));
    }
  }
  return issues;
}

function duplicateIdIssues(units: Unit[]): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const unit of units) {
    for (const id of unitIds(unit)) {
      if (seen.has(id)) issues.push(issue('duplicate-id', unit.id, `El identificador ${id} está repetido`, id));
      seen.add(id);
    }
  }
  return issues;
}

function duplicateTextIssues(units: Unit[]): Issue[] {
  const firstByText = new Map<string, string>();
  const issues: Issue[] = [];
  for (const unit of units) {
    for (const word of unit.words) {
      const first = firstByText.get(word.it);
      if (first === undefined) {
        firstByText.set(word.it, word.id);
      } else {
        issues.push(issue('duplicate-text', unit.id, `"${word.it}" ya está en ${first}`, word.id));
      }
    }
  }
  return issues;
}

function sizeIssues(unit: Unit): Issue[] {
  // Los máximos de palabras y de frases son la suma de los topes de las cuatro lecciones de contenido
  // (11 + 12 + 12 + 12 palabras y 4 × 7 frases): más que eso no cabe en los ejercicios.
  const limits: [what: string, count: number, min: number, max: number][] = [
    ['palabras', unit.words.length, 30, 47],
    ['frases', unit.phrases.length, 20, 28],
    ['líneas de diálogo', unit.dialogue.lines.length, 6, 10],
    ['preguntas', unit.dialogue.questions.length, 2, 4],
    ['notas', unit.notes.length, 1, 2],
    ['lecciones', unit.lessons.length, 5, 5],
  ];
  const issues = limits
    .filter(([, count, min, max]) => count < min || count > max)
    .map(([what, count, min, max]) =>
      issue('size', unit.id, `Cantidad de ${what}: ${count} (mínimo ${min}, máximo ${max})`),
    );
  const last = unit.lessons.at(-1);
  if (last && last.kind !== 'review') {
    issues.push(issue('size', unit.id, 'La última lección debe ser de repaso', last.id));
  }
  for (const lesson of unit.lessons.slice(0, -1)) {
    if (lesson.kind === 'review') {
      issues.push(issue('size', unit.id, 'Solo la última lección puede ser de repaso', lesson.id));
    }
  }
  return issues;
}

/** Cada palabra, cada frase y el diálogo van en exactamente una lección de contenido; el repaso no lista nada. */
function coverageIssues(unit: Unit): Issue[] {
  const content = unit.lessons.filter((lesson) => lesson.kind === 'content');
  const issues: Issue[] = [];
  const expectOnce = (itemId: string, times: number) => {
    if (times !== 1) {
      const message = `${itemId} está ${times} veces en las lecciones de contenido y debe estar una`;
      issues.push(issue('lesson-coverage', unit.id, message, itemId));
    }
  };

  const listedWords = content.flatMap((lesson) => lesson.wordIds);
  for (const word of unit.words) expectOnce(word.id, listedWords.filter((id) => id === word.id).length);
  const listedPhrases = content.flatMap((lesson) => lesson.phraseIds);
  for (const phrase of unit.phrases) expectOnce(phrase.id, listedPhrases.filter((id) => id === phrase.id).length);
  expectOnce(unit.dialogue.id, content.filter((lesson) => lesson.withDialogue).length);

  for (const lesson of unit.lessons) {
    if (lesson.kind !== 'review') continue;
    const listed = lesson.wordIds.length + lesson.phraseIds.length + lesson.noteIds.length;
    if (listed > 0 || lesson.withDialogue) {
      const message = `La lección de repaso ${lesson.id} debe tener las listas vacías y no llevar el diálogo`;
      issues.push(issue('lesson-coverage', unit.id, message, lesson.id));
    }
  }
  return issues;
}

/** Una lección de contenido con más palabras o frases de las que alcanzan a tener su ejercicio. */
function overflowIssues(unit: Unit): Issue[] {
  return unit.lessons.flatMap((lesson) => {
    if (lesson.kind !== 'content') return [];
    const maxWords = lesson.withDialogue ? LESSON_MAX_WORDS_DIALOGUE : LESSON_MAX_WORDS;
    const maxPhrases = lesson.withDialogue ? LESSON_MAX_PHRASES_DIALOGUE : LESSON_MAX_PHRASES;
    const words = lesson.wordIds.length;
    const phrases = lesson.phraseIds.length;
    if (words <= maxWords && phrases <= maxPhrases) return [];
    const message = `${lesson.id} tiene ${words} palabras y ${phrases} frases: caben ${maxWords} y ${maxPhrases}`;
    return [issue('lesson-overflow', unit.id, message, lesson.id)];
  });
}

/** Las lecciones y el `noteId` de palabras y frases solo apuntan a cosas de su propia unidad. */
function lessonRefIssues(unit: Unit): Issue[] {
  const words = new Set(unit.words.map((word) => word.id));
  const phrases = new Set(unit.phrases.map((phrase) => phrase.id));
  const notes = new Set(unit.notes.map((note) => note.id));
  const issues: Issue[] = [];
  const expectKnown = (known: Set<string>, ref: string, itemId: string) => {
    if (!known.has(ref)) {
      issues.push(issue('unknown-ref', unit.id, `${itemId} apunta a ${ref}, que no existe`, itemId));
    }
  };

  for (const lesson of unit.lessons) {
    for (const id of lesson.wordIds) expectKnown(words, id, lesson.id);
    for (const id of lesson.phraseIds) expectKnown(phrases, id, lesson.id);
    for (const id of lesson.noteIds) expectKnown(notes, id, lesson.id);
  }
  for (const item of [...unit.words, ...unit.phrases]) {
    if (item.noteId !== undefined) expectKnown(notes, item.noteId, item.id);
  }
  return issues;
}

function noteIssues(unit: Unit): Issue[] {
  const listed = new Set(unit.lessons.flatMap((lesson) => lesson.noteIds));
  return unit.notes
    .filter((note) => !listed.has(note.id))
    .map((note) => issue('note-unused', unit.id, `Ninguna lección muestra la nota ${note.id}`, note.id));
}

/**
 * Las palabras de cada frase: que existan en alguna unidad y que ya se hayan presentado cuando aparece la frase.
 * Entre unidades manda el orden de las etapas del curso; dentro de una unidad, el de sus lecciones, y cuenta la
 * primera que lista la palabra o la frase. Lo que no está en ninguna etapa o lección no tiene orden que comparar:
 * eso ya lo reportan `course-shape` y `lesson-coverage`.
 */
function vocabIssues(course: Course, units: Unit[], pending: PendingWord[]): Issue[] {
  const unitOrder = course.stages.flatMap((stage) => stage.unitIds);
  const words = new Map([
    // Las de una hermana sin escribir cuentan como presentadas antes: no tienen lección ni lugar en el curso.
    ...pending.map((word) => [word.id, { unitId: word.unitId, lesson: -1 }] as const),
    ...units.flatMap((unit) =>
      unit.words.map((word) => {
        const lesson = unit.lessons.findIndex((l) => l.wordIds.includes(word.id));
        return [word.id, { unitId: unit.id, lesson }] as const;
      }),
    ),
  ]);
  const issues: Issue[] = [];
  for (const unit of units) {
    const position = unitOrder.indexOf(unit.id);
    for (const phrase of unit.phrases) {
      const lesson = unit.lessons.findIndex((l) => l.phraseIds.includes(phrase.id));
      for (const wordId of phrase.wordIds) {
        const word = words.get(wordId);
        if (!word) {
          const message = `${phrase.id} usa la palabra ${wordId}, que no existe`;
          issues.push(issue('unknown-ref', unit.id, message, phrase.id));
          continue;
        }
        const later =
          word.unitId === unit.id
            ? lesson >= 0 && word.lesson > lesson
            : position >= 0 && unitOrder.indexOf(word.unitId) > position;
        if (later) {
          const message = `${phrase.id} usa ${wordId} antes de que se presente`;
          issues.push(issue('vocab-not-introduced', unit.id, message, phrase.id));
        }
      }
    }
  }
  return issues;
}

/** Las variantes mecánicas están todas, y ninguna de las excluidas sigue aceptada. */
function variantIssues(unit: Unit): Issue[] {
  return unit.phrases.flatMap((phrase) => {
    const missing = missingVariants(phrase);
    const answers = new Set([phrase.it, ...phrase.acceptsIt, phrase.es, ...phrase.acceptsEs].map(normalize));
    const stillAccepted = (phrase.noVariants ?? [])
      .map((variant) => variant.text)
      .filter((text) => answers.has(normalize(text)));
    const lists = [
      ['falta en italiano', missing.it],
      ['falta en español', missing.es],
      ['está excluida y aceptada', stillAccepted],
    ] as const;
    const parts = lists
      .filter(([, texts]) => texts.length > 0)
      .map(([what, texts]) => `${what}: ${texts.map((text) => `"${text}"`).join(', ')}`);
    if (parts.length === 0) return [];
    return [issue('missing-variant', unit.id, `${phrase.id} ${parts.join('; ')}`, phrase.id)];
  });
}

/** Una trampa que el motor aceptaría no enseña nada: si solo cambia la tilde, la da por «casi». */
function trapIssues(unit: Unit): Issue[] {
  return unit.phrases.flatMap((phrase) => {
    const accepted = [phrase.it, ...phrase.acceptsIt];
    return (phrase.traps ?? [])
      .filter((trap) => {
        // Con el léxico vacío: aquí solo importa lo que se perdona como tilde, no las erratas.
        const { result, issue: slip } = checkText(trap.it, accepted, 'it', new Set());
        return result === 'correct' || slip === 'accent';
      })
      .map((trap) => {
        const message = `${phrase.id}: la trampa "${trap.it}" es una respuesta aceptada`;
        return issue('trap-accepted', unit.id, message, phrase.id);
      });
  });
}

/** Los errores típicos de quien habla español, en el italiano que se enseña. Las trampas los traen a propósito. */
function italianTextIssues(unit: Unit, plan: ContentPlan | undefined): Issue[] {
  const people = plan ? [...plan.names.people, ...plan.names.family] : [];
  const items: [itemId: string, texts: string[]][] = [
    ...unit.phrases.map((phrase): [string, string[]] => [phrase.id, [phrase.it, ...phrase.acceptsIt]]),
    [unit.dialogue.id, unit.dialogue.lines.map((line) => line.it)],
    ...unit.notes.map((note): [string, string[]] => [note.id, note.examples.map((example) => example.it)]),
  ];
  return items.flatMap(([itemId, texts]) => {
    // Las variantes de una frase repiten el mismo tramo: cada observación sale una vez por ítem.
    const found = new Map(texts.flatMap((text) => italianIssues(text, people)).map((entry) => [entry.message, entry]));
    return [...found.values()].map(({ code, level, message }) => ({
      ...issue(code, unit.id, `${itemId} ${message}`, itemId),
      ...(level === 'warning' ? { level } : {}),
    }));
  });
}

function fewLongPhrasesIssues(unit: Unit): Issue[] {
  const long = unit.phrases.filter((phrase) => wordCount(phrase.it) >= LONG_PHRASE_WORDS).length;
  if (long >= MIN_LONG_PHRASES) return [];
  const message = `${long} frases de ${LONG_PHRASE_WORDS} palabras o más: conviene que sean ${MIN_LONG_PHRASES}`;
  return [{ ...issue('few-long-phrases', unit.id, message), level: 'warning' }];
}

function accepts(phrase: Phrase, side: 'it' | 'es', text: string): boolean {
  const answers = [phrase[side], ...(side === 'it' ? phrase.acceptsIt : phrase.acceptsEs)];
  return answers.map(normalize).includes(normalize(text));
}

/**
 * Dos frases que preguntan lo mismo, en un idioma o en el otro, tienen que aceptar las dos respuestas. Primero se
 * agrupan por texto: comparar todas las frases entre sí tarda demasiado con el curso completo.
 */
function ambiguousPromptIssues(units: Unit[]): Issue[] {
  const all = units.flatMap((unit) => unit.phrases.map((phrase) => ({ unitId: unit.id, phrase })));
  const pairs = new Map<string, Issue>();
  for (const [prompt, answer] of [
    ['es', 'it'],
    ['it', 'es'],
  ] as const) {
    const groups = Map.groupBy(all, (entry) => normalize(entry.phrase[prompt]));
    for (const group of groups.values()) {
      group.forEach((second, i) => {
        for (const first of group.slice(0, i)) {
          const key = `${first.phrase.id} ${second.phrase.id}`;
          if (
            accepts(first.phrase, answer, second.phrase[answer]) &&
            accepts(second.phrase, answer, first.phrase[answer])
          ) {
            continue;
          }
          const message =
            `${first.phrase.id} y ${second.phrase.id} se preguntan igual ("${second.phrase[prompt]}") ` +
            'y no aceptan las dos respuestas';
          pairs.set(key, issue('ambiguous-prompt', second.unitId, message, second.phrase.id));
        }
      });
    }
  }
  return [...pairs.values()];
}
