import { useId, useState } from 'react';
import type { Trap } from '../../content/schema';
import { checkText } from '../../engine/check';
import type { Exercise } from '../../engine/exercises';
import type { Graded } from '../components/FeedbackSheet';
import { Poli } from '../components/Poli';
import { CheckBar } from './CheckBar';
import type { ExerciseProps } from './ExerciseView';

/**
 * El campo donde ella escribe, sin que el teclado le cambie lo escrito. Crece con lo escrito: con la letra grande la
 * respuesta baja de línea en vez de cortarse. La prueba de voz usa el mismo.
 */
export function AnswerInput(props: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={1}
      className="answer"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      {...props}
    />
  );
}

/** El campo donde se escribe la respuesta y su corrección: lo comparten escribir y escuchar y escribir. */
export function TextAnswer({
  exercise,
  accepts,
  traps,
  answerLang,
  label,
  lexicon,
  note,
  gender,
  onDone,
  children,
}: Pick<ExerciseProps, 'exercise' | 'lexicon' | 'note' | 'gender' | 'onDone'> & {
  accepts: string[];
  traps?: Trap[];
  answerLang: 'it' | 'es';
  label: Pick<React.ComponentProps<'textarea'>, 'aria-label' | 'aria-labelledby'>; // cómo se llama el campo
  children?: React.ReactNode;
}) {
  const [text, setText] = useState('');
  const [graded, setGraded] = useState<Graded | null>(null);
  const ready = text.trim() !== '';

  function check() {
    const { result, issue, expected, note: trapNote } = checkText(text, accepts, answerLang, lexicon, traps);
    setGraded({ result, issue, expected: <span lang={answerLang}>{expected}</span>, trapNote });
  }

  return (
    <>
      <AnswerInput
        {...label}
        className={graded?.result === 'wrong' ? 'answer answer-wrong' : 'answer'}
        lang={answerLang}
        readOnly={graded !== null}
        value={text}
        onChange={(event) => setText(event.target.value.replaceAll('\n', ' '))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault(); // la respuesta es de una línea
          if (!ready || graded) return;
          event.currentTarget.blur(); // cierra el teclado, para que se vea la corrección
          check();
        }}
      />
      <CheckBar
        exercise={exercise}
        userAnswer={text}
        graded={graded}
        ready={ready}
        note={note}
        gender={gender}
        onCheck={check}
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
      <div className="scene">
        {/* Adorno: acompaña la frase. Con poco lugar se esconde (base.css). */}
        <div className="scene-portrait">
          <Poli mood="neutral" size={96} title="" />
        </div>
        <p id={promptId} className="prompt" lang={direction === 'it-es' ? 'it' : undefined}>
          {prompt}
        </p>
      </div>
      <TextAnswer
        exercise={exercise}
        accepts={accepts}
        traps={exercise.traps}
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
