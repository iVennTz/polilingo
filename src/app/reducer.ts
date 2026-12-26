// Única puerta de cambios al estado. Es una función pura: el día, la hora y la semilla llegan en la acción.
import type { Content } from '../content/schema';
import { BALANCE } from '../engine/balance';
import { buildLesson, itemIdsOf } from '../engine/exercises';
import {
  buildStageTest,
  passesTest,
  PLACEMENT_MAX_STAGE,
  PLACEMENT_SIZE,
  STAGE_TEST_SIZE,
  testableStage,
} from '../engine/placement';
import { completeLesson, skipStage, type ProgressEvent } from '../engine/progress';
import { rewardGoal, rewardLesson, rewardMaterials, rewardReview, rewardSkip } from '../engine/rewards';
import { makeRng } from '../engine/rng';
import {
  isTest,
  startSession,
  submit,
  summarize,
  type Outcome,
  type SessionState,
  type TestSession,
} from '../engine/session';
import { applyResult, buildReview, dueItems, REVIEW_MIN, REVIEW_SIZE } from '../engine/srs';
import { streakFromDays, streakMilestone, type StreakState } from '../engine/streak';
import { guess, hiddenReward, pickPuzzle, type HiddenState } from '../games/hidden/hidden';
import type { Pos } from '../games/match/board';
import { levelReward, playSwap, quizReward, startLevel, type SavedLevel } from '../games/match/levels';
import { buildQuiz } from '../games/quiz';
import type { GamesState } from '../games/state';
import { spin, type Prize } from '../games/wheel/wheel';
import { buy, place } from '../house/shop';
import { houseStatus, openBox } from '../house/unlocks';
import type { AppState, HouseMode, Settings } from '../storage/state';

export type Action =
  | { type: 'appOpened'; today: string; now: number; phoneNow?: number }
  // `audio: false`: en este momento no hay cómo escuchar, y la lección se arma sin eso.
  | { type: 'lessonStarted'; lessonId: string; seed: number; now: number; phoneNow?: number; audio?: boolean }
  | { type: 'reviewStarted'; seed: number; now: number; today: string; phoneNow?: number }
  | { type: 'answered'; exerciseId: string; outcome: Outcome }
  | { type: 'sessionFinished'; today: string }
  | {
      type: 'stageTestStarted';
      stage: number;
      mode: TestSession['mode'];
      seed: number;
      now: number;
      phoneNow?: number;
      audio?: boolean;
    }
  // Aquí `audio` es para la prueba de la etapa siguiente, que la de nivel deja armada.
  | { type: 'stageTestFinished'; today: string; now: number; phoneNow?: number; audio?: boolean }
  | { type: 'sessionAbandoned' }
  | { type: 'voicePaused'; until: number }
  | { type: 'settingsChanged'; patch: Partial<Settings> }
  | { type: 'backupExported'; today: string }
  | { type: 'imported'; state: AppState }
  | { type: 'boxOpened'; furnitureId: string }
  | { type: 'decorBought'; itemId: string }
  | { type: 'decorPlaced'; slotId: string; itemId: string | null }
  | { type: 'houseModeChanged'; mode: HouseMode }
  | { type: 'matchStarted'; seed: number }
  | { type: 'matchSwapped'; a: Pos; b: Pos }
  | { type: 'matchAnswered'; correct: boolean }
  | { type: 'hiddenStarted'; seed: number }
  | { type: 'hiddenGuessed'; letter: string }
  | { type: 'wheelSpun'; seed: number }
  | { type: 'wheelClaimed'; today: string };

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
      const streak = streakFromDays(Object.keys(state.activity), action.today, state.games.jokerDays);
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
      const listen = voice.listen && action.audio !== false;
      const exercises = buildLesson(lesson, { unit, pool: unit.words, rng: makeRng(action.seed), ...voice, listen });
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
    case 'stageTestStarted': {
      const { stage, mode, seed, now, audio } = action;
      // Solo se prueba la etapa que sigue, y la de nivel no llega más allá de su tope.
      if (stage !== testableStage(content.course, content.units, state.progress)) return state;
      if (mode === 'placement' && stage > PLACEMENT_MAX_STAGE) return state;
      const session = testSession(state.settings, content, { mode, stage }, seed, now, audio);
      return withSession(state, session, action.phoneNow);
    }
    case 'stageTestFinished':
      return finishTest(state, action, content);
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
    case 'boxOpened': {
      const { plan, map } = content.house;
      const status = houseStatus(plan, map, content.course, state.events, state.house);
      const house = openBox(state.house, status, action.furnitureId);
      return house === state.house ? state : { ...state, house };
    }
    case 'decorBought':
      return buyDecor(state, action.itemId, content);
    case 'decorPlaced':
      return placeDecor(state, action, content);
    case 'houseModeChanged':
      return action.mode === state.houseMode ? state : { ...state, houseMode: action.mode };
    case 'matchStarted':
      return startMatch(state, action.seed);
    case 'matchSwapped':
      return swapPieces(state, action, content);
    case 'matchAnswered':
      return answerQuiz(state, action.correct);
    case 'hiddenStarted':
      return startHidden(state, action.seed, content);
    case 'hiddenGuessed':
      return guessLetter(state, action.letter);
    case 'wheelSpun':
      return spinWheel(state, action.seed, content);
    case 'wheelClaimed':
      return claimPrize(state, action.today);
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
    case 'stageTestStarted':
      // Los mismos ejercicios que ella ve, no otros armados con los ajustes de la otra ventana.
      return { ...saved, activeSession: after.activeSession, lastResult: after.lastResult };
    case 'answered':
      return { ...saved, activeSession: after.activeSession };
    case 'sessionFinished':
    case 'stageTestFinished':
      return reduce({ ...saved, activeSession: before.activeSession }, action, content);
    case 'sessionAbandoned':
      // Salir de la de aquí no descarta una que haya empezado la otra ventana.
      return sameSession(saved.activeSession, before.activeSession) ? reduce(saved, action, content) : saved;
    // Una jugada o una letra valen sobre la partida que ella veía: si la otra ventana la movió, manda lo guardado.
    case 'matchSwapped':
      return sameBoard(saved.games.match.active, before.games.match.active) ? reduce(saved, action, content) : saved;
    case 'hiddenGuessed':
      return samePuzzle(saved.games.hidden.active, before.games.hidden.active) ? reduce(saved, action, content) : saved;
    // La respuesta a una pregunta no cobra otra, que ella no ha visto.
    case 'matchAnswered':
      return sameQuestion(saved.games.match, before.games.match) ? reduce(saved, action, content) : saved;
    // «Recoger» tampoco cobra un premio que ella no ha visto.
    case 'wheelClaimed':
      return samePrize(saved.games.wheel.pending, before.games.wheel.pending) ? reduce(saved, action, content) : saved;
    default:
      return reduce(saved, action, content);
  }
}

