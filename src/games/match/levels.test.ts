import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../engine/balance';
import { makeRng } from '../../engine/rng';
import { adjacentPairs, trySwap, type Goal, type Level } from './board';
import { bestMove, playLevel } from './bot';
import { levelFor, levelReward, playSwap, startLevel, type SavedLevel } from './levels';
import { stuckBoard, validMoves } from './testing';

const target = (goal: Goal) => (goal.kind === 'collect' ? goal.count : goal.points);

/** Una partida del nivel 1 con otros objetivos. */
const withGoals = (goals: Goal[], movesLeft = 20): SavedLevel => {
  const saved = startLevel(1, 5);
  const level: Level = { ...saved.level, goals };
  return { ...saved, level, movesLeft, progress: goals.map(() => 0) };
};
const playFirst = (saved: SavedLevel) => playSwap(saved, ...validMoves(saved.board)[0]);

/** La partida después de `turns` jugadas, siempre la primera que haya. */
const play = (saved: SavedLevel, turns: number) => {
  let current = saved;
  for (let turn = 0; turn < turns; turn += 1) current = playFirst(current).saved;
  return current;
};

describe('levelFor', () => {
  it.each([1, 60, 61, 1000])('el nivel %i es estable y válido', (n) => {
    const level = levelFor(n);
    expect(levelFor(n)).toEqual(level);
    expect(level).toMatchObject({ id: n, cols: 7, rows: 8, moves: BALANCE.levelMoves });
    expect(new Set(level.pieces).size).toBe(level.pieces.length);
    expect(level.goals.length).toBeGreaterThan(0);
    for (const goal of level.goals) {
      expect(Number.isInteger(target(goal)) && target(goal) > 0).toBe(true);
      if (goal.kind === 'collect') expect(level.pieces).toContain(goal.piece);
    }
  });

  it('los diez primeros usan cinco piezas y los siguientes, seis; los objetivos, solo las de su tablero', () => {
    for (let n = 1; n <= 80; n += 1) {
      const { pieces, goals } = levelFor(n);
      expect(pieces).toHaveLength(n <= 10 ? 5 : 6);
      for (const goal of goals) if (goal.kind === 'collect') expect(pieces).toContain(goal.piece);
    }
  });

  it('desde el 60 la dificultad es pareja', () => {
    for (const n of [60, 61, 62, 63]) {
      expect(levelFor(n + 400).goals.map(target)).toEqual(levelFor(n).goals.map(target));
    }
  });
});

describe('startLevel', () => {
  it('parte con todas las jugadas, sin progreso, y depende de la semilla', () => {
    const saved = startLevel(3, 9);
    expect(saved).toMatchObject({ level: levelFor(3), movesLeft: BALANCE.levelMoves, score: 0 });
    expect(saved.progress).toEqual(saved.level.goals.map(() => 0));
    expect(startLevel(3, 9)).toEqual(saved);
    expect(startLevel(3, 10).board).not.toEqual(saved.board);
  });
});

describe('playSwap', () => {
  it('descuenta una jugada solo si es válida', () => {
    const saved = startLevel(1, 5);
    const invalid = playSwap(saved, { col: 0, row: 0 }, { col: 5, row: 5 });
    expect(invalid.saved).toBe(saved);
    expect(invalid).toMatchObject({ outcome: 'playing', result: { valid: false } });
    const turn = playFirst(saved);
    expect(turn.saved).toMatchObject({ movesLeft: saved.movesLeft - 1, score: turn.result.score });
    expect(turn.saved.board).toBe(turn.result.board);
    expect(turn.saved.rngState).not.toBe(saved.rngState);
  });

  it('el progreso cuenta lo limpiado y no pasa de su meta', () => {
    const goals: Goal[] = [
      { kind: 'score', points: 10 },
      { kind: 'score', points: 100_000 },
    ];
    const turn = playFirst(withGoals(goals));
    expect(turn.saved.progress).toEqual([10, turn.result.score]);
    const piece = turn.saved.level.pieces.find((p) => turn.result.cleared[p])!;
    const collected = playFirst(withGoals([{ kind: 'collect', piece, count: 1000 }]));
    expect(collected.saved.progress).toEqual([turn.result.cleared[piece]]);
  });

  it('cumplir los objetivos en la última jugada es ganar', () => {
    expect(playFirst(withGoals([{ kind: 'score', points: 30 }], 1))).toMatchObject({
      outcome: 'won',
      saved: { movesLeft: 0, progress: [30] },
    });
  });

  it('sin jugadas y sin cumplir se pierde, y ya no se juega más', () => {
    const turn = playFirst(withGoals([{ kind: 'score', points: 100_000 }], 1));
    expect(turn.outcome).toBe('lost');
    const after = playFirst(turn.saved);
    expect(after.saved).toBe(turn.saved);
    expect(after).toMatchObject({ outcome: 'lost', result: { valid: false, steps: [] } });
  });

  it('guardar y retomar desde rngState da lo mismo que seguir de largo', () => {
    const resumed: SavedLevel = JSON.parse(JSON.stringify(play(startLevel(12, 3), 4)));
    expect(play(resumed, 4)).toEqual(play(startLevel(12, 3), 8));
  });
});

