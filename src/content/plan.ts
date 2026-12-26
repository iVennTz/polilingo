// El reparto del curso (content/plan/syllabus.json): qué enseña cada unidad y sus reglas. Solo se usa al revisar.
import { z } from 'zod';
import { LESSON_MAX_WORDS, LESSON_MAX_WORDS_DIALOGUE } from '../engine/exercises';
import { normalize } from '../engine/normalize';
import type { Pos } from './schema';
import type { Issue, IssueCode } from './validate';

export interface PlannedWord {
  it: string;
  es: string;
  pos: Pos;
  gender?: 'm' | 'f' | 'mf';
  lesson: 1 | 2 | 3 | 4;
  /** Por qué se enseña una palabra poco frecuente: lo pide el informe de tools/contenido/frecuencia.py. */
  why?: string;
}
export interface PlannedUnit {
  id: string;
  stage: number;
  titleEs: string;
  titleIt: string;
  situationEs: string;
  register: 'tu' | 'lei' | 'mixed';
  grammar: string[];
  contrast: string;
  /** Una frase que dice quiénes hablan, dónde y qué pasa. */
  dialogueEs: string;
  family: boolean;
  glosses: string[];
  /** La palabra n es uNN-w<n>. */
  words: PlannedWord[];
}
/** Las unidades van en el orden del curso. */
export interface Syllabus {
  units: PlannedUnit[];
}
export interface Names {
  family: string[];
  people: string[];
  places: string[];
}
export interface ContentPlan {
  syllabus: Syllabus;
  functionWords: string[];
  names: Names;
  lock: string[];
}

// Texto con algo más que espacios, como en schema.ts. Los objetos son estrictos: un campo mal escrito falla.
const text = z.string().regex(/\S/);

const plannedWordSchema = z.strictObject({
  it: text,
  es: text,
  pos: z.enum(['noun', 'verb', 'adj', 'adv', 'expr', 'other']),
  gender: z.enum(['m', 'f', 'mf']).optional(),
  lesson: z.literal([1, 2, 3, 4]),
  why: text.optional(),
});

const plannedUnitSchema = z.strictObject({
  id: z.string().regex(/^u\d{2}$/),
  stage: z.int().positive(),
  titleEs: text,
  titleIt: text,
  situationEs: text,
  register: z.enum(['tu', 'lei', 'mixed']),
  grammar: z.array(text),
  contrast: text,
  dialogueEs: text,
  family: z.boolean(),
  glosses: z.array(text),
  words: z.array(plannedWordSchema),
});

const syllabusSchema: z.ZodType<Syllabus> = z.strictObject({ units: z.array(plannedUnitSchema) });

export function parseSyllabus(raw: unknown): Syllabus {
  return syllabusSchema.parse(raw);
}

export function plannedWordId(unitId: string, index: number): string {
  return `${unitId}-w${String(index + 1).padStart(2, '0')}`;
}

/** El texto sin consonantes dobles, para hallar pares que solo se distinguen por ellas: «nonno» y «nono». */
export function doubledKey(value: string): string {
  return normalize(value).replace(/([b-df-hj-np-tv-z])\1+/g, '$1');
}

const MIN_WORDS = 30;
const MAX_WORDS = 47;
const MAX_GLOSSES = 8;
// La lección 4 lleva el diálogo, que le quita lugar a una palabra.
const LESSONS = [
  { lesson: 1, max: LESSON_MAX_WORDS },
  { lesson: 2, max: LESSON_MAX_WORDS },
  { lesson: 3, max: LESSON_MAX_WORDS },
  { lesson: 4, max: LESSON_MAX_WORDS_DIALOGUE },
] as const;

/** Los errores primero; después los avisos: todos los `same-translation` y luego los `double-pair`. */
export function planIssues(syllabus: Syllabus): Issue[] {
  const words = syllabus.units.flatMap((unit) =>
    unit.words.map((word, index) => ({ ...word, unitId: unit.id, id: plannedWordId(unit.id, index) })),
  );
  return [
    ...orderIssues(syllabus.units),
    ...syllabus.units.flatMap(unitIssues),
    ...duplicateTextIssues(words),
    ...sameTranslationIssues(words),
    ...doublePairIssues(words),
  ];
}

