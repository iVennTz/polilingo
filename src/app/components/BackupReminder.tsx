// El recordatorio de respaldo, en Aprender y en Yo.
import { diffDays, isFromWrongClock } from '../../engine/calendar';
import { useApp, useToday } from '../store';
import { Notice } from './Notice';

const EVERY_DAYS = 14;
const FIRST_AFTER_LESSONS = 5;

export function BackupReminder() {
  const { state } = useApp();
  const last = state.lastBackupDay;
  const day = useToday();
  const due =
    last === null
      ? Object.keys(state.progress.lessons).length >= FIRST_AFTER_LESSONS
      : // Uno fechado muy adelante salió de una fecha mal puesta: no dice cuándo se hizo.
        diffDays(last, day) >= EVERY_DAYS || isFromWrongClock(last, day);
  return due ? <Notice>Guarda un respaldo de tu avance.</Notice> : null;
}
