// Las tres metas diarias. Van en Yo y en la bienvenida.
import { useApp } from '../store';
import { Button } from './Button';
import { Icon } from './Icon';

const GOALS = [1, 2, 3] as const;

export const lessonsText = (count: number) => (count === 1 ? '1 lección' : `${count} lecciones`);

export function GoalChoices() {
  const { state, dispatch } = useApp();

  return (
    <ul className="choices goals">
      {GOALS.map((goal) => (
        <li key={goal}>
          <Button
            aria-pressed={state.settings.dailyGoal === goal}
            onClick={() => dispatch({ type: 'settingsChanged', patch: { dailyGoal: goal } })}
          >
            {/* La marca dice cuál está elegida sin depender del color. */}
            {state.settings.dailyGoal === goal && <Icon name="check" />}
            <span>{lessonsText(goal)}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
