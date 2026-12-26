// `npm run plan:check`: revisa el reparto del curso (content/plan/syllabus.json). Sale con 1 si queda algo por resolver.
import { readFileSync } from 'node:fs';
import { decide, readAccepted } from '../src/content/files';
import { parseSyllabus, planIssues } from '../src/content/plan';

const root = process.cwd();
const syllabus = parseSyllabus(JSON.parse(readFileSync(`${root}/content/plan/syllabus.json`, 'utf8')));
const { errors, undecided, stale } = decide(
  planIssues(syllabus),
  readAccepted(root),
  'plan',
  syllabus.units.map((unit) => unit.id),
);

for (const issue of errors) console.log(`error ${issue.itemId ?? issue.unitId} ${issue.code}: ${issue.message}`);
for (const issue of undecided) console.log(`aviso ${issue.itemId ?? issue.unitId} ${issue.code}: ${issue.message}`);
for (const entry of stale) console.log(`sobra la aceptación ${entry.itemId} ${entry.code}: ${entry.reason}`);

const words = syllabus.units.reduce((total, unit) => total + unit.words.length, 0);
console.log(
  `plan:check: ${syllabus.units.length} unidades, ${words} palabras, ${errors.length} errores, ` +
    `${undecided.length} avisos por decidir`,
);
if (errors.length + undecided.length + stale.length > 0) process.exitCode = 1;
