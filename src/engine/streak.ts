// Racha de días seguidos. Cada día perdido gasta un comodín de su semana ISO y, agotados esos, uno de la ruleta
// recibido antes de ese día; sin comodín, la racha vuelve a 0.
import { addDays, isFromWrongClock, weekKey } from './calendar';

export interface StreakState {
  current: number;
  best: number;
  lastActiveDay: string | null;
  checkedThrough: string | null; // último día ya revisado por reconcile
  jokerWeek: string | null; // semana ISO de los comodines gastados
  jokersUsed: number; // cuántos van en ella
  bonusUsed: number; // comodines de la ruleta gastados
}

export const JOKERS_PER_WEEK = 2;

export const initialStreak: StreakState = {
  current: 0,
  best: 0,
  lastActiveDay: null,
  checkedThrough: null,
  jokerWeek: null,
  jokersUsed: 0,
  bonusUsed: 0,
};

const MILESTONES = [7, 30, 100] as const;

/** El más tardío de dos días; `null` no cuenta. */
const latest = (a: string | null, b: string | null) => (a === null || (b !== null && b > a) ? b : a);

/**
 * Pone la racha al día al abrir la app. Repetirla el mismo día no cambia nada. `jokerDays` son los días en que se
 * recibió cada comodín de la ruleta, en orden.
 */
export function reconcile(s: StreakState, today: string, jokerDays: readonly string[] = []): StreakState {
  if (s.lastActiveDay !== null && isFromWrongClock(s.lastActiveDay, today)) {
    const yesterday = addDays(today, -1);
    return { ...s, lastActiveDay: yesterday, checkedThrough: yesterday };
  }

  const from = latest(s.lastActiveDay, s.checkedThrough);
  if (from === null || today <= from) return s;

  let { current, jokerWeek, jokersUsed, bonusUsed } = s;
  // Con la racha en 0 no queda nada que proteger, así que no se gastan comodines.
  for (let day = addDays(from, 1); day < today && current > 0; day = addDays(day, 1)) {
    const week = weekKey(day);
    const used = week === jokerWeek ? jokersUsed : 0;
    if (used < JOKERS_PER_WEEK) {
      jokerWeek = week;
      jokersUsed = used + 1;
    } else if (bonusUsed < jokerDays.length && jokerDays[bonusUsed] < day) {
      // Van del más antiguo al más nuevo, y cada uno cubre solo días posteriores al suyo.
      bonusUsed += 1;
    } else {
      current = 0;
    }
  }
  // Un hueco que igual rompe la racha no se lleva los de la ruleta: no se renuevan cada semana como los otros.
  if (current === 0) bonusUsed = s.bonusUsed;
  return { ...s, current, jokerWeek, jokersUsed, bonusUsed, checkedThrough: addDays(today, -1) };
}

/** Anota que hoy estudió. Suma solo si hoy es posterior al último día contado. */
export function recordActivity(s: StreakState, today: string, jokerDays: readonly string[] = []): StreakState {
  const state = reconcile(s, today, jokerDays);
  if (state.lastActiveDay !== null && today <= state.lastActiveDay) return state;
  const current = state.current + 1;
  return { ...state, current, best: Math.max(state.best, current), lastActiveDay: today };
}

/**
 * La racha que dejan los días estudiados. Se calcula entera cada vez, así que abrir la app con la fecha mal puesta no
 * deja nada escrito. Un día hasta 2 después de hoy suma sin cobrar huecos; uno más adelante se ignora.
 */
export function streakFromDays(days: Iterable<string>, today: string, jokerDays: readonly string[] = []): StreakState {
  const known = [...new Set(days)].filter((day) => !isFromWrongClock(day, today)).toSorted();
  // Sin quitar repetidos: dos comodines del mismo día son dos. Los de un reloj adelantado no cuentan, sin borrarse.
  const jokers = jokerDays.filter((day) => !isFromWrongClock(day, today)).toSorted();
  const untilToday = known
    .filter((day) => day <= today)
    .reduce((s, day) => recordActivity(s, day, jokers), initialStreak);

  let state = reconcile(untilToday, today, jokers);
  // Lo que hay entre hoy y un día posterior todavía no pasa, así que no puede contar como perdido.
  for (const day of known.filter((d) => d > today)) {
    const current = state.current + 1;
    state = { ...state, current, best: Math.max(state.best, current), lastActiveDay: day };
  }
  return state;
}

/** El hito que se acaba de alcanzar, si `next` es uno y antes no se había llegado. */
export function streakMilestone(prev: number, next: number): 7 | 30 | 100 | null {
  return MILESTONES.find((milestone) => next === milestone && prev < milestone) ?? null;
}
