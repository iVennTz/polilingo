import { describe, expect, test } from 'vitest';
import rawPlan from '../../content/casa.json';
import { makeHouse } from '../test/fixtures';
import { boxBases, cutaway, houseGeometry, insidePoint, type Box } from './geometry';
import { contains } from './polygon';
import { parseHousePlan, type Furniture, type HousePlan, type Opening, type Vec2, type Wall } from './schema';

const points = (...pairs: [number, number][]) => pairs.map(([x, z]) => ({ x, z }));
const vain = (offset: number, width: number, height: number, sill: number): Opening => ({
  id: `tmp-vano-${offset}`,
  wallId: 'tmp-muro',
  kind: sill > 0 ? 'window' : 'door',
  offset,
  width,
  height,
  sill,
});

/** Un solo muro de 4 m de largo, 2,4 de alto y 0,1 de espesor, desde (1, 1) hacia +x. */
function boxes(...openings: Opening[]) {
  const wall = { id: 'tmp-muro', a: { x: 1, z: 1 }, b: { x: 5, z: 1 }, height: 2.4, thickness: 0.1 };
  return houseGeometry({ ...makeHouse().plan, walls: [wall], openings }).walls;
}

const volume = (list: { size: { w: number; h: number; d: number } }[]) =>
  list.reduce((sum, { size }) => sum + size.w * size.h * size.d, 0);

function expectedVolume(plan: HousePlan): number {
  return plan.walls.reduce((sum, wall) => {
    const length = Math.hypot(wall.b.x - wall.a.x, wall.b.z - wall.a.z);
    const holes = plan.openings.filter((o) => o.wallId === wall.id).reduce((h, o) => h + o.width * o.height, 0);
    return sum + (length * wall.height - holes) * wall.thickness;
  }, 0);
}

describe('los muros', () => {
  test('sin vanos son una caja en el medio del muro', () => {
    expect(boxes()).toEqual([
      { wallId: 'tmp-muro', part: 'wall', center: { x: 3, y: 1.2, z: 1 }, size: { w: 4, h: 2.4, d: 0.1 }, rotY: 0 },
    ]);
  });

  test('con una puerta son tres cajas y con una ventana, cuatro', () => {
    expect(boxes(vain(1, 1, 2, 0)).map((box) => box.part)).toEqual(['wall', 'lintel', 'wall']);
    expect(boxes(vain(1, 1, 1, 0.9)).map((box) => box.part)).toEqual(['wall', 'sill', 'lintel', 'wall']);
  });

  test('una puerta pegada a la esquina no deja cajas de ancho cero', () => {
    for (const offset of [0, 3]) {
      const list = boxes(vain(offset, 1, 2, 0));
      expect(list).toHaveLength(2);
      expect(list.every((box) => box.size.w > 0.5)).toBe(true);
    }
  });

  test('los vanos se ordenan por su distancia, vengan como vengan', () => {
    const list = boxes(vain(2.5, 1, 2, 0), vain(0.5, 1, 2, 0));
    expect(list.map((box) => box.center.x)).toEqual([1.25, 2, 3, 4, 4.75]);
  });

  test('un muro que va en z gira sus cajas', () => {
    const { walls } = houseGeometry(makeHouse().plan);
    const middle = walls.filter((box) => box.wallId === 'tmp-m7');
    expect(middle.map((box) => box.rotY)).toEqual([-90, -90, -90]);
    expect(middle[0].center).toEqual({ x: 2, y: 1.2, z: 0.5 });
  });

  test.each([
    ['de prueba', makeHouse().plan],
    ['de content/', parseHousePlan(rawPlan)],
  ])('en el plano %s, el volumen es el de los muros menos sus vanos', (_, plan) => {
    expect(volume(houseGeometry(plan).walls)).toBeCloseTo(expectedVolume(plan), 8);
  });
});

const round = (n: number) => Math.round(n * 1000) / 1000;

const wall = (id: string, ax: number, az: number, bx: number, bz: number, thickness = 0.1): Wall => ({
  id,
  a: { x: ax, z: az },
  b: { x: bx, z: bz },
  height: 2.4,
  thickness,
});
const cornered = (walls: Wall[], openings: Opening[] = []) =>
  houseGeometry({ ...makeHouse().plan, walls, openings }).walls;

