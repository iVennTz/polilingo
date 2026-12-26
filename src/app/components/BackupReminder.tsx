// El recordatorio de respaldo, en la Casa, en Aprender y en Yo.
import { diffDays, isFromWrongClock } from '../../engine/calendar';
import { useApp, useToday } from '../store';
import { useBackup } from '../useBackup';
import { Button } from './Button';
import { Notice } from './Notice';

const EVERY_DAYS = 14;
const FIRST_AFTER_LESSONS = 5;

/** Con `action`, el aviso trae su botón: en Aprender no hay otro a mano. */
export function BackupReminder({ action = false }: { action?: boolean }) {
  const { state } = useApp();
  const { canBackUp, saveBackup } = useBackup();
  const last = state.lastBackupDay;
  const day = useToday();
  const due =
    last === null
      ? Object.keys(state.progress.lessons).length >= FIRST_AFTER_LESSONS
      : // Uno fechado muy adelante salió de una fecha mal puesta: no dice cuándo se hizo.
        diffDays(last, day) >= EVERY_DAYS || isFromWrongClock(last, day);
  if (!due) return null;
  return (
    <Notice>
      <span>Guarda un respaldo de tu avance.</span>
      {action && canBackUp && (
        <Button className="notice-action" onClick={() => void saveBackup()}>
          Guardar respaldo
        </Button>
      )}
    </Notice>
  );
}
