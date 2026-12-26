// El catálogo de decoración (content/catalog.json), comprarlo y ponerlo en la casa.
import { z } from 'zod';
import { MATERIALS, type Cost } from '../engine/materials';
import type { Wallet } from '../engine/rewards';
import { decorKindSchema, type DecorKind, type DecorSlot } from './schema';
import type { HouseState } from './unlocks';

export interface CatalogItem {
  id: string;
  kind: DecorKind;
  nameEs: string;
  nameIt: string;
  /** El nombre de una forma hecha en código; en los de tipo `color`, un color hex. */
  model: string;
  cost: Cost;
  /** No se compra: llega por la ruleta. */
  rare?: boolean;
}

const text = z.string().regex(/\S/);
const catalogSchema: z.ZodType<CatalogItem[]> = z.array(
  z.strictObject({
    id: text,
    kind: decorKindSchema,
    nameEs: text,
    nameIt: text,
    model: text,
    cost: z.partialRecord(z.enum(MATERIALS), z.int().positive()),
    rare: z.boolean().optional(),
  }),
);

export function parseCatalog(raw: unknown): CatalogItem[] {
  return catalogSchema.parse(raw);
}

export function buy(
  house: HouseState,
  wallet: Wallet,
  item: CatalogItem,
): { house: HouseState; wallet: Wallet } | { error: 'insufficient' | 'owned' | 'rare' } {
  if (house.owned.includes(item.id)) return { error: 'owned' };
  if (item.rare) return { error: 'rare' };
  // Un material que no está en la billetera vale 0.
  if (MATERIALS.some((material) => (wallet.materials[material] ?? 0) < (item.cost[material] ?? 0))) {
    return { error: 'insufficient' };
  }
  const materials = { ...wallet.materials };
  for (const material of MATERIALS) {
    const amount = item.cost[material];
    if (amount) materials[material] -= amount;
  }
  return { house: { ...house, owned: [...house.owned, item.id] }, wallet: { ...wallet, materials } };
}

/** Pone un objeto en un punto, o con null lo devuelve a la colección. Sin cambios devuelve el mismo objeto. */
export function place(
  house: HouseState,
  slot: DecorSlot,
  item: CatalogItem | null,
): HouseState | { error: 'not-owned' | 'wrong-kind' } {
  if (item && !house.owned.includes(item.id)) return { error: 'not-owned' };
  if (item && item.kind !== slot.kind) return { error: 'wrong-kind' };
  if (house.placed[slot.id] === item?.id) return house;
  // Un objeto está en un solo punto a la vez: sale de donde estuviera.
  const placed = Object.fromEntries(
    Object.entries(house.placed).filter(([slotId, itemId]) => slotId !== slot.id && itemId !== item?.id),
  );
  if (item) placed[slot.id] = item.id;
  return { ...house, placed };
}
