import {
  LESSON_MAX_PHRASES,
  LESSON_MAX_PHRASES_DIALOGUE,
  LESSON_MAX_WORDS,
  LESSON_MAX_WORDS_DIALOGUE,
} from '../engine/exercises';
import type { Course, Unit } from './schema';

export type IssueCode =
  | 'duplicate-id'
  | 'size'
  | 'lesson-coverage'
  | 'lesson-overflow'
  | 'unknown-ref'
  | 'note-unused'
  | 'vocab-not-introduced'
  | 'duplicate-text'
  | 'course-shape';

/** `unitId` va vacío cuando la observación es del curso entero y no de una unidad. */
export interface Issue {
  unitId: string;
  itemId?: string;
  code: IssueCode;
  message: string;
}

const STAGES_IN_COURSE = 8;
const UNITS_PER_STAGE = 5;

// Reglas entre unidades y dentro de cada una. La forma de cada archivo ya la revisó schema.ts.
export function validateCourse(course: Course, units: Unit[], opts: { complete: boolean }): Issue[] {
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
    ]),
    ...vocabIssues(course, units),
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
    const ids = [
      unit.id,
      ...unit.words.map((word) => word.id),
      ...unit.phrases.map((phrase) => phrase.id),
      unit.dialogue.id,
      ...unit.dialogue.questions.map((question) => question.id),
      ...unit.notes.map((note) => note.id),
      ...unit.lessons.map((lesson) => lesson.id),
    ];
    for (const id of ids) {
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
function vocabIssues(course: Course, units: Unit[]): Issue[] {
  const unitOrder = course.stages.flatMap((stage) => stage.unitIds);
  const words = new Map(
    units.flatMap((unit) =>
      unit.words.map((word) => {
        const lesson = unit.lessons.findIndex((l) => l.wordIds.includes(word.id));
        return [word.id, { unitId: unit.id, lesson }] as const;
      }),
    ),
  );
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
