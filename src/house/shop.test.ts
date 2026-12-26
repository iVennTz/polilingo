import { describe, expect, test } from 'vitest';
import rawCatalog from '../../content/catalog.json';
import rawPlan from '../../content/casa.json';
import { MATERIALS } from '../engine/materials';
import { emptyWallet, type Wallet } from '../engine/rewards';
import { parseHousePlan, type DecorKind, type DecorSlot } from './schema';
import { buy, parseCatalog, place, type CatalogItem } from './shop';
import { emptyHouse, type HouseState } from './unlocks';

const KINDS: DecorKind[] = ['plant', 'lamp', 'picture', 'cushion', 'color'];

const item = (id: string, change: Partial<CatalogItem> = {}): CatalogItem => ({
  id,
  kind: 'plant',
  nameEs: id,
  nameIt: id,
  model: id,
  cost: { plant: 3, tile: 1 },
  ...change,
});
const slot = (id: string, kind: DecorKind = 'plant'): DecorSlot => ({
  id,
  roomId: 'tmp-sala',
  kind,
  pos: { x: 0, z: 0 },
  y: 0,
  rotY: 0,
});
const wallet = (materials: Record<string, number>): Wallet => ({ ...emptyWallet, points: 50, materials });
const having = (...owned: string[]): HouseState => ({ ...emptyHouse, owned });

describe('comprar', () => {
  test('descuenta los materiales y agrega el objeto, sin tocar lo anterior', () => {
    const before = wallet({ plant: 5, tile: 1, wood: 2 });
    expect(buy(emptyHouse, before, item('albahaca'))).toEqual({
      house: having('albahaca'),
      wallet: wallet({ plant: 2, tile: 0, wood: 2 }),
    });
    expect(before.materials).toEqual({ plant: 5, tile: 1, wood: 2 });
    expect(emptyHouse.owned).toEqual([]);
  });

  test.each([
    ['falta cantidad', { plant: 2, tile: 9 }],
    ['un material que no está en la billetera vale 0', { plant: 9 }],
  ])('sin materiales suficientes da error: %s', (_, materials) => {
    expect(buy(emptyHouse, wallet(materials), item('albahaca'))).toEqual({ error: 'insufficient' });
  });

  test('lo que ya tiene no se cobra dos veces, y lo raro no se compra', () => {
    const rich = wallet({ plant: 9, tile: 9 });
    expect(buy(having('albahaca'), rich, item('albahaca'))).toEqual({ error: 'owned' });
    expect(buy(emptyHouse, rich, item('olivo', { rare: true, cost: {} }))).toEqual({ error: 'rare' });
    expect(buy(having('olivo'), rich, item('olivo', { rare: true, cost: {} }))).toEqual({ error: 'owned' });
    expect(rich.materials).toEqual({ plant: 9, tile: 9 });
  });
});

describe('colocar', () => {
  const basil = item('albahaca');
  const fern = item('helecho');

  test('pone en un punto algo que se tiene y es de su tipo', () => {
    const house = having('albahaca');
    expect(place(house, slot('a'), basil)).toEqual({ ...house, placed: { a: 'albahaca' } });
    expect(house.placed).toEqual({});
  });

  test('no pone lo que no se tiene ni lo de otro tipo', () => {
    expect(place(emptyHouse, slot('a'), basil)).toEqual({ error: 'not-owned' });
    expect(place(having('albahaca'), slot('a', 'lamp'), basil)).toEqual({ error: 'wrong-kind' });
  });

  test('un objeto está en un solo punto: colocarlo en otro lo mueve y reemplaza lo que había', () => {
    const house = { ...having('albahaca', 'helecho'), placed: { a: 'albahaca', b: 'helecho', viejo: 'retirado' } };
    expect(place(house, slot('b'), basil)).toMatchObject({ placed: { b: 'albahaca', viejo: 'retirado' } });
    expect(place(house, slot('b'), basil)).not.toHaveProperty('placed.a');
    expect(place(house, slot('a'), fern)).toMatchObject({ placed: { a: 'helecho' } });
  });

  test('null devuelve a la colección lo que había', () => {
    const house = { ...having('albahaca'), placed: { a: 'albahaca' } };
    expect(place(house, slot('a'), null)).toEqual(having('albahaca'));
  });

  test('sin cambios devuelve el mismo objeto', () => {
    const house = { ...having('albahaca'), placed: { a: 'albahaca' } };
    expect(place(house, slot('a'), basil)).toBe(house);
    expect(place(house, slot('b'), null)).toBe(house);
  });
});

describe('el catálogo', () => {
  test('el esquema rechaza un material que no existe, un costo que no es entero positivo y un campo que sobra', () => {
    for (const change of [{ cost: { oro: 1 } }, { cost: { wood: 0 } }, { cost: { wood: 1.5 } }, { precio: 2 }]) {
      expect(() => parseCatalog([{ ...item('a'), ...change }])).toThrow();
    }
    expect(parseCatalog([item('a', { cost: { wood: 2 } })])).toHaveLength(1);
  });

  const catalog = parseCatalog(rawCatalog);

  test('trae 40 objetos con identificadores únicos, 8 de cada tipo y 4 raros', () => {
    expect(new Set(catalog.map((entry) => entry.id)).size).toBe(40);
    expect(catalog).toHaveLength(40);
    for (const kind of KINDS)
      expect(
        catalog.filter((entry) => entry.kind === kind),
        kind,
      ).toHaveLength(8);
    expect(catalog.filter((entry) => entry.rare)).toHaveLength(4);
  });

  test('lo que se compra cuesta algún material, y lo raro no tiene precio', () => {
    for (const { id, rare, cost } of catalog) {
      const materials = Object.keys(cost);
      expect(
        materials.every((material) => MATERIALS.some((m) => m === material)),
        id,
      ).toBe(true);
      if (rare) expect(materials, id).toEqual([]);
      else expect(materials.length, id).toBeGreaterThan(0);
    }
  });

  test('los colores son de DESIGN.md y los tres de pintar están', () => {
    const colors = catalog.filter((entry) => entry.kind === 'color').map((entry) => entry.model);
    expect(colors.every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
    expect(colors).toEqual(expect.arrayContaining(['#e3a79d', '#d6a04a', '#b4573f']));
    expect(new Set(colors).size).toBe(8);
  });

  test('la casa tiene al menos un punto para cada tipo', () => {
    const { slots } = parseHousePlan(rawPlan);
    for (const kind of KINDS)
      expect(
        slots.some((entry) => entry.kind === kind),
        kind,
      ).toBe(true);
  });
});
