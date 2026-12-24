// Elige el componente según el tipo de ejercicio.
import type { GrammarNote } from '../../content/schema';
import type { Exercise } from '../../engine/exercises';
import type { Outcome } from '../../engine/session';
import { Choose } from './Choose';
import { DialogueQuestion } from './DialogueQuestion';
import { Fill } from './Fill';
import { ListenChoose } from './ListenChoose';
import { ListenWrite } from './ListenWrite';
import { Match } from './Match';
import { Order } from './Order';
import { Speak } from './Speak';
import { Write } from './Write';

export interface ExerciseProps<E extends Exercise = Exercise> {
  exercise: E;
  lexicon: ReadonlySet<string>; // el léxico del idioma en que se escribe la respuesta
  note?: GrammarNote; // la nota de `exercise.noteId`, ya buscada por la pantalla
  gender?: 'm' | 'f'; // el de la palabra de `exercise.itemId`, ya buscado por la pantalla
  micNotice?: string; // el aviso para la hoja, si aquí niega el micrófono y no se va a ver otro ejercicio
  onDone: (outcome: Outcome, userAnswer: string) => void;
}

/** La línea que dice qué hacer. */
function instructionFor(exercise: Exercise): string {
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
    case 'listenChoose':
      return 'Escucha y elige qué significa';
    case 'listenWrite':
      return 'Escucha y escribe en italiano';
    case 'speak':
      return 'Di la frase en voz alta';
    case 'dialogue':
      return 'Lee el diálogo y responde';
    default:
      // Si aparece un tipo sin su caso, falla el chequeo de tipos.
      return exercise satisfies never;
  }
}

export function ExerciseView(props: ExerciseProps) {
  return (
    <>
      <p className="instruction">{instructionFor(props.exercise)}</p>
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
    case 'listenChoose':
      return <ListenChoose {...props} exercise={exercise} />;
    case 'listenWrite':
      return <ListenWrite {...props} exercise={exercise} />;
    case 'speak':
      return <Speak {...props} exercise={exercise} />;
    case 'dialogue':
      return <DialogueQuestion {...props} exercise={exercise} />;
    default:
      return exercise satisfies never;
  }
}
