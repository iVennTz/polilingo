import { useId, useState } from 'react';
import { checkText } from '../../engine/check';
import type { Exercise } from '../../engine/exercises';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

export function Write({
  exercise,
  lexicon,
  note,
  gender,
  onDone,
}: ExerciseProps<Extract<Exercise, { kind: 'write' }>>) {
  const [text, setText] = useState('');
  const [graded, setGraded] = useState<Graded | null>(null);
  const promptId = useId();
  const { direction, prompt, accepts } = exercise;
  const answerLang = direction === 'es-it' ? 'it' : 'es';

  return (
    <>
      <p id={promptId} className="prompt" lang={direction === 'it-es' ? 'it' : undefined}>
        {prompt}
      </p>
      <input
        type="text"
        className="answer"
        aria-labelledby={promptId}
        lang={answerLang}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        readOnly={graded !== null}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <CheckBar
        graded={graded}
        ready={text.trim() !== ''}
        note={note}
        gender={gender}
        onCheck={() => {
          const { result, issue, expected } = checkText(text, accepts, answerLang, lexicon);
          setGraded({ result, issue, expected: <span lang={answerLang}>{expected}</span> });
        }}
        onContinue={(result) => onDone(result, text)}
      />
    </>
  );
}
