// Guardar el respaldo, desde Yo y desde el aviso de Aprender.
import { BACKUP_MIME, backupFileName, exportBackup } from '../storage/backup';
import { hasProgress } from '../storage/state';
import { now, today } from './clock';
import { useApp } from './store';

export function useBackup(): { canBackUp: boolean; saveBackup: () => Promise<void> } {
  const { state, hadNewerState, dispatch } = useApp();
  // Respaldar no depende de poder leer: lo jugado se tiene que poder sacar del teléfono. Pide algún avance, para que
  // nunca salga vacío, y un avance más nuevo no está a la vista.
  const canBackUp = hasProgress(state) && !hadNewerState;

  async function saveBackup() {
    const day = today();
    const file = new File([exportBackup(state, new Date(now()))], backupFileName(day), { type: BACKUP_MIME });
    if (await shareOrDownload(file)) dispatch({ type: 'backupExported', today: day });
  }

  return { canBackUp, saveBackup };
}

/**
 * Comparte el archivo y, sin poder compartirlo, lo descarga. Falso si ella cerró la hoja de compartir sin elegir nada:
 * el respaldo no se hizo.
 */
async function shareOrDownload(file: File): Promise<boolean> {
  const data = { files: [file] };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
    }
  }
  download(file);
  return true;
}

function download(file: File): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // No de inmediato: el navegador puede no haber empezado a leer la dirección.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
