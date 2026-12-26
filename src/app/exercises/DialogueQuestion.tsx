// El diálogo de la unidad y una pregunta sobre él. La traducción de cada línea aparece al comprobar.
import { useEffect, useRef, useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { canSpeak, speak } from '../../speech/tts';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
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
  // Quién habla se ve por el nombre y por el lado.
  const speakers = [...new Set(lines.map((line) => line.speaker))];
  const [checked, setChecked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [silent, setSilent] = useState(false); // no hay con qué oírlo: sin voz italiana ni audio
  const mounted = useRef(true);
  const { promptEs, options, answer } = exercise.question;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const firstLine = lines[0]?.it;
  useEffect(() => {
    if (firstLine === undefined) return undefined;
    let here = true;
    void canSpeak(firstLine).then((can) => {
      if (here) setSilent(!can);
    });
    return () => {
      here = false;
    };
  }, [firstLine]);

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
          <h2 className="dialogue-title">{dialogue.titleEs}</h2>
          {!silent && (
            <div className="audio">
              <Button className="listen" disabled={playing} onClick={() => void play()}>
                <Icon name="speaker" />
                Oír el diálogo
              </Button>
            </div>
          )}
          <ul className="dialogue">
            {lines.map((line, i) => (
              <li key={`${dialogue.id}:${i}`} className={speakers.indexOf(line.speaker) % 2 ? 'other' : undefined}>
                <p className="speaker">{line.speaker}</p>
                <p lang="it">{line.it}</p>
                {checked && <p className="translation">{line.es}</p>}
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
