// `npm run content:lexicon`: comprueba el italiano de las unidades y del reparto contra los diccionarios (los de npm
// y, para lo que no conocen, simplemma). Sale con 1 si queda una forma por decidir o sobra una aceptación.
import {
  decide,
  knownToSimplemma,
  readAccepted,
  readContent,
  readDictionaries,
  readLexiconOk,
  readPlan,
} from '../src/content/files';
import { formsToAsk, italianLexicon, lexiconIssues } from '../src/content/lexicon';

const root = process.cwd();
const content = readContent(root);
const plan = readPlan(root);
const ok = readLexiconOk(root);
const raw = readDictionaries(root);
const asked = formsToAsk(content, plan, italianLexicon(raw), ok);
const lexicon = italianLexicon(raw, knownToSimplemma(root, asked));
const { errors, undecided, stale } = decide(
  lexiconIssues(content, plan, lexicon, ok),
  readAccepted(root),
  'lexicon',
  plan.syllabus.units.map((unit) => unit.id),
);

for (const issue of errors) console.log(`error ${issue.itemId ?? issue.unitId} ${issue.code}: ${issue.message}`);
for (const issue of undecided) console.log(`aviso ${issue.itemId ?? issue.unitId} ${issue.code}: ${issue.message}`);
for (const entry of stale) console.log(`sobra la aceptación ${entry.itemId} ${entry.code}: ${entry.reason}`);
console.log(`content:lexicon: ${errors.length + undecided.length} formas por decidir`);
if (errors.length + undecided.length + stale.length > 0) process.exitCode = 1;
