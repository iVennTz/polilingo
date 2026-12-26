import { expect, test } from 'vitest';
import rawMap from '../../content/casa-map.json';
import rawPlan from '../../content/casa.json';
import rawCatalog from '../../content/catalog.json';
import { parseHouseMap, parseHousePlan } from '../house/schema';
import { parseCatalog } from '../house/shop';
import { loadContent } from './load';

test('la casa viaja con el contenido', () => {
  expect(loadContent().house).toEqual({
    plan: parseHousePlan(rawPlan),
    map: parseHouseMap(rawMap),
    catalog: parseCatalog(rawCatalog),
  });
});
