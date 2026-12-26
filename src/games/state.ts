// Lo que los juegos guardan en el estado de la app.
import type { Cost } from '../engine/materials';
import type { HiddenState } from './hidden/hidden';
import type { SavedLevel } from './match/levels';
import type { Prize } from './wheel/wheel';

/** La pregunta de fin de nivel: una palabra en italiano y sus alternativas en español. */
export interface QuizState {
  itemId: string;
  promptIt: string;
  options: string[];
  answer: number;
}
export interface MatchResult {
  level: number;
  won: boolean;
  reward: Cost;
}
export interface GamesState {
  match: { level: number; active: SavedLevel | null; quiz: QuizState | null; last: MatchResult | null };
  /** La frase terminada queda en `active`, para mostrar la respuesta, hasta empezar otra. */
  hidden: { active: HiddenState | null; solved: number };
  wheel: { pending: Prize | null };
  jokerDays: string[]; // día en que se recibió cada comodín de la ruleta
}

export const emptyGames: GamesState = {
  match: { level: 1, active: null, quiz: null, last: null },
  hidden: { active: null, solved: 0 },
  wheel: { pending: null },
  jokerDays: [],
};