/** Si un punto del piso cae dentro de alguna caja de muro. */
const covered = (list: Box[], { x, z }: Vec2) =>
  list.some(({ center, size, rotY }) => {
    const angle = (rotY * Math.PI) / 180;
    const [dx, dz] = [x - center.x, z - center.z];
    const along = dx * Math.cos(angle) - dz * Math.sin(angle);
    const across = dx * Math.sin(angle) + dz * Math.cos(angle);
    return Math.abs(along) <= size.w / 2 + 1e-9 && Math.abs(across) <= size.d / 2 + 1e-9;
  });

/** De cada caja, de dónde a dónde llega en x y en z. Solo vale para muros rectos. */
const spans = (list: Box[]) =>
  list.map(({ wallId, part, center, size, rotY }) => {
    const flat = rotY % 180 === 0;
    const [w, d] = flat ? [size.w, size.d] : [size.d, size.w];
    return [
      wallId,
      part,
      round(center.x - w / 2),
      round(center.x + w / 2),
      round(center.z - d / 2),
      round(center.z + d / 2),
    ];
  });

const widths = (list: Box[]) => list.map((box) => round(box.size.w));
/** Un muro de 2 m que sale de (x, 0), girado `degrees` desde +x. */
const turned = (id: string, x: number, degrees: number) => {
  const angle = (degrees * Math.PI) / 180;
  return wall(id, x, 0, x + 2 * Math.cos(angle), 2 * Math.sin(angle));
};

