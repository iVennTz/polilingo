import { z } from 'zod';
import type { HouseMap, HousePlan } from '../house/schema';
import type { CatalogItem } from '../house/shop';

export type Pos = 'noun' | 'verb' | 'adj' | 'adv' | 'expr' | 'other';
// noteId, en Word y en Phrase: la nota de gramática que esa palabra o frase ilustra
export interface Word {
  id: string;
  it: string;
  es: string;
  pos: Pos;
  gender?: 'm' | 'f';
  noteId?: string;
  /** Otras formas de esta palabra que usa el curso. */
  forms?: string[];
}
/** La frase entera mal dicha, y por qué está mal. */
export interface Trap {
  it: string;
  noteEs: string;
}
/** Una variante mecánica que en esta frase queda mal, y por qué. */
export interface NoVariant {
  text: string;
  reason: string;
}
export interface Phrase {
  id: string;
  it: string;
  es: string;
  acceptsIt: string[];
  acceptsEs: string[];
  wordIds: string[];
  register: 'tu' | 'lei' | 'neutral';
  noteId?: string;
  traps?: Trap[];
  noVariants?: NoVariant[];
}
export interface DialogueLine {
  speaker: string;
  it: string;
  es: string;
}
export interface DialogueQuestion {
  id: string;
  promptEs: string;
  options: string[];
  answer: number;
}
export interface Dialogue {
  id: string;
  titleEs: string;
  lines: DialogueLine[];
  questions: DialogueQuestion[];
}
export interface GrammarNote {
  id: string;
  titleEs: string;
  bodyEs: string;
  examples: { it: string; es: string }[];
}
export interface LessonPlan {
  id: string;
  kind: 'content' | 'review';
  wordIds: string[];
  phraseIds: string[];
  noteIds: string[];
  withDialogue: boolean;
}
export interface Unit {
  id: string;
  stage: number;
  order: number;
  titleEs: string;
  titleIt: string;
  situationEs: string;
  words: Word[];
  phrases: Phrase[];
  dialogue: Dialogue;
  notes: GrammarNote[];
  lessons: LessonPlan[];
  /** Formas que estrena esta unidad de palabras de otra: `{ 'u06-w12': ['prende'] }`. */
  newForms?: Record<string, string[]>;
}
export interface Stage {
  id: number;
  titleEs: string;
  unitIds: string[];
}
export interface Course {
  stages: Stage[];
}
/** El curso sin la casa: lo que leen y revisan los comandos de contenido. */
export interface CourseContent {
  course: Course;
  units: Unit[];
}
export interface HouseData {
  plan: HousePlan;
  map: HouseMap;
  catalog: CatalogItem[];
}
export interface Content extends CourseContent {
  house: HouseData;
}

// Aquí se revisa la forma de una unidad y del curso. Que lo referenciado exista, los tamaños y las reglas
// entre unidades son de validate.ts. Los objetos son estrictos: un campo mal escrito falla en vez de perderse.

// Texto con algo más que espacios. No se recorta: el contenido queda como está escrito.
const text = z.string().regex(/\S/);

const unitIdSchema = z.string().regex(/^u\d{2}$/);
const wordIdSchema = z.string().regex(/^u\d{2}-w\d{2}$/);
const phraseIdSchema = z.string().regex(/^u\d{2}-p\d{2}$/);
const dialogueIdSchema = z.string().regex(/^u\d{2}-d$/);
const questionIdSchema = z.string().regex(/^u\d{2}-q[1-9]\d*$/);
const noteIdSchema = z.string().regex(/^u\d{2}-n[1-9]\d*$/);
const lessonIdSchema = z.string().regex(/^u\d{2}-l[1-5]$/);

const wordSchema = z.strictObject({
  id: wordIdSchema,
  it: text,
  es: text,
  pos: z.enum(['noun', 'verb', 'adj', 'adv', 'expr', 'other']),
  gender: z.enum(['m', 'f']).optional(),
  noteId: noteIdSchema.optional(),
  forms: z.array(text).optional(),
});

const phraseSchema = z.strictObject({
  id: phraseIdSchema,
  it: text,
  es: text,
  acceptsIt: z.array(text),
  acceptsEs: z.array(text),
  // Puede nombrar palabras de una unidad anterior: aquí no se exige el prefijo propio.
  wordIds: z.array(wordIdSchema),
  register: z.enum(['tu', 'lei', 'neutral']),
  noteId: noteIdSchema.optional(),
  traps: z.array(z.strictObject({ it: text, noteEs: text })).optional(),
  noVariants: z.array(z.strictObject({ text, reason: text })).optional(),
});

const questionSchema = z
  .strictObject({
    id: questionIdSchema,
    promptEs: text,
    options: z.array(text),
    answer: z.int().nonnegative(),
  })
  .refine((question) => question.answer < question.options.length, {
    path: ['answer'],
    message: 'La respuesta no apunta a ninguna opción',
  });

const dialogueSchema = z.strictObject({
  id: dialogueIdSchema,
  titleEs: text,
  lines: z.array(z.strictObject({ speaker: text, it: text, es: text })),
  questions: z.array(questionSchema),
});

const noteSchema = z.strictObject({
  id: noteIdSchema,
  titleEs: text,
  bodyEs: text,
  examples: z.array(z.strictObject({ it: text, es: text })),
});

const lessonSchema = z.strictObject({
  id: lessonIdSchema,
  kind: z.enum(['content', 'review']),
  wordIds: z.array(wordIdSchema),
  phraseIds: z.array(phraseIdSchema),
  noteIds: z.array(noteIdSchema),
  withDialogue: z.boolean(),
});

const unitSchema: z.ZodType<Unit> = z
  .strictObject({
    id: unitIdSchema,
    stage: z.int().positive(),
    order: z.int().positive(),
    titleEs: text,
    titleIt: text,
    situationEs: text,
    words: z.array(wordSchema),
    phrases: z.array(phraseSchema),
    dialogue: dialogueSchema,
    notes: z.array(noteSchema),
    lessons: z.array(lessonSchema),
    // Las claves son palabras de otra unidad: no llevan el prefijo propio.
    newForms: z.record(wordIdSchema, z.array(text)).optional(),
  })
  .superRefine((unit, ctx) => {
    // Los identificadores que define la unidad, y el noteId de sus palabras y frases, llevan su prefijo.
    const ownIds = [
      ...unit.words.flatMap((word) => [word.id, word.noteId]),
      ...unit.phrases.flatMap((phrase) => [phrase.id, phrase.noteId]),
      unit.dialogue.id,
      ...unit.dialogue.questions.map((question) => question.id),
      ...unit.notes.map((note) => note.id),
      ...unit.lessons.map((lesson) => lesson.id),
    ];
    for (const id of ownIds) {
      if (id !== undefined && !id.startsWith(`${unit.id}-`)) {
        ctx.addIssue({ code: 'custom', message: `${id} no lleva el prefijo de la unidad ${unit.id}` });
      }
    }
  });

const courseSchema: z.ZodType<Course> = z.strictObject({
  stages: z.array(z.strictObject({ id: z.int().positive(), titleEs: text, unitIds: z.array(unitIdSchema) })),
});

export function parseUnit(raw: unknown): Unit {
  return unitSchema.parse(raw);
}

export function parseCourse(raw: unknown): Course {
  return courseSchema.parse(raw);
}
