// Única puerta de cambios al estado. Es una función pura: el día, la hora y la semilla llegan en la acción.
import type { Content } from '../content/schema';
import { buildLesson, itemIdsOf } from '../engine/exercises';
import { completeLesson, type ProgressEvent } from '../engine/progress';
import { rewardGoal, rewardLesson, rewardReview } from '../engine/rewards';
import { makeRng } from '../engine/rng';
import { startSession, submit, summarize, type Outcome, type SessionState } from '../engine/session';
import { applyResult, buildReview, dueItems, REVIEW_MIN, REVIEW_SIZE } from '../engine/srs';
import { streakFromDays, streakMilestone, type StreakState } from '../engine/streak';
import type { AppState, Settings } from '../storage/state';

export type Action =
  | { type: 'appOpened'; today: string; now: number; phoneNow?: number }
  | { type: 'lessonStarted'; lessonId: string; seed: number; now: number; phoneNow?: number }
  | { type: 'reviewStarted'; seed: number; now: number; today: string; phoneNow?: number }
  | { type: 'answered'; exerciseId: string; outcome: Outcome }
  | { type: 'sessionFinished'; today: string }
  | { type: 'sessionAbandoned' }
  | { type: 'voicePaused'; until: number }
  | { type: 'settingsChanged'; patch: Partial<Settings> }
  | { type: 'backupExported'; today: string }
  | { type: 'imported'; state: AppState };

export const VOICE_PAUSE_MS = 15 * 60 * 1000;
const SESSION_MAX_MS = 24 * 60 * 60 * 1000;
export const REVIEW_ID = 'review'; // el `lessonId` del repaso del día

/** La pausa vale si no ha vencido. Una que termina más lejos de lo que dura una pausa viene de un reloj mal puesto. */
export function isVoicePaused(settings: Settings, now: number): boolean {
  const left = settings.voicePausedUntil - now;
  return left > 0 && left <= VOICE_PAUSE_MS;
}

/** Una lección a medias. El repaso guardado no cuenta. */
export function hasSavedLesson({ activeSession }: AppState): boolean {
  return activeSession !== null && activeSession.lessonId !== REVIEW_ID;
}

/** Si hay vencidos suficientes para un repaso: la misma cuenta con la que se arma. */
export function canReview(memory: AppState['memory'], content: Content, today: string): boolean {
  return reviewItems(memory, content, today).length >= REVIEW_MIN;
}

/** Los vencidos que caben en un repaso. Lo que ya no está en el contenido no cuenta ni ocupa cupo. */
function reviewItems(memory: AppState['memory'], content: Content, today: string): string[] {
  const known = new Set(content.units.flatMap((unit) => [...unit.words, ...unit.phrases]).map((item) => item.id));
  const inContent = Object.fromEntries(Object.entries(memory).filter(([itemId]) => known.has(itemId)));
  return dueItems(inContent, today, REVIEW_SIZE);
}

export function reduce(state: AppState, action: Action, content: Content): AppState {
  switch (action.type) {
    case 'appOpened': {
      const session = state.activeSession;
      const expired = session !== null && isExpired(session, action.now, action.phoneNow);
      const streak = streakFromDays(Object.keys(state.activity), action.today);
      // Sin nada que cambiar sale el mismo estado, y así no se escribe.
      if (!expired && sameStreak(streak, state.streak)) return state;
      return { ...state, streak, activeSession: expired ? null : session };
    }
    case 'lessonStarted': {
      const found = content.units
        .flatMap((unit) => unit.lessons.map((lesson) => ({ unit, lesson })))
        .find(({ lesson }) => lesson.id === action.lessonId);
      // Una lección que no está en el contenido no se puede armar.
      if (!found) return state;
      const { unit, lesson } = found;
      const voice = voiceFor(state.settings, action.now);
      const exercises = buildLesson(lesson, { unit, pool: unit.words, rng: makeRng(action.seed), ...voice });
      return withSession(state, startSession(lesson.id, action.seed, exercises, action.now), action.phoneNow);
    }
    case 'reviewStarted': {
      if (!canReview(state.memory, content, action.today)) return state;
      const due = reviewItems(state.memory, content, action.today);
      const exercises = buildReview(due, content.units, makeRng(action.seed), voiceFor(state.settings, action.now));
      return withSession(state, startSession(REVIEW_ID, action.seed, exercises, action.now), action.phoneNow);
    }
    case 'answered': {
      if (!state.activeSession) return state;
      const activeSession = submit(state.activeSession, action.exerciseId, action.outcome);
      return activeSession === state.activeSession ? state : { ...state, activeSession };
    }
    case 'sessionFinished':
      return finishSession(state, action.today, content);
    case 'sessionAbandoned':
      return { ...state, activeSession: null };
    case 'voicePaused':
      return { ...state, settings: { ...state.settings, voicePausedUntil: action.until } };
    case 'settingsChanged':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'backupExported':
      return { ...state, lastBackupDay: action.today };
    case 'imported':
      return { ...action.state, activeSession: null, lastResult: null };
    default:
      // Si aparece una acción sin su caso, falla el chequeo de tipos.
      action satisfies never;
      return state;
  }
}

/**
 * Vuelve a hacer, sobre lo que guardó otra ventana, una acción que no se alcanzó a guardar. `before` y `after` son lo
 * que tenía esta ventana antes y después de ella: la lección que ella está haciendo es la de aquí.
 */
