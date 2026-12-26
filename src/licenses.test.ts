// Cada librería que viaja en lo compilado tiene su aviso en LICENSES.md, con su versión y su texto. Al actualizar una,
// esta prueba pide poner al día el archivo.
import { expect, test } from 'vitest';
import pkg from '../package.json';
import { loadAudioIndex } from './content/load';
import notices from '../public/LICENSES.md?raw';
import fontLicense from '../node_modules/@fontsource-variable/atkinson-hyperlegible-next/LICENSE?raw';
import font from '../node_modules/@fontsource-variable/atkinson-hyperlegible-next/package.json';
import srsKitLicense from '../node_modules/@open-spaced-repetition/srs-kit/LICENSE?raw';
import srsKit from '../node_modules/@open-spaced-repetition/srs-kit/package.json';
import idbLicense from '../node_modules/idb/LICENSE?raw';
import idb from '../node_modules/idb/package.json';
import reactDomLicense from '../node_modules/react-dom/LICENSE?raw';
import reactDom from '../node_modules/react-dom/package.json';
import reactLicense from '../node_modules/react/LICENSE?raw';
import react from '../node_modules/react/package.json';
import schedulerLicense from '../node_modules/scheduler/LICENSE?raw';
import scheduler from '../node_modules/scheduler/package.json';
import threeLicense from '../node_modules/three/LICENSE?raw';
import three from '../node_modules/three/package.json';
import tsFsrsLicense from '../node_modules/ts-fsrs/LICENSE?raw';
import tsFsrs from '../node_modules/ts-fsrs/package.json';
import pwaLicense from '../node_modules/vite-plugin-pwa/LICENSE?raw';
import pwa from '../node_modules/vite-plugin-pwa/package.json';
import viteLicense from '../node_modules/vite/LICENSE.md?raw';
import vite from '../node_modules/vite/package.json';
import coreLicense from '../node_modules/workbox-core/LICENSE?raw';
import core from '../node_modules/workbox-core/package.json';
import precachingLicense from '../node_modules/workbox-precaching/LICENSE?raw';
import precaching from '../node_modules/workbox-precaching/package.json';
import routingLicense from '../node_modules/workbox-routing/LICENSE?raw';
import routing from '../node_modules/workbox-routing/package.json';
import strategiesLicense from '../node_modules/workbox-strategies/LICENSE?raw';
import strategies from '../node_modules/workbox-strategies/package.json';
import windowLicense from '../node_modules/workbox-window/LICENSE?raw';
import workboxWindow from '../node_modules/workbox-window/package.json';
import zodLicense from '../node_modules/zod/LICENSE?raw';
import zod from '../node_modules/zod/package.json';

// De Vite solo va su propio aviso (deja su ayudante de precarga); lo demás de ese archivo es lo que usa para compilar.
const viteCore = viteLicense.slice(
  viteLicense.indexOf('MIT License'),
  viteLicense.indexOf('# Licenses of bundled dependencies'),
);

/** Lo de producción, lo que arrastra y lo que las herramientas dejan dentro de la app y del service worker. */
const bundled: [{ name: string; version: string }, string][] = [
  [react, reactLicense],
  [reactDom, reactDomLicense],
  [scheduler, schedulerLicense],
  [three, threeLicense],
  [idb, idbLicense],
  [tsFsrs, tsFsrsLicense],
  [srsKit, srsKitLicense],
  [zod, zodLicense],
  [core, coreLicense],
  [precaching, precachingLicense],
  [routing, routingLicense],
  [strategies, strategiesLicense],
  [workboxWindow, windowLicense],
  [pwa, pwaLicense],
  [vite, viteCore],
  [font, fontLicense],
];
const tidy = (text: string) => text.replaceAll('\r\n', '\n').trim();

test('están todas las dependencias de producción', () => {
  const listed = bundled.map(([{ name }]) => name);
  for (const name of Object.keys(pkg.dependencies)) expect(listed).toContain(name);
});

test.each(bundled.map(([{ name, version }, license]) => ({ name, version, license })))(
  '$name tiene su aviso',
  ({ name, version, license }) => {
    expect(tidy(notices)).toContain(`## ${name} ${version}`);
    expect(tidy(notices)).toContain(tidy(license));
  },
);

/** Lo que tiene que nombrar el aviso de los audios, según la voz con que se hicieron. */
const voiceNotices: Record<string, string[]> = {
  'it_IT-paola-medium': ['Piper', 'CC BY 4.0', 'Hi-Fi', 'Bakhturina', 'Lavrukhin', 'Ginsburg', 'Zhang'],
  if_sara: ['Kokoro-82M', 'Apache 2.0'],
};
test('la voz de los audios tiene su aviso, con sus autores; sin voces grabadas no hay aviso', () => {
  const [, notice] = tidy(notices).split('## Audios en italiano');
  const voice = loadAudioIndex()?.voice;
  if (voice === undefined) {
    expect(notice).toBeUndefined();
    return;
  }
  for (const part of [voice, ...voiceNotices[voice]]) expect(notice).toContain(part);
});
