import { useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

export function Order({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'order' }>>) {
  // Las fichas puestas, por su lugar en `tokens`: así una palabra repetida son dos fichas distintas.
  const [placed, setPlaced] = useState<number[]>([]);
  const [graded, setGraded] = useState<Graded | null>(null);
  const { promptEs, tokens, solution, accepts } = exercise;
  const built = placed.map((at) => tokens[at]).join(' ');

  const card = (at: number, onClick: () => void) => (
    <li key={at}>
      <Button disabled={graded !== null} onClick={onClick}>
        {tokens[at]}
      </Button>
    </li>
  );

  return (
    <>
      <p className="prompt">{promptEs}</p>
      <ul className="choices order-answer" data-testid="order-answer" lang="it">
        {placed.map((at) => card(at, () => setPlaced(placed.filter((other) => other !== at))))}
      </ul>
      <ul className="choices" data-testid="order-bank" lang="it">
        {[...tokens.keys()]
          .filter((at) => !placed.includes(at))
          .map((at) => card(at, () => setPlaced([...placed, at])))}
      </ul>
      <CheckBar
        exercise={exercise}
        userAnswer={built}
        graded={graded}
        ready={placed.length > 0}
        note={note}
        gender={gender}
        onCheck={() =>
          setGraded({
            result: [solution, ...accepts].some((words) => words.join(' ') === built) ? 'correct' : 'wrong',
            expected: <span lang="it">{solution.join(' ')}</span>,
          })
        }
        onDone={onDone}
      />
    </>
  );
}