describe('las esquinas', () => {
  test('un muro se alarga y el otro se acorta: el rincón se llena una sola vez', () => {
    const list = cornered([wall('tmp-este', 0, 0, 2, 0), wall('tmp-sur', 0, 0, 0, 3)]);
    expect(spans(list)).toEqual([
      ['tmp-este', 'wall', -0.05, 2, -0.05, 0.05],
      ['tmp-sur', 'wall', -0.05, 0.05, 0.05, 3],
    ]);
  });

  test('da igual por qué punta se junten, y cada uno usa el espesor del otro', () => {
    const list = cornered([wall('tmp-a', 0, 0, 2, 0, 0.2), wall('tmp-b', 2, 3, 2, 0, 0.1)]);
    expect(spans(list)).toEqual([
      ['tmp-a', 'wall', 0, 2.05, -0.1, 0.1],
      ['tmp-b', 'wall', 1.95, 2.05, 0.1, 3],
    ]);
  });

  test('donde un muro sigue de largo no hay rincón que llenar', () => {
    const through = [wall('tmp-a', 0, 0, 2, 0), wall('tmp-b', 2, 0, 5, 0), wall('tmp-c', 2, 0, 2, 3)];
    expect(cornered(through).map((box) => box.size.w)).toEqual([2, 3, 3]);
    const middle = [wall('tmp-a', 0, 0, 4, 0), wall('tmp-b', 2, 0, 2, 3)];
    expect(cornered(middle).map((box) => box.size.w)).toEqual([4, 3]);
  });

  test('una puerta pegada al rincón no lo destapa', () => {
    const door = { ...vain(0, 1, 2, 0), wallId: 'tmp-a' };
    const list = cornered([wall('tmp-a', 0, 0, 2, 0), wall('tmp-b', 0, 0, 0, 3)], [door]);
    expect(covered(list, { x: -0.025, z: -0.025 })).toBe(true);
  });

  test('en un rincón oblicuo las dos caras de afuera se encuentran', () => {
    // 135 grados entre los muros: las caras de afuera (z = -0.05 y su simétrica) se cruzan en x = -0,0207.
    const list = cornered([wall('tmp-a', 0, 0, 2, 0), wall('tmp-b', 0, 0, -2, 2)]);
    expect(covered(list, { x: -0.02, z: -0.049 })).toBe(true);
  });

  test.each([0.01, 0.001])('casi en línea (desvío de %s m en 2 m), ningún muro se alarga ni se acorta', (off) => {
    const list = cornered([wall('tmp-a', 0, 0, 2, 0, 0.2), wall('tmp-b', 2, 0, 4, off)]);
    expect(widths(list)).toEqual([2, 2]);
  });

  test('el palo de una T sobre dos muros casi en línea llega hasta el eje', () => {
    const bar = [wall('tmp-a', 0, 0, 2, 0, 0.2), wall('tmp-b', 2, 0, 4, 0.01)];
    expect(widths(cornered([...bar, wall('tmp-c', 2, 0, 2, 3)]))).toEqual([2, 2, 3]);
  });

  test('en un ángulo de 5 grados ningún muro sobresale más de dos espesores', () => {
    expect(widths(cornered([wall('tmp-a', 0, 0, 2, 0), turned('tmp-b', 0, 5)]))).toEqual([2.2, 2.2]);
  });

  test('el tope es con el espesor mayor, y en un rincón oblicuo ningún muro se acorta', () => {
    expect(widths(cornered([wall('tmp-a', 0, 0, 2, 0, 0.2), turned('tmp-b', 2, 5)]))).toEqual([2, 2.4]);
  });

  test('el rincón es del muro más alto, aunque el bajo esté antes en el plano', () => {
    const low = { ...wall('tmp-balcon', 0, 0, 2, 0), height: 1 };
    expect(spans(cornered([low, wall('tmp-alto', 0, 0, 0, 3)]))).toEqual([
      ['tmp-balcon', 'wall', 0.05, 2, -0.05, 0.05],
      ['tmp-alto', 'wall', -0.05, 0.05, -0.05, 3],
    ]);
  });

  test.each([
    ['de prueba', makeHouse().plan],
    ['de content/', parseHousePlan(rawPlan)],
  ])('en el plano %s, ninguna esquina queda con un hueco', (_, plan) => {
    const list = houseGeometry(plan).walls;
    const ends = plan.walls.flatMap(({ a, b, thickness }) => [
      { at: a, to: b, thickness },
      { at: b, to: a, thickness },
    ]);
    let corners = 0;
    for (const one of ends) {
      for (const two of ends) {
        if (one === two || Math.hypot(one.at.x - two.at.x, one.at.z - two.at.z) > 1e-6) continue;
        const unit = ({ at, to }: typeof one) => {
          const length = Math.hypot(to.x - at.x, to.z - at.z);
          return { x: (to.x - at.x) / length, z: (to.z - at.z) / length };
        };
        const [u, v] = [unit(one), unit(two)];
        if (Math.abs(u.x * v.z - u.z * v.x) < 1e-6) continue;
        corners++;
        const step = one.thickness / 4;
        const outside = { x: one.at.x - (u.x + v.x) * step, z: one.at.z - (u.z + v.z) * step };
        expect(covered(list, outside), `esquina en (${one.at.x}, ${one.at.z})`).toBe(true);
      }
    }
    expect(corners).toBeGreaterThan(0);
  });
});

/** Hasta dónde llega cada muro. */
const tops = (list: Box[]) =>
  Object.fromEntries(list.map(({ wallId, center, size }) => [wallId, round(center.y + size.h / 2)]));

describe('el corte de la casa de muñecas', () => {
  const room = points([0, 0], [4, 0], [4, 3], [0, 3]);
  const floors = [{ roomId: 'tmp-sala', polygon: room, area: 12 }];
  const square = [
    wall('tmp-norte', 0, 0, 4, 0),
    wall('tmp-este', 4, 0, 4, 3),
    wall('tmp-sur', 4, 3, 0, 3),
    wall('tmp-oeste', 0, 3, 0, 0),
  ];

  const view = { azimuth: 25, elevation: 55 };

  test('con la cámara al sur y algo al este, baja los muros que tapan un piso y deja los de atrás', () => {
    expect(tops(cutaway(cornered(square), floors, view))).toEqual({
      'tmp-norte': 2.4,
      'tmp-este': 1.2,
      'tmp-sur': 0.95,
      'tmp-oeste': 2.4,
    });
  });

  test('baja también un muro sin piso pegado detrás, si por su altura tapa uno más allá', () => {
    // Uno al sur y algo al este de la sala, separado de ella: su sombra cae dentro. El otro, tan lejos que no llega.
    const apart = [wall('tmp-cerca', 4.5, 3, 4.5, 4), wall('tmp-lejos', 7, 3, 7, 4)];
    expect(tops(cutaway(cornered(apart), floors, view))).toEqual({ 'tmp-cerca': 1.2, 'tmp-lejos': 2.4 });
  });

  test('lo que queda entero sobre el corte desaparece', () => {
    const door = { ...vain(1, 1, 2, 0), wallId: 'tmp-sur' };
    const list = cutaway(cornered(square, [door]), floors, view).filter((box) => box.wallId === 'tmp-sur');
    expect(list.map((box) => box.part)).toEqual(['wall', 'wall']);
  });
});

