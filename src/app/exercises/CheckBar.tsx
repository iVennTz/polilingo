import type { GrammarNote } from '../../content/schema';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import { FeedbackSheet, type Graded } from '../components/FeedbackSheet';
import { ReportButton } from '../components/ReportButton';
import type { ExerciseProps } from './ExerciseView';

/** El pie de todo ejercicio: "Comprobar" y, ya comprobado, la respuesta con "Continuar". */
export function CheckBar({
  exercise,
  userAnswer,
  graded,
  ready,
  note,
  gender,
  onCheck,
  onDone,
  children,
}: {
  exercise: Exercise;
  userAnswer: string; // lo que lleva respondido, tal como lo recibe `onDone`
  graded: Graded | null;
  ready: boolean; // ya hay una respuesta que comprobar
  note?: GrammarNote;
  gender?: 'm' | 'f';
  onCheck: () => void;
  onDone: ExerciseProps['onDone'];
  children?: React.ReactNode; // lo que acompaña a "Comprobar" mientras no se ha comprobado
}) {
  if (graded) {
    return (
      <FeedbackSheet
        graded={graded}
        exercise={exercise}
        userAnswer={userAnswer}
        note={note}
        gender={gender}
        onContinue={() => onDone(graded.result, userAnswer)}
      />
    );
  }
  return (
    <>
      <Button primary className="check" disabled={!ready} onClick={onCheck}>
        Comprobar
      </Button>
      {children}
      {/* Antes de comprobar ella todavía no responde. */}
      <ReportButton exercise={exercise} userAnswer="" />
    </>
  );
}
