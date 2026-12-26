import { describe, expect, test } from 'vitest';
import rawMap from '../../content/casa-map.json';
import rawPlan from '../../content/casa.json';
import type { Course } from '../content/schema';
import type { ProgressEvent } from '../engine/progress';
import { makeHouse } from '../test/fixtures';
import { parseHouseMap, parseHousePlan } from './schema';
import { emptyHouse, houseStatus, openBox, type HouseState } from './unlocks';

const day = '2026-03-01';
const unit = (unitId: string): ProgressEvent => ({ type: 'unitCompleted', unitId, day });
const skipped = (stage: number): ProgressEvent => ({ type: 'stageSkipped', stage, day });

// El curso completo, con sus 40 unidades: el de content/ todavía no las tiene.
const course: Course = {
  stages: Array.from({ length: 8 }, (_, stage) => ({
    id: stage + 1,
    titleEs: `Etapa ${stage + 1}`,
    unitIds: Array.from({ length: 5 }, (__, i) => `u${String(stage * 5 + i + 1).padStart(2, '0')}`),
  })),
};

/** Lo que anota terminar una etapa entera: sus unidades y la etapa. */
const completed = (stage: number): ProgressEvent[] => [
  ...(course.stages.find(({ id }) => id === stage)?.unitIds ?? []).map(unit),
  { type: 'stageCompleted', stage, day },
];

// Entrada: perchero (u01), banca (u02) y zapatero (u06). Sala, que abre la etapa 1: mesa (u07) y piano (etapa 8).
const { plan, map } = makeHouse();
const status = (events: ProgressEvent[], house: HouseState = emptyHouse) =>
  houseStatus(plan, map, course, events, house);
const furniture = (events: ProgressEvent[], house?: HouseState) => status(events, house).furniture;

describe('qué está abierto', () => {
  test('al inicio, solo la entrada, con sus cajas cerradas', () => {
    expect(status([])).toEqual({
      rooms: { 'tmp-entrada': true, 'tmp-sala': false },
      furniture: {
        'tmp-perchero': 'sealed',
        'tmp-banca': 'sealed',
        'tmp-zapatero': 'sealed',
        'tmp-mesa': 'hidden',
        'tmp-piano': 'hidden',
      },
    });
  });

  test('una unidad terminada deja lista su caja', () => {
    expect(furniture([unit('u01')])).toMatchObject({ 'tmp-perchero': 'ready', 'tmp-banca': 'sealed' });
  });

  test.each([
    ['terminada', completed(1)],
    ['saltada', [skipped(1)]],
  ])('una etapa %s abre su lugar', (_, events) => {
    expect(status(events).rooms['tmp-sala']).toBe(true);
    expect(furniture(events)['tmp-mesa']).toBe('sealed');
  });

  test('una etapa anotada como terminada cuando tenía menos unidades no abre su lugar hasta terminar las de hoy', () => {
    // Lo que guardó la primera versión publicada, donde la etapa 1 eran `u01` y `u02`.
    const before: ProgressEvent[] = [unit('u01'), unit('u02'), { type: 'stageCompleted', stage: 1, day }];
    expect(status(before)).toMatchObject({
      rooms: { 'tmp-sala': false },
      furniture: { 'tmp-perchero': 'ready', 'tmp-banca': 'ready', 'tmp-mesa': 'hidden' },
    });
    expect(status([...before, unit('u03'), unit('u04')]).rooms['tmp-sala']).toBe(false);
    expect(status([...before, unit('u03'), unit('u04'), unit('u05')]).rooms['tmp-sala']).toBe(true);
  });

  test('una etapa saltada deja listas las cajas de sus unidades en lugares abiertos, y las otras al abrirse', () => {
    expect(furniture([skipped(2)])).toMatchObject({ 'tmp-zapatero': 'ready', 'tmp-mesa': 'hidden' });
    expect(furniture([skipped(2), ...completed(1)])).toMatchObject({ 'tmp-zapatero': 'ready', 'tmp-mesa': 'ready' });
  });

  test.each([
    ['terminada', completed(8)],
    ['saltada', [skipped(8)]],
  ])('la etapa 8 %s entrega su pieza cuando el lugar está abierto', (_, events) => {
    expect(furniture(events)['tmp-piano']).toBe('hidden');
    expect(furniture(completed(1))['tmp-piano']).toBe('sealed');
    expect(furniture([...completed(1), ...events])['tmp-piano']).toBe('ready');
  });

  test('el orden y la repetición de los eventos no cambian nada', () => {
    const events = [unit('u01'), skipped(2), ...completed(1), unit('u07')];
    expect(status([...events.toReversed(), ...events])).toEqual(status(events));
  });

  test('lo que ya no existe se ignora, y lo abierto se conserva', () => {
    const house = { ...emptyHouse, openedBoxes: ['tmp-viejo', 'tmp-banca'] };
    const events = [unit('u99'), ...completed(12), skipped(0)];
    expect(status(events, house)).toEqual(status([], house));
    // La caja que abrió sigue abierta, aunque el mapa ahora la traiga otra unidad que no ha terminado.
    expect(furniture([], house)['tmp-banca']).toBe('placed');
    expect(Object.keys(furniture([], house))).not.toContain('tmp-viejo');
  });
});

describe('abrir una caja', () => {
  test('la deja puesta sin tocar el estado anterior', () => {
    const events = [unit('u01')];
    const house = openBox(emptyHouse, status(events), 'tmp-perchero');
    expect(house).toEqual({ openedBoxes: ['tmp-perchero'], owned: [], placed: {} });
    expect(emptyHouse.openedBoxes).toEqual([]);
    expect(furniture(events, house)['tmp-perchero']).toBe('placed');
  });

  test('dos veces, o sobre otra que no está lista, devuelve el mismo objeto', () => {
    const before = status([unit('u01')]);
    const house = openBox(emptyHouse, before, 'tmp-perchero');
    // El doble toque puede llegar con el estado de antes o con el recalculado.
    expect(openBox(house, before, 'tmp-perchero')).toBe(house);
    expect(openBox(house, status([unit('u01')], house), 'tmp-perchero')).toBe(house);
    for (const id of ['tmp-banca', 'tmp-mesa', 'tmp-nada', 'constructor']) {
      expect(openBox(house, before, id)).toBe(house);
    }
  });
});

test('con el curso entero, en la casa de content/ quedan todas las cajas listas', () => {
  const content = parseHousePlan(rawPlan);
  const real = houseStatus(content, parseHouseMap(rawMap), course, [1, 2, 3, 4, 5, 6, 7, 8].map(skipped), emptyHouse);
  expect(Object.values(real.rooms).every(Boolean)).toBe(true);
  expect(Object.values(real.furniture)).toEqual(content.furniture.map(() => 'ready'));
});
