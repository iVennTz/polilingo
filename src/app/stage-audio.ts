// Qué audios de etapa del curso hacen falta, cuándo se bajan y si una lección puede contar con ellos.
import { useEffect, useSyncExternalStore } from 'react';
import type { Course, Unit } from '../content/schema';
import { nextLesson, orderedUnits, type CourseProgress } from '../engine/progress';
import { downloadStage, dropOldClips, stageAudioStatus } from '../speech/audio-cache';
import { getAudioIndex, hasItalianVoice } from '../speech/tts';
import { useApp } from './store';

/**
 * Las etapas del curso que conviene tener en el teléfono, con la que está haciendo primero: la de su próxima lección o,
 * con el curso terminado, la última. Si en ella le queda una unidad o menos, también la que sigue.
 */
export function stagesToDownload(course: Course, units: Unit[], progress: CourseProgress): number[] {
  const ordered = orderedUnits(course, units);
  const next = nextLesson(course, units, progress);
  const current = ordered.find((unit) => unit.lessons.some(({ id }) => id === next)) ?? ordered.at(-1);
  if (!current) return [];
  const left = ordered.filter(
    (unit) => unit.stage === current.stage && unit.lessons.some(({ id }) => !Object.hasOwn(progress.lessons, id)),
  );
  const stages = [...new Set(ordered.map(({ stage }) => stage))];
  const following = stages[stages.indexOf(current.stage) + 1];
  return left.length <= 1 && following !== undefined ? [current.stage, following] : [current.stage];
}

/** Baja esas etapas al abrir, cuando cambian y cada vez que vuelve la conexión. Se llama una vez, en App. */
export function useStageDownloads(): void {
  const { state, content } = useApp();
  // Como texto: así el efecto corre solo cuando cambia la lista.
  const wanted = stagesToDownload(content.course, content.units, state.progress).join();

  useEffect(() => {
    const index = getAudioIndex();
    if (index) void dropOldClips(index);
  }, []);

  useEffect(() => {
    const index = getAudioIndex();
    if (!index || !wanted) return undefined;
    const stages = wanted.split(',').map(Number);
    // Una tras otra: la primera es la que ella necesita ya.
    const download = async () => {
      for (const stage of stages) await downloadStage(stage, index);
    };
    const start = () => void download();
    start();
    addEventListener('online', start);
    return () => removeEventListener('online', start);
  }, [wanted]);
}

function subscribeToConnection(onChange: () => void): () => void {
  addEventListener('online', onChange);
  addEventListener('offline', onChange);
  return () => {
    removeEventListener('online', onChange);
    removeEventListener('offline', onChange);
  };
}

export const useOnline = (): boolean => useSyncExternalStore(subscribeToConnection, () => navigator.onLine);

/**
 * Si una lección de esa etapa del curso puede traer ejercicios de escuchar. Solo sin conexión, y con audios grabados,
 * hay algo que mirar: no los trae si no se bajó ninguno y tampoco hay voz italiana.
 */
export function lessonHasAudio(stage: number): true | Promise<boolean> {
  const index = getAudioIndex();
  if (!index || navigator.onLine) return true;
  return stageAudioStatus(stage, index).then((status) => status !== 'missing' || hasItalianVoice());
}
