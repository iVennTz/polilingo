// Los juegos a través del reductor: lo que cobra, lo que paga y lo que se rehace con dos ventanas abiertas.
import { describe, expect, it } from 'vitest';
import type { Content, Unit } from '../content/schema';
import { makeRng } from '../engine/rng';
import type { ItemMemory } from '../engine/srs';
import { adjacentPairs, previewSwap, type Board, type Pos } from '../games/match/board';
import { levelReward, playSwap, startLevel, type SavedLevel } from '../games/match/levels';
import { spin, type Prize } from '../games/wheel/wheel';
import { initialState, type AppState } from '../storage/state';
import { makeUnit } from '../test/fixtures';
import { testContent } from '../test/helpers';
import { reduce, replay, type Action } from './reducer';

// Palabras sin cifras, para que sirvan de frase escondida.
const WORDS = ['casa', 'mare', 'sole', 'pane', 'gatto', 'latte'];
const unit: Unit = {
  ...makeUnit(),
  words: WORDS.map((word, i) => ({ id: `u01-w0${i + 1}`, it: word, es: `pista ${word}`, pos: 'noun' })),
  phrases: [],
};
const content: Content = { ...testContent, units: [unit] };

const memoryOf = (ids: string[]): AppState['memory'] =>
  Object.fromEntries(
    ids.map((itemId): [string, ItemMemory] => [
      itemId,
      {
        itemId,
        due: '2026-12-26',
        last: '2026-12-25',
        stability: 2,
        stabilityFast: 2,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        failed: false,
      },
    ]),
  );

/** Con las palabras ya vistas, movimientos de sobra y un giro. */
const player = (moves = 30): AppState => {
  const s = initialState();
  return { ...s, memory: memoryOf(unit.words.map((w) => w.id)), wallet: { ...s.wallet, moves, spins: 1 } };
};

const act = (s: AppState, action: Action) => reduce(s, action, content);
const start = (s: AppState, seed = 1) => act(s, { type: 'matchStarted', seed });
const level = (s: AppState) => s.games.match.active!;

const move = (board: Board, valid: boolean): [Pos, Pos] =>
  adjacentPairs(board).find(([a, b]) => (previewSwap(board, a, b) !== null) === valid)!;
const moves = (board: Board): [Pos, Pos][] => adjacentPairs(board).filter(([a, b]) => previewSwap(board, a, b));
const swapAction = (s: AppState, valid = true): Action => {
  const [a, b] = move(level(s).board, valid);
  return { type: 'matchSwapped', a, b };
};
const swap = (s: AppState) => act(s, swapAction(s));

/** El nivel en curso con algo cambiado, para dejarlo a un paso de ganar o de perder. */
const withLevel = (s: AppState, patch: Partial<SavedLevel>): AppState => ({
  ...s,
  games: { ...s.games, match: { ...s.games.match, active: { ...level(s), ...patch } } },
});
/** A una jugada de ganar: cualquier jugada válida da puntos. */
const aboutToWin = (s: AppState) =>
  withLevel(s, { level: { ...level(s).level, goals: [{ kind: 'score', points: 10 }] }, progress: [0] });
const won = (s = player()) => swap(aboutToWin(start(s)));