const sameSession = (a: SessionState | null, b: SessionState | null) =>
  a?.lessonId === b?.lessonId && a?.seed === b?.seed && a?.startedAt === b?.startedAt;

/** La misma partida en el mismo punto: el nivel, el azar y, por si dos jugadas lo gastaron igual, el tablero. */
const sameBoard = (a: SavedLevel | null, b: SavedLevel | null) =>
  a !== null &&
  b !== null &&
  a.level.id === b.level.id &&
  a.rngState === b.rngState &&
  a.board.cells.every(
    (cell, i) => cell?.piece === b.board.cells[i]?.piece && cell?.special === b.board.cells[i]?.special,
  );

const samePuzzle = (a: HiddenState | null, b: HiddenState | null) =>
  a?.itemId === b?.itemId && a?.guessed.join() === b?.guessed.join();

const sameQuestion = (a: GamesState['match'], b: GamesState['match']) =>
  a.level === b.level && a.quiz?.itemId === b.quiz?.itemId;

const samePrize = (a: Prize | null, b: Prize | null) => JSON.stringify(a) === JSON.stringify(b);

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

/** Los ejercicios de una prueba. Escuchar sigue los ajustes, la pausa y si hay audio, como en una lección. */
function testSession(
  settings: Settings,
  content: Content,
  test: Pick<TestSession, 'mode' | 'stage'>,
  seed: number,
  now: number,
  audio?: boolean,
): SessionState {
  const size = test.mode === 'stageTest' ? STAGE_TEST_SIZE : PLACEMENT_SIZE;
  const listen = voiceFor(settings, now).listen && audio !== false;
  const exercises = buildStageTest(test.stage, content, makeRng(seed), size, { listen });
  // La prueba no tiene lección: su `lessonId` es el modo.
  return startSession(test.mode, seed, exercises, now, test);
}

/** Los eventos nuevos, numerados a continuación de los que ya había. */
function withEvents(events: AppState['events'], emitted: ProgressEvent[]): AppState['events'] {
  const lastSeq = events.at(-1)?.seq ?? 0;
  return [...events, ...emitted.map((event, i) => ({ ...event, seq: lastSeq + i + 1 }))];
}

