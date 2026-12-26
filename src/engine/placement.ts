// La prueba de etapa y la de nivel: cómo se arman, qué etapa toca probar y con cuánto se aprueban.
import type { Course, CourseContent, Unit } from '../content/schema';
import { buildOne, itemIdsOf, type BuildContext, type Exercise } from './exercises';
import { isUnitDone, unitsOfStage, type CourseProgress } from './progress';
import type { Rng } from './rng';
import { summarize, type TestSession } from './session';

export const STAGE_TEST_SIZE = 20,
  STAGE_TEST_PASS = 16,
  PLACEMENT_MAX_STAGE = 3,
  PLACEMENT_SIZE = 10,
  PLACEMENT_PASS = 8;

// Los tipos de una prueba, en el orden en que se van turnando. Ninguna pide hablar.
const SEQUENCE = [
  { kind: 'write', direction: 'es-it' },
  { kind: 'fill', direction: 'es-it' },
  { kind: 'listenWrite', direction: 'es-it' },
  { kind: 'choose', direction: 'es-it' },
] as const;
type Step = (typeof SEQUENCE)[number] | { kind: 'write'; direction: 'it-es' };

/** Una unidad en la prueba: con qué se arma y sus ítems, ya desordenados. */
interface Turn {
  ctx: BuildContext;
  words: Unit['words'];
  phrases: Unit['phrases'];
}

/** Recorre por turno las unidades de la etapa hasta juntar `size` ejercicios, y los desordena. */
export function buildStageTest(
  stage: number,
  content: CourseContent,
  rng: Rng,
  size: number,
  { listen }: { listen: boolean },
): Exercise[] {
  const turns: Turn[] = unitsOfStage(content.course, content.units, stage).map((unit) => ({
    ctx: { unit, pool: unit.words, rng, listen, speak: false },
    words: rng.shuffle(unit.words),
    phrases: rng.shuffle(unit.phrases),
  }));
  if (turns.length === 0) return [];

  const used = new Set<string>();
  const exercises = Array.from({ length: size }, (_, n) => {
    const next = SEQUENCE[n % SEQUENCE.length];
    // Sin poder escuchar, lo de escuchar y escribir se pregunta al revés: del italiano al español.
    const step: Step = !listen && next.kind === 'listenWrite' ? { kind: 'write', direction: 'it-es' } : next;
    const exercise = exerciseFor(step, turns[n % turns.length], used);
    for (const id of itemIdsOf(exercise)) used.add(id);
    return exercise;
  });
  return rng.shuffle(exercises).map((exercise, i) => ({ ...exercise, id: `test${stage}#${i + 1}` }));
}

function exerciseFor({ kind, direction }: Step, { ctx, words, phrases }: Turn, used: ReadonlySet<string>): Exercise {
  // Escribir y escuchar se pueden armar con cualquier frase, y elegir, con cualquier palabra: nunca dan null.
  if (kind === 'write' || kind === 'listenWrite') {
    return buildOne(kind, unused(phrases, used, ctx.rng)[0].id, ctx, '', direction)!;
  }
  const left = unused(words, used, ctx.rng);
  if (kind === 'fill') {
    for (const word of left) {
      const fill = buildOne('fill', word.id, ctx, '');
      if (fill) return fill;
    }
  }
  return buildOne('choose', left[0].id, ctx, '', direction)!;
}

/** Los que aún no salen en la prueba; si ya salieron todos, todos otra vez. */
function unused<T extends { id: string }>(items: T[], used: ReadonlySet<string>, rng: Rng): T[] {
  const left = items.filter((item) => !used.has(item.id));
  return left.length > 0 ? left : rng.shuffle(items);
}

/** La primera etapa con unidades que no está saltada ni terminada, o null si no queda ninguna. */
export function testableStage(course: Course, units: Unit[], p: CourseProgress): number | null {
  const pending = course.stages.find((stage) => {
    const own = unitsOfStage(course, units, stage.id);
    return own.length > 0 && !p.skippedStages.includes(stage.id) && !own.every((unit) => isUnitDone(unit, p));
  });
  return pending?.id ?? null;
}

/**
 * Cuatro de cada cinco de lo respondido, habiendo respondido al menos la mitad: lo omitido no reprueba, y omitir casi
 * todo tampoco aprueba.
 */
export function passesTest(s: TestSession): boolean {
  const { total, firstTryCorrect } = summarize(s);
  const [size, pass] = s.mode === 'stageTest' ? [STAGE_TEST_SIZE, STAGE_TEST_PASS] : [PLACEMENT_SIZE, PLACEMENT_PASS];
  return total >= size / 2 && firstTryCorrect >= Math.ceil((total * pass) / size);
}
