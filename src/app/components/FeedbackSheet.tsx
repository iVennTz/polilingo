import { useState } from 'react';
import type { GrammarNote } from '../../content/schema';
import type { Verdict } from '../../engine/check';
import type { Exercise } from '../../engine/exercises';
import { Button } from './Button';
import { NoteCard } from './NoteCard';
import { Notice } from './Notice';
import { ReportButton } from './ReportButton';

/** Una respuesta ya corregida, lista para mostrar. */
export interface Graded {
  result: Verdict['result'] | 'skipped'; // 'skipped': se sigue sin que cuente como error
  issue?: Verdict['issue'];
  expected: React.ReactNode; // lo que había que responder, con su idioma marcado
}

const GENDER = { f: 'Palabra femenina.', m: 'Palabra masculina.' } as const;

function message({ result, issue, expected }: Graded): React.ReactNode {
  if (result === 'correct') return 'Bien';
  if (result === 'skipped') return 'Sigamos. Esto no cuenta como error.';
  if (result === 'almost') {
    return issue === 'accent' ? <>Bien. Ojo con la tilde: {expected}</> : <>Bien. Se escribe: {expected}</>;
  }
  return issue === 'double' ? (
    <>Ojo con la doble consonante. La respuesta es: {expected}</>
  ) : (
    <>La respuesta es: {expected}</>
  );
}

export function FeedbackSheet({
  graded,
  exercise,
  userAnswer,
  note,
  gender,
  notice,
  onContinue,
}: {
  graded: Graded;
  exercise: Exercise;
  userAnswer: string;
  note?: GrammarNote;
  gender?: 'm' | 'f';
  notice?: string; // un aviso que hay que ver antes de seguir
  onContinue: () => void;
}) {
  const [noteShown, setNoteShown] = useState(false);

  return (
    <section className={`feedback feedback-${graded.result}`}>
      <p role="status">{message(graded)}</p>
      {gender && <p>{GENDER[gender]}</p>}
      {graded.result === 'wrong' &&
        note &&
        (noteShown ? <NoteCard note={note} /> : <Button onClick={() => setNoteShown(true)}>Ver la nota</Button>)}
      {notice && <Notice>{notice}</Notice>}
      <Button primary onClick={onContinue}>
        Continuar
      </Button>
      <ReportButton exercise={exercise} userAnswer={userAnswer} />
    </section>
  );
}
