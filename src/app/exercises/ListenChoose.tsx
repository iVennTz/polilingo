import type { Exercise } from '../../engine/exercises';
import { ChoiceAnswer } from './Choose';
import type { ExerciseProps } from './ExerciseView';
import { AudioButtons, PauseVoiceButton } from './voice';

export function ListenChoose({
  exercise,
  note,
  gender,
  onDone,
}: ExerciseProps<Extract<Exercise, { kind: 'listenChoose' }>>) {
  return (
    <>
      <AudioButtons text={exercise.audioText} />
      <ChoiceAnswer
        exercise={exercise}
        options={exercise.options}
        answer={exercise.answer}
        note={note}
        gender={gender}
        onDone={onDone}
      >
        <PauseVoiceButton onPause={() => onDone('skipped', '')}>Ahora no puedo escuchar</PauseVoiceButton>
      </ChoiceAnswer>
    </>
  );
}
