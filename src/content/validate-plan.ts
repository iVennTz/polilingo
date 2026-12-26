// Las reglas que comparan el contenido con el reparto (content/plan/). Las llama validate.ts cuando hay un plan.
import { normalize, tokens } from '../engine/normalize';
import { pieces } from './italian-rules';
import { plannedWordId, type ContentPlan, type PlannedUnit } from './plan';
import type { Unit } from './schema';
import type { Issue, IssueCode } from './validate';

const MIN_TRAPPED_PHRASES = 5;
/** Desde esta unidad, quien habla en un diálogo no es de la familia: diría cosas de ella que no le constan. */
const FIRST_UNIT_WITHOUT_FAMILY_SPEAKERS = 'u03';

/** Una palabra que el reparto asigna a una unidad que todavía no se escribe. */
export interface PendingWord {
  id: string;
  unitId: string;
  it: string;
}

/** Todos los identificadores que define una unidad. */
export function unitIds(unit: Unit): string[] {
  return [
    unit.id,
    ...unit.words.map((word) => word.id),
    ...unit.phrases.map((phrase) => phrase.id),
    unit.dialogue.id,
    ...unit.dialogue.questions.map((question) => question.id),
    ...unit.notes.map((note) => note.id),
    ...unit.lessons.map((lesson) => lesson.id),
  ];
}

/** Lo que se lee de una unidad, ítem por ítem. El encabezado lleva el identificador de la unidad. */
export function unitTexts(unit: Unit): { id: string; it: string[]; es: string[] }[] {
  return [
    { id: unit.id, it: [unit.titleIt], es: [unit.titleEs, unit.situationEs] },
    ...unit.words.map((word) => ({ id: word.id, it: [word.it], es: [word.es] })),
    ...unit.phrases.map((phrase) => ({
      id: phrase.id,
      it: [phrase.it, ...phrase.acceptsIt, ...(phrase.traps ?? []).map((trap) => trap.it)],
      es: [
        phrase.es,
        ...phrase.acceptsEs,
        ...(phrase.traps ?? []).map((trap) => trap.noteEs),
        ...(phrase.noVariants ?? []).map((variant) => variant.reason),
      ],
    })),
    {
      id: unit.dialogue.id,
      it: unit.dialogue.lines.flatMap((line) => [line.speaker, line.it]),
      es: [
        unit.dialogue.titleEs,
        ...unit.dialogue.lines.map((line) => line.es),
        ...unit.dialogue.questions.flatMap((question) => [question.promptEs, ...question.options]),
      ],
    },
    ...unit.notes.map((note) => ({
      id: note.id,
      it: note.examples.map((example) => example.it),
      es: [note.titleEs, note.bodyEs, ...note.examples.map((example) => example.es)],
    })),
  ];
}

/** Si esas piezas van seguidas y en ese orden dentro del texto. */
export function containsRun(text: string[], run: string[]): boolean {
  return run.length > 0 && text.some((_, i) => run.every((piece, k) => text[i + k] === piece));
}

/** Los textos del texto que nombran a alguien de la lista, como palabra completa. */
export function namesSomeone(texts: string[], names: string[]): boolean {
  const runs = names.map(pieces);
  return texts.some((text) => {
    const list = pieces(text);
    return runs.some((run) => containsRun(list, run));
  });
}

function issue(code: IssueCode, unitId: string, message: string, itemId?: string): Issue {
  return { unitId, itemId, code, message };
}

function warning(code: IssueCode, unitId: string, message: string, itemId?: string): Issue {
  return { unitId, itemId, code, message, level: 'warning' };
}

/** `units` van en el orden del curso. */
export function planRuleIssues(units: Unit[], plan: ContentPlan, pending: PendingWord[]): Issue[] {
  const planned = new Map(plan.syllabus.units.map((unit) => [unit.id, unit]));
  return [
    ...unknownTokenIssues(units, plan, planned, pending),
    ...units.flatMap((unit) => plannedWordIssues(unit, planned.get(unit.id))),
    ...units.flatMap((unit) => familyIssues(unit, plan, planned.get(unit.id))),
    ...removedIdIssues(units, plan.lock),
    ...units.flatMap(fewTrapsIssues),
    ...wordIdsIssues(units, pending),
  ];
}

/** Las palabras de frases, diálogo y ejemplos ya se presentaron, o son de función, nombres o glosas. */
function unknownTokenIssues(
  units: Unit[],
  plan: ContentPlan,
  planned: Map<string, PlannedUnit>,
  pending: PendingWord[],
): Issue[] {
  const { family, people, places } = plan.names;
  const known = new Set(
    [...plan.functionWords, ...family, ...people, ...places, ...pending.map((word) => word.it)].flatMap(pieces),
  );
  const know = (texts: string[]) => {
    for (const piece of texts.flatMap(pieces)) known.add(piece);
  };
  return units.flatMap((unit) => {
    know(unit.words.flatMap((word) => [word.it, ...(word.forms ?? [])]));
    know(Object.values(unit.newForms ?? {}).flat());
    const glosses = new Set((planned.get(unit.id)?.glosses ?? []).flatMap(pieces));
    const found = (itemId: string, texts: string[], extra: Set<string>): Issue[] => {
      const unknown = [...new Set(texts.flatMap(pieces))].filter(
        (piece) => !known.has(piece) && !extra.has(piece) && !/^\p{N}+$/u.test(piece),
      );
      if (unknown.length === 0) return [];
      const list = unknown.map((piece) => `«${piece}»`).join(', ');
      return [issue('unknown-token', unit.id, `${itemId} usa ${list} sin que se haya presentado`, itemId)];
    };
    return [
      ...unit.phrases.flatMap((phrase) => found(phrase.id, [phrase.it], new Set())),
      ...found(
        unit.dialogue.id,
        unit.dialogue.lines.map((line) => line.it),
        glosses,
      ),
      ...unit.notes.flatMap((note) =>
        found(
          note.id,
          note.examples.map((example) => example.it),
          glosses,
        ),
      ),
    ];
  });
}

