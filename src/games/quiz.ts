// La pregunta de fin de nivel, sobre una palabra del repaso. El azar llega de afuera.
import type { Unit } from '../content/schema';
import { optionsFor } from '../engine/exercises';
import { normalize } from '../engine/normalize';
import type { Rng } from '../engine/rng';
import type { QuizState } from './state';

const OPTIONS = 4;

/** `null` si no hay cuatro palabras vistas, o no alcanzan a dar cuatro traducciones distintas. */
export function buildQuiz(seenItemIds: string[], units: Unit[], rng: Rng): QuizState | null {
  const seen = new Set(seenItemIds);
  const words = units.flatMap((unit) => unit.words).filter((word) => seen.has(word.id));
  if (words.length < OPTIONS) return null;
  const word = words[rng.int(words.length)];
  // Otra traducción de la misma palabra italiana también sería correcta: no sirve de alternativa.
  const italian = normalize(word.it);
  const pool = words.filter((other) => other === word || normalize(other.it) !== italian);
  const { options, answer } = optionsFor(word, 'es', { pool, rng });
  return options.length < OPTIONS ? null : { itemId: word.id, promptIt: word.it, options, answer };
}