/**
 * Cierra una prueba terminada. Aprobada, salta la etapa, la paga y recuerda lo respondido, y la de nivel deja armada la
 * de la etapa siguiente; reprobada, solo queda su resultado. No cuenta para la racha ni para la meta del día.
 */
function finishTest(
  state: AppState,
  { today, now, phoneNow, audio }: Extract<Action, { type: 'stageTestFinished' }>,
  content: Content,
): AppState {
  const session = state.activeSession;
  if (!isTest(session) || session.phase !== 'done') return state;

  const { mode, stage } = session;
  const { total, firstTryCorrect, perfect, items } = summarize(session);
  const passed = passesTest(session);
  let next: AppState = { ...state, activeSession: null };
  if (passed) {
    const { progress, events } = skipStage(content.course, content.units, state.progress, stage, today);
    const memory = { ...state.memory };
    for (const { itemId, correct } of items) memory[itemId] = applyResult(memory[itemId], itemId, correct, today);
    // Si otra ventana ya la había saltado, no se paga de nuevo.
    const wallet = events.length > 0 ? rewardSkip(state.wallet) : state.wallet;
    next = { ...next, progress, memory, wallet, events: withEvents(state.events, events) };

    const following = testableStage(content.course, content.units, progress);
    if (mode === 'placement' && following !== null && following <= PLACEMENT_MAX_STAGE) {
      const test = testSession(state.settings, content, { mode, stage: following }, session.seed + 1, now, audio);
      return withSession(next, test, phoneNow);
    }
  }

  return {
    ...next,
    lastResult: {
      lessonId: mode,
      kind: 'review',
      day: today,
      total,
      firstTryCorrect,
      perfect,
      gained: { points: 0, moves: next.wallet.moves - state.wallet.moves, spins: 0 },
      goalMet: false,
      streak: streakFromDays(Object.keys(state.activity), today, state.games.jokerDays).current,
      test: { stage, passed },
    },
  };
}

