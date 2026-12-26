import { pieces } from '../content/italian-rules';
import type { ContentPlan } from '../content/plan';
import type { Course, LessonPlan, Phrase, Pos, Unit, Word } from '../content/schema';
import type { HouseMap, HousePlan } from '../house/schema';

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

function lessonNumber(unit: Unit, wordId: string): 1 | 2 | 3 | 4 {
  const number = unit.lessons.findIndex((lesson) => lesson.wordIds.includes(wordId)) + 1;
  return number === 2 || number === 3 || number === 4 ? number : 1;
}

/** Un plan que da por buenas esas unidades: el reparto copia sus palabras y nada de sus frases queda sin declarar. */
export function makePlan(units: Unit[]): ContentPlan {
  const taught = new Set(units.flatMap((unit) => unit.words.flatMap((word) => pieces(word.it))));
  const inPhrases = units.flatMap((unit) => unit.phrases.flatMap((phrase) => pieces(phrase.it)));
  return {
    syllabus: {
      units: units.map((unit) => ({
        id: unit.id,
        stage: unit.stage,
        titleEs: unit.titleEs,
        titleIt: unit.titleIt,
        situationEs: unit.situationEs,
        register: 'tu',
        grammar: [],
        contrast: 'contraste',
        dialogueEs: 'diálogo',
        family: true,
        glosses: [
          ...new Set(
            [
              ...unit.dialogue.lines.map((line) => line.it),
              ...unit.notes.flatMap((note) => note.examples.map((example) => example.it)),
            ].flatMap(pieces),
          ),
        ],
        words: unit.words.map((word) => ({
          it: word.it,
          es: word.es,
          pos: word.pos,
          // `makeUnit` no pone género a sus sustantivos.
          ...(word.pos === 'noun' ? { gender: word.gender ?? 'mf' } : {}),
          lesson: lessonNumber(unit, word.id),
        })),
      })),
    },
    functionWords: [...new Set(inPhrases.filter((piece) => !taught.has(piece)))],
    names: { family: [], people: [], places: [] },
    lock: [],
  };
}

const houseWall = (id: string, ax: number, az: number, bx: number, bz: number) => ({
  id,
  a: { x: ax, z: az },
  b: { x: bx, z: bz },
  height: 2.4,
  thickness: 0.1,
});
const houseRectangle = (x0: number, x1: number) => [
  { x: x0, z: 0 },
  { x: x1, z: 0 },
  { x: x1, z: 3 },
  { x: x0, z: 3 },
];
const housePiece = (id: string, roomId: string, x: number, z: number, rotY: number, w: number, d: number) => ({
  id,
  roomId,
  nameEs: id,
  nameIt: id,
  model: 'table',
  pos: { x, z },
  rotY,
  size: { w, d, h: 0.8 },
});
/**
 * Plano de dos lugares: la entrada (0 a 2 en x), abierta desde el inicio, y la sala (2 a 5), que abre la etapa 1, con
 * una puerta entre ambas. Cada llamada devuelve objetos nuevos: una prueba puede cambiarlos.
 */
export function makeHouse(): { plan: HousePlan; map: HouseMap } {
  return {
    plan: {
      version: 1,
      provisional: true,
      walls: [
        houseWall('tmp-m1', 0, 0, 2, 0),
        houseWall('tmp-m2', 2, 0, 5, 0),
        houseWall('tmp-m3', 5, 0, 5, 3),
        houseWall('tmp-m4', 5, 3, 2, 3),
        houseWall('tmp-m5', 2, 3, 0, 3),
        houseWall('tmp-m6', 0, 3, 0, 0),
        houseWall('tmp-m7', 2, 0, 2, 3),
      ],
      openings: [
        {
          id: 'tmp-puerta',
          wallId: 'tmp-m7',
          kind: 'door',
          offset: 1,
          width: 0.9,
          height: 2,
          sill: 0,
          connects: ['tmp-entrada', 'tmp-sala'],
        },
        { id: 'tmp-ventana', wallId: 'tmp-m3', kind: 'window', offset: 1, width: 1, height: 1, sill: 0.9 },
      ],
      rooms: [
        { id: 'tmp-entrada', nameEs: 'Entrada', nameIt: 'Ingresso', polygon: houseRectangle(0, 2) },
        { id: 'tmp-sala', nameEs: 'Sala', nameIt: 'Sala', polygon: houseRectangle(2, 5) },
      ],
      furniture: [
        housePiece('tmp-perchero', 'tmp-entrada', 0.4, 0.4, 0, 0.4, 0.4),
        housePiece('tmp-banca', 'tmp-entrada', 0.8, 2.6, 0, 1, 0.4),
        housePiece('tmp-zapatero', 'tmp-entrada', 0.35, 1.5, 90, 0.8, 0.35),
        housePiece('tmp-mesa', 'tmp-sala', 3.5, 1.5, 0, 1, 0.2),
        housePiece('tmp-piano', 'tmp-sala', 3.5, 0.5, 0, 1.4, 0.6),
      ],
      slots: [
        { id: 'tmp-d-planta', roomId: 'tmp-sala', kind: 'plant', pos: { x: 4.6, z: 2.6 }, y: 0, rotY: 0 },
        { id: 'tmp-d-color', roomId: 'tmp-sala', kind: 'color', pos: { x: 3.5, z: 2 }, y: 1.2, rotY: 0 },
      ],
    },
    map: {
      startRoom: 'tmp-entrada',
      rooms: { 'tmp-sala': 1 },
      furniture: { 'tmp-perchero': 'u01', 'tmp-banca': 'u02', 'tmp-zapatero': 'u06', 'tmp-mesa': 'u07' },
      stageFurniture: { 'tmp-piano': 8 },
    },
  };
}
