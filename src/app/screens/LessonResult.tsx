// Lo que dejó la sesión recién cerrada.
import { useEffect } from 'react';
import { testableStage } from '../../engine/placement';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { Poli } from '../components/Poli';
import { canReview, REVIEW_ID } from '../reducer';
import { useRoute } from '../router';
import { spinsText } from '../../games/ui/labels';
import type { SessionResult } from '../../storage/state';
import { useApp, useToday } from '../store';

export const daysText = (days: number) => (days === 1 ? '1 día' : `${days} días`);

/** Los vanos de la sesión, pintados: uno por ejercicio. Lo que dice se lee en el texto de abajo. */
function Slots({ done, total }: { done: number; total: number }) {
  const slots: React.CSSProperties & Record<'--total' | '--value', number> = { '--total': total, '--value': done };

  return <div className="slots" aria-hidden="true" style={slots} />;
}

/** Lo que dejó una prueba: sin racha, puntos ni meta, que no los toca. */
function TestResult({ result, test }: { result: SessionResult; test: NonNullable<SessionResult['test']> }) {
  const { state, content } = useApp();
  const [, navigate] = useRoute();
  const titleOf = (stage: number | null) => content.course.stages.find(({ id }) => id === stage)?.titleEs;
  const score = `${result.firstTryCorrect} de ${result.total}`;
  const placement = result.lessonId === 'placement';
  // La de nivel aprobada parte en la que sigue; reprobada, en la que probó.
  const start = titleOf(test.passed ? testableStage(content.course, content.units, state.progress) : test.stage);

  return (
    <main className="screen result">
      <Poli mood={test.passed ? 'celebra' : 'alegre'} size={160} title="" />
      {placement ? (
        <div className="headline">
          <h2>Ya sabemos dónde partir</h2>
          {start && <p>{`Partes en «${start}».`}</p>}
        </div>
      ) : (
        <>
          <div className="headline">
            <h2>{test.passed ? `Etapa lista: ${titleOf(test.stage)}` : 'Todavía no'}</h2>
            {/* Con todo omitido no hay nada que contar. */}
            {result.total > 0 && (
              <>
                <Slots done={result.firstTryCorrect} total={result.total} />
                <p className="score">{score}</p>
              </>
            )}
            <p>
              {test.passed
                ? 'Sus unidades quedan abiertas, por si quieres hacerlas.'
                : 'No cambia nada. Sigue con tus lecciones y prueba de nuevo cuando quieras.'}
            </p>
          </div>
          {result.gained.moves > 0 && (
            <div className="gains">
              <p>{`${result.gained.moves} movimientos`}</p>
            </div>
          )}
        </>
      )}
      <div className="dock check-dock">
        <Button primary className="check" onClick={() => navigate({ name: 'home' }, { replace: true })}>
          Seguir
        </Button>
      </div>
    </main>
  );
}

export function LessonResult() {
  const { state, content } = useApp();
  const [, navigate] = useRoute();
  const result = state.lastResult;
  const day = useToday();

  useEffect(() => {
    if (!result) navigate({ name: 'home' }, { replace: true });
  }, [result, navigate]);

  if (!result) return null;
  if (result.test) return <TestResult result={result} test={result.test} />;

  const review = result.lessonId === REVIEW_ID;
  const another = review && canReview(state.memory, content, day);

  return (
    <main className="screen result">
      {/* Con pocos aciertos el tono es el mismo: aquí no se castiga. */}
      <Poli mood={result.perfect || result.goalMet ? 'celebra' : 'alegre'} size={160} title="" />
      <div className="headline">
        <h2>{review ? 'Repaso terminado' : 'Lección terminada'}</h2>
        {/* Con todo omitido no hay nada que contar. */}
        {result.total > 0 && (
          <>
            <Slots done={result.firstTryCorrect} total={result.total} />
            <p className="score">{`${result.firstTryCorrect} de ${result.total}`}</p>
          </>
        )}
      </div>
      <div className="gains">
        <p>{`${result.gained.points} puntos`}</p>
        <p>{`${result.gained.moves} movimientos`}</p>
        {/* El giro de la ruleta se avisa solo si lo dio esta sesión. */}
        {result.gained.spins > 0 && <p>{spinsText(result.gained.spins)}</p>}
      </div>
      <div className="today">
        <p className="streak-line">{`Racha: ${daysText(result.streak)}`}</p>
        {result.goalMet && (
          <p className="goal-met">
            <Icon name="check" />
            Meta de hoy cumplida
          </p>
        )}
      </div>
      {/* Las dos salidas reemplazan la entrada: ninguna deja en el historial una que vuelva a empezar una sesión. */}
      <div className="dock">
        <div className="actions">
          {another && <Button onClick={() => navigate({ name: 'review' }, { replace: true })}>Otro repaso</Button>}
          <Button onClick={() => navigate({ name: 'games' }, { replace: true })}>Jugar</Button>
          <Button primary onClick={() => navigate({ name: 'home' }, { replace: true })}>
            Seguir
          </Button>
        </div>
      </div>
    </main>
  );
}
