import { describe, expect, test } from 'vitest';
import rawMap from '../../content/casa-map.json';
import rawPlan from '../../content/casa.json';
import { makeHouse } from '../test/fixtures';
import { insidePoint } from './geometry';
import { navGraph, pathBetween } from './nav';
import { between, contains } from './polygon';
import { parseHouseMap, parseHousePlan, type HousePlan, type Room, type Vec2 } from './schema';

const all = (plan: HousePlan) => Object.fromEntries(plan.rooms.map((room) => [room.id, true]));

/** Si cada tramo del camino va por dentro de algún lugar abierto. */
function staysInside(plan: HousePlan, path: Vec2[], open: Record<string, boolean>): boolean {
  const shapes = plan.rooms.filter((room) => open[room.id]).map((room) => room.polygon);
  return path
    .slice(1)
    .every((point, i) =>
      Array.from({ length: 101 }, (_, k) => between(path[i], point, k / 100)).every((p) =>
        shapes.some((shape) => contains(shape, p)),
      ),
    );
}

const room = (id: string, ...pairs: [number, number][]): Room => ({
  id,
  nameEs: id,
  nameIt: id,
  polygon: pairs.map(([x, z]) => ({ x, z })),
});

const ellWall = (id: string, a: Vec2, b: Vec2) => ({ id, a, b, height: 2.4, thickness: 0.1 });
const ellDoor = (id: string, wallId: string, to: string) => ({
  id,
  wallId,
  kind: 'door' as const,
  offset: 0.6,
  width: 0.8,
  height: 2,
  sill: 0,
  connects: ['l', to] as [string, string],
});
/** Un lugar en L con un lugar al final de cada brazo: la recta entre las dos puertas se sale de la L. */
function ell(): HousePlan {
  return {
    version: 1,
    provisional: true,
    walls: [ellWall('abajo', { x: 0, z: 6 }, { x: 2, z: 6 }), ellWall('lado', { x: 6, z: 0 }, { x: 6, z: 2 })],
    openings: [ellDoor('puerta-b', 'abajo', 'b'), ellDoor('puerta-c', 'lado', 'c')],
    rooms: [
      room('l', [0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]),
      room('b', [0, 6], [2, 6], [2, 8], [0, 8]),
      room('c', [6, 0], [8, 0], [8, 2], [6, 2]),
    ],
    furniture: [],
    slots: [],
  };
}

test('el grafo tiene un punto por lugar y un paso por puerta, en su centro', () => {
  expect(navGraph(makeHouse().plan)).toEqual({
    nodes: [
      { roomId: 'tmp-entrada', at: { x: 1, z: 1.5 } },
      { roomId: 'tmp-sala', at: { x: 3.5, z: 1.5 } },
    ],
    edges: [{ rooms: ['tmp-entrada', 'tmp-sala'], door: { x: 2, z: 1.45 } }],
  });
});

describe('el camino', () => {
  const { plan } = makeHouse();

  test('pasa por el centro de la puerta, en los dos sentidos', () => {
    const there = [
      { x: 1, z: 1.5 },
      { x: 2, z: 1.45 },
      { x: 3.5, z: 1.5 },
    ];
    expect(pathBetween(plan, 'tmp-entrada', 'tmp-sala', all(plan))).toEqual(there);
    expect(pathBetween(plan, 'tmp-sala', 'tmp-entrada', all(plan))).toEqual(there.toReversed());
  });

  test('de un lugar a sí mismo es un punto', () => {
    expect(pathBetween(plan, 'tmp-sala', 'tmp-sala', all(plan))).toEqual([{ x: 3.5, z: 1.5 }]);
  });

  test('no hay camino hacia ni desde un lugar cerrado o que no existe', () => {
    const open = { 'tmp-entrada': true, 'tmp-sala': false };
    expect(pathBetween(plan, 'tmp-entrada', 'tmp-sala', open)).toBeNull();
    expect(pathBetween(plan, 'tmp-sala', 'tmp-entrada', open)).toBeNull();
    expect(pathBetween(plan, 'tmp-sala', 'tmp-sala', open)).toBeNull();
    expect(pathBetween(plan, 'tmp-entrada', 'tmp-nada', { ...open, 'tmp-nada': true })).toBeNull();
  });

  test('sin puertas no hay camino, aunque los dos estén abiertos', () => {
    const closed = { ...plan, openings: [] };
    expect(pathBetween(closed, 'tmp-entrada', 'tmp-sala', all(plan))).toBeNull();
  });

  test('no atraviesa un lugar cerrado', () => {
    const house = ell();
    expect(pathBetween(house, 'b', 'c', { b: true, l: false, c: true })).toBeNull();
  });

  test('dentro de un lugar en L rodea el rincón en vez de salirse', () => {
    const house = ell();
    const path = pathBetween(house, 'b', 'c', all(house))!;
    const doors = navGraph(house).edges.map((edge) => edge.door);
    expect(path[0]).toEqual(insidePoint(house.rooms[1].polygon));
    expect(path.at(-1)).toEqual(insidePoint(house.rooms[2].polygon));
    for (const door of doors) expect(path).toContainEqual(door);
    expect(staysInside(house, path, all(house))).toBe(true);
    expect(path.length).toBeGreaterThan(4);
  });
});

const content = parseHousePlan(rawPlan);

// En este plano todas las puertas dan al recibidor: ningún lugar se abre antes que su acceso.
test('en el plano de content/, cada lugar tiene camino desde la entrada al abrirse', () => {
  const plan = content;
  const map = parseHouseMap(rawMap);
  const open: Record<string, boolean> = { [map.startRoom]: true };
  for (const [roomId] of Object.entries(map.rooms).toSorted((a, b) => a[1] - b[1])) {
    open[roomId] = true;
    const path = pathBetween(plan, map.startRoom, roomId, open);
    expect(path, roomId).not.toBeNull();
    expect(staysInside(plan, path!, open), roomId).toBe(true);
  }
});
