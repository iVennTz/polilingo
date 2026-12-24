// Repaso espaciado con FSRS-7. Es el único archivo que importa 'ts-fsrs'.
import { dateChrono, defineScheduler, Rating, State } from 'ts-fsrs';
import { schedulerDesiredRetentionMiddleware } from 'ts-fsrs/middlewares';
import { curve, FSRS7_DEFAULT_WEIGHTS, FSRS7Model } from 'ts-fsrs/models/fsrs-7';
import type { Unit } from '../content/schema';
import { addDays, diffDays, isFromWrongClock } from './calendar';
import { buildOne, type BuildContext, type Exercise } from './exercises';
import type { Rng } from './rng';

export interface ItemMemory {
  itemId: string;
  due: string; // día en que vence, 'YYYY-MM-DD'
  last: string; // día del último resultado
  stability: number; // días que tarda en bajar a 90 % la probabilidad de recordarlo
  stabilityFast: number; // segunda estabilidad que usa FSRS-7
  difficulty: number; // de 1 a 10
  reps: number; // resultados aplicados
  lapses: number; // de esos, cuántos fueron errores
  failed: boolean; // su último resultado fue un error
}

export const DESIRED_RETENTION = 0.9;
export const MAX_INTERVAL_DAYS = 365;
export const REVIEW_SIZE = 12;
export const REVIEW_MIN = 4;
export const REVIEW_FAILED_SLOTS = 4; // cupos del repaso para lo fallado más reciente

const MS_PER_DAY = 86_400_000;

// Sin pasos cortos de aprendizaje y sin azar en los intervalos: cada uno sería un middleware más.
const scheduler = defineScheduler({ model: FSRS7Model, chrono: dateChrono })
  .use(schedulerDesiredRetentionMiddleware)
  .create({
    config: { weights: FSRS7_DEFAULT_WEIGHTS, fractionalDays: false, desiredRetention: DESIRED_RETENTION },
  });

/** Un día como fecha para la librería: a las 12:00 UTC, así la zona horaria del teléfono no interviene. */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/**
 * La tarjeta de la librería con lo guardado. `state` y `scheduleStatus` son obligatorios y fijos, porque todo lo
 * guardado ya está en repaso: con estado de tarjeta nueva daría otro intervalo sin avisar.
 */
function cardOf({ stability, stabilityFast, difficulty, due, last }: ItemMemory) {
  return {
    stability,
    stabilityFast,
    difficulty,
    dueAt: noon(due),
    lastReviewAt: noon(last),
    state: State.Review,
    scheduleStatus: 'review' as const,
  };
}

/**
 * La memoria como se mira hoy. Si su último resultado quedó en el futuro, sus fechas salieron de un reloj mal puesto:
 * se corren juntas, con el mismo intervalo, hasta que venza hoy.
 */
function seenFrom(mem: ItemMemory, today: string): ItemMemory {
  if (!isFromWrongClock(mem.last, today)) return mem;
  return { ...mem, last: addDays(today, -diffDays(mem.last, mem.due)), due: today };
}

export function applyResult(
  stored: ItemMemory | undefined,
  itemId: string,
  correct: boolean,
  today: string,
): ItemMemory {
  const mem = stored && seenFrom(stored, today);
  // Con el reloj atrasado hasta 2 días cuenta como el mismo día del último resultado.
  const day = mem && today < mem.last ? mem.last : today;
  if (mem && correct && day === mem.last) return mem;

  const now = noon(day);
  const card = mem ? cardOf(mem) : scheduler.newCard({ now });
  const next = scheduler.review({ card, grade: correct ? Rating.Good : Rating.Again, now }).card;
  // La librería entrega el intervalo sin redondear.
  const interval = Math.round((next.dueAt.getTime() - now.getTime()) / MS_PER_DAY);
  return {
    itemId,
    due: addDays(day, correct ? Math.min(Math.max(interval, 1), MAX_INTERVAL_DAYS) : 1),
    last: day,
    stability: next.stability,
    stabilityFast: next.stabilityFast,
    difficulty: next.difficulty,
    reps: (mem?.reps ?? 0) + 1,
    lapses: (mem?.lapses ?? 0) + (correct ? 0 : 1),
    failed: !correct,
  };
}

/**
 * Los que vencen hoy o antes: primero los fallados más recientes, con cupo; después lo fechado con un reloj mal puesto,
 * y al final lo que venció antes.
 */
export function dueItems(memory: Record<string, ItemMemory>, today: string, limit: number): string[] {
  const stored = Object.values(memory);
  // Visto desde hoy, lo fechado en el futuro vence siempre hoy: en la cola por antigüedad no llegaría nunca.
  const wrong = new Set(stored.filter((mem) => isFromWrongClock(mem.last, today)).map((mem) => mem.itemId));
  const due = stored.map((mem) => seenFrom(mem, today)).filter((mem) => mem.due <= today);
  const failed = due
    .filter((mem) => mem.failed)
    .toSorted((a, b) => b.last.localeCompare(a.last) || a.itemId.localeCompare(b.itemId))
    .slice(0, REVIEW_FAILED_SLOTS);
  const rest = due
    .filter((mem) => !failed.includes(mem))
    .toSorted(
      (a, b) =>
        Number(wrong.has(b.itemId)) - Number(wrong.has(a.itemId)) ||
        a.due.localeCompare(b.due) ||
        a.stability - b.stability ||
        a.itemId.localeCompare(b.itemId),
    );
  return [...failed, ...rest].slice(0, limit).map((mem) => mem.itemId);
}

/** La probabilidad de recordarlo ese día, de 0 a 1, según la curva de olvido del modelo. */
export function recallProbability(mem: ItemMemory, today: string): number {
  const seen = seenFrom(mem, today);
  const elapsed = Math.max(diffDays(seen.last, today), 0);
  return curve(FSRS7_DEFAULT_WEIGHTS, elapsed, seen).retrievability;
}

/** Un ejercicio por ítem, en el orden recibido; lo que ya no está en el contenido se salta. */
export function buildReview(
  itemIds: string[],
  units: Unit[],
  rng: Rng,
  opts: { listen: boolean; speak: boolean },
): Exercise[] {
  const exercises: Exercise[] = [];
  for (const itemId of itemIds) {
    const unit = units.find((u) => [...u.words, ...u.phrases].some((item) => item.id === itemId));
    if (!unit) continue;
    const ctx: BuildContext = { unit, pool: unit.words, rng, ...opts };
    const isWord = unit.words.some((word) => word.id === itemId);
    const kinds: Parameters<typeof buildOne>[0][] = isWord ? ['choose', 'fill'] : ['write', 'order'];
    if (!isWord && opts.listen) kinds.push('listenWrite');
    if (!isWord && opts.speak) kinds.push('speak');

    const id = `review#${exercises.length + 1}`;
    // `choose` y `write` salen en sentido es-it, el de `buildOne` por defecto, y nunca dan null.
    const exercise =
      buildOne(kinds[rng.int(kinds.length)], itemId, ctx, id) ??
      buildOne(isWord ? 'choose' : 'write', itemId, ctx, id)!;
    exercises.push(exercise);
  }
  return exercises;
}
