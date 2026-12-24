// Elige el componente según el tipo de ejercicio.
import type { GrammarNote } from '../../content/schema';
import type { Exercise } from '../../engine/exercises';
import type { Outcome } from '../../engine/session';
import { Choose } from './Choose';
import { Fill } from './Fill';
import { Match } from './Match';
import { Order } from './Order';
import { Write } from './Write';

export interface ExerciseProps<E extends Exercise = Exercise> {
  exercise: E;
  lexicon: ReadonlySet<string>; // el léxico del idioma en que se escribe la respuesta
  note?: GrammarNote; // la nota de `exercise.noteId`, ya buscada por la pantalla
  gender?: 'm' | 'f'; // el de la palabra de `exercise.itemId`, ya buscado por la pantalla
  onDone: (outcome: Outcome, userAnswer: string) => void;
}

// Escuchar, hablar y diálogo llegan en la tarea 1.13.
const WITH_VIEW = new Set<Exercise['kind']>(['choose', 'match', 'order', 'fill', 'write']);

export function hasView(exercise: Exercise): boolean {
  return WITH_VIEW.has(exercise.kind);
}

/** La línea que dice qué hacer. Los de escuchar, hablar y diálogo no son de aquí todavía. */
function instructionFor(exercise: Exercise): string | null {
  switch (exercise.kind) {
    case 'choose':
      return exercise.direction === 'it-es' ? '¿Qué significa?' : 'Elige cómo se dice en italiano';
    case 'match':
      return 'Une las parejas';
    case 'order':
      return 'Forma la frase en italiano';
    case 'fill':
      return 'Completa la frase';
    case 'write':
      return exercise.direction === 'es-it' ? 'Escribe en italiano' : 'Escribe en español';
    default:
      return null;
  }
}

export function ExerciseView(props: ExerciseProps) {
  const instruction = instructionFor(props.exercise);
  return (
    <>
      {instruction && <p className="instruction">{instruction}</p>}
      <ByKind {...props} />
    </>
  );
}

function ByKind(props: ExerciseProps) {
  const { exercise } = props;
  switch (exercise.kind) {
    case 'choose':
      return <Choose {...props} exercise={exercise} />;
    case 'match':
      return <Match {...props} exercise={exercise} />;
    case 'order':
      return <Order {...props} exercise={exercise} />;
    case 'fill':
      return <Fill {...props} exercise={exercise} />;
    case 'write':
      return <Write {...props} exercise={exercise} />;
    default:
      return null;
  }
}
