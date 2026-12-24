import type { GrammarNote } from '../../content/schema';
import { Button } from '../components/Button';
import { FeedbackSheet, type Graded } from '../components/FeedbackSheet';

/** El pie de todo ejercicio: "Comprobar" y, ya comprobado, la respuesta con "Continuar". */
export function CheckBar({
  graded,
  ready,
  note,
  gender,
  onCheck,
  onContinue,
}: {
  graded: Graded | null;
  ready: boolean; // ya hay una respuesta que comprobar
  note?: GrammarNote;
  gender?: 'm' | 'f';
  onCheck: () => void;
  onContinue: (result: Graded['result']) => void;
}) {
  if (graded) {
    return <FeedbackSheet graded={graded} note={note} gender={gender} onContinue={() => onContinue(graded.result)} />;
  }
  return (
    <Button primary className="check" disabled={!ready} onClick={onCheck}>
      Comprobar
    </Button>
  );
}