export function replay(saved: AppState, action: Action, before: AppState, after: AppState, content: Content): AppState {
  switch (action.type) {
    case 'lessonStarted':
    case 'reviewStarted':
      // Los mismos ejercicios que ella ve, no otros armados con los ajustes de la otra ventana.
      return { ...saved, activeSession: after.activeSession, lastResult: after.lastResult };
    case 'answered':
      return { ...saved, activeSession: after.activeSession };
    case 'sessionFinished':
      return reduce({ ...saved, activeSession: before.activeSession }, action, content);
    case 'sessionAbandoned':
      // Salir de la de aquí no descarta una que haya empezado la otra ventana.
      return sameSession(saved.activeSession, before.activeSession) ? reduce(saved, action, content) : saved;
    default:
      return reduce(saved, action, content);
  }
}

const sameSession = (a: SessionState | null, b: SessionState | null) =>
  a?.lessonId === b?.lessonId && a?.seed === b?.seed && a?.startedAt === b?.startedAt;

const sameStreak = (a: StreakState, b: StreakState) => {
  const others = new Map(Object.entries(b));
  return Object.entries(a).every(([key, value]) => others.get(key) === value);
};

/** Escuchar y hablar van en una sesión si están encendidos en los ajustes y la voz no está en pausa. */
function voiceFor(settings: Settings, now: number): { listen: boolean; speak: boolean } {
  const paused = isVoicePaused(settings, now);
  return { listen: settings.listen && !paused, speak: settings.speak && !paused };
}

/**
 * Una sesión a medias vence cuando pasó más de un día según la hora corregida y también según el reloj del teléfono:
 * así una fecha mal puesta, o corregirla, no la hace perder. Sin la hora del teléfono vale solo la corregida.
 */
function isExpired(session: SessionState, now: number, phoneNow: number | undefined): boolean {
  if (now - session.startedAt <= SESSION_MAX_MS) return false;
  if (session.startedAtPhone === undefined || phoneNow === undefined) return true;
  return phoneNow - session.startedAtPhone > SESSION_MAX_MS;
}

/** La sesión nueva reemplaza a la que hubiera y deja atrás el resultado anterior. */
function withSession(state: AppState, session: SessionState, phoneNow: number | undefined): AppState {
  const activeSession = phoneNow === undefined ? session : { ...session, startedAtPhone: phoneNow };
  return { ...state, activeSession, lastResult: null };
}

/** Cierra una sesión terminada: la anota, la paga y la quita. Sin una terminada no hace nada, así no paga dos veces. */
function finishSession(state: AppState, today: string, content: Content): AppState {
  const session = state.activeSession;
  if (session?.phase !== 'done') return state;

  const { total, firstTryCorrect, perfect, items } = summarize(session);
  const isReview = session.lessonId === REVIEW_ID;
  const completed = isReview
    ? null
    : completeLesson(content.course, content.units, state.progress, session.lessonId, perfect, today);
  const kind = completed && !completed.repeated ? 'lesson' : 'review';

  const memory = { ...state.memory };
  for (const { itemId, correct } of items) memory[itemId] = applyResult(memory[itemId], itemId, correct, today);
  // Lo que se omitió y nunca se había visto entra como fallado, para que vuelva mañana.
  for (const itemId of session.queue.flatMap(itemIdsOf))
    memory[itemId] ??= applyResult(undefined, itemId, false, today);

  const before = state.activity[today] ?? { lessons: 0, reviews: 0, goalRewarded: false };
  const lessons = before.lessons + (isReview ? 0 : 1);
  const reviews = before.reviews + (isReview ? 1 : 0);
  const goalMet = lessons >= state.settings.dailyGoal;
  const payGoal = goalMet && !before.goalRewarded;
  const activity = {
    ...state.activity,
    [today]: { lessons, reviews, goalRewarded: before.goalRewarded || payGoal },
  };

  // El hito compara la racha sin y con esta sesión, las dos calculadas hoy: la copia guardada puede estar vieja.
  const streak = streakFromDays(Object.keys(activity), today);
  const milestone = streakMilestone(streakFromDays(Object.keys(state.activity), today).current, streak.current);

  let wallet = kind === 'lesson' ? rewardLesson(state.wallet, perfect) : rewardReview(state.wallet);
  if (payGoal) wallet = rewardGoal(wallet);

  const emitted: ProgressEvent[] = [...(completed?.events ?? [])];
  if (milestone) emitted.push({ type: 'streakMilestone', days: milestone, day: today });
  const lastSeq = state.events.at(-1)?.seq ?? 0;

  return {
    ...state,
    progress: completed?.progress ?? state.progress,
    memory,
    streak,
    wallet,
    activity,
    events: [...state.events, ...emitted.map((event, i) => ({ ...event, seq: lastSeq + i + 1 }))],
    activeSession: null,
    lastResult: {
      lessonId: session.lessonId,
      kind,
      day: today,
      total,
      firstTryCorrect,
      perfect,
      gained: {
        points: wallet.points - state.wallet.points,
        moves: wallet.moves - state.wallet.moves,
        spins: wallet.spins - state.wallet.spins,
      },
      goalMet,
      streak: streak.current,
    },
  };
}
