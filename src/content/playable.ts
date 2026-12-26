// Que el generador de ejercicios arme bien cada lección de una unidad. Solo se usa al revisar el contenido.
import { buildLesson, itemIdsOf } from '../engine/exercises';
import { makeRng } from '../engine/rng';
import type { LessonPlan, Unit } from './schema';
import type { Issue } from './validate';

const SEEDS = [1, 2, 3, 4, 5];
const EXERCISES = { content: 15, review: 12 };
const FILLS = 2;
const ORDER_MIN_WORDS = 3;
const MIN_ANSWER_POSITIONS = 2;
const MIN_PHRASES_PER_NOTE = 3;

export function playableIssues(unit: Unit): Issue[] {
  const found = (itemId: string, message: string): Issue => ({
    unitId: unit.id,
    itemId,
    code: 'not-playable',
    message,
  });
  const issues = unit.lessons.flatMap((lesson) => {
    const problems = lessonProblems(unit, lesson);
    return problems.length > 0 ? [found(lesson.id, `${lesson.id}: ${problems.join('; ')}`)] : [];
  });
  if (new Set(unit.dialogue.questions.map((question) => question.answer)).size < MIN_ANSWER_POSITIONS) {
    issues.push(found(unit.dialogue.id, 'La respuesta correcta del diálogo está siempre en el mismo lugar'));
  }
  for (const note of unit.notes) {
    const phrases = unit.phrases.filter((phrase) => phrase.noteId === note.id).length;
    if (phrases < MIN_PHRASES_PER_NOTE) {
      issues.push(
        found(note.id, `La nota ${note.id} la ilustran ${phrases} frases y deben ser ${MIN_PHRASES_PER_NOTE}`),
      );
    }
  }
  return issues;
}

/** Lo que falla al armar la lección, con varias semillas y sin repetir. */
function lessonProblems(unit: Unit, lesson: LessonPlan): string[] {
  const problems = new Set<string>();
  const expected = [...lesson.wordIds, ...lesson.phraseIds];
  for (const seed of SEEDS) {
    try {
      const context = { unit, pool: unit.words, rng: makeRng(seed), listen: true, speak: true };
      const exercises = buildLesson(lesson, context);
      const total = EXERCISES[lesson.kind];
      if (exercises.length !== total) problems.add(`salen ${exercises.length} ejercicios y deben ser ${total}`);
      const fills = exercises.filter((exercise) => exercise.kind === 'fill').length;
      if (lesson.kind === 'content' && fills !== FILLS)
        problems.add(`salen ${fills} de completar y deben ser ${FILLS}`);
      for (const exercise of exercises) {
        if (exercise.kind === 'order' && exercise.solution.length < ORDER_MIN_WORDS) {
          problems.add(`${exercise.itemId} se ordena con menos de ${ORDER_MIN_WORDS} palabras`);
        }
      }
      const seen = new Set(exercises.flatMap(itemIdsOf));
      for (const id of expected) if (!seen.has(id)) problems.add(`${id} no sale en ningún ejercicio`);
    } catch (error) {
      // Un borrador roto (una lección sin frases, por ejemplo) no puede botar la revisión entera.
      problems.add(`el generador falla: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return [...problems];
}
