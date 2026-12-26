import { describe, expect, test } from 'vitest';
import rawMap from '../../content/casa-map.json';
import rawPlan from '../../content/casa.json';
import { makeHouse } from '../test/fixtures';
import {
  parseHouseMap,
  parseHousePlan,
  validateHouseMap,
  validateHousePlan,
  type HouseMap,
  type HousePlan,
} from './schema';

/** Los identificadores con problemas después de estropear el plano de prueba. */
function planProblems(change: (plan: HousePlan) => void): string[] {
  const { plan } = makeHouse();
  change(plan);
  return validateHousePlan(plan).map((issue) => issue.id);
}

function mapProblems(change: (map: HouseMap, plan: HousePlan) => void): string[] {
  const { plan, map } = makeHouse();
  change(map, plan);
  return validateHouseMap(plan, map).map((issue) => issue.id);
}

/** Una copia de la mesa 0,5 m más allá, girada. */
const withSecondPiece = (rotY: number) =>
  planProblems((plan) => plan.furniture.push({ ...plan.furniture[3], id: 'tmp-otra', pos: { x: 3.5, z: 2 }, rotY }));

/** Una copia de la mesa, de 0,8 de alto, puesta sobre ella desde la altura `y`. */
const withPieceAbove = (y: number) =>
  planProblems((plan) => plan.furniture.push({ ...plan.furniture[3], id: 'tmp-arriba', y }));

const points = (...pairs: [number, number][]) => pairs.map(([x, z]) => ({ x, z }));

