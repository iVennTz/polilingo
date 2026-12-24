// El mapa del curso.
import type { Unit } from '../../content/schema';
import { lessonStatus, nextLesson } from '../../engine/progress';
import { BackupReminder } from '../components/BackupReminder';
import { Button } from '../components/Button';
import { canReview, hasSavedLesson } from '../reducer';
import { useRoute } from '../router';
import { useApp, useToday } from '../store';

export function Learn() {
  const { state, content } = useApp();
  const day = useToday();
  const [, navigate] = useRoute();
  const open = (lessonId: string) => navigate({ name: 'lesson', lessonId });

  // Una lección a medias se retoma. El repaso guardado no es una lección del contenido.
  const saved = state.activeSession?.lessonId;
  const inCourse = content.units.some((unit) => unit.lessons.some((lesson) => lesson.id === saved));
  const next = saved && inCourse ? saved : nextLesson(content.course, content.units, state.progress);
  const reviewReady = !hasSavedLesson(state) && canReview(state.memory, content, day);

  return (
    <main className="screen">
      <BackupReminder />
      <div className="actions">
        {next ? (
          <Button primary onClick={() => open(next)}>
            Continuar
          </Button>
        ) : (
          <p>Terminaste todas las lecciones que hay por ahora.</p>
        )}
        {reviewReady && <Button onClick={() => navigate({ name: 'review' })}>Repaso del día</Button>}
      </div>
      {content.course.stages.map((stage) => {
        const units = stage.unitIds.flatMap((id) => content.units.find((unit) => unit.id === id) ?? []);
        if (units.length === 0) return null;
        return (
          <section key={stage.id}>
            <h2>{stage.titleEs}</h2>
            {units.map((unit) => (
              <UnitCard key={unit.id} unit={unit} onOpen={open} />
            ))}
          </section>
        );
      })}
    </main>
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
      <p lang="it">{unit.titleIt}</p>
      <p>{unit.situationEs}</p>
      <p>{`${done} de ${lessons.length}`}</p>
      <ul className="choices">
        {lessons.map(({ id, number, status }) => (
          <li key={id}>
            <Button disabled={status === 'locked'} onClick={() => onOpen(id)}>
              {`${unit.titleEs}, lección ${number}${status === 'done' ? ', hecha' : ''}`}
            </Button>
          </li>
        ))}
      </ul>
    </article>
  );
}