describe('levelReward', () => {
  it('ganado paga 6 del material del nivel y 4 del siguiente', () => {
    expect(levelReward(1, true, [])).toEqual({ paint: 6, wood: 4 });
    expect(levelReward(5, true, [])).toEqual({ tile: 6, paint: 4 });
    expect(levelReward(7, true, [])).toEqual({ wood: 6, fabric: 4 });
  });

  it('perdido paga en proporción a lo logrado, hacia abajo y como máximo 8', () => {
    const [goal] = levelFor(1).goals.map(target);
    expect(levelReward(1, false, [0])).toEqual({});
    expect(levelReward(1, false, [Math.ceil(goal / 2)])).toEqual({ paint: 3, wood: 2 });
    expect(levelReward(1, false, [goal - 1])).toEqual({ paint: 5, wood: 3 });
    expect(levelReward(1, false, [goal])).toEqual({ paint: 5, wood: 3 });
    // Con dos objetivos cuenta el promedio.
    expect(levelReward(2, false, [levelFor(2).goals.map(target)[0], 0])).toEqual({ wood: 3, fabric: 2 });
  });

  it('nunca es negativo ni pasa de 8 si se pierde', () => {
    for (let n = 1; n <= 40; n += 1) {
      for (const part of [-1, 0, 0.3, 0.99, 1, 3]) {
        const cost = levelReward(
          n,
          false,
          levelFor(n).goals.map((goal) => Math.floor(target(goal) * part)),
        );
        const amounts = Object.values(cost);
        expect(amounts.every((amount) => amount > 0)).toBe(true);
        expect(amounts.reduce((sum, amount) => sum + amount, 0)).toBeLessThanOrEqual(8);
      }
    }
  });
});

describe('jugador automático', () => {
  it('elige una jugada válida, y ninguna si no hay', () => {
    const { board, level, progress } = startLevel(2, 4);
    const move = bestMove(board, level.goals, progress)!;
    expect(adjacentPairs(board)).toContainEqual(move);
    expect(trySwap(board, ...move, makeRng(0)).valid).toBe(true);
    expect(bestMove(stuckBoard(7, 8), level.goals, progress)).toBeNull();
  });

  it('juega un nivel hasta el final y dice cómo le fue', () => {
    const game = playLevel(1, 1);
    expect(game.movesUsed).toBeGreaterThan(0);
    expect(game.movesUsed).toBeLessThanOrEqual(BALANCE.levelMoves);
    const goals = levelFor(1).goals.map(target);
    expect(game.won).toBe(goals.every((goal, i) => game.progress[i] >= goal));
    expect(playLevel(1, 1)).toEqual(game);
  });

  // Son 200 partidas: con el computador ocupado pasan de los 5 s por defecto.
  it('gana entre 50 % y 90 % de las partidas en diez niveles repartidos', { timeout: 60_000 }, () => {
    const levels = [1, 7, 14, 20, 27, 34, 40, 47, 54, 60];
    const games = levels.flatMap((n) => Array.from({ length: 20 }, (_, i) => playLevel(n, n * 1000 + i)));
    const rate = games.filter((game) => game.won).length / games.length;
    expect(rate).toBeGreaterThanOrEqual(0.5);
    expect(rate).toBeLessThanOrEqual(0.9);
  });
});