describe('el plano', () => {
  test('el de dos lugares es válido y pasa el esquema sin cambios', () => {
    const { plan, map } = makeHouse();
    expect(parseHousePlan(structuredClone(plan))).toEqual(plan);
    expect(parseHouseMap(structuredClone(map))).toEqual(map);
    expect(validateHousePlan(plan)).toEqual([]);
    expect(validateHouseMap(plan, map)).toEqual([]);
  });

  test('el esquema rechaza un campo que sobra o que falta', () => {
    const { plan, map } = makeHouse();
    expect(() => parseHousePlan({ ...plan, direccion: 'x' })).toThrow();
    expect(() => parseHousePlan({ ...plan, slots: undefined })).toThrow();
    expect(() => parseHouseMap({ ...map, stageFurniture: undefined })).toThrow();
  });

  test.each([
    ['a lo largo', { offset: 2.5 }],
    ['a lo alto', { height: 2.6 }],
  ])('rechaza un vano que se sale de su muro %s', (_, change) => {
    expect(planProblems((plan) => Object.assign(plan.openings[0], change))).toEqual(['tmp-puerta']);
  });

  test('deja apilar un mueble sobre otro si no se cruzan en altura, y lo rechaza si se cruzan', () => {
    expect(withPieceAbove(0.8)).toEqual([]);
    expect(withPieceAbove(0.5)).toEqual(['tmp-arriba']);
  });

  test('una hoja solo abre hacia un lugar que la puerta conecta, y una ventana no tiene hoja', () => {
    const swing = (into: string) =>
      planProblems((plan) => (plan.openings[0].swing = { into, hinge: 'start' as const }));
    expect(swing('tmp-sala')).toEqual([]);
    expect(swing('tmp-nada')).toEqual(['tmp-puerta']);
    expect(planProblems((plan) => (plan.openings[1].closed = 'wood'))).toEqual(['tmp-ventana']);
  });

  test('rechaza dos vanos superpuestos', () => {
    const problems = planProblems((plan) => plan.openings.push({ ...plan.openings[0], id: 'tmp-otra', offset: 1.5 }));
    expect(problems).toEqual(['tmp-otra']);
  });

  test('rechaza un vano en un muro que no existe', () => {
    expect(planProblems((plan) => (plan.openings[1].wallId = 'tmp-nada'))).toEqual(['tmp-ventana']);
  });

  test('rechaza una puerta a un lugar inexistente', () => {
    const problems = planProblems((plan) => (plan.openings[0].connects = ['tmp-entrada', 'tmp-nada']));
    expect(problems).toEqual(['tmp-puerta']);
  });

  test('rechaza una puerta sin un lugar a cada lado', () => {
    // En un muro de fuera: solo la entrada toca.
    expect(planProblems((plan) => (plan.openings[0].wallId = 'tmp-m1'))).toEqual(['tmp-puerta']);
    // La sala llega hasta la mitad del vano.
    const half = planProblems((plan) => {
      plan.rooms[1].polygon = points([2, 0], [5, 0], [5, 1.5], [2, 1.5]);
      plan.furniture.length = 3;
      plan.slots = [];
    });
    expect(half).toEqual(['tmp-puerta']);
    const same = planProblems((plan) => (plan.openings[0].connects = ['tmp-sala', 'tmp-sala']));
    expect(same).toEqual(['tmp-puerta']);
  });

  test('una puerta vale también con los lugares dibujados en la cara interior del muro', () => {
    const problems = planProblems((plan) => {
      plan.rooms[0].polygon = points([0, 0], [1.95, 0], [1.95, 3], [0, 3]);
      plan.rooms[1].polygon = points([2.05, 0], [5, 0], [5, 3], [2.05, 3]);
    });
    expect(problems).toEqual([]);
  });

  test('rechaza un mueble fuera de su lugar', () => {
    expect(planProblems((plan) => (plan.furniture[0].pos.x = 1.9))).toEqual(['tmp-perchero']);
  });

  // En una U, un mueble puede tener las cuatro esquinas dentro y cruzar el hueco del medio.
  test('rechaza un mueble que cruza el hueco de un lugar con forma de U', () => {
    const problems = planProblems((plan) => {
      plan.rooms[1].polygon = points([2, 0], [5, 0], [5, 3], [4, 3], [4, 1], [3, 1], [3, 3], [2, 3]);
      plan.furniture.splice(3, 2, { ...plan.furniture[3], pos: { x: 3.5, z: 2 }, size: { w: 2, d: 0.4, h: 1 } });
      plan.slots = [];
    });
    expect(problems).toEqual(['tmp-mesa']);
  });

  test('rechaza dos muebles que se pisan al girar uno', () => {
    expect(withSecondPiece(0)).toEqual([]);
    expect(withSecondPiece(90)).toEqual(['tmp-otra']);
  });

  test.each([
    ['por el lado largo', { pos: { x: 3.5, z: 1.7 } }],
    ['por la punta, uno girado', { pos: { x: 4.1, z: 1.5 }, rotY: 90 }],
  ])('dos muebles pegados %s no se pisan', (_, change) => {
    expect(planProblems((plan) => plan.furniture.push({ ...plan.furniture[3], id: 'tmp-otra', ...change }))).toEqual(
      [],
    );
  });

  test('dos muebles en diagonal que solo comparten la caja recta no se pisan', () => {
    const problems = planProblems((plan) => {
      const long = { ...plan.furniture[3], rotY: 45, size: { w: 1.4, d: 0.1, h: 1 } };
      plan.furniture.splice(3, 2, long, { ...long, id: 'tmp-otra', pos: { x: 3.8, z: 1.8 } });
    });
    expect(problems).toEqual([]);
  });

  test.each([
    ['con menos de tres puntos', points([2, 0], [5, 0])],
    ['que se cruza', points([2, 0], [5, 3], [5, 0], [2, 3])],
    ['de área cero', points([2, 0], [3, 0], [5, 0])],
    ['que repite su primer punto', points([2, 0], [5, 0], [5, 3], [2, 3], [2, 0])],
  ])('rechaza un polígono %s', (_, polygon) => {
    const problems = planProblems((plan) => {
      plan.rooms[1].polygon = polygon;
      plan.furniture.length = 3;
      plan.slots = [];
    });
    expect(problems).toEqual(['tmp-sala']);
  });

  test('rechaza un identificador repetido', () => {
    expect(planProblems((plan) => (plan.walls[1].id = 'tmp-m1'))).toContain('tmp-m1');
    expect(planProblems((plan) => (plan.slots[0].id = 'tmp-mesa'))).toContain('tmp-mesa');
  });

  test('rechaza un punto de decoración fuera de su lugar', () => {
    expect(planProblems((plan) => (plan.slots[0].pos.x = 1))).toEqual(['tmp-d-planta']);
  });
});

