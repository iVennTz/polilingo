import { afterEach, expect, test, vi } from 'vitest';
import type { Exercise } from '../engine/exercises';
import { buildReport, sendReport } from './report';

test('el reporte trae lo necesario para corregir', () => {
  const text = buildReport(
    {
      kind: 'write',
      id: 'u01-l1#7',
      itemId: 'u01-p03',
      direction: 'es-it',
      prompt: 'Buenos días',
      accepts: ['Buongiorno'],
    },
    'Buon giorno',
    '0.1.0',
  );
  for (const part of [
    'Polilingo: esto está mal',
    '0.1.0',
    'u01-l1#7',
    'u01-p03',
    'Buenos días',
    'Buongiorno',
    'Buon giorno',
  ])
    expect(text).toContain(part);
});

// Propias. Por tipo: los ítems, lo mostrado y lo esperado.
const id = 'u01-l2#1';
const itemId = 'u01-w11';
const options = ['hola', 'pan'];
const CASES: [Exercise, string, string[], string][] = [
  [
    { kind: 'choose', id, itemId, direction: 'it-es', prompt: 'ciao', options, answer: 1 },
    itemId,
    ['ciao', 'hola', 'pan'],
    'pan',
  ],
  [
    {
      kind: 'match',
      id,
      pairs: [
        { itemId: 'u01-w01', it: 'pane', es: 'pan' },
        { itemId: 'u01-w02', it: 'sole', es: 'sol' },
      ],
    },
    'u01-w01, u01-w02',
    ['pane', 'sole', 'pan', 'sol'],
    'pane = pan; sole = sol',
  ],
  [
    {
      kind: 'order',
      id,
      itemId,
      promptEs: 'Voy al mercado',
      tokens: ['al', 'vado', 'mercato'],
      solution: ['vado', 'al', 'mercato'],
      accepts: [],
    },
    itemId,
    ['Voy al mercado', 'al / vado / mercato'],
    'vado al mercato',
  ],
  [
    {
      kind: 'fill',
      id,
      itemId,
      before: 'Io',
      after: 'italiano',
      answer: 'parlo',
      options: ['vado', 'parlo'],
      es: 'Yo',
    },
    itemId,
    ['Io _____ italiano', 'Yo', 'vado / parlo'],
    'parlo',
  ],
  [
    { kind: 'write', id, itemId, direction: 'it-es', prompt: 'Come stai?', accepts: ['¿Cómo estás?', 'Cómo estás'] },
    itemId,
    ['Come stai?'],
    '¿Cómo estás?',
  ],
  [
    { kind: 'listenChoose', id, itemId, audioText: 'ciao', options, answer: 0 },
    itemId,
    ['ciao', 'hola', 'pan'],
    'hola',
  ],
  [{ kind: 'listenWrite', id, itemId, audioText: 'Ciao!', accepts: ['Ciao', 'Salve'] }, itemId, ['Ciao!'], 'Ciao'],
  [
    { kind: 'speak', id, itemId, target: 'Buongiorno', es: 'Buenos días' },
    itemId,
    ['Buongiorno', 'Buenos días'],
    'Buongiorno',
  ],
  [
    {
      kind: 'dialogue',
      id,
      dialogueId: 'u01-d',
      question: { id: 'u01-q2', promptEs: '¿De dónde es?', options: ['De Roma', 'De Génova'], answer: 1 },
    },
    'u01-q2',
    ['¿De dónde es?', 'De Roma / De Génova'],
    'De Génova',
  ],
];

test.each(CASES)('el reporte de $kind lleva sus ítems, lo mostrado y lo esperado', (ex, items, shown, expected) => {
  const lines = buildReport(ex, '', '0.1.0').split('\n');
  expect(lines).toContain(`Tipo: ${ex.kind}`);
  expect(lines).toContain(`Ítem: ${items}`);
  expect(lines).toContain(`Esperado: ${expected}`);
  const mostrado = lines.find((line) => line.startsWith('Mostrado: '))!;
  for (const part of shown) expect(mostrado).toContain(part);
});

afterEach(() => vi.unstubAllGlobals());

const abort = () => Promise.reject(new DOMException('cerró la hoja', 'AbortError'));
const broken = () => Promise.reject(new DOMException('no se puede', 'NotAllowedError'));

/** Un `navigator` con lo que la prueba le dé para compartir y para copiar. */
function stubNavigator(share: (() => Promise<void>) | undefined, write: () => Promise<void>) {
  const writeText = vi.fn(write);
  const shared = share && vi.fn(share);
  vi.stubGlobal('navigator', { share: shared, clipboard: { writeText } });
  return { share: shared, writeText };
}

test('con la hoja de compartir, el reporte va por ahí y no se copia', async () => {
  const { share, writeText } = stubNavigator(async () => {}, broken);
  expect(await sendReport('hola')).toBe('shared');
  expect(share).toHaveBeenCalledWith({ text: 'hola' });
  expect(writeText).not.toHaveBeenCalled();
});

test('si ella cierra la hoja de compartir, no se copia nada', async () => {
  const { writeText } = stubNavigator(abort, async () => {});
  expect(await sendReport('hola')).toBe('shared');
  expect(writeText).not.toHaveBeenCalled();
});

test('sin hoja de compartir, o si falla, se copia; si tampoco se puede copiar, es failed', async () => {
  for (const share of [undefined, broken]) {
    const { writeText } = stubNavigator(share, async () => {});
    expect(await sendReport('hola')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('hola');
  }
  stubNavigator(undefined, broken);
  expect(await sendReport('hola')).toBe('failed');
  vi.stubGlobal('navigator', {}); // ni portapapeles
  expect(await sendReport('hola')).toBe('failed');
});
