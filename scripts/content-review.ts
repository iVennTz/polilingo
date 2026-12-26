// `npm run content:review -- <unidad.json> <revision.json>`: valida una revisión y dice cuánto de la unidad cubre; sale
// con 1 si le falta algo. Con `--since <copia.json>` solo exige lo que cambió desde la copia, y sin revisión lo lista.
// Con `--italian` imprime cada identificador con su texto italiano, sin el español.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readJsonFile, readUnit } from '../src/content/files';
import { changedItems, italianItems, missingFromReview, parseReview } from '../src/content/review';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { since: { type: 'string' }, italian: { type: 'boolean' } },
});
const root = process.cwd();
const [unitFile, reviewFile] = positionals;
if (!unitFile || (!reviewFile && !values.since && !values.italian)) {
  console.log('Uso: npm run content:review -- <unidad.json> [<revision.json>] [--since <copia.json>] [--italian]');
  process.exit(1);
}
const unit = readUnit(resolve(root, unitFile));
const changed = values.since ? changedItems(readUnit(resolve(root, values.since)), unit) : undefined;

if (values.italian) {
  for (const { id, italian } of italianItems(unit)) console.log(`${id}  ${italian}`);
} else if (!reviewFile) {
  for (const id of changed ?? []) console.log(id);
} else {
  const review = parseReview(readJsonFile(resolve(root, reviewFile)));
  if (review.unit !== unit.id) {
    console.log(`La revisión es de ${review.unit} y la unidad es ${unit.id}`);
    process.exit(1);
  }
  const required = changed ?? italianItems(unit).map(({ id }) => id);
  const missing = missingFromReview(unit, review, required);
  const errors = review.findings.filter((finding) => finding.severity === 'error').length;
  console.log(
    `cubiertos ${required.length - missing.length} de ${required.length} · errores ${errors} · ` +
      `sugerencias ${review.findings.length - errors}`,
  );
  for (const id of missing) console.log(`sin revisar ${id}`);
  if (missing.length > 0) process.exitCode = 1;
}