describe('el mapa de la casa', () => {
  test('cada mueble se asigna exactamente una vez', () => {
    expect(mapProblems((map) => delete map.furniture['tmp-mesa'])).toEqual(['tmp-mesa']);
    expect(mapProblems((map) => (map.furniture['tmp-piano'] = 'u08'))).toEqual(['tmp-piano']);
    expect(mapProblems((map) => (map.furniture['tmp-nada'] = 'u08'))).toEqual(['tmp-nada']);
    expect(mapProblems((map) => (map.stageFurniture['tmp-nada'] = 8))).toEqual(['tmp-nada']);
  });

  test('cada lugar se asigna exactamente una vez', () => {
    expect(mapProblems((map) => delete map.rooms['tmp-sala'])).toContain('tmp-sala');
    expect(mapProblems((map) => (map.rooms['tmp-entrada'] = 2))).toContain('tmp-entrada');
    expect(mapProblems((map) => (map.rooms['tmp-nada'] = 2))).toEqual(['tmp-nada']);
    expect(mapProblems((map) => (map.startRoom = 'tmp-nada'))).toContain('tmp-nada');
  });

  test('las etapas van de 1 a 8 y las unidades de u01 a u40, una por mueble', () => {
    expect(mapProblems((map) => (map.rooms['tmp-sala'] = 9))).toContain('tmp-sala');
    expect(mapProblems((map) => (map.stageFurniture['tmp-piano'] = 0))).toContain('tmp-piano');
    expect(mapProblems((map) => (map.furniture['tmp-mesa'] = 'u41'))).toEqual(['tmp-mesa']);
    expect(mapProblems((map) => (map.furniture['tmp-mesa'] = 'mesa'))).toEqual(['tmp-mesa']);
    expect(mapProblems((map) => (map.furniture['tmp-mesa'] = 'u06'))).toEqual(['tmp-mesa']);
  });

  // Decisión 5: el lugar de la etapa N se abre al terminarla; con el mueble ahí, terminar la unidad no mostraría nada.
  test('el mueble de una unidad va en un lugar que se abre antes que su etapa', () => {
    expect(mapProblems((map) => (map.furniture['tmp-mesa'] = 'u05'))).toEqual(['tmp-mesa']);
  });

  test('la pieza de una etapa va en un lugar abierto a más tardar con ella', () => {
    expect(mapProblems((map) => (map.stageFurniture['tmp-piano'] = 1))).toEqual([]);
    expect(
      mapProblems((map) => {
        map.rooms['tmp-sala'] = 3;
        map.furniture = { 'tmp-perchero': 'u01', 'tmp-banca': 'u02', 'tmp-zapatero': 'u06', 'tmp-mesa': 'u16' };
        map.stageFurniture['tmp-piano'] = 2;
      }),
    ).toEqual(['tmp-piano']);
  });
});

describe('los archivos de content/', () => {
  const plan = parseHousePlan(rawPlan);
  const map = parseHouseMap(rawMap);
  const units = Array.from({ length: 40 }, (_, i) => `u${String(i + 1).padStart(2, '0')}`);

  test('no dan ningún problema', () => {
    expect(validateHousePlan(plan)).toEqual([]);
    expect(validateHouseMap(plan, map)).toEqual([]);
  });

  test('toda puerta declarada entre otros dos lugares se rechaza', () => {
    const rooms = plan.rooms.map((room) => room.id);
    const pairs = rooms.flatMap((one, i) => rooms.slice(i + 1).map((two): [string, string] => [one, two]));
    const accepted = plan.openings.flatMap(({ id, connects }, i) => {
      if (!connects) return [];
      return pairs
        .filter((pair) => !pair.every((room) => connects.includes(room)))
        .filter((pair) => {
          const changed = structuredClone({ ...plan, furniture: [], slots: [] });
          changed.openings[i].connects = pair;
          return validateHousePlan(changed).length === 0;
        })
        .map((pair) => `${id}: ${pair.join(' y ')}`);
    });
    expect(accepted).toEqual([]);
  });

  // El plano real trae `provisional: false` e identificadores propios.
  test.runIf(plan.provisional)('el plano provisional solo usa identificadores que empiezan con tmp-', () => {
    const parts = [...plan.walls, ...plan.openings, ...plan.rooms, ...plan.furniture, ...plan.slots];
    expect(parts.map((part) => part.id).filter((id) => !id.startsWith('tmp-'))).toEqual([]);
  });

  test('hay un mueble por unidad y una pieza por cada etapa sin lugar propio', () => {
    expect(Object.values(map.furniture).toSorted()).toEqual(units);
    const withoutRoom = [1, 2, 3, 4, 5, 6, 7, 8].filter((stage) => !Object.values(map.rooms).includes(stage));
    expect(Object.values(map.stageFurniture).toSorted((a, b) => a - b)).toEqual(withoutRoom);
    expect(plan.furniture).toHaveLength(units.length + withoutRoom.length);
  });

  test('cada lugar tiene dos o más puntos de decoración', () => {
    for (const room of plan.rooms) {
      expect(plan.slots.filter((slot) => slot.roomId === room.id).length, room.id).toBeGreaterThanOrEqual(2);
    }
  });
});
