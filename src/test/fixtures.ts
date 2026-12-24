import type { Course, LessonPlan, Phrase, Pos, Unit, Word } from '../content/schema';

// Unidad y curso de prueba. Todo texto de una unidad empieza con su id: así los textos son distintos entre sí
// y dos unidades de prueba no chocan.

const POS: Pos[] = ['noun', 'verb', 'adj', 'expr'];
const LESSONS = 4;
const WORDS_PER_LESSON = 10;
const PHRASES_PER_LESSON = 6;

const range = (length: number) => Array.from({ length }, (_, i) => i + 1);
const two = (n: number) => String(n).padStart(2, '0');

export function makeUnit(id = 'u01', stage = 1, order = 1): Unit {
  const noteId = `${id}-n1`;
  const words: Word[] = range(LESSONS * WORDS_PER_LESSON).map((n) => ({
    id: `${id}-w${two(n)}`,
    it: `${id}parola${two(n)}`,
    es: `${id}palabra${two(n)}`,
    pos: POS[(n - 1) % POS.length],
  }));
  // La frase número k de una lección usa la palabra número k de esa lección.
  const phrases: Phrase[] = range(LESSONS * PHRASES_PER_LESSON).map((n) => {
    const lesson = Math.floor((n - 1) / PHRASES_PER_LESSON);
    const word = words[lesson * WORDS_PER_LESSON + ((n - 1) % PHRASES_PER_LESSON)];
    return {
      id: `${id}-p${two(n)}`,
      it: `${id}frase${two(n)} ${word.it} ${id}fine${two(n)}`,
      es: `${id}oracion${two(n)} ${word.es} ${id}final${two(n)}`,
      acceptsIt: [],
      acceptsEs: [],
      wordIds: [word.id],
      register: 'neutral',
      ...(n === 1 ? { noteId } : {}),
    };
  });
  const lessons = range(LESSONS).map((k): LessonPlan => ({
    id: `${id}-l${k}`,
    kind: 'content',
    wordIds: words.slice((k - 1) * WORDS_PER_LESSON, k * WORDS_PER_LESSON).map((w) => w.id),
    phraseIds: phrases.slice((k - 1) * PHRASES_PER_LESSON, k * PHRASES_PER_LESSON).map((p) => p.id),
    noteIds: k === 1 ? [noteId] : [],
    withDialogue: k === 1,
  }));
  lessons.push({ id: `${id}-l5`, kind: 'review', wordIds: [], phraseIds: [], noteIds: [], withDialogue: false });

  return {
    id,
    stage,
    order,
    titleEs: `${id}titulo`,
    titleIt: `${id}titolo`,
    situationEs: `${id}situacion`,
    words,
    phrases,
    dialogue: {
      id: `${id}-d`,
      titleEs: `${id}dialogo`,
      lines: range(6).map((n) => ({
        speaker: `${id}persona${(n - 1) % 2}`,
        it: `${id}battuta${n}`,
        es: `${id}linea${n}`,
      })),
      questions: range(2).map((n) => ({
        id: `${id}-q${n}`,
        promptEs: `${id}pregunta${n}`,
        options: range(3).map((o) => `${id}opcion${n}${o}`),
        answer: n - 1,
      })),
    },
    notes: [
      {
        id: noteId,
        titleEs: `${id}nota`,
        bodyEs: `${id}explicacion`,
        examples: [{ it: `${id}esempio`, es: `${id}ejemplo` }],
      },
    ],
    lessons,
  };
}

/** Las etapas y sus unidades en el orden del curso, según el `stage` y el `order` de cada una. */
export function makeCourse(units: Unit[]): Course {
  const sorted = units.toSorted((a, b) => a.stage - b.stage || a.order - b.order);
  const stages = [...new Set(sorted.map((unit) => unit.stage))];
  return {
    stages: stages.map((id) => ({
      id,
      titleEs: `Etapa ${id}`,
      unitIds: sorted.filter((unit) => unit.stage === id).map((unit) => unit.id),
    })),
  };
}
