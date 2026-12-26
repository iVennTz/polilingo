// La economía del circuito: 200 días de una lección diaria, con las funciones reales de premio, giro y compra.
import { describe, expect, it } from 'vitest';
import { reduce, type Action } from '../app/reducer';
import { loadContent } from '../content/load';
import { hiddenReward } from '../games/hidden/hidden';
import { adjacentPairs, previewSwap } from '../games/match/board';
import { goalTarget, levelFor, levelReward, quizReward, startLevel } from '../games/match/levels';
import { initialState, type AppState } from '../storage/state';
import { BALANCE } from './balance';
import { MATERIALS, type Cost } from './materials';
import { emptyWallet, rewardGoal, rewardLesson, rewardMaterials } from './rewards';
import { makeRng } from './rng';

// Medidos con `npm run games:sim` (60 niveles, 200 partidas cada uno). Si cambian las reglas, se vuelven a medir.
const WIN_RATE = 0.763;
const MOVES_PER_LEVEL = 15.6;
const DONE_WHEN_LOST = 0.846;
const DAYS = 200;
const SEEDS = [1, 2, 3, 4, 5];
const TODAY = '2026-12-25';

const content = loadContent();
const buyable = content.house.catalog.filter((item) => !item.rare);
const total = (amounts: Cost) => MATERIALS.reduce((sum, material) => sum + (amounts[material] ?? 0), 0);
const cheapestFirst = buyable.toSorted((a, b) => total(a.cost) - total(b.cost));
const act = (s: AppState, action: Action) => reduce(s, action, content);

/**
 * Una lección al día con meta de una, sin lecciones perfectas ni repasos: se gira, se gastan los movimientos en un solo
 * juego (los niveles que alcancen, respondiendo bien la pregunta, o frases escondidas, ganándolas todas) y se compra
 * siempre lo más barato que alcance.
 */
function simulate(seed: number, game: 'match' | 'hidden') {
  const rng = makeRng(seed);
  let state = initialState();
  let level = 1;
  let solved = 0;
  let earned = 0;
  let studyMoves = 0;
  let wheelMoves = 0;
  for (let day = 0; day < DAYS; day += 1) {
    const had = total(state.wallet.materials);
    const studied = rewardGoal(rewardLesson(state.wallet, false));
    studyMoves += studied.moves - state.wallet.moves;
    state = act({ ...state, wallet: studied }, { type: 'wheelSpun', seed: rng.int(2 ** 31) });
    const spun = state.wallet.moves;
    state = act(state, { type: 'wheelClaimed', today: TODAY });
    wheelMoves += state.wallet.moves - spun;

    if (game === 'hidden') {
      while (state.wallet.moves >= BALANCE.hiddenCost) {
        const spent = { ...state.wallet, moves: state.wallet.moves - BALANCE.hiddenCost };
        state = { ...state, wallet: rewardMaterials(spent, hiddenReward(solved)) };
        solved += 1;
      }
    } else {
      while (state.wallet.moves >= MOVES_PER_LEVEL) {
        const won = rng.next() < WIN_RATE;
        const progress = levelFor(level).goals.map((goal) => goalTarget(goal) * (won ? 1 : DONE_WHEN_LOST));
        const spent = { ...state.wallet, moves: state.wallet.moves - MOVES_PER_LEVEL };
        let wallet = rewardMaterials(spent, levelReward(level, won, progress));
        if (won) {
          wallet = rewardMaterials(wallet, quizReward(level));
          level += 1;
        }
        state = { ...state, wallet };
      }
    }
    earned += total(state.wallet.materials) - had;

    // Comprar solo quita materiales: una pasada de lo más barato a lo más caro compra todo lo que alcance.
    for (const item of cheapestFirst) state = act(state, { type: 'decorBought', itemId: item.id });
  }
  const share = buyable.filter((item) => state.house.owned.includes(item.id)).length / buyable.length;
  return { earned, share, studyMoves, wheelMoves };
}

const runs = (['match', 'hidden'] as const).flatMap((game) =>
  SEEDS.map((seed) => ({ game, seed, ...simulate(seed, game) })),
);

describe('la economía del circuito', () => {
  it('una lección paga entre 40 % y 60 % de las jugadas de un nivel inicial', () => {
    const share = rewardLesson(emptyWallet, false).moves / levelFor(1).moves;
    expect(share).toBeGreaterThanOrEqual(0.4);
    expect(share).toBeLessThanOrEqual(0.6);
  });

  it.each(runs)(
    'jugando $game, con la semilla $seed, a los 200 días compró entre 60 % y 90 % de lo comprable',
    ({ share }) => {
      expect(share).toBeGreaterThanOrEqual(0.6);
      expect(share).toBeLessThanOrEqual(0.9);
    },
  );

  it.each(runs)(
    'jugando $game, con la semilla $seed, ningún objeto cuesta más de lo que se junta en 10 días',
    ({ earned }) => {
      const tenDays = (earned / DAYS) * 10;
      for (const { id, cost } of buyable) expect(total(cost), id).toBeLessThanOrEqual(tenDays);
    },
  );

  it('la ruleta entrega menos del 15 % de los movimientos', () => {
    const wheel = runs.reduce((sum, run) => sum + run.wheelMoves, 0);
    const study = runs.reduce((sum, run) => sum + run.studyMoves, 0);
    expect(wheel).toBeGreaterThan(0);
    expect(wheel / (wheel + study)).toBeLessThan(0.15);
  });
});

