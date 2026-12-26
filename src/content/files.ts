// Lee content/ desde el disco. Solo Node: scripts y pruebas. `root` es la carpeta del proyecto.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'oxfmt';
import { z } from 'zod';
import type { RawDictionaries } from './lexicon';
import { parseSyllabus, type ContentPlan } from './plan';
import { parseCourse, parseUnit, type CourseContent, type Unit } from './schema';
import type { Issue, IssueCode } from './validate';
import { unitIds } from './validate-plan';
import { missingVariants } from './variants';

/** Un aviso que se revisó y se deja, con su motivo. `itemId` es el `unitId` cuando el aviso no trae `itemId`. */
export interface Accepted {
  code: IssueCode;
  itemId: string;
  /** Obligatoria en la práctica para `form-lemma`: sin ella la aceptación no calza con ningún aviso. */
  form?: string;
  reason: string;
}

// Un código mal escrito no calza con ningún aviso: aparece como aceptación que sobra, no pasa en silencio.
const acceptedSchema = z.array(
  z.strictObject({
    code: z.custom<IssueCode>((value) => typeof value === 'string'),
    itemId: z.string().regex(/\S/),
    form: z.string().regex(/\S/).optional(),
    reason: z.string().regex(/\S/),
  }),
);

export function readAccepted(root: string): Accepted[] {
  return acceptedSchema.parse(readJson(root, 'content/review/accepted.json'));
}

/** `course.json` y solo las unidades que nombra: un borrador a medio escribir en la carpeta no se lee. */
export function readContent(root: string): CourseContent {
  const course = parseCourse(readJson(root, 'content/course.json'));
  const units = course.stages
    .flatMap((stage) => stage.unitIds)
    .map((id) => join(root, 'content', 'units', `${id}.json`))
    // La que falta no se lee: la informa `course-shape`.
    .filter((path) => existsSync(path))
    .map(readUnit);
  return { course, units };
}

export function readUnit(path: string): Unit {
  return parseUnit(readJsonFile(path));
}

const textList = z.array(z.string().regex(/\S/));
const namesSchema = z.strictObject({ family: textList, people: textList, places: textList });
const LOCK = 'content/ids.lock.json';

export function readPlan(root: string): ContentPlan {
  return {
    syllabus: parseSyllabus(readJson(root, 'content/plan/syllabus.json')),
    functionWords: textList.parse(readJson(root, 'content/function-words.json')),
    names: namesSchema.parse(readJson(root, 'content/names.json')),
    lock: textList.parse(readJson(root, LOCK)),
  };
}

export function contentIds(units: Unit[]): string[] {
  return units.flatMap(unitIds);
}

/** Suma al candado los identificadores nuevos. No quita ninguno: si falta uno que estaba, no escribe nada. */
export async function lockIds(root: string): Promise<{ added: number; missing: string[] }> {
  const lock = textList.parse(readJson(root, LOCK));
  const present = contentIds(readContent(root).units);
  const found = new Set(present);
  const missing = lock.filter((id) => !found.has(id));
  if (missing.length > 0) return { added: 0, missing };
  const all = [...new Set([...lock, ...present])].toSorted();
  const added = all.length - lock.length;
  if (added > 0) await writeJson(join(root, LOCK), all);
  return { added, missing };
}

/** Escribe en el archivo de la unidad las variantes mecánicas que faltan y dice cuántas fueron. */
export async function addVariants(path: string): Promise<number> {
  // Se completa lo leído, no lo que devuelve el esquema: así el archivo conserva el orden de sus campos.
  const raw = readJsonFile(path);
  assertUnit(raw);
  let added = 0;
  for (const phrase of raw.phrases) {
    const missing = missingVariants(phrase);
    phrase.acceptsIt.push(...missing.it);
    phrase.acceptsEs.push(...missing.es);
    added += missing.it.length + missing.es.length;
  }
  if (added > 0) await writeJson(path, raw);
  return added;
}