type Word = PlannedWord & { unitId: string; id: string };
/** Lo que las reglas de pares necesitan de una palabra: valen para el reparto y para el contenido escrito. */
type NamedWord = Pick<Word, 'it' | 'es' | 'unitId' | 'id'>;

function issue(code: IssueCode, unitId: string, message: string, itemId?: string): Issue {
  return { unitId, itemId, code, message };
}

function warning(code: IssueCode, unitId: string, message: string, itemId: string): Issue {
  return { unitId, itemId, code, message, level: 'warning' };
}

function orderIssues(units: PlannedUnit[]): Issue[] {
  return units.flatMap((unit, index) => {
    const previous = units[index - 1];
    if (!previous || unit.id > previous.id) return [];
    return [issue('course-shape', unit.id, `La unidad ${unit.id} viene después de ${previous.id}`)];
  });
}

function unitIssues(unit: PlannedUnit): Issue[] {
  const issues: Issue[] = [];
  const count = unit.words.length;
  if (count < MIN_WORDS || count > MAX_WORDS) {
    const message = `Cantidad de palabras: ${count} (mínimo ${MIN_WORDS}, máximo ${MAX_WORDS})`;
    issues.push(issue('size', unit.id, message));
  }
  for (const { lesson, max } of LESSONS) {
    const inLesson = unit.words.filter((word) => word.lesson === lesson).length;
    if (inLesson > max) {
      const id = `${unit.id}-l${lesson}`;
      issues.push(issue('lesson-overflow', unit.id, `${id} tiene ${inLesson} palabras: caben ${max}`, id));
    }
  }
  unit.words.forEach((word, index) => {
    if (word.pos === 'noun' && !word.gender) {
      const id = plannedWordId(unit.id, index);
      issues.push(issue('noun-gender', unit.id, `"${word.it}" es un sustantivo y no dice su género`, id));
    }
  });
  if (unit.glosses.length > MAX_GLOSSES) {
    const message = `${unit.glosses.length} glosas: caben ${MAX_GLOSSES}`;
    issues.push(issue('too-many-glosses', unit.id, message));
  }
  return issues;
}

function duplicateTextIssues(words: Word[]): Issue[] {
  const firstByText = new Map<string, string>();
  return words.flatMap((word) => {
    const key = normalize(word.it);
    const first = firstByText.get(key);
    if (first === undefined) {
      firstByText.set(key, word.id);
      return [];
    }
    return [issue('duplicate-text', word.unitId, `"${word.it}" ya está en ${first}`, word.id)];
  });
}

export function sameTranslationIssues(words: NamedWord[]): Issue[] {
  const firstByText = new Map<string, NamedWord>();
  return words.flatMap((word) => {
    const key = normalize(word.es);
    const first = firstByText.get(key);
    if (!first) {
      firstByText.set(key, word);
      return [];
    }
    const message = `"${word.it}" y "${first.it}" (${first.id}) se traducen igual: "${word.es}"`;
    return [warning('same-translation', word.unitId, message, word.id)];
  });
}

/** Palabras distintas que solo cambian en una consonante doble. Una repetida ya es `duplicate-text`. */
export function doublePairIssues(words: NamedWord[]): Issue[] {
  const seenByKey = new Map<string, NamedWord[]>();
  return words.flatMap((word) => {
    const key = doubledKey(word.it);
    const seen = seenByKey.get(key) ?? [];
    if (seen.some((other) => normalize(other.it) === normalize(word.it))) return [];
    seenByKey.set(key, [...seen, word]);
    const [first] = seen;
    if (!first) return [];
    const message = `"${word.it}" y "${first.it}" (${first.id}) solo cambian en una consonante doble`;
    return [warning('double-pair', word.unitId, message, word.id)];
  });
}