describe('La despensa', () => {
  it('empezar es gratis y deja el nivel con sus jugadas', () => {
    const s = start(player(0), 5);
    expect(level(s)).toEqual(startLevel(1, 5));
    expect(s.wallet).toEqual(player(0).wallet);
  });

  it('empezar no pisa un nivel activo ni una pregunta pendiente', () => {
    const s = start(player());
    expect(start(s, 2)).toBe(s);
    const asked = won();
    expect(start(asked, 2)).toBe(asked);
  });

  it('empezar el siguiente borra el resultado anterior', () => {
    const answered = act(won(), { type: 'matchAnswered', correct: false });
    expect(start(answered).games.match).toMatchObject({ level: 2, last: null });
  });

  it('una jugada válida cobra un movimiento y una jugada del nivel', () => {
    const s = start(player());
    const [a, b] = move(level(s).board, true);
    const next = act(s, { type: 'matchSwapped', a, b });
    expect(next.wallet).toEqual({ ...s.wallet, moves: 29 });
    expect(level(next)).toEqual(playSwap(level(s), a, b).saved);
    expect(level(next).movesLeft).toBe(19);
  });

  it('una jugada inválida no cobra nada', () => {
    const s = start(player());
    expect(act(s, swapAction(s, false))).toBe(s);
  });

  it('sin movimientos no se juega y el nivel queda igual', () => {
    const s = start(player(0));
    expect(swap(s)).toBe(s);
  });

  it('sin nivel empezado una jugada no hace nada', () => {
    const s = player();
    expect(act(s, { type: 'matchSwapped', a: { col: 0, row: 0 }, b: { col: 1, row: 0 } })).toBe(s);
  });

  it('ganar paga una vez, sube de nivel y deja la pregunta', () => {
    const before = aboutToWin(start(player()));
    const action = swapAction(before);
    const s = act(before, action);
    const reward = levelReward(1, true, []);
    expect(s.wallet).toEqual({ ...before.wallet, moves: 29, materials: reward });
    expect(s.games.match).toMatchObject({ level: 2, active: null, last: { level: 1, won: true, reward } });
    expect(s.games.match.quiz!.options).toHaveLength(4);
    expect(act(s, action)).toBe(s);
  });

  it('un nivel ya ganado que siguiera guardado no se paga de nuevo', () => {
    const s = withLevel(start(player()), { progress: startLevel(1, 1).level.goals.map(() => 9999) });
    expect(swap(s)).toBe(s);
  });

  it('perder paga en proporción a lo logrado y deja repetir', () => {
    const started = start(player());
    const half = level(started).level.goals.map((goal) => (goal.kind === 'collect' ? goal.count : goal.points) / 2);
    const before = withLevel(started, { movesLeft: 1, progress: half });
    const [a, b] = move(level(before).board, true);
    const turn = playSwap(level(before), a, b);
    expect(turn.outcome).toBe('lost');
    const reward = levelReward(1, false, turn.saved.progress);
    const s = act(before, { type: 'matchSwapped', a, b });
    expect(s.wallet.materials).toEqual(reward);
    expect(reward).not.toEqual({});
    expect(s.games.match).toEqual({ level: 1, active: null, quiz: null, last: { level: 1, won: false, reward } });
    expect(level(start(s, 9))).toEqual(startLevel(1, 9));
  });

  it('acertar la pregunta suma dos del material principal del nivel, una sola vez', () => {
    const s = won();
    const right = act(s, { type: 'matchAnswered', correct: true });
    expect(right.wallet).toEqual({ ...s.wallet, materials: { paint: 8, wood: 4 } });
    expect(right.games.match).toEqual({ ...s.games.match, quiz: null });
    expect(act(right, { type: 'matchAnswered', correct: true })).toBe(right);
  });

  it('fallar la pregunta no quita nada', () => {
    const s = won();
    const wrong = act(s, { type: 'matchAnswered', correct: false });
    expect(wrong.wallet).toBe(s.wallet);
    expect(wrong.games.match.quiz).toBeNull();
  });

  it('sin palabras suficientes no hay pregunta, y el nivel se paga igual', () => {
    const s = won({ ...player(), memory: memoryOf(['u01-w01']) });
    expect(s.games.match).toMatchObject({ level: 2, quiz: null });
    expect(s.wallet.materials).toEqual(levelReward(1, true, []));
  });
});

const startHidden = (s: AppState, seed = 1) => act(s, { type: 'hiddenStarted', seed });
const guessLetters = (s: AppState, letters: string) =>
  Array.from(letters).reduce((state, letter) => act(state, { type: 'hiddenGuessed', letter }), s);
const answerOf = (s: AppState) => s.games.hidden.active!.answer;
const missing = (s: AppState) =>
  Array.from('bdfhijkqvwxyz')
    .filter((letter) => !answerOf(s).includes(letter))
    .join('');

