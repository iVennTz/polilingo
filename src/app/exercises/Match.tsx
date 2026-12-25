import { Fragment, useEffect, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

type Side = 'it' | 'es';

// Con este número de desaciertos el ejercicio cuenta como fallado.
const WRONG_FROM = 2;
// Cuánto queda la marca en las dos fichas que no eran pareja.
const WRONG_MARK_MS = 800;

export function Match({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'match' }>>) {
  const [selected, setSelected] = useState<{ side: Side; itemId: string } | null>(null);
  const [formed, setFormed] = useState<string[]>([]); // los pares formados, en el orden en que se formaron
  const [misses, setMisses] = useState(0);
  const [wrong, setWrong] = useState<Record<Side, string> | null>(null); // las dos fichas del último desacierto
  const [graded, setGraded] = useState<Graded | null>(null);
  const { pairs } = exercise;
  // La columna española va en orden alfabético: ni queda enfrentada ni cambia de lugar entre dibujos.
  const columns = { it: pairs, es: pairs.toSorted((a, b) => a.es.localeCompare(b.es, 'es')) };
  const answer = formed
    .map((itemId) => pairs.find((pair) => pair.itemId === itemId)!)
    .map((pair) => `${pair.it} = ${pair.es}`)
    .join('; ');

  // Con otro desacierto parte de nuevo, y al salir del ejercicio no queda corriendo.
  useEffect(() => {
    const timer = wrong ? setTimeout(() => setWrong(null), WRONG_MARK_MS) : undefined;
    return () => clearTimeout(timer);
  }, [wrong]);

  function tap(side: Side, itemId: string) {
    setWrong(null); // tocar otra ficha quita la marca
    if (selected === null || selected.side === side) {
      // Tocar la misma tarjeta la suelta; otra de la misma columna la reemplaza.
      setSelected(selected?.side === side && selected.itemId === itemId ? null : { side, itemId });
      return;
    }
    if (selected.itemId === itemId) setFormed([...formed, itemId]);
    else {
      setMisses(misses + 1);
      setWrong(side === 'it' ? { it: itemId, es: selected.itemId } : { it: selected.itemId, es: itemId });
    }
    setSelected(null);
  }

  const column = (side: Side) => (
    <ul className="choices" data-testid={`match-${side}`} lang={side === 'it' ? 'it' : undefined}>
      {columns[side].map((pair) => (
        <li key={pair.itemId}>
          <Button
            className={wrong?.[side] === pair.itemId ? 'button-wrong' : undefined}
            aria-pressed={selected?.side === side && selected.itemId === pair.itemId}
            disabled={graded !== null || formed.includes(pair.itemId)}
            onClick={() => tap(side, pair.itemId)}
          >
            {pair[side]}
          </Button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="match">
        {column('it')}
        {column('es')}
      </div>
      {/* Siempre presente: el lector de pantalla solo anuncia lo que cambia dentro de una región que ya conocía. */}
      <p className="sr-only" aria-live="polite">
        {wrong && 'No es pareja'}
      </p>
      <CheckBar
        exercise={exercise}
        userAnswer={answer}
        graded={graded}
        ready={formed.length === pairs.length}
        note={note}
        gender={gender}
        onCheck={() =>
          setGraded({
            result: misses >= WRONG_FROM ? 'wrong' : 'correct',
            expected: pairs.map((pair, i) => (
              <Fragment key={pair.itemId}>
                {i > 0 && '; '}
                <span lang="it">{pair.it}</span> = {pair.es}
              </Fragment>
            )),
          })
        }
        onDone={onDone}
      />
    </>
  );
}
