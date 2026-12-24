import { expect, test } from 'vitest';
import { importBackup } from './backup';
import { CURRENT_SCHEMA_VERSION, migrate } from './state';
// Un estado de la versión 1 como queda en el teléfono, escrito a mano: una sesión a medias con los nueve ejercicios y
// todos los eventos. No se regenera ni se edita: toda versión posterior tiene que seguir leyéndolo.
import v1 from './state-v1.json';

// La app exporta sin la sesión en curso; con ella, los ejercicios pasan también por el respaldo. Los dos checksum van
// escritos: un respaldo que ya está guardado no se vuelve a calcular.
const SAVED = [
  { saved: v1, checksum: 'a88366d3' },
  { saved: { ...v1, activeSession: null }, checksum: '75a7cd90' },
];

const backup = (state: object, checksum: string): string =>
  `{"app":"polilingo","schemaVersion":1,"exportedAt":"2026-12-22T12:00:00.000Z","checksum":"${checksum}","state":${JSON.stringify(state)}}`;

// Lo que tiene que sobrevivir: todo lo guardado, con la versión al día. Una versión nueva puede agregar datos.
const kept = (saved: object) => ({ ...saved, schemaVersion: CURRENT_SCHEMA_VERSION });

test('un estado guardado por la versión 1 se lee siempre, sin perder nada', () => {
  for (const { saved } of SAVED) expect(migrate(saved)).toMatchObject(kept(saved));
});
test('un respaldo de la versión 1 se importa siempre, sin perder nada', () => {
  for (const { saved, checksum } of SAVED) {
    expect(importBackup(backup(saved, checksum))).toMatchObject({ ok: true, state: kept(saved) });
  }
});