describe('La frase escondida', () => {
  it('empezar cuesta dos movimientos', () => {
    const s = startHidden(player());
    expect(s.wallet.moves).toBe(28);
    expect(s.games.hidden.active).toMatchObject({ status: 'playing', guessed: [] });
    expect(WORDS).toContain(answerOf(s));
  });

  it('no empieza sin movimientos, sin vocabulario visto o con una en curso', () => {
    const poor = player(1);
    expect(startHidden(poor)).toBe(poor);
    const blank = { ...player(), memory: {} };
    expect(startHidden(blank)).toBe(blank);
    const playing = startHidden(player());
    expect(startHidden(playing, 2)).toBe(playing);
  });

  it('ganar paga una vez, no cuesta movimientos ni toca el repaso', () => {
    const started = startHidden(player());
    const s = guessLetters(started, answerOf(started));
    expect(s.games.hidden).toMatchObject({ solved: 1, active: { status: 'won' } });
    expect(s.wallet).toEqual({ ...started.wallet, materials: { paint: 2 } });
    expect(s.memory).toBe(started.memory);
    expect(guessLetters(s, answerOf(s))).toBe(s);
  });

  it('cada frase ganada paga el material que sigue', () => {
    const base = player();
    const started = startHidden({ ...base, games: { ...base.games, hidden: { active: null, solved: 6 } } });
    expect(guessLetters(started, answerOf(started)).wallet.materials).toEqual({ wood: 2 });
  });

  it('perder no paga, y la siguiente no repite la frase', () => {
    const started = startHidden(player());
    const lost = guessLetters(started, missing(started));
    expect(lost.games.hidden).toMatchObject({ solved: 0, active: { status: 'lost' } });
    expect(lost.wallet).toEqual(started.wallet);
    for (let seed = 0; seed < 30; seed += 1) expect(answerOf(startHidden(lost, seed))).not.toBe(answerOf(lost));
  });

  it('una letra repetida o sin frase empezada no cambia nada', () => {
    const none = player();
    expect(guessLetters(none, 'a')).toBe(none);
    const s = guessLetters(startHidden(none), 'a');
    expect(guessLetters(s, 'a')).toBe(s);
  });
});

const pendingPrize = (pending: Prize, s = player()): AppState => ({
  ...s,
  games: { ...s.games, wheel: { pending } },
});
const claim: Action = { type: 'wheelClaimed', today: '2026-12-25' };

describe('La ruleta', () => {
  it('girar descuenta un giro y deja el premio pendiente', () => {
    const s = player();
    const next = act(s, { type: 'wheelSpun', seed: 3 });
    expect(next.wallet).toEqual({ ...s.wallet, spins: 0 });
    expect(next.games.wheel.pending).toEqual(spin(makeRng(3), [], content.house.catalog));
  });

  it('sin giros o con un premio sin recoger no hace nada', () => {
    const none = { ...player(), wallet: initialState().wallet };
    expect(act(none, { type: 'wheelSpun', seed: 3 })).toBe(none);
    const pending = pendingPrize({ kind: 'joker' });
    expect(act(pending, { type: 'wheelSpun', seed: 3 })).toBe(pending);
  });

  const PRIZES: [Prize, (before: AppState) => Partial<AppState>][] = [
    [{ kind: 'materials', cost: { tile: 4 } }, (s) => ({ wallet: { ...s.wallet, materials: { tile: 4 } } })],
    [{ kind: 'moves', amount: 5 }, (s) => ({ wallet: { ...s.wallet, moves: 35 } })],
    [{ kind: 'joker' }, (s) => ({ games: { ...s.games, jokerDays: ['2026-12-25'] } })],
    [{ kind: 'decor', itemId: 'rara' }, (s) => ({ house: { ...s.house, owned: ['rara'] } })],
  ];
  it.each(PRIZES)('entrega %o una sola vez', (prize, change) => {
    const before = pendingPrize(prize);
    const s = act(before, claim);
    const expected = { ...before, ...change(before) };
    expect(s).toEqual({ ...expected, games: { ...expected.games, wheel: { pending: null } } });
    expect(act(s, claim)).toBe(s);
  });
});

// Del lunes 21 de diciembre, con una lección, al viernes 25: tres días perdidos.
const studied = (jokerDays: string[]): AppState => {
  const s = player();
  return {
    ...s,
    activity: { '2026-12-21': { lessons: 1, reviews: 0, goalRewarded: true } },
    games: { ...s.games, jokerDays },
  };
};

it('al abrir la app, la racha usa los comodines de la ruleta guardados', () => {
  const open: Action = { type: 'appOpened', today: '2026-12-25', now: 0 };
  expect(act(studied([]), open).streak).toMatchObject({ current: 0, bonusUsed: 0 });
  expect(act(studied(['2026-12-21']), open).streak).toMatchObject({ current: 1, bonusUsed: 1 });
});
it('al terminar una lección, también', () => {
  const lesson: Action = { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 };
  const full = { ...content, units: testContent.units };
  let s = reduce(studied(['2026-12-21']), lesson, full);
  while (s.activeSession!.phase !== 'done') {
    const exercise = s.activeSession!.queue[s.activeSession!.cursor] ?? s.activeSession!.retry[0];
    s = reduce(s, { type: 'answered', exerciseId: exercise.id, outcome: 'correct' }, full);
  }
  s = reduce(s, { type: 'sessionFinished', today: '2026-12-25' }, full);
  expect(s.streak).toMatchObject({ current: 2, bonusUsed: 1 });
  expect(s.lastResult!.streak).toBe(2);
});

