// Lo que dejó la sesión recién cerrada.
import { useEffect } from 'react';
import { Button } from '../components/Button';
import { canReview, REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { useApp, useToday } from '../store';

export const daysText = (days: number) => (days === 1 ? '1 día' : `${days} días`);

export function LessonResult() {
  const { state, content } = useApp();
  const [, navigate] = useRoute();
  const result = state.lastResult;
  const day = useToday();

  useEffect(() => {
    if (!result) navigate({ name: 'learn' }, { replace: true });
  }, [result, navigate]);

  if (!result) return null;

  const review = result.lessonId === REVIEW_ID;
  const another = review && canReview(state.memory, content, day);

  return (
    <main className="screen">
      <h2>{review ? 'Repaso terminado' : 'Lección terminada'}</h2>
      {/* Con todo omitido no hay nada que contar. */}
      {result.total > 0 && <p>{`${result.firstTryCorrect} de ${result.total}`}</p>}
      <p>{`${result.gained.points} puntos`}</p>
      <p>{`${result.gained.moves} movimientos`}</p>
      <p>{`Racha: ${daysText(result.streak)}`}</p>
      {result.goalMet && <p>Meta de hoy cumplida</p>}
      {/* Las dos salidas reemplazan la entrada: ninguna deja en el historial una que vuelva a empezar una sesión. */}
      <div className="actions">
        {another && <Button onClick={() => navigate({ name: 'review' }, { replace: true })}>Otro repaso</Button>}
        <Button primary onClick={() => navigate({ name: 'learn' }, { replace: true })}>
          Seguir
        </Button>
      </div>
    </main>
  );
}