/** `plan-mismatch` y `noun-gender`: las palabras de la unidad son las del reparto. */
function plannedWordIssues(unit: Unit, planned: PlannedUnit | undefined): Issue[] {
  if (!planned) return [issue('plan-mismatch', unit.id, `La unidad ${unit.id} no está en el reparto`)];
  const mismatches: Issue[] = [];
  const missingGender: Issue[] = [];
  const count = Math.max(unit.words.length, planned.words.length);
  for (let i = 0; i < count; i++) {
    const word = unit.words[i];
    const wanted = planned.words[i];
    const expectedId = plannedWordId(unit.id, i);
    if (!word || !wanted) {
      const message = word
        ? `${word.id} ("${word.it}") no está en el reparto`
        : `Falta la palabra ${expectedId} del reparto ("${wanted.it}")`;
      mismatches.push(issue('plan-mismatch', unit.id, message, word?.id ?? expectedId));
    } else {
      // Sin lección (0) no se compara: eso ya lo dice `lesson-coverage`.
      const lesson = unit.lessons.findIndex((l) => l.wordIds.includes(word.id)) + 1;
      const differences = [
        ['id', word.id, expectedId],
        ['it', word.it, wanted.it],
        ['es', word.es, wanted.es],
        ['pos', word.pos, wanted.pos],
        ['gender', word.gender ?? 'mf', wanted.gender ?? 'mf'],
        ['lección', lesson || wanted.lesson, wanted.lesson],
      ].filter(([, actual, expected]) => actual !== expected);
      if (differences.length > 0) {
        const list = differences.map(([field, actual, expected]) => `${field} "${actual}" y no "${expected}"`);
        mismatches.push(issue('plan-mismatch', unit.id, `${word.id}: ${list.join(', ')}`, word.id));
      }
    }
    if (word?.pos === 'noun' && !word.gender && wanted?.gender !== 'mf') {
      missingGender.push(issue('noun-gender', unit.id, `"${word.it}" es un sustantivo y no dice su género`, word.id));
    }
  }
  return [...mismatches, ...missingGender];
}

function familyIssues(unit: Unit, plan: ContentPlan, planned: PlannedUnit | undefined): Issue[] {
  const { family } = plan.names;
  const flagged = new Set<string>();
  if (planned && !planned.family) {
    for (const { id, it, es } of unitTexts(unit)) {
      if (namesSomeone([...it, ...es], family)) flagged.add(id);
    }
  }
  if (unit.id >= FIRST_UNIT_WITHOUT_FAMILY_SPEAKERS) {
    const speakers = unit.dialogue.lines.map((line) => line.speaker);
    if (namesSomeone(speakers, family)) flagged.add(unit.dialogue.id);
  }
  return [...flagged].map((itemId) =>
    issue('family-not-planned', unit.id, `${itemId} nombra a la familia donde no corresponde`, itemId),
  );
}

/** Un identificador del candado no desaparece nunca: el avance guardado lo nombra. */
function removedIdIssues(units: Unit[], lock: string[]): Issue[] {
  const present = new Set(units.flatMap(unitIds));
  return lock
    .filter((id) => !present.has(id))
    .map((id) => issue('id-removed', id.split('-')[0], `Falta ${id}, que ya estaba en el candado`, id));
}

function fewTrapsIssues(unit: Unit): Issue[] {
  const trapped = unit.phrases.filter((phrase) => (phrase.traps?.length ?? 0) > 0).length;
  if (trapped >= MIN_TRAPPED_PHRASES) return [];
  const message = `${trapped} frases con trampa: conviene que sean ${MIN_TRAPPED_PHRASES} o más`;
  return [warning('few-traps', unit.id, message)];
}

/** `wordIds` son las palabras ya vistas que aparecen en la frase, por su `it` o por una de sus formas. */
function wordIdsIssues(units: Unit[], pending: PendingWord[]): Issue[] {
  // Por cada palabra, las secuencias de piezas con que puede aparecer.
  const runs = new Map<string, string[][]>();
  const add = (wordId: string, texts: string[]) => {
    runs.set(wordId, [...(runs.get(wordId) ?? []), ...texts.map(pieces)]);
  };
  for (const word of pending) add(word.id, [word.it]);
  return units.flatMap((unit) => {
    for (const word of unit.words) add(word.id, [word.it, ...(word.forms ?? [])]);
    for (const [wordId, forms] of Object.entries(unit.newForms ?? {})) add(wordId, forms);
    return unit.phrases.flatMap((phrase) => {
      const text = pieces(phrase.it);
      const appear = [...runs].filter(([, list]) => list.some((run) => containsRun(text, run))).map(([id]) => id);
      const missing = appear.filter((id) => !phrase.wordIds.includes(id));
      const extra = phrase.wordIds.filter((id) => !appear.includes(id));
      if (missing.length === 0 && extra.length === 0) return [];
      const parts = [
        missing.length > 0 ? `faltan ${missing.join(', ')}` : '',
        extra.length > 0 ? `sobran ${extra.join(', ')}` : '',
      ].filter(Boolean);
      return [warning('word-ids', unit.id, `${phrase.id} en wordIds: ${parts.join('; ')}`, phrase.id)];
    });
  });
}

/** Cuántas palabras tiene una frase, contadas como las fichas que se ordenan: «l'amica» es una. */
export function wordCount(text: string): number {
  return tokens(normalize(text)).length;
}
