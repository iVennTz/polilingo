import { useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import { Options } from './Choose';
import type { ExerciseProps } from './ExerciseView';

// Entre el espacio y lo que sigue va un espacio, salvo que siga un signo de puntuación.
const STARTS_WITH_PUNCTUATION = /^\p{P}/u;

export function Fill({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'fill' }>>) {
  const [picked, setPicked] = useState<number | null>(null);
  const [graded, setGraded] = useState<Graded | null>(null);
  const { before, after, answer, options, es } = exercise;

  return (
    <>
      <p className="prompt" lang="it">
        {before && `${before} `}
        <span>_____</span>
        {STARTS_WITH_PUNCTUATION.test(after) ? after : ` ${after}`}
      </p>
      <p>{es}</p>
      <Options options={options} picked={picked} locked={graded !== null} lang="it" onPick={setPicked} />
      <CheckBar
        exercise={exercise}
        userAnswer={picked === null ? '' : options[picked]}
        graded={graded}
        ready={picked !== null}
        note={note}
        gender={gender}
        onCheck={() =>
          setGraded({
            result: options[picked!] === answer ? 'correct' : 'wrong',
            expected: <span lang="it">{answer}</span>,
          })
        }
        onDone={onDone}
      />
    </>
  );
}