/** Cierra una sesión terminada: la anota, la paga y la quita. Sin una terminada no hace nada, así no paga dos veces. */
function finishSession(state: AppState, today: string, content: Content): AppState {
  const session = state.activeSession;
  // Una prueba no es una lección: la cierra `stageTestFinished`.
  if (session?.phase !== 'done' || isTest(session)) return state;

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
  const { jokerDays } = state.games;
  const streak = streakFromDays(Object.keys(activity), today, jokerDays);
  const previous = streakFromDays(Object.keys(state.activity), today, jokerDays).current;
  const milestone = streakMilestone(previous, streak.current);

  let wallet = kind === 'lesson' ? rewardLesson(state.wallet, perfect) : rewardReview(state.wallet);
  if (payGoal) wallet = rewardGoal(wallet);

  const emitted: ProgressEvent[] = [...(completed?.events ?? [])];
  if (milestone) emitted.push({ type: 'streakMilestone', days: milestone, day: today });

  return {
    ...state,
    progress: completed?.progress ?? state.progress,
    memory,
    streak,
    wallet,
    activity,
    events: withEvents(state.events, emitted),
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

/** Compra un objeto del catálogo con sus materiales. Si no se puede, sale el mismo estado. */
function buyDecor(state: AppState, itemId: string, content: Content): AppState {
  const item = content.house.catalog.find(({ id }) => id === itemId);
  if (!item) return state;
  const bought = buy(state.house, state.wallet, item);
  return 'error' in bought ? state : { ...state, ...bought };
}

/** Pone un objeto en un punto de la casa, o con null lo devuelve a la colección. */
function placeDecor(
  state: AppState,
  { slotId, itemId }: Extract<Action, { type: 'decorPlaced' }>,
  content: Content,
): AppState {
  const slot = content.house.plan.slots.find(({ id }) => id === slotId);
  const item = itemId === null ? null : content.house.catalog.find(({ id }) => id === itemId);
  // Un objeto desconocido no es lo mismo que null: no vacía el punto.
  if (!slot || item === undefined) return state;
  const house = place(state.house, slot, item);
  return 'error' in house || house === state.house ? state : { ...state, house };
}

const withGames = (state: AppState, patch: Partial<GamesState>): AppState => ({
  ...state,
  games: { ...state.games, ...patch },
});

/** Un nivel nuevo, gratis. No pisa uno a medias ni deja atrás una pregunta sin responder. */
function startMatch(state: AppState, seed: number): AppState {
  const { match } = state.games;
  if (match.active || match.quiz) return state;
  return withGames(state, { match: { ...match, active: startLevel(match.level, seed), last: null } });
}

/** Una jugada válida cobra un movimiento; la que termina el nivel además paga, una sola vez. */
function swapPieces(state: AppState, { a, b }: Extract<Action, { type: 'matchSwapped' }>, content: Content): AppState {
  const { match } = state.games;
  if (!match.active || state.wallet.moves < BALANCE.swapCost) return state;
  const { saved, result, outcome } = playSwap(match.active, a, b);
  // Sin jugada válida, `outcome` sigue diciendo cómo va el nivel: no alcanza para pagar.
  if (!result.valid) return state;
  const wallet = { ...state.wallet, moves: state.wallet.moves - BALANCE.swapCost };
  if (outcome === 'playing') return withGames({ ...state, wallet }, { match: { ...match, active: saved } });

  const n = saved.level.id;
  const won = outcome === 'won';
  const reward = levelReward(n, won, saved.progress);
  // La acción no trae semilla: la pregunta sigue el azar de la partida.
  const quiz = won ? buildQuiz(Object.keys(state.memory), content.units, makeRng(saved.rngState)) : null;
  return withGames(
    { ...state, wallet: rewardMaterials(wallet, reward) },
    { match: { level: won ? n + 1 : n, active: null, quiz, last: { level: n, won, reward } } },
  );
}

/** Acertar suma un extra del nivel ganado; fallar no quita nada. La pregunta se va con cualquiera de las dos. */
function answerQuiz(state: AppState, correct: boolean): AppState {
  const { match } = state.games;
  if (!match.quiz) return state;
  // Con una pregunta pendiente no se ha empezado otro nivel: el ganado es el anterior al que sigue.
  const wallet = correct ? rewardMaterials(state.wallet, quizReward(match.level - 1)) : state.wallet;
  return withGames({ ...state, wallet }, { match: { ...match, quiz: null } });
}

/** Cobra los movimientos solo si hay una frase que mostrar. */
function startHidden(state: AppState, seed: number, content: Content): AppState {
  const { hidden } = state.games;
  if (hidden.active?.status === 'playing' || state.wallet.moves < BALANCE.hiddenCost) return state;
  const rng = makeRng(seed);
  const active = pickPuzzle(Object.keys(state.memory), content.units, rng, hidden.active?.answer);
  if (!active) return state;
  const wallet = { ...state.wallet, moves: state.wallet.moves - BALANCE.hiddenCost };
  return withGames({ ...state, wallet }, { hidden: { ...hidden, active } });
}

/** Ganar paga una vez. No cuenta para el repaso: es un juego. */
function guessLetter(state: AppState, letter: string): AppState {
  const { active, solved } = state.games.hidden;
  if (!active) return state;
  const next = guess(active, letter);
  if (next === active) return state;
  if (next.status !== 'won') return withGames(state, { hidden: { active: next, solved } });
  const wallet = rewardMaterials(state.wallet, hiddenReward(solved));
  return withGames({ ...state, wallet }, { hidden: { active: next, solved: solved + 1 } });
}

/** El giro se descuenta al girar y el premio queda guardado hasta recogerlo. */
function spinWheel(state: AppState, seed: number, content: Content): AppState {
  if (state.wallet.spins < 1 || state.games.wheel.pending) return state;
  const pending = spin(makeRng(seed), state.house.owned, content.house.catalog);
  const wallet = { ...state.wallet, spins: state.wallet.spins - 1 };
  return withGames({ ...state, wallet }, { wheel: { pending } });
}

function claimPrize(state: AppState, today: string): AppState {
  const prize = state.games.wheel.pending;
  if (!prize) return state;
  const claimed = withGames(state, { wheel: { pending: null } });
  switch (prize.kind) {
    case 'materials':
      return { ...claimed, wallet: rewardMaterials(state.wallet, prize.cost) };
    case 'moves':
      return { ...claimed, wallet: { ...state.wallet, moves: state.wallet.moves + prize.amount } };
    case 'joker':
      // Cuenta desde hoy: la racha no lo usa para días anteriores.
      return withGames(claimed, { jokerDays: [...state.games.jokerDays, today] });
    case 'decor':
      return state.house.owned.includes(prize.itemId)
        ? claimed
        : { ...claimed, house: { ...state.house, owned: [...state.house.owned, prize.itemId] } };
    default:
      return prize satisfies never;
  }
}
