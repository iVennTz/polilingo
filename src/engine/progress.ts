// Avance del curso: qué lección está abierta y qué eventos deja cada lección terminada.
import type { Course, Stage, Unit } from '../content/schema';

export interface CourseProgress {
  lessons: Record<string, { day: string; perfect: boolean }>;
  skippedStages: number[];
}

export const emptyProgress: CourseProgress = { lessons: {}, skippedStages: [] };

// El enganche de la casa y de las cartas en Etapas posteriores. La Etapa 1 solo los registra.
export type ProgressEvent =
  | { type: 'firstLesson'; day: string }
  | { type: 'lessonCompleted'; lessonId: string; unitId: string; day: string }
  | { type: 'unitCompleted'; unitId: string; day: string }
  | { type: 'stageCompleted'; stage: number; day: string }
  | { type: 'courseCompleted'; day: string }
  | { type: 'streakMilestone'; days: 7 | 30 | 100; day: string };

/** Las unidades en el orden en que las nombran las etapas del curso. */
export function orderedUnits(course: Course, units: Unit[]): Unit[] {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  return course.stages.flatMap((stage) => stage.unitIds).flatMap((id) => byId.get(id) ?? []);
}

export function lessonStatus(
  course: Course,
  units: Unit[],
  p: CourseProgress,
  lessonId: string,
): 'done' | 'open' | 'locked' {
  if (isDone(p, lessonId)) return 'done';
  const ordered = orderedUnits(course, units);
  const at = ordered.findIndex((unit) => unit.lessons.some((lesson) => lesson.id === lessonId));
  if (at < 0) return 'locked';
  // La primera unidad está abierta; las demás, con la anterior completa o de una etapa saltada.
  const previous = ordered[at - 1];
  if (previous && !isUnitDone(previous, p) && !p.skippedStages.includes(stageOf(course, previous.id).id)) {
    return 'locked';
  }
  const { lessons } = ordered[at];
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  return lessons.slice(0, index).every((lesson) => isDone(p, lesson.id)) ? 'open' : 'locked';
}

/** La primera lección abierta en el orden del curso, o null si no queda ninguna. */
export function nextLesson(course: Course, units: Unit[], p: CourseProgress): string | null {
  const lessons = orderedUnits(course, units).flatMap((unit) => unit.lessons);
  return lessons.find((lesson) => lessonStatus(course, units, p, lesson.id) === 'open')?.id ?? null;
}

/**
 * Anota una lección terminada y dice qué se completó con ella. Repetir una ya hecha devuelve el mismo avance, sin
 * eventos. No mira si estaba abierta: eso lo decide quien la ofrece, con `lessonStatus`.
 */
export function completeLesson(
  course: Course,
  units: Unit[],
  p: CourseProgress,
  lessonId: string,
  perfect: boolean,
  day: string,
): { progress: CourseProgress; events: ProgressEvent[]; repeated: boolean } {
  if (isDone(p, lessonId)) return { progress: p, events: [], repeated: true };
  const ordered = orderedUnits(course, units);
  const unit = ordered.find((u) => u.lessons.some((lesson) => lesson.id === lessonId));
  if (!unit) throw new Error(`La lección ${lessonId} no está en el curso`);

  const progress = { ...p, lessons: { ...p.lessons, [lessonId]: { day, perfect } } };
  const events: ProgressEvent[] = [];
  if (Object.keys(p.lessons).length === 0) events.push({ type: 'firstLesson', day });
  events.push({ type: 'lessonCompleted', lessonId, unitId: unit.id, day });
  if (isUnitDone(unit, progress)) {
    events.push({ type: 'unitCompleted', unitId: unit.id, day });
    const stage = stageOf(course, unit.id);
    if (ordered.filter((u) => stage.unitIds.includes(u.id)).every((u) => isUnitDone(u, progress))) {
      events.push({ type: 'stageCompleted', stage: stage.id, day });
    }
    if (ordered.every((u) => isUnitDone(u, progress))) events.push({ type: 'courseCompleted', day });
  }
  return { progress, events, repeated: false };
}

function isDone(p: CourseProgress, lessonId: string): boolean {
  return Object.hasOwn(p.lessons, lessonId);
}

function isUnitDone(unit: Unit, p: CourseProgress): boolean {
  return unit.lessons.every((lesson) => isDone(p, lesson.id));
}

/** La etapa que nombra la unidad. Solo se pregunta por unidades que salen de `orderedUnits`, que la tienen. */
function stageOf(course: Course, unitId: string): Stage {
  return course.stages.find((stage) => stage.unitIds.includes(unitId))!;
}
