import { useEffect, useId, useRef, useState } from 'react';
import type { GrammarNote } from '../../content/schema';
import type { Verdict } from '../../engine/check';
import type { Exercise } from '../../engine/exercises';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { NoteCard } from './NoteCard';
import { Poli, type PoliMood } from './Poli';
import { ReportButton } from './ReportButton';
import { isSecondTap, type Tap } from './tap';

/** Una respuesta ya corregida, lista para mostrar. */
export interface Graded {
  result: Verdict['result'] | 'skipped'; // 'skipped': se sigue sin que cuente como error
  issue?: Verdict['issue'];
  expected: React.ReactNode; // lo que había que responder, con su idioma marcado
  trapNote?: string; // por qué está mal, cuando lo respondido es una trampa de la frase
}

const GENDER = { f: 'Palabra femenina.', m: 'Palabra masculina.' } as const;

// Cada estado lleva su signo y su expresión, además del color y del texto.
const LOOK: Record<Graded['result'], { icon: IconName; mood: PoliMood }> = {
  correct: { icon: 'check', mood: 'alegre' },
  almost: { icon: 'almost', mood: 'piensa' },
  wrong: { icon: 'cross', mood: 'neutral' }, // ante un error, sin gestos que parezcan celebrarlo
  skipped: { icon: 'skip', mood: 'descansa' },
};

/** Lo que ella escribió, rotulado y debajo de lo correcto. Solo en los de escribir. */
function typed(exercise: Exercise, userAnswer: string): React.ReactNode {
  if (exercise.kind !== 'write' && exercise.kind !== 'listenWrite') return null;
  const lang = exercise.kind === 'write' && exercise.direction === 'it-es' ? undefined : 'it';
  // El lector de pantalla ya lo tiene en el campo: aquí es para compararlo con la vista.
  return (
    <span className="written" aria-hidden="true">
      <span className="written-label">Escribiste: </span>
      <span lang={lang}>{userAnswer}</span>
    </span>
  );
}

/** El texto de la corrección, con la respuesta correcta en su propia línea. */
function message({ result, issue, expected }: Graded, written: React.ReactNode): React.ReactNode {
  if (result === 'correct') return 'Bien';
  if (result === 'skipped') return 'Sigamos. Esto no cuenta como error.';
  const answer = (
    <>
      <span className="expected">{expected}</span>
      {written}
    </>
  );
  if (result === 'almost') {
    return issue === 'accent' ? <>Bien. Ojo con la tilde: {answer}</> : <>Bien. Se escribe: {answer}</>;
  }
  return issue === 'double' ? (
    <>Ojo con la doble consonante. La respuesta es: {answer}</>
  ) : (
    <>La respuesta es: {answer}</>
  );
}

export function FeedbackSheet({
  graded,
  exercise,
  userAnswer,
  note,
  gender,
  tap,
  onContinue,
}: {
  graded: Graded;
  exercise: Exercise;
  userAnswer: string;
  note?: GrammarNote;
  gender?: 'm' | 'f';
  tap?: Tap; // dónde se tocó para corregir
  onContinue: () => void;
}) {
  const [noteShown, setNoteShown] = useState(false);
  const { icon, mood } = LOOK[graded.result];
  const messageId = useId();
  const next = useRef<HTMLButtonElement>(null);
  // "Comprobar" ya no está: el foco sigue en "Continuar", y el lector de pantalla dice con él la corrección.
  useEffect(() => next.current?.focus({ preventScroll: true }), []);

  return (
    <section
      className={`feedback feedback-${graded.result} feedback-of-${exercise.kind}`}
      // "Continuar" puede aparecer justo donde ella tocó: el segundo toque de un doble toque no hace nada.
      onClickCapture={(event) => {
        if (isSecondTap(event, tap)) event.stopPropagation();
      }}
    >
      {/* Solo esto se desplaza. "Continuar" y "Esto está mal" quedan siempre a la vista. */}
      <div className="feedback-body">
        <p id={messageId} className="message" role="status">
          <span className="mark">
            <Icon name={icon} />
          </span>
          {message(graded, typed(exercise, userAnswer))}
        </p>
        {graded.trapNote && <p>{graded.trapNote}</p>}
        <Poli mood={mood} size={56} title="" />
        {gender && <p>{GENDER[gender]}</p>}
        {graded.result === 'wrong' &&
          note &&
          (noteShown ? <NoteCard note={note} /> : <Button onClick={() => setNoteShown(true)}>Ver la nota</Button>)}
      </div>
      <Button ref={next} primary aria-describedby={messageId} onClick={onContinue}>
        Continuar
      </Button>
      <ReportButton exercise={exercise} userAnswer={userAnswer} />
    </section>
  );
}
