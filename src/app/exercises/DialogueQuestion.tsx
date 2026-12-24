// El diálogo de la unidad y una pregunta sobre él. La traducción de cada línea aparece al comprobar.
import { useEffect, useRef, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { speak } from '../../speech/tts';
import { Button } from '../components/Button';
import { useApp } from '../store';
import { ChoiceAnswer } from './Choose';
import type { ExerciseProps } from './ExerciseView';

export function DialogueQuestion({
  exercise,
  note,
  gender,
  onDone,
}: ExerciseProps<Extract<Exercise, { kind: 'dialogue' }>>) {
  const { content } = useApp();
  // Si el diálogo ya no estuviera en el contenido, la pregunta guardada se puede responder igual.
  const dialogue = content.units.map((unit) => unit.dialogue).find(({ id }) => id === exercise.dialogueId);
  const lines = dialogue?.lines ?? [];
  const [checked, setChecked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const mounted = useRef(true);
  const { promptEs, options, answer } = exercise.question;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Una línea por llamada, esperando cada una: la Etapa 1b graba un audio por línea.
  async function play() {
    setPlaying(true);
    for (const line of lines) {
      // `speak` también se resuelve si otra frase la corta: si ella ya siguió, no se dice la que viene.
      if (!mounted.current) return;
      await speak(line.it);
    }
    setPlaying(false);
  }

  return (
    <>
      {dialogue && (
        <>
          <h2>{dialogue.titleEs}</h2>
          <Button disabled={playing} onClick={() => void play()}>
            Oír el diálogo
          </Button>
          <ul className="dialogue">
            {lines.map((line, i) => (
              <li key={`${dialogue.id}:${i}`}>
                <p className="speaker">{line.speaker}</p>
                <p lang="it">{line.it}</p>
                {checked && <p>{line.es}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="prompt">{promptEs}</p>
      <ChoiceAnswer
        exercise={exercise}
        options={options}
        answer={answer}
        note={note}
        gender={gender}
        onCheck={() => setChecked(true)}
        onDone={onDone}
      />
    </>
  );
}
