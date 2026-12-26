// La ruleta: un giro, un premio. El azar llega de afuera.
import { BALANCE } from '../../engine/balance';
import { MATERIALS, type Cost } from '../../engine/materials';
import type { Rng } from '../../engine/rng';
import type { CatalogItem } from '../../house/shop';

export type Prize =
  | { kind: 'materials'; cost: Cost }
  | { kind: 'moves'; amount: number }
  | { kind: 'joker' }
  | { kind: 'decor'; itemId: string };
export type WheelWeights = Record<Prize['kind'], number>;
/** Lo que la ruleta mira del catálogo de la casa. */
export type WheelItem = Pick<CatalogItem, 'id' | 'rare'>;

/** El orden de las porciones: con la misma semilla sale lo mismo aunque cambie el orden de los pesos. */
const KINDS = ['materials', 'moves', 'joker', 'decor'] as const;

function draw(rng: Rng, weights: WheelWeights): Prize['kind'] {
  let left = rng.next() * KINDS.reduce((sum, kind) => sum + weights[kind], 0);
  for (const kind of KINDS) {
    left -= weights[kind];
    if (left < 0) return kind;
  }
  return 'materials';
}

/** Un giro. La decoración es un objeto raro que no tenga; si no queda ninguno, salen materiales. */
export function spin(
  rng: Rng,
  owned: string[],
  catalog: WheelItem[],
  weights: WheelWeights = BALANCE.wheelWeights,
): Prize {
  const kind = draw(rng, weights);
  if (kind === 'moves') return { kind, amount: BALANCE.wheelMoves };
  if (kind === 'joker') return { kind };
  if (kind === 'decor') {
    const rares = catalog.filter((item) => item.rare && !owned.includes(item.id));
    if (rares.length > 0) return { kind, itemId: rares[rng.int(rares.length)].id };
  }
  return { kind: 'materials', cost: { [MATERIALS[rng.int(MATERIALS.length)]]: BALANCE.wheelMaterials } };
}
