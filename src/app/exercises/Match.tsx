import { Fragment, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

type Side = 'it' | 'es';

// Con este número de desaciertos el ejercicio cuenta como fallado.
const WRONG_FROM = 2;

export function Match({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'match' }>>) {
  const [selected, setSelected] = useState<{ side: Side; itemId: string } | null>(null);
  const [formed, setFormed] = useState<string[]>([]); // los pares formados, en el orden en que se formaron
  const [misses, setMisses] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const { pairs } = exercise;
  // La columna española va en orden alfabético: ni queda enfrentada ni cambia de lugar entre dibujos.
  const columns = { it: pairs, es: pairs.toSorted((a, b) => a.es.localeCompare(b.es, 'es')) };
  const answer = formed
    .map((itemId) => pairs.find((pair) => pair.itemId === itemId)!)
    .map((pair) => `${pair.it} = ${pair.es}`)
    .join('; ');

  function tap(side: Side, itemId: string) {
    if (selected === null || selected.side === side) {
      // Tocar la misma tarjeta la suelta; otra de la misma columna la reemplaza.
      setSelected(selected?.side === side && selected.itemId === itemId ? null : { side, itemId });
      return;
    }
    if (selected.itemId === itemId) setFormed([...formed, itemId]);
    else setMisses(misses + 1);
    setSelected(null);
  }

  const column = (side: Side) => (
    <ul className="choices" data-testid={`match-${side}`} lang={side === 'it' ? 'it' : undefined}>
      {columns[side].map((pair) => (
        <li key={pair.itemId}>
          <Button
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
