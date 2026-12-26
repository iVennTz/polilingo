// La forma de una revisión de lengua y cuánto de la unidad cubre. Solo se usa al revisar el contenido.
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { Unit } from './schema';

export interface Review {
  unit: string;
  role: 'gramatica' | 'naturalidad';
  reviewed: string[];
  findings: { id: string; severity: 'error' | 'sugerencia'; says: string; fix: string }[];
}

const text = z.string().regex(/\S/);

const reviewSchema: z.ZodType<Review> = z.strictObject({
  unit: z.string().regex(/^u\d{2}$/),
  role: z.enum(['gramatica', 'naturalidad']),
  reviewed: z.array(text),
  findings: z.array(
    z.strictObject({ id: text, severity: z.enum(['error', 'sugerencia']), says: text, fix: z.string() }),
  ),
});

export function parseReview(raw: unknown): Review {
  return reviewSchema.parse(raw);
}

/** Lo que una revisión tiene que cubrir, cada cosa con su italiano. El diálogo va sin sus preguntas, que son aparte. */
function reviewItems(unit: Unit): { id: string; value: unknown; italian: string }[] {
  const { id, titleEs, lines, questions } = unit.dialogue;
  return [
    ...unit.words.map((word) => ({ id: word.id, value: word, italian: word.it })),
    ...unit.phrases.map((phrase) => ({ id: phrase.id, value: phrase, italian: phrase.it })),
    { id, value: { titleEs, lines }, italian: lines.map((line) => `${line.speaker}: ${line.it}`).join('\n  ') },
    ...questions.map((question) => ({ id: question.id, value: question, italian: '(sin italiano)' })),
    ...unit.notes.map((note) => ({
      id: note.id,
      value: note,
      italian: note.examples.map((example) => example.it).join('\n  '),
    })),
  ];
}

/** Cada identificador con su texto italiano, para que el revisor lo traduzca sin ver el español. */
export function italianItems(unit: Unit): { id: string; italian: string }[] {
  return reviewItems(unit).map(({ id, italian }) => ({ id, italian }));
}

/** Identificadores nuevos o con algún campo distinto. */
export function changedItems(before: Unit, after: Unit): string[] {
  const previous = new Map(reviewItems(before).map(({ id, value }) => [id, value]));
  return reviewItems(after)
    .filter(({ id, value }) => !isDeepStrictEqual(previous.get(id), value))
    .map(({ id }) => id);
}

/** Lo que la revisión no dice haber visto. Sin `only`, todos los ítems de la unidad. */
export function missingFromReview(unit: Unit, review: Review, only?: string[]): string[] {
  const reviewed = new Set(review.reviewed);
  return (only ?? reviewItems(unit).map(({ id }) => id)).filter((id) => !reviewed.has(id));
}
