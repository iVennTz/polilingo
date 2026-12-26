import type { BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import rawCatalog from '../../../content/catalog.json';
import rawPlan from '../../../content/casa.json';
import { parseHousePlan } from '../schema';
import { parseCatalog } from '../shop';
import { DECOR_SIZE, SHAPES, shapeFor } from './shapes';

type Size = { w: number; d: number; h: number };

const plan = parseHousePlan(rawPlan);
/** Cada forma que la casa puede pedir, con el tamaño con que la pide. */
const uses: [string, string, Size][] = [
  ...plan.furniture.map(({ id, model, size }): [string, string, Size] => [id, model, size]),
  ...parseCatalog(rawCatalog).flatMap(({ id, kind, model }): [string, string, Size][] =>
    kind === 'color' ? [] : [[id, model, DECOR_SIZE[kind]]],
  ),
  ['caja de mudanza', 'moving-box', { w: 1, d: 1, h: 1 }],
];

const triangles = (geometry: BufferGeometry) => geometry.getIndex()!.count / 3;

/** Cabe en su tamaño, apoya en el piso, es liviana y sirve para un `BatchedMesh`. */
function expectWellMade(geometry: BufferGeometry, { w, d, h }: Size) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const slack = 1e-5;
  expect(box.min.x).toBeGreaterThanOrEqual(-w / 2 - slack);
  expect(box.max.x).toBeLessThanOrEqual(w / 2 + slack);
  expect(box.min.z).toBeGreaterThanOrEqual(-d / 2 - slack);
  expect(box.max.z).toBeLessThanOrEqual(d / 2 + slack);
  expect(box.min.y).toBeCloseTo(0, 5);
  expect(box.max.y).toBeLessThanOrEqual(h + slack);
  expect(triangles(geometry)).toBeLessThanOrEqual(1500);
  // El lote exige que todas traigan los mismos atributos y un índice.
  expect(Object.keys(geometry.attributes).toSorted()).toEqual(['color', 'normal', 'position']);
  expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
}

describe('las formas', () => {
  test.each(uses)('%s (%s) tiene forma propia, dentro de su tamaño', (_, model, size) => {
    expect(Object.hasOwn(SHAPES, model)).toBe(true);
    expectWellMade(shapeFor(model)(size), size);
  });

  test.each(Object.keys(SHAPES))('%s también cabe en un tamaño chato y en uno alto', (model) => {
    for (const size of [
      { w: 1.6, d: 0.2, h: 0.3 },
      { w: 0.3, d: 0.9, h: 2 },
    ]) {
      expectWellMade(shapeFor(model)(size), size);
    }
  });

  test('una desconocida es una caja del tamaño pedido', () => {
    for (const model of ['no-existe', 'constructor', 'toString']) {
      const size = { w: 0.8, d: 0.5, h: 1.2 };
      const geometry = shapeFor(model)(size);
      expectWellMade(geometry, size);
      expect(triangles(geometry)).toBe(12);
    }
  });
});
