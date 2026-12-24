import { expect, test } from 'vitest';
import { reduce } from '../app/reducer';
import { playFirstLesson, testContent } from '../test/helpers';
import { BACKUP_MIME, backupFileName, exportBackup, importBackup } from './backup';
import { CURRENT_SCHEMA_VERSION, initialState } from './state';

const firstLesson = playFirstLesson;
const content = testContent;

// FNV-1a de 32 bits escrito aparte, para comprobar el del respaldo.
const fnv1a = (text: string): string => {
  let hash = 0x811c9dc5n;
  for (const byte of new TextEncoder().encode(text)) hash = ((hash ^ BigInt(byte)) * 0x01000193n) % 2n ** 32n;
  return hash.toString(16).padStart(8, '0');
};

test('exportar e importar devuelve el mismo estado', () => {
  const s = firstLesson();
  const r = importBackup(exportBackup(s, new Date('2026-12-21T10:00:00')));
  expect(r).toEqual({ ok: true, state: s });
});
test('un archivo alterado se rechaza', () => {
  const text = exportBackup(firstLesson(), new Date()).replace('"points":10', '"points":9999');
  expect(importBackup(text)).toEqual({ ok: false, reason: 'corrupt' });
});
test('texto que no es un respaldo', () => {
  expect(importBackup('hola')).toEqual({ ok: false, reason: 'corrupt' });
  expect(importBackup('{"app":"otra"}')).toEqual({ ok: false, reason: 'not-polilingo' });
});
test('respaldo de una versión más nueva', () => {
  const obj = JSON.parse(exportBackup(initialState(), new Date()));
  obj.schemaVersion = CURRENT_SCHEMA_VERSION + 1;
  expect(importBackup(JSON.stringify(obj))).toEqual({ ok: false, reason: 'newer' });
});
test('la lección en curso no viaja en el respaldo', () => {
  const s = reduce(initialState(), { type: 'lessonStarted', lessonId: 'u01-l1', seed: 1, now: 0 }, content);
  const r = importBackup(exportBackup(s, new Date()));
  expect(r.ok && r.state.activeSession).toBeNull();
});
test('el respaldo es un archivo de texto, que Android sí deja compartir', () => {
  expect(backupFileName('2026-12-21')).toBe('polilingo-respaldo-2026-12-21.txt');
  expect(BACKUP_MIME).toBe('text/plain');
});
test('el checksum es FNV-1a, y lo que no es un estado se rechaza sin lanzar aunque calce', () => {
  const file = JSON.parse(exportBackup(firstLesson(), new Date()));
  expect(file.checksum).toBe(fnv1a(JSON.stringify(file.state)));
  const state = { schemaVersion: 1, wallet: 'x' };
  const bad = { ...file, state, checksum: fnv1a(JSON.stringify(state)) };
  expect(importBackup(JSON.stringify(bad))).toEqual({ ok: false, reason: 'corrupt' });
  for (const text of ['null', '5', '[]']) expect(importBackup(text)).toEqual({ ok: false, reason: 'not-polilingo' });
});
