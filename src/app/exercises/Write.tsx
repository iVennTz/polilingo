import { useId, useState } from 'react';
import { checkText } from '../../engine/check';
import type { Exercise } from '../../engine/exercises';
import type { Graded } from '../components/FeedbackSheet';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

/** El campo donde ella escribe, sin que el teclado le cambie lo escrito. La prueba de voz usa el mismo. */
export function AnswerInput(props: React.ComponentProps<'input'>) {
  return <input type="text" className="answer" autoCapitalize="off" autoCorrect="off" spellCheck={false} {...props} />;
}

/** El campo donde se escribe la respuesta y su corrección: lo comparten escribir y escuchar y escribir. */
export function TextAnswer({
  exercise,
  accepts,
  answerLang,
  label,
  lexicon,
  note,
  gender,
  onDone,
  children,
}: Pick<ExerciseProps, 'exercise' | 'lexicon' | 'note' | 'gender' | 'onDone'> & {
  accepts: string[];
  answerLang: 'it' | 'es';
  label: Pick<React.ComponentProps<'input'>, 'aria-label' | 'aria-labelledby'>; // cómo se llama el campo
  children?: React.ReactNode;
}) {
  const [text, setText] = useState('');
  const [graded, setGraded] = useState<Graded | null>(null);

  return (
    <>
      <AnswerInput
        {...label}
        lang={answerLang}
        readOnly={graded !== null}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <CheckBar
        exercise={exercise}
        userAnswer={text}
        graded={graded}
        ready={text.trim() !== ''}
        note={note}
        gender={gender}
        onCheck={() => {
          const { result, issue, expected } = checkText(text, accepts, answerLang, lexicon);
          setGraded({ result, issue, expected: <span lang={answerLang}>{expected}</span> });
        }}
        onDone={onDone}
      >
        {children}
      </CheckBar>
    </>
  );
}

export function Write({
  exercise,
  lexicon,
  note,
  gender,
  onDone,
}: ExerciseProps<Extract<Exercise, { kind: 'write' }>>) {
  const promptId = useId();
  const { direction, prompt, accepts } = exercise;

  return (
    <>
      <p id={promptId} className="prompt" lang={direction === 'it-es' ? 'it' : undefined}>
        {prompt}
      </p>
      <TextAnswer
        exercise={exercise}
        accepts={accepts}
        answerLang={direction === 'es-it' ? 'it' : 'es'}
        label={{ 'aria-labelledby': promptId }}
        lexicon={lexicon}
        note={note}
        gender={gender}
        onDone={onDone}
      />
    </>
  );
}
