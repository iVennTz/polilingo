// Los textos que nombran a la familia: Pablo los lee antes de que se publiquen. Solo se usa al revisar el contenido.
import { normalize, tokens } from '../engine/normalize';
import { KIN, pieces } from './italian-rules';
import type { Dialogue, GrammarNote, Phrase, Unit, Word } from './schema';
import { namesSomeone, unitTexts } from './validate-plan';

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));

const KIN_IT = words(
  `${KIN} genitori padri madri figli figlie fratelli sorelle mariti mogli nonni nonne zii zie cugini cugine nipoti suoceri suocere cognati cognate generi nuore mamme bisnonno bisnonna fratellino sorellina nipotino nipotina parente parenti fidanzato fidanzata`,
);
const KIN_ES: ReadonlySet<string> = new Set(
  'padre madre papá mamá hermano hermana hijo hija marido esposo esposa abuelo abuela abuelito abuelita tío tía primo prima sobrino sobrina nieto nieta suegro suegra cuñado cuñada yerno nuera pariente novio novia bisabuelo bisabuela hermanito hermanita'
    .split(' ')
    .flatMap((word) => [word, `${word}s`]),
);
// No afirman nada de nadie en particular: entran a la lectura y no cuentan para el tope.
const FAMILY = words(
  'famiglia famiglie familia familias familiares genitore fidanzati sorelline bisnonni babbo nonnina',
);
const POSSESSIVES = words('miei tuoi suoi'); // «i miei», «dai tuoi»
const BEFORE_POSSESSIVE = words('i ai dei dai nei sui coi');

type Texts = ReturnType<typeof unitTexts>[number];

/** Nombra a alguien de la familia o trae una palabra de parentesco. */
function namesFamily({ it, es }: Texts, family: string[]): boolean {
  return (
    namesSomeone([...it, ...es], family) ||
    it.some((text) => pieces(text).some((piece) => KIN_IT.has(piece))) ||
    es.some((text) => tokens(normalize(text)).some((token) => KIN_ES.has(token)))
  );
}

function mentionsFamily({ it, es }: Texts): boolean {
  return (
    [...it, ...es].some((text) =>
      pieces(text).some(
        (piece, i, list) =>
          FAMILY.has(piece) ||
          (POSSESSIVES.has(piece) && BEFORE_POSSESSIVE.has(list[i - 1])) ||
          (piece === 'tuyos' && list[i - 1] === 'los'),
      ),
    ) ||
    // Las explicaciones en español citan palabras italianas.
    es.some((text) => pieces(text).some((piece) => KIN_IT.has(piece)))
  );
}

/** Las frases con nombre o parentesco: a lo más 4 por unidad. */
export function familyPhrases(unit: Unit, family: string[]): string[] {
  const phrases = new Set(unit.phrases.map((phrase) => phrase.id));
  return unitTexts(unit)
    .filter((item) => phrases.has(item.id) && namesFamily(item, family))
    .map((item) => item.id);
}

/** Lo que hay que leer, escrito para leerlo. Ese mismo texto dice después si cambió. */
export function familyTexts(units: Unit[], family: string[]): { id: string; body: string }[] {
  return units.flatMap((unit) => {
    // Una palabra suelta del vocabulario («figlio») no afirma nada de nadie.
    const loose = new Set(unit.words.filter((word) => tokens(normalize(word.it)).length === 1).map((word) => word.id));
    const bodies = itemBodies(unit);
    return unitTexts(unit)
      .filter((item) =>
        loose.has(item.id)
          ? namesSomeone([...item.it, ...item.es], family)
          : namesFamily(item, family) || mentionsFamily(item),
      )
      .map((item) => ({ id: item.id, body: bodies.get(item.id) ?? '' }));
  });
}

/** Lo leído suma lo entregado que sigue igual: lo que cambió o se agregó después vuelve a la lista. */
export function markRead(
  read: Record<string, string>,
  delivered: Record<string, string>,
  now: { id: string; body: string }[],
): Record<string, string> {
  const same = now.filter(({ id, body }) => delivered[id] === body).map(({ id, body }) => [id, body] as const);
  return { ...read, ...Object.fromEntries(same) };
}

const alternatives = (label: string, texts: string[]) => (texts.length > 0 ? [`- ${label}: ${texts.join(' / ')}`] : []);

function itemBodies(unit: Unit): Map<string, string> {
  return new Map([
    [unit.id, `**${unit.titleIt}** (${unit.id})  \n${unit.titleEs}\n\n${unit.situationEs}`],
    ...unit.words.map((word) => [word.id, wordBody(word)] as const),
    ...unit.phrases.map((phrase) => [phrase.id, phraseBody(phrase)] as const),
    [unit.dialogue.id, dialogueBody(unit.dialogue)],
    ...unit.notes.map((note) => [note.id, noteBody(note)] as const),
  ]);
}

function wordBody(word: Word): string {
  return `**${word.it}** (${word.id})  \n${word.es}`;
}

function phraseBody(phrase: Phrase): string {
  const others = [
    ...alternatives('También vale en italiano', phrase.acceptsIt),
    ...alternatives('También vale en español', phrase.acceptsEs),
    ...(phrase.traps ?? []).map((trap) => `- Trampa (está mal a propósito): **${trap.it}** ${trap.noteEs}`),
    ...(phrase.noVariants ?? []).map((variant) => `- No se acepta: **${variant.text}** ${variant.reason}`),
  ];
  const head = `**${phrase.it}** (${phrase.id})  \n${phrase.es}`;
  return others.length > 0 ? `${head}\n\n${others.join('\n')}` : head;
}

function dialogueBody(dialogue: Dialogue): string {
  const lines = dialogue.lines.map((line, i) => `${i + 1}. ${line.speaker}: **${line.it}**  \n   ${line.es}`);
  const questions = dialogue.questions.map((question) => {
    const options = question.options.map((option, i) => (i === question.answer ? `**${option}** (correcta)` : option));
    return `- ${question.promptEs} (${question.id})  \n  Opciones: ${options.join(' / ')}`;
  });
  return [`### Diálogo: ${dialogue.titleEs} (${dialogue.id})`, lines.join('\n'), questions.join('\n')].join('\n\n');
}

function noteBody(note: GrammarNote): string {
  const examples = note.examples.map((example) => `- **${example.it}**  \n  ${example.es}`);
  return [`**${note.titleEs}** (${note.id})  \n${note.bodyEs}`, examples.join('\n')].join('\n\n');
}

/** El archivo que lee Pablo: los textos pendientes, unidad por unidad. */
export function familyList(units: Unit[], pending: { id: string; body: string }[]): string {
  const sections = units
    .toSorted((a, b) => a.id.localeCompare(b.id))
    .flatMap((unit) => {
      const bodies = pending.filter(({ id }) => id.startsWith(unit.id)).map(({ body }) => body);
      return bodies.length > 0 ? [`## Unidad ${Number(unit.id.slice(1))}: ${unit.titleEs}`, ...bodies] : [];
    });
  const intro = [
    '# Frases que nombran a la familia',
    'Son los textos que aún no has leído, o que cambiaron, donde aparece la familia. El repositorio es público: léelos antes de que se publiquen.',
    'Primero va el italiano y abajo el español. «También vale» son otras respuestas que la app da por buenas. Si algo no te gusta, anota el código que va al lado y qué cambiarías. Para nombrar una línea de un diálogo: su código y su número.',
  ];
  return `${[...intro, ...sections].join('\n\n')}\n`;
}
