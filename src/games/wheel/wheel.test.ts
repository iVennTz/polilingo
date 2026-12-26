import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../engine/balance';
import { MATERIALS } from '../../engine/materials';
import { makeRng } from '../../engine/rng';
import { spin, type Prize, type WheelItem, type WheelWeights } from './wheel';

const catalog: WheelItem[] = [{ id: 'sofa' }, { id: 'olivo', rare: true }, { id: 'lampara', rare: true }];
const prizes = (times: number, owned: string[] = [], items = catalog, weights?: WheelWeights): Prize[] =>
  Array.from({ length: times }, (_, seed) => spin(makeRng(seed), owned, items, weights));
const only = (kind: Prize['kind']): WheelWeights => ({ materials: 0, moves: 0, joker: 0, decor: 0, [kind]: 1 });
const kinds = (list: Prize[]) => new Set(list.map((prize) => prize.kind));

describe('spin', () => {
  it('con la misma semilla da el mismo premio', () => {
    expect(prizes(50)).toEqual(prizes(50));
  });

  it('un premio con peso 0 nunca sale', () => {
    for (const kind of ['materials', 'moves', 'joker', 'decor'] as const) {
      expect([...kinds(prizes(300, [], catalog, only(kind)))]).toEqual([kind]);
    }
    const noMoves = kinds(prizes(1000, [], catalog, { ...BALANCE.wheelWeights, moves: 0 }));
    expect([...noMoves].toSorted()).toEqual(['decor', 'joker', 'materials']);
  });

  it('paga cuatro de un material sorteado, o cinco movimientos', () => {
    const paid = prizes(200, [], catalog, only('materials'));
    const costs = new Set(paid.map((prize) => JSON.stringify(prize)));
    expect([...costs].toSorted()).toEqual(
      MATERIALS.map((material) => JSON.stringify({ kind: 'materials', cost: { [material]: 4 } })).toSorted(),
    );
    expect(spin(makeRng(1), [], catalog, only('moves'))).toEqual({ kind: 'moves', amount: 5 });
    expect(spin(makeRng(1), [], catalog, only('joker'))).toEqual({ kind: 'joker' });
  });

  it('la decoración es un objeto raro que todavía no tiene', () => {
    const all = prizes(100, [], catalog, only('decor'));
    expect(new Set(all.map((prize) => prize.kind === 'decor' && prize.itemId))).toEqual(new Set(['olivo', 'lampara']));
    for (const prize of prizes(100, ['olivo'], catalog, only('decor'))) {
      expect(prize).toEqual({ kind: 'decor', itemId: 'lampara' });
    }
  });

  it('con todos los raros, o sin raros en el catálogo, da materiales', () => {
    expect([...kinds(prizes(100, ['olivo', 'lampara'], catalog, only('decor')))]).toEqual(['materials']);
    expect([...kinds(prizes(100, [], [{ id: 'sofa' }], only('decor')))]).toEqual(['materials']);
  });

  it('en 10.000 giros cada premio queda a menos de 2 puntos de su peso', () => {
    const all = prizes(10_000);
    const total = Object.values(BALANCE.wheelWeights).reduce((sum, weight) => sum + weight, 0);
    for (const [kind, weight] of Object.entries(BALANCE.wheelWeights)) {
      const share = (all.filter((prize) => prize.kind === kind).length / all.length) * 100;
      expect(Math.abs(share - (weight / total) * 100), kind).toBeLessThan(2);
    }
  });
});