// Las que suben movimientos porque son estudiar, o porque reemplazan el estado entero.
type Study = 'sessionFinished' | 'stageTestFinished' | 'imported';

/** Cada acción del reductor, con un estado en que hace algo. Una acción nueva sin su caso no pasa el chequeo de tipos. */
function samples(): Record<Exclude<Action['type'], Study>, [AppState, Action]> {
  const { plan, map, catalog } = content.house;
  const base = initialState();
  const [unit] = content.units;
  const memory: AppState['memory'] = Object.fromEntries(
    unit.words.map(({ id }) => [
      id,
      {
        itemId: id,
        due: TODAY,
        last: '2026-12-24',
        stability: 2,
        stabilityFast: 2,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        failed: false,
      },
    ]),
  );
  const rich: AppState = {
    ...base,
    memory,
    wallet: {
      points: 0,
      moves: 40,
      spins: 2,
      materials: { paint: 500, wood: 500, fabric: 500, plant: 500, tile: 500 },
    },
  };
  const lesson: Action = { type: 'lessonStarted', lessonId: unit.lessons[0].id, seed: 1, now: 0 };
  const studying = act(rich, lesson);

  const [furnitureId, unitId] = Object.entries(map.furniture).find(
    ([id]) => plan.furniture.find((f) => f.id === id)?.roomId === map.startRoom,
  )!;
  const unitDone: AppState = { ...rich, events: [{ type: 'unitCompleted', unitId, day: TODAY, seq: 1 }] };
  const slot = plan.slots[0];
  const item = catalog.find(({ kind, rare }) => kind === slot.kind && !rare)!;
  const buy: Action = { type: 'decorBought', itemId: item.id };

  // Una partida a una jugada válida de ganar: el caso en que más se paga.
  const active = startLevel(1, 1);
  const goals = [{ kind: 'score' as const, points: 10 }];
  const playing: AppState = {
    ...rich,
    games: { ...rich.games, match: { ...rich.games.match, active: { ...active, level: { ...active.level, goals } } } },
  };
  const [a, b] = adjacentPairs(active.board).find((pair) => previewSwap(active.board, ...pair))!;
  const swap: Action = { type: 'matchSwapped', a, b };
  const guessing = act(rich, { type: 'hiddenStarted', seed: 1 });
  const letter = guessing.games.hidden.active!.answer[0].toLowerCase();

  return {
    appOpened: [studying, { type: 'appOpened', today: TODAY, now: 30 * 24 * 3_600_000 }],
    lessonStarted: [rich, lesson],
    reviewStarted: [rich, { type: 'reviewStarted', seed: 1, now: 0, today: TODAY }],
    answered: [studying, { type: 'answered', exerciseId: studying.activeSession!.queue[0].id, outcome: 'correct' }],
    stageTestStarted: [rich, { type: 'stageTestStarted', stage: 1, mode: 'stageTest', seed: 1, now: 0 }],
    sessionAbandoned: [studying, { type: 'sessionAbandoned' }],
    voicePaused: [rich, { type: 'voicePaused', until: 1000 }],
    settingsChanged: [rich, { type: 'settingsChanged', patch: { dailyGoal: 2 } }],
    backupExported: [rich, { type: 'backupExported', today: TODAY }],
    boxOpened: [unitDone, { type: 'boxOpened', furnitureId }],
    decorBought: [rich, buy],
    decorPlaced: [act(rich, buy), { type: 'decorPlaced', slotId: slot.id, itemId: item.id }],
    houseModeChanged: [rich, { type: 'houseModeChanged', mode: 'list' }],
    matchStarted: [rich, { type: 'matchStarted', seed: 1 }],
    matchSwapped: [playing, swap],
    matchAnswered: [act(playing, swap), { type: 'matchAnswered', correct: true }],
    hiddenStarted: [rich, { type: 'hiddenStarted', seed: 1 }],
    hiddenGuessed: [guessing, { type: 'hiddenGuessed', letter }],
    wheelSpun: [rich, { type: 'wheelSpun', seed: 1 }],
    wheelClaimed: [
      { ...rich, games: { ...rich.games, wheel: { pending: { kind: 'moves', amount: 5 } } } },
      { type: 'wheelClaimed', today: TODAY },
    ],
  };
}

it('ninguna acción fuera de estudiar, salvo recoger el premio de la ruleta, sube los movimientos', () => {
  for (const [type, [before, action]] of Object.entries(samples())) {
    const after = reduce(before, action, content);
    expect(action.type, type).toBe(type);
    expect(after, `${type} no hizo nada`).not.toBe(before);
    if (type === 'wheelClaimed') expect(after.wallet.moves).toBe(before.wallet.moves + 5);
    else expect(after.wallet.moves, type).toBeLessThanOrEqual(before.wallet.moves);
  }
});
