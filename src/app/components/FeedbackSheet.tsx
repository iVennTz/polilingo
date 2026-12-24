import { useState } from 'react';
import type { GrammarNote } from '../../content/schema';
import type { Verdict } from '../../engine/check';
import { Button } from './Button';
import { NoteCard } from './NoteCard';

/** Una respuesta ya corregida, lista para mostrar. */
export interface Graded {
  result: Verdict['result'];
  issue?: Verdict['issue'];
  expected: React.ReactNode; // lo que había que responder, con su idioma marcado
}

const GENDER = { f: 'Palabra femenina.', m: 'Palabra masculina.' } as const;

function message({ result, issue, expected }: Graded): React.ReactNode {
  if (result === 'correct') return 'Bien';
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
  note,
  gender,
  onContinue,
}: {
  graded: Graded;
  note?: GrammarNote;
  gender?: 'm' | 'f';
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
      <Button primary onClick={onContinue}>
        Continuar
      </Button>
    </section>
  );
}
