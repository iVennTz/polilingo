import { useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

// Ya corregido, cómo queda marcada una alternativa: con su signo y lo que oye el lector, además del color.
const MARKS = {
  right: { icon: 'check', heard: 'Respuesta correcta' },
  wrong: { icon: 'cross', heard: 'Tu respuesta, equivocada' },
} as const;

/** Las alternativas de elegir y de completar. */
export function Options({
  options,
  picked,
  answer,
  locked,
  lang,
  onPick,
}: {
  options: string[];
  picked: number | null;
  answer: number; // la correcta: se marca recién al quedar corregido
  locked: boolean;
  lang?: 'it';
  onPick: (index: number) => void;
}) {
  return (
    <ul className="choices options">
      {options.map((option, i) => {
        const how = !locked ? undefined : i === answer ? 'right' : i === picked ? 'wrong' : undefined;
        const mark = how && MARKS[how];
        return (
          <li key={option}>
            <Button
              className={how && `option-${how}`}
              lang={lang}
              aria-pressed={picked === i}
              disabled={locked}
              onClick={() => onPick(i)}
            >
              {option}
              {mark && <Icon name={mark.icon} />}
            </Button>
            {mark && <span className="sr-only">{mark.heard}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Elegir una alternativa y comprobarla: lo comparten elegir, escuchar y elegir, y el diálogo. */
export function ChoiceAnswer({
  exercise,
  options,
  answer,
  lang,
  note,
  gender,
  onCheck,
  onDone,
  children,
}: Pick<ExerciseProps, 'exercise' | 'note' | 'gender' | 'onDone'> & {
  options: string[];
  answer: number;
  lang?: 'it';
  onCheck?: () => void;
  children?: React.ReactNode;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [graded, setGraded] = useState<Graded | null>(null);

  return (
    <>
      <Options
        options={options}
        picked={picked}
        answer={answer}
        locked={graded !== null}
        lang={lang}
        onPick={setPicked}
      />
      <CheckBar
        exercise={exercise}
        userAnswer={picked === null ? '' : options[picked]}
        graded={graded}
        ready={picked !== null}
        note={note}
        gender={gender}
        onCheck={() => {
          setGraded({
            result: picked === answer ? 'correct' : 'wrong',
            expected: <span lang={lang}>{options[answer]}</span>,
          });
          onCheck?.();
        }}
        onDone={onDone}
      >
        {children}
      </CheckBar>
    </>
  );
}

export function Choose({ exercise, note, gender, onDone }: ExerciseProps<Extract<Exercise, { kind: 'choose' }>>) {
  const { direction, prompt, options, answer } = exercise;

  return (
    <>
      <p className="prompt" lang={direction === 'it-es' ? 'it' : undefined}>
        {prompt}
      </p>
      <ChoiceAnswer
        exercise={exercise}
        options={options}
        answer={answer}
        lang={direction === 'es-it' ? 'it' : undefined}
        note={note}
        gender={gender}
        onDone={onDone}
      />
    </>
  );
}