/** Un mueble de 0,8 por 0,8 en el piso o desde la altura `y`. */
const piece = (id: string, x: number, h: number, y?: number): Furniture => ({
  id,
  roomId: 'tmp-sala',
  nameEs: id,
  nameIt: id,
  model: 'table',
  pos: { x, z: 1 },
  rotY: 0,
  size: { w: 0.8, d: 0.8, h },
  ...(y === undefined ? {} : { y }),
});
describe('dónde va cada caja de mudanza', () => {
  // La lámpara va escrita antes que la mesa: el orden del plano no importa.
  const pieces = [piece('tmp-lampara', 1, 0.6, 2), piece('tmp-mesa', 1, 0.8), piece('tmp-silla', 3, 0.9)];

  test.each([
    ['puesta', 'placed' as const, 0.8],
    ['en su caja', 'sealed' as const, 0.5],
    ['por abrir', 'ready' as const, 0.5],
    ['sin llegar', 'hidden' as const, 0],
  ])('lo de arriba se apoya en la mesa %s, y lo de abajo en el piso', (_, state, height) => {
    const states = { 'tmp-lampara': 'sealed' as const, 'tmp-mesa': state, 'tmp-silla': 'sealed' as const };
    expect(boxBases(pieces, states, 0.5)).toEqual({ 'tmp-lampara': height, 'tmp-mesa': 0, 'tmp-silla': 0 });
  });
});

test('los pisos llevan el área de sus polígonos, y los límites abarcan la casa', () => {
  const { floors, bounds } = houseGeometry(makeHouse().plan);
  expect(floors.map(({ roomId, area }) => [roomId, area])).toEqual([
    ['tmp-entrada', 6],
    ['tmp-sala', 9],
  ]);
  expect(bounds).toEqual({ min: { x: 0, z: 0 }, max: { x: 5, z: 3 } });
});

test('las terrazas entran en los límites', () => {
  const terraces = [
    { id: 'tmp-terraza', polygon: points([-1.5, 1], [0, 1], [0, 2.5], [-1.5, 2.5]), table: { x: -1, z: 2 } },
  ];
  expect(houseGeometry({ ...makeHouse().plan, terraces }).bounds).toEqual({
    min: { x: -1.5, z: 0 },
    max: { x: 5, z: 3 },
  });
});

test('el mismo plano da el mismo resultado', () => {
  expect(houseGeometry(makeHouse().plan)).toEqual(houseGeometry(makeHouse().plan));
});

describe('el punto interior', () => {
  test('de un rectángulo es su centro', () => {
    expect(insidePoint(points([2, 0], [5, 0], [5, 3], [2, 3]))).toEqual({ x: 3.5, z: 1.5 });
  });

  test.each([
    ['de L', points([0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4])],
    ['de U', points([0, 0], [5, 0], [5, 4], [4, 4], [4, 1], [1, 1], [1, 4], [0, 4])],
    ['de L recorrida al revés', points([0, 4], [1, 4], [1, 1], [4, 1], [4, 0], [0, 0])],
    ['de triángulo', points([0, 0], [4, 0], [0, 3])],
  ])('queda dentro de un lugar con forma %s, lejos del borde', (_, polygon) => {
    const at = insidePoint(polygon);
    for (const [dx, dz] of [
      [0, 0],
      [0.2, 0],
      [-0.2, 0],
      [0, 0.2],
      [0, -0.2],
    ]) {
      expect(contains(polygon, { x: at.x + dx, z: at.z + dz })).toBe(true);
    }
  });
});
