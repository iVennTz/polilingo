// `npm run content:check`: revisa el curso entero, o una sola unidad si se le da su archivo. Sale con 1 si hay errores;
// con el curso entero, también si quedan avisos sin decidir o sobra una aceptación.
import { resolve } from 'node:path';
import { decide, readAccepted, readContent, readPlan, readUnit } from '../src/content/files';
import { playableIssues } from '../src/content/playable';
import { validateCourse, validateUnit, type Issue } from '../src/content/validate';

const root = process.cwd();
const [file] = process.argv.slice(2);
const plan = readPlan(root);
const content = readContent(root);
const line = (kind: string, issue: Issue) =>
  console.log(`${kind} ${issue.itemId ?? issue.unitId} ${issue.code}: ${issue.message}`);

if (file) {
  const unit = readUnit(resolve(root, file));
  const issues = [...validateUnit(unit, content, plan), ...playableIssues(unit)];
  const errors = issues.filter((issue) => issue.level !== 'warning');
  for (const issue of issues) line(issue.level === 'warning' ? 'aviso' : 'error', issue);
  console.log(`content:check ${unit.id}: ${errors.length} errores, ${issues.length - errors.length} avisos`);
  if (errors.length > 0) process.exitCode = 1;
} else {
  const { course, units } = content;
  const { errors, undecided, stale } = decide(
    [...validateCourse(course, units, { complete: units.length === 40, plan }), ...units.flatMap(playableIssues)],
    readAccepted(root),
    'content',
    units.map((unit) => unit.id),
  );
  for (const issue of errors) line('error', issue);
  for (const issue of undecided) line('aviso', issue);
  for (const entry of stale) console.log(`sobra la aceptación ${entry.itemId} ${entry.code}: ${entry.reason}`);
  console.log(
    `content:check: ${units.length} unidades, ${errors.length} errores, ${undecided.length} avisos por decidir`,
  );
  if (errors.length + undecided.length + stale.length > 0) process.exitCode = 1;
}