// La forma de cada JSON se revisa: otra versión del paquete podría traerla distinta.
const orNull = z.string().nullable();
const nounsSchema = z.record(z.string(), z.object({ G: orNull, P: orNull }));
const verbsSchema = z.record(z.string(), z.unknown());
const adjectivesSchema = z.record(z.string(), z.object({ MP: orNull, FS: orNull, FP: orNull }));

/** Los diccionarios de npm. Su `dist/index.js` está vacío: se lee el JSON. */
export function readDictionaries(root: string): RawDictionaries {
  const read = (name: string, file: string) => readJson(root, `node_modules/italian-${name}-dict/dist/${file}.json`);
  return {
    nouns: nounsSchema.parse(read('words', 'words')),
    verbs: verbsSchema.parse(read('verbs', 'verbs')),
    adjectives: adjectivesSchema.parse(read('adjectives', 'adjectives')),
  };
}

/** Formas correctas que ningún diccionario trae, cada una con su motivo. */
export function readLexiconOk(root: string): Record<string, string> {
  return z.record(z.string(), z.string().regex(/\S/)).parse(readJson(root, 'content/plan/lexicon-ok.json'));
}

/** De esas formas, las que conoce simplemma (`tools/contenido/conocidas.py`, con `uv`). */
export function knownToSimplemma(root: string, forms: string[]): string[] {
  if (forms.length === 0) return [];
  const args = ['run', '--project', 'tools/contenido', 'python', 'tools/contenido/conocidas.py'];
  const output = execFileSync('uv', args, { cwd: root, input: forms.join('\n'), encoding: 'utf8' });
  // En Windows cada línea termina en `\r\n`.
  return output.split(/\r?\n/).filter(Boolean);
}

/** Falla si no cumple el esquema. No se usa lo que devuelve `parseUnit`: es una copia con los campos en otro orden. */
function assertUnit(value: unknown): asserts value is Unit {
  parseUnit(value);
}

/** Con el formato del proyecto (`.oxfmtrc.json`), para que `npm run check` no lo rechace. */
async function writeJson(path: string, value: unknown): Promise<void> {
  const { code, errors } = await format(path, JSON.stringify(value, null, 2), { printWidth: 120 });
  if (errors.length > 0) throw new Error(`No se pudo dar formato a ${path}: ${errors[0].message}`);
  writeFileSync(path, code);
}

export function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function readJson(root: string, path: string): unknown {
  return readJsonFile(join(root, path));
}

type Check = 'plan' | 'content' | 'lexicon';

// Qué avisos puede dar cada comando. Los tres leen el mismo accepted.json.
const PLAN_CODES: ReadonlySet<IssueCode> = new Set(['same-translation', 'double-pair']);
const LEXICON_CODES: ReadonlySet<IssueCode> = new Set(['gender', 'form-lemma']);
const CAN_REPORT: Record<Check, (code: IssueCode) => boolean> = {
  plan: (code) => PLAN_CODES.has(code),
  lexicon: (code) => LEXICON_CODES.has(code),
  content: (code) => !LEXICON_CODES.has(code),
};

/**
 * Junta cada aviso con su aceptación. Una aceptación sobra solo si quien pregunta podía dar ese aviso: el código es
 * de los suyos y la unidad (las tres primeras letras de `itemId`) está en `units`. Un error no se acepta.
 */
export function decide(
  issues: Issue[],
  accepted: Accepted[],
  check: Check,
  units: string[],
): { errors: Issue[]; undecided: Issue[]; stale: Accepted[] } {
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const matches = (issue: Issue, entry: Accepted) =>
    issue.code === entry.code && (issue.itemId ?? issue.unitId) === entry.itemId && issue.form === entry.form;
  return {
    errors: issues.filter((issue) => issue.level !== 'warning'),
    undecided: warnings.filter((issue) => !accepted.some((entry) => matches(issue, entry))),
    stale: accepted.filter(
      (entry) =>
        CAN_REPORT[check](entry.code) &&
        units.includes(entry.itemId.slice(0, 3)) &&
        !warnings.some((issue) => matches(issue, entry)),
    ),
  };
}
