// Elige el componente según el tipo de ejercicio.
import { useEffect, useRef } from 'react';
import type { GrammarNote } from '../../content/schema';
import type { Exercise } from '../../engine/exercises';
import type { Outcome } from '../../engine/session';
import type { SpeakMode } from '../../engine/spoken';
import { Choose } from './Choose';
import { DialogueQuestion } from './DialogueQuestion';
import { Fill } from './Fill';
import { ListenChoose } from './ListenChoose';
import { ListenWrite } from './ListenWrite';
import { Match } from './Match';
import { Order } from './Order';
import { Speak } from './Speak';
import { SpeakRepeat } from './SpeakRepeat';
import { Write } from './Write';

export type MicProblem = 'denied' | 'unsupported';

/** Cómo se hace un ejercicio de hablar. */
export interface Speaking {
  mode: SpeakMode;
  canRecord: boolean; // el micrófono no está negado: en «escucha y repite» se puede grabar
  onMicProblem: (reason: MicProblem) => void; // desde el ejercicio que sigue no se reconoce la voz
  onRepeat: () => void; // este mismo ejercicio pasa a «escucha y repite»
  switched?: boolean; // ya pasó: el botón que tenía el foco desapareció
}

export interface ExerciseProps<E extends Exercise = Exercise> {
  exercise: E;
  lexicon: ReadonlySet<string>; // el léxico del idioma en que se escribe la respuesta
  note?: GrammarNote; // la nota de `exercise.noteId`, ya buscada por la pantalla
  gender?: 'm' | 'f'; // el de la palabra de `exercise.itemId`, ya buscado por la pantalla
  speaking?: Speaking; // lo miran solo los de hablar
  onDone: (outcome: Outcome, userAnswer: string) => void;
}

/** La línea que dice qué hacer. */
function instructionFor(exercise: Exercise, speaking?: Speaking): string {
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
      return speaking?.mode === 'repeat' ? 'Escucha y repite' : 'Di la frase en voz alta';
    case 'dialogue':
      return 'Lee el diálogo y responde';
    default:
      // Si aparece un tipo sin su caso, falla el chequeo de tipos.
      return exercise satisfies never;
  }
}

export function ExerciseView(props: ExerciseProps) {
  const instruction = useRef<HTMLParagraphElement>(null);
  const switched = props.speaking?.switched === true;
  // Al pasar a repetir, el foco va a la instrucción nueva: así se avisa qué cambió.
  useEffect(() => {
    if (switched) instruction.current?.focus();
  }, [switched]);

  return (
    <>
      <p ref={instruction} tabIndex={switched ? -1 : undefined} className="instruction">
        {instructionFor(props.exercise, props.speaking)}
      </p>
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
      return props.speaking?.mode === 'repeat' ? (
        <SpeakRepeat {...props} exercise={exercise} />
      ) : (
        <Speak {...props} exercise={exercise} />
      );
    case 'dialogue':
      return <DialogueQuestion {...props} exercise={exercise} />;
    default:
      return exercise satisfies never;
  }
}
