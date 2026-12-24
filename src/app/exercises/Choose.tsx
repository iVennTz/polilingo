import { useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

/** Las alternativas de elegir y de completar. */
export function Options({
  options,
  picked,
  locked,
  lang,
  onPick,
}: {
  options: string[];
  picked: number | null;
  locked: boolean;
  lang?: 'it';
  onPick: (index: number) => void;
}) {
  return (
    <ul className="choices">
      {options.map((option, i) => (
        <li key={option}>
          <Button lang={lang} aria-pressed={picked === i} disabled={locked} onClick={() => onPick(i)}>
            {option}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function Choose({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'choose' }>>) {
  const [picked, setPicked] = useState<number | null>(null);
  const [graded, setGraded] = useState<Graded | null>(null);
  const { direction, prompt, options, answer } = exercise;
  const optionsLang = direction === 'es-it' ? 'it' : undefined;

  return (
    <>
      <p className="prompt" lang={direction === 'it-es' ? 'it' : undefined}>
        {prompt}
      </p>
      <Options options={options} picked={picked} locked={graded !== null} lang={optionsLang} onPick={setPicked} />
      <CheckBar
        graded={graded}
        ready={picked !== null}
        note={note}
        gender={gender}
        onCheck={() =>
          setGraded({
            result: picked === answer ? 'correct' : 'wrong',
            expected: <span lang={optionsLang}>{options[answer]}</span>,
          })
        }
        onContinue={(result) => onDone(result, options[picked!])}
      />
    </>
  );
}
