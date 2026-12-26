// Con voces grabadas, ningún texto de una unidad lista se publica sin su audio. Sin ellas (`voice: null`) todo suena con
// la voz del teléfono, y no puede quedar ningún audio suelto. Corre con `npm test`, también en el servidor que publica.
import { existsSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import pending from '../../content/audio-pending.json';
import uiAudio from '../../content/ui-audio.json';
import { buildLesson } from '../engine/exercises';
import { makeRng } from '../engine/rng';
import { clipFor } from '../speech/audio';
import { loadAudioIndex, loadContent } from './load';

const index = loadAudioIndex();
const waiting: string[] = pending;
const units = loadContent().units.filter(({ id }) => !waiting.includes(id));

// El archivo del texto. Sin voces grabadas no hay ninguno.
const fileOf = (text: string) => (index ? clipFor(text, index) : null);

test('en public/audio están los archivos que nombra el índice y ninguno más', () => {
  const folder = 'public/audio';
  const found = existsSync(folder)
    ? readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace('public/', ''))
    : [];
  const named = Object.values(index?.clips ?? {}).map(({ file }) => file);
  expect(found.toSorted()).toEqual([...new Set(named)].toSorted());
});
test('todo texto de las unidades que no esperan audio tiene su archivo', () => {
  const texts = [
    ...(index ? Object.values(uiAudio).flat() : []),
    ...units.flatMap((unit) => [...unit.words, ...unit.phrases, ...unit.dialogue.lines].map(({ it }) => it)),
  ];
  expect(texts.filter((text) => fileOf(text) === null)).toEqual([]);
});
test('todo lo que dicen los ejercicios de las lecciones tiene su archivo', () => {
  for (const unit of units)
    for (const lesson of unit.lessons)
      for (const seed of [1, 2, 3, 4, 5]) {
        const xs = buildLesson(lesson, { unit, pool: unit.words, rng: makeRng(seed), listen: true, speak: true });
        const said = xs.flatMap((x) => ('audioText' in x ? [x.audioText] : x.kind === 'speak' ? [x.target] : []));
        expect(said.length).toBeGreaterThan(0);
        expect(said.filter((text) => fileOf(text) === null)).toEqual([]);
      }
});
// Una unidad pendiente se publica igual: suena con la voz del teléfono. Los tonos de la voz de prueba, nunca.
test('la voz de prueba no se publica, y sin voces grabadas todas las unidades esperan su audio', () => {
  expect(index?.voice).not.toBe('prueba');
  if (!index) expect(units.map(({ id }) => id)).toEqual([]);
});
