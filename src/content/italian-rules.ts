// Los errores típicos de quien habla español al escribir italiano. Solo se usa al revisar el contenido.
import { normalize, tokens } from '../engine/normalize';
import type { IssueCode } from './validate';

const words = (list: string): ReadonlySet<string> => new Set(list.split(' '));
const IMPURE = /^(s[^aeiouàèéìòù']|z|gn|ps|x)/; // piden lo, uno, gli
const CONSONANT = /^[^aeiouàèéìòùh']/;
const VOWEL = /^h?[aeiouàèéìòù]/;
const ESSERE = /^(andat|venut|arrivat|partit|tornat|uscit|entrat|stat|nat|rimast|cadut|diventat)[oaie]$/;
const PARTICIPLE = /(at|ut|it|st|tt|rs|es|rt)[oaie]$/; // solo tras «mi ho» y «ti hai»
const NOUN_TOO = words('partite entrate uscite stati'); // también son sustantivos: solo avisan
const NOUN_PHRASES = new Set(['andata e ritorno', 'stato di famiglia']);
// Números romanos y siglas sin vocal («XX», «IV», «sms»): se leen letra a letra o como ordinal, no como se escriben.
const SPELLED_OUT = /^(x{0,3}(ix|iv|v?i{0,3})|[^aeiouàèéìòù]+)$/;
// Las formas de «tirare», con su clítico si lo lleva: «tiramisù» empieza igual y no es una.
const TIRARE =
  'tir(o|i|a|iamo|iate|ate|ano|ino|ò|ai|asti|ammo|aste|arono|are?|at[oaie]|ando|av[oaie]|avamo|avate|avano|er(ò|à|ai|emo|ete|anno|ei|esti|ebbe|emmo|este|ebbero)|ass(i|e|imo|ero)|(a|ar|ando|ate|iamo)(mi|ti|si|ci|vi|lo|la|li|le))$';
const PHRASAL_SU = new RegExp(`^(mett|mess[oaie]$|${TIRARE})`); // «metti su il caffè», «tira su la serranda»
// La puntuación separa palabras que no se leen juntas; el guion solo cuando va suelto («check-in» es una palabra).
const BREAKS = /[.,;:!?¿¡…()[\]{}"«»“”—–/\n]+|\s-+\s/;
const POSSESSIVE = /^(mi[oae]|miei|tu[oae]|tuoi|su[oae]|suoi|nostr[oaie]|vostr[oaie])$/;
const TRANSITIVE =
  /^(ved|vist|conosc|conosciut|chiam|aiut|cerc|aspett|invit|salut|ascolt|guard|ringrazi|incontr|trov|accompagn|abbracci)/;

/** Las palabras de parentesco ante las que el posesivo va sin artículo. */
export const KIN =
  'padre madre fratello sorella figlio figlia marito moglie nonno nonna zio zia cugino cugina nipote suocero suocera cognato cognata genero nuora mamma papà';

const HAVE = words('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevate avevano');
const BETWEEN = words('già appena mai sempre ancora anche non'); // pueden ir entre auxiliar y participio
const KIN_WORDS = words(KIN);
const CONTRACTING = words('a di da in su');
const CONTRACTIBLE = words('il lo la i gli le');
const NOT_BEFORE_IMPURE = words('il un i del al dal nel sul quel');
const NOT_BEFORE_VOWEL = words('il i del al dal nel sul quel'); // «un amico» es correcto
const BEFORE_CONSONANT_DOUBTFUL = words('lo uno');
const PREPOSITIONS = words('a di da in su con per tra fra');

export interface ItalianIssue {
  code: IssueCode;
  level: 'error' | 'warning';
  message: string;
}

/** Las palabras del texto ya normalizadas, con la elisión aparte: «l'amica» → `l'`, `amica`. */
export function pieces(text: string): string[] {
  return tokens(normalize(text)).flatMap((token) => token.split(/(?<=')(?=.)/));
}

/** `people` son los nombres propios de persona: ante ellos, «a» tras un verbo transitivo es calco del español. */
export function italianIssues(text: string, people: readonly string[] = []): ItalianIssue[] {
  const names = people.map((name) => tokens(normalize(name)));
  return text.split(BREAKS).flatMap((stretch) => stretchIssues(tokens(normalize(stretch)), names));
}

/** Las reglas sobre un tramo sin puntuación. */
function stretchIssues(list: string[], names: string[][]): ItalianIssue[] {
  const issues: ItalianIssue[] = [];

  list.forEach((token, i) => {
    const next = list[i + 1];
    if (next === undefined) return;
    const after = list[i + 2] ?? '';
    const found = (code: IssueCode, level: ItalianIssue['level'], end: number, why: string) => {
      issues.push({ code, level, message: `«${list.slice(i, end + 1).join(' ')}»: ${why}` });
    };

    const previous = list[i - 1] ?? '';
    const article = CONTRACTIBLE.has(next) || next.startsWith("l'");
    // «la Spezia» y «L'Aquila» llevan su artículo; «su» e «in» pueden ser parte del verbo o del nombre anterior.
    const apart =
      (next === 'la' && after === 'spezia') ||
      next === "l'aquila" ||
      (token === 'su' && PHRASAL_SU.test(previous)) ||
      (token === 'in' && previous === 'check');
    if (CONTRACTING.has(token) && article && !apart) {
      found('uncontracted', 'error', i + 1, 'la preposición y el artículo se contraen');
    }

    if (SPELLED_OUT.test(next)) {
      // El sonido con que empieza no se ve escrito: no se juzga el artículo.
    } else if (NOT_BEFORE_IMPURE.has(token) && IMPURE.test(next)) {
      found('wrong-article', 'error', i + 1, 'ante s + consonante, z, gn, ps o x va lo, uno o gli');
    } else if (NOT_BEFORE_VOWEL.has(token) && VOWEL.test(next)) {
      found('wrong-article', 'error', i + 1, "ante vocal va l' o gli");
    } else if (BEFORE_CONSONANT_DOUBTFUL.has(token) && CONSONANT.test(next) && !IMPURE.test(next)) {
      // Aviso y no error: «lo prendo» y «uno di noi» son pronombres.
      found('wrong-article', 'warning', i + 1, 'como artículo, ante esa consonante va il o un');
    }

    if (HAVE.has(token)) {
      let participle = i + 1;
      while (BETWEEN.has(list[participle] ?? '')) participle++;
      const reflexive = (previous === 'mi' && token === 'ho') || (previous === 'ti' && token === 'hai');
      const verb = list[participle] ?? '';
      if (ESSERE.test(verb)) {
        if (!NOUN_PHRASES.has(list.slice(participle, participle + 3).join(' '))) {
          const level = NOUN_TOO.has(verb) ? 'warning' : 'error';
          found('wrong-auxiliary', level, participle, 'ese verbo forma el pasado con essere');
        }
      } else if (reflexive && PARTICIPLE.test(next)) {
        found('wrong-auxiliary', 'error', i + 1, 'un verbo reflexivo forma el pasado con essere');
      }
    }

    const isPerson = () =>
      POSSESSIVE.test(after) || names.some((name) => name.every((part, k) => list[i + 2 + k] === part));
    if (TRANSITIVE.test(token) && next === 'a' && isPerson()) {
      found('a-before-person', 'warning', i + 2, 'el objeto directo va sin «a», también si es una persona');
    }

    if (PREPOSITIONS.has(token) && POSSESSIVE.test(next) && after !== '' && !KIN_WORDS.has(after)) {
      found('bare-possessive', 'warning', i + 2, 'el posesivo pide artículo, salvo ante un parentesco en singular');
    }
  });
  return issues;
}
