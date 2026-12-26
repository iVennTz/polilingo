// `npm run content:family -- --material ../../material`: cuántos textos sobre la familia faltan por leer. Con
// `--deliver` escribe la lista y una foto de lo entregado; con `--mark-read`, tras el sí de Pablo, marca como leído lo de
// la foto que no cambió; con `--check` sale con 1 si queda algo por leer. `--count [unidad]` cuenta frases, sin material.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { familyList, familyPhrases, familyTexts, markRead } from '../src/content/family';
import { readContent, readPlan, readUnit } from '../src/content/files';

const MAX_PHRASES = 4;
const FIRST_LIMITED_UNIT = 'u03'; // u01 y u02 ya están publicadas

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    material: { type: 'string' },
    deliver: { type: 'boolean' },
    'mark-read': { type: 'boolean' },
    check: { type: 'boolean' },
    count: { type: 'boolean' },
  },
});
const root = process.cwd();
const { units } = readContent(root);
const { family } = readPlan(root).names;

if (values.count) {
  const [file] = positionals;
  const chosen = file ? [readUnit(resolve(root, file))] : units.filter((unit) => unit.id >= FIRST_LIMITED_UNIT);
  if (chosen.length === 0) console.log(`content:family: course.json no nombra unidades desde ${FIRST_LIMITED_UNIT}`);
  for (const unit of chosen) {
    const count = familyPhrases(unit, family).length;
    const limited = unit.id >= FIRST_LIMITED_UNIT;
    console.log(`${unit.id}: ${count}${limited ? ` de ${MAX_PHRASES}` : ' (sin tope)'}`);
    if (limited && count > MAX_PHRASES) process.exitCode = 1;
  }
} else {
  if (!values.material) fail('Falta la carpeta privada: --material ../../material');
  const folder = resolve(root, values.material, 'revision');
  const readFile = join(folder, 'familia-leida.json');
  const photoFile = join(folder, 'familia-entregada.json');
  const read = existsSync(readFile) ? record(readFile) : {};
  const texts = familyTexts(units, family);
  const pending = texts.filter(({ id, body }) => read[id] !== body);

  if (values.deliver) {
    if (existsSync(photoFile)) fail('Ya hay una lista entregada esperando respuesta: no se escribe nada.');
    if (pending.length === 0) {
      console.log('content:family: nada por leer, no se escribe la lista');
    } else {
      const list = join(folder, 'frases-familia-etapa-3.md');
      writeFileSync(list, familyList(units, pending));
      writeJson(photoFile, Object.fromEntries(pending.map(({ id, body }) => [id, body])));
      console.log(`content:family: ${pending.length} textos entregados en ${list}`);
    }
  } else if (values['mark-read']) {
    if (!existsSync(photoFile)) fail('No hay ninguna lista entregada.');
    const marked = markRead(read, record(photoFile), texts);
    writeJson(readFile, marked);
    rmSync(photoFile);
    const left = texts.filter(({ id, body }) => marked[id] !== body).length;
    console.log(`content:family: lista marcada como leída; quedan ${left} textos por leer`);
  } else {
    if (values.check) {
      for (const { id } of pending) console.log(`por leer ${id}`);
      if (pending.length > 0) process.exitCode = 1;
    }
    console.log(`content:family: ${pending.length} textos por leer`);
  }
}

function fail(message: string): never {
  console.log(message);
  process.exit(1);
}

function record(path: string): Record<string, string> {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path: string, value: Record<string, string>): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}