/** Esta ventana hace `action` desde `before`; la otra ya guardó `saved`. */
const merge = (saved: AppState, before: AppState, action: Action) =>
  replay(saved, action, before, act(before, action), content);

describe('con dos ventanas abiertas', () => {
  const before = start(player());
  const [first, second] = moves(level(before).board).map(([a, b]): Action => ({ type: 'matchSwapped', a, b }));

  it('la misma jugada se cobra una vez', () => {
    const saved = act(before, first);
    expect(merge(saved, before, first)).toBe(saved);
  });

  it('si la otra ventana ya movió la partida, manda lo guardado', () => {
    const saved = act(before, first);
    expect(merge(saved, before, second)).toBe(saved);
  });

  it('el mismo azar con otro tablero no es el mismo punto', () => {
    const cells = level(before).board.cells.toReversed();
    const saved = withLevel(before, { board: { ...level(before).board, cells } });
    expect(merge(saved, before, first)).toBe(saved);
  });

  it('si la otra ventana no tocó la partida, la jugada se rehace y se cobra una vez', () => {
    const saved = act(before, { type: 'settingsChanged', patch: { listen: false } });
    const merged = merge(saved, before, first);
    expect(merged.wallet.moves).toBe(29);
    expect(level(merged)).toEqual(level(act(before, first)));
    expect(merged.settings.listen).toBe(false);
  });

  it('una jugada que ganó no se paga otra vez sobre la que ya pagó la otra', () => {
    const near = aboutToWin(before);
    const action = swapAction(near);
    const saved = act(near, action);
    expect(merge(saved, near, action)).toBe(saved);
  });

  it('dos empiezos de nivel dejan el que ya estaba guardado', () => {
    const fresh = player();
    const saved = start(fresh, 2);
    expect(merge(saved, fresh, { type: 'matchStarted', seed: 1 })).toBe(saved);
  });

  it('la respuesta a una pregunta no cobra la de otra', () => {
    const asked = won();
    const other = { ...asked.games.match.quiz!, itemId: 'otra' };
    const saved = { ...asked, games: { ...asked.games, match: { ...asked.games.match, level: 3, quiz: other } } };
    const right: Action = { type: 'matchAnswered', correct: true };
    expect(merge(saved, asked, right)).toBe(saved);
    // La misma pregunta, todavía sin responder en lo guardado, sí se paga.
    expect(merge(asked, asked, right).wallet.materials.paint).toBe(8);
  });

  it('la frase se cobra una vez y una letra solo se rehace sobre la misma partida', () => {
    const fresh = player();
    const startIt: Action = { type: 'hiddenStarted', seed: 1 };
    const saved = startHidden(fresh);
    expect(merge(saved, fresh, startIt)).toBe(saved);
    // La otra ventana probó otra letra: manda lo guardado.
    const guessed = guessLetters(saved, 'z');
    expect(merge(guessed, saved, { type: 'hiddenGuessed', letter: 'a' })).toBe(guessed);
    // Probó lo mismo: no hay nada que rehacer.
    expect(merge(guessed, saved, { type: 'hiddenGuessed', letter: 'z' })).toBe(guessed);
    // No tocó la frase: la letra se rehace.
    const other = act(saved, { type: 'settingsChanged', patch: { listen: false } });
    expect(merge(other, saved, { type: 'hiddenGuessed', letter: 'a' }).games.hidden.active!.guessed).toEqual(['a']);
  });

  it('un giro y su premio se cobran y se pagan una vez', () => {
    const fresh = player();
    const spun: Action = { type: 'wheelSpun', seed: 3 };
    const saved = act(fresh, { type: 'wheelSpun', seed: 4 });
    expect(merge(saved, fresh, spun)).toBe(saved);
    const joker = pendingPrize({ kind: 'joker' });
    const claimed = act(joker, claim);
    expect(merge(claimed, joker, claim)).toBe(claimed);
  });

  it('recoger en una ventana atrasada no cobra un premio que ella no vio', () => {
    const shown = pendingPrize({ kind: 'materials', cost: { tile: 4 } });
    // La otra ventana recogió ese premio, giró de nuevo y le salió otro.
    const saved = pendingPrize({ kind: 'materials', cost: { paint: 4 } });
    expect(merge(saved, shown, claim)).toBe(saved);
    // El mismo premio, todavía sin recoger en lo guardado, sí se paga.
    expect(merge(structuredClone(shown), shown, claim).wallet.materials).toEqual({ tile: 4 });
  });
});
