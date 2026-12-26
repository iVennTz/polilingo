import type { Exercise } from '../../engine/exercises';
import type { ExerciseProps } from './ExerciseView';
import { AudioButtons, PauseVoiceButton } from './voice';
import { TextAnswer } from './Write';

export function ListenWrite({
  exercise,
  lexicon,
  note,
  gender,
  onDone,
}: ExerciseProps<Extract<Exercise, { kind: 'listenWrite' }>>) {
  return (
    <>
      <AudioButtons text={exercise.audioText} />
      <TextAnswer
        exercise={exercise}
        accepts={exercise.accepts}
        traps={exercise.traps}
        answerLang="it"
        label={{ 'aria-label': 'Escucha y escribe en italiano' }}
        lexicon={lexicon}
        note={note}
        gender={gender}
        onDone={onDone}
      >
        <PauseVoiceButton onPause={() => onDone('skipped', '')}>Ahora no puedo escuchar</PauseVoiceButton>
      </TextAnswer>
    </>
  );
}
