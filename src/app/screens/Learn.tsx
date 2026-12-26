// El mapa del curso.
import { useState } from 'react';
import type { Unit } from '../../content/schema';
import { testableStage } from '../../engine/placement';
import { lessonStatus, unitsOfStage } from '../../engine/progress';
import { AudioNotice } from '../components/AudioNotice';
import { BackupReminder } from '../components/BackupReminder';
import { Button } from '../components/Button';
import { ContinueButton } from '../components/ContinueButton';
import { Icon } from '../components/Icon';
import { Poli } from '../components/Poli';
import { useNextLesson, useNextStep } from '../next-lesson';
import { canReview, hasSavedLesson } from '../reducer';
import { useRoute } from '../router';
import { useApp, useToday } from '../store';

export function Learn() {
  const { state, content } = useApp();
  const day = useToday();
  const [, navigate] = useRoute();
  const open = (lessonId: string) => navigate({ name: 'lesson', lessonId });

  const next = useNextLesson();
  const step = useNextStep();
  const stages = content.course.stages
    .map((stage) => ({ stage, units: unitsOfStage(content.course, content.units, stage.id) }))
    .filter(({ units }) => units.length > 0);
  // La etapa actual parte abierta. Lo que ella abre o cierra se recuerda aparte: abrir otra no cierra la actual.
  const current =
    stages.find(({ units }) => units.some((unit) => unit.lessons.some(({ id }) => id === next))) ?? stages.at(-1);
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const testable = testableStage(content.course, content.units, state.progress);
  const reviewReady = !hasSavedLesson(state) && canReview(state.memory, content, day);

  return (
    <main className="screen learn">
      <BackupReminder action />
      <AudioNotice />
      {!step && (
        <div className="all-done">
          <Poli mood="celebra" title="" />
          <p>Terminaste todas las lecciones que hay por ahora.</p>
        </div>
      )}
      {(step || reviewReady) && (
        // El pie: va primero en la lectura y el foco, y en pantalla queda abajo, bajo el pulgar.
        <div className="actions dock">
          {step && <ContinueButton step={step} />}
          {reviewReady && <Button onClick={() => navigate({ name: 'review' })}>Repaso del día</Button>}
        </div>
      )}
      <div className="stages">
        {stages.map(({ stage, units }) => {
          const isOpen = toggled[stage.id] ?? stage.id === current?.stage.id;
          return (
            <section key={stage.id} className="stage">
              <StageHeader
                title={stage.titleEs}
                units={units}
                skipped={state.progress.skippedStages.includes(stage.id)}
                isOpen={isOpen}
                onToggle={() => setToggled((before) => ({ ...before, [stage.id]: !isOpen }))}
              />
              {stage.id === testable && (
                <Button className="skip-stage" onClick={() => navigate({ name: 'stageTest', stage: stage.id })}>
                  Ya sé esto
                </Button>
              )}
              {isOpen && units.map((unit) => <UnitCard key={unit.id} unit={unit} onOpen={open} />)}
            </section>
          );
        })}
      </div>
    </main>
  );
}

/** El encabezado de una etapa: su nombre, cuánto lleva hecho, y al tocarlo se abre o se pliega. */
function StageHeader({
  title,
  units,
  skipped,
  isOpen,
  onToggle,
}: {
  title: string;
  units: Unit[];
  skipped: boolean;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { lessons: done } = useApp().state.progress;
  const lessons = units.flatMap((unit) => unit.lessons);
  const count = lessons.filter(({ id }) => Object.hasOwn(done, id)).length;

  return (
    <h2>
      <button type="button" className="stage-toggle" aria-expanded={isOpen} onClick={onToggle}>
        <span className="stage-title">{title}</span>
        <span className="stage-status">
          <span>{`${count} de ${lessons.length}`}</span>
          {skipped && count < lessons.length && <span>saltada</span>}
        </span>
        <Icon name="fold" />
      </button>
    </h2>
  );
}

function UnitCard({ unit, onOpen }: { unit: Unit; onOpen: (lessonId: string) => void }) {
  const { state, content } = useApp();
  const lessons = unit.lessons.map((lesson, i) => {
    const status = lessonStatus(content.course, content.units, state.progress, lesson.id);
    return { id: lesson.id, number: i + 1, status };
  });
  const done = lessons.filter((lesson) => lesson.status === 'done').length;

  return (
    <article className="unit">
      <h3>{unit.titleEs}</h3>
      <p className="unit-it" lang="it">
        {unit.titleIt}
      </p>
      <p className="unit-situation">{unit.situationEs}</p>
      <p className="unit-progress">{`${done} de ${lessons.length}`}</p>
      <ul className="lessons">
        {lessons.map(({ id, number, status }) => (
          <li key={id}>
            {/* Se ve el número; el nombre completo lo dice el lector de pantalla. */}
            <Button
              className={`lesson lesson-${status}`}
              disabled={status === 'locked'}
              aria-label={`${unit.titleEs}, lección ${number}${status === 'done' ? ', hecha' : ''}`}
              onClick={() => onOpen(id)}
            >
              <span>{number}</span>
              {status === 'done' && <Icon name="check" />}
              {status === 'locked' && <Icon name="lock" />}
            </Button>
          </li>
        ))}
      </ul>
    </article>
  );
}
