// Simulación de la carga de repaso: cuánto se acumula y cuánto recuerda una estudiante según la curva del modelo.
import { addDays } from './calendar';
import { makeRng } from './rng';
import { applyResult, dueItems, recallProbability, REVIEW_MIN, REVIEW_SIZE, type ItemMemory } from './srs';

export interface SimOptions {
  days: number;
  newPerDay: number;
  firstAccuracy: number;
  reviewsPerDay: number;
  seed: number;
  pick?: (memory: Record<string, ItemMemory>, today: string, limit: number) => string[]; // por defecto, dueItems
}
export interface SimResult {
  days: { day: number; due: number; backlog: number }[];
  meanRecall: number;
  failedBack3: number;
}

const DAY_ONE = '2027-01-01';
const BACK_DAYS = 3; // en cuántos días tiene que volver un fallo para contar como vuelto

export function simulate(opts: SimOptions): SimResult {
  const { days, newPerDay, firstAccuracy, reviewsPerDay, seed, pick = dueItems } = opts;
  const rng = makeRng(seed);
  const memory: Record<string, ItemMemory> = {};
  const waiting = new Map<string, number>(); // ítem → día de su último fallo, mientras no vuelva a repasarse
  const lastCounted = days - BACK_DAYS; // los fallos posteriores no alcanzan a tener sus 3 días
  let failures = 0;
  let back = 0;
  let seen = 0;

  // Los vencimientos se llevan aparte: contar sobre `memory`, un objeto de miles de claves, costaba 1,5 ms cada vez.
  const dueDays = new Map<string, string>();
  const dueCount = (today: string) => {
    let count = 0;
    for (const due of dueDays.values()) if (due <= today) count += 1;
    return count;
  };
  const answer = (itemId: string, correct: boolean, day: number, today: string) => {
    memory[itemId] = applyResult(memory[itemId], itemId, correct, today);
    dueDays.set(itemId, memory[itemId].due);
    const failedOn = waiting.get(itemId);
    if (failedOn !== undefined && failedOn <= lastCounted && day - failedOn <= BACK_DAYS) back += 1;
    waiting.delete(itemId);
    if (correct) return;
    waiting.set(itemId, day);
    if (day <= lastCounted) failures += 1;
  };

  const points: SimResult['days'] = [];
  for (let day = 1; day <= days; day += 1) {
    const today = addDays(DAY_ONE, day - 1);
    const due = dueCount(today);
    for (let n = 0; n < newPerDay; n += 1) {
      seen += 1;
      answer(`item${String(seen).padStart(6, '0')}`, rng.next() < firstAccuracy, day, today);
    }
    for (let review = 0; review < reviewsPerDay && dueCount(today) >= REVIEW_MIN; review += 1) {
      for (const itemId of pick(memory, today, REVIEW_SIZE)) {
        answer(itemId, rng.next() < recallProbability(memory[itemId], today), day, today);
      }
    }
    points.push({ day, due, backlog: dueCount(today) });
  }

  const end = addDays(DAY_ONE, days - 1);
  const items = Object.values(memory);
  return {
    days: points,
    meanRecall: items.reduce((sum, mem) => sum + recallProbability(mem, end), 0) / items.length,
    failedBack3: failures === 0 ? 0 : back / failures,
  };
}
