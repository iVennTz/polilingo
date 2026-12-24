// Yo: la racha, los ajustes y el respaldo.
import { useRef, useState } from 'react';
import { BACKUP_MIME, backupFileName, exportBackup, importBackup, type ImportResult } from '../../storage/backup';
import type { AppState, Settings } from '../../storage/state';
import { now, today } from '../clock';
import { BackupReminder } from '../components/BackupReminder';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Notice } from '../components/Notice';
import { useApp } from '../store';
import { daysText } from './LessonResult';

const GOALS = [1, 2, 3] as const;

/** Las lecciones hechas: lo que dice cuánto avance hay. */
const lessonsDone = ({ progress }: AppState) => Object.keys(progress.lessons).length;
const lessonsText = (count: number) => (count === 1 ? '1 lección' : `${count} lecciones`);

const IMPORT_ERRORS: Record<Extract<ImportResult, { ok: false }>['reason'], string> = {
  corrupt: 'Este archivo está dañado.',
  'not-polilingo': 'Este archivo no es de Polilingo.',
  newer: 'Este respaldo es de una versión más nueva. Actualiza la app primero.',
};

export function Me() {
  const { state, persistent, setAside, hadNewerState, unreadable, dispatch, adoptSetAside } = useApp();
  const { settings, streak } = state;
  const [error, setError] = useState('');
  // Lo que reemplazaría el avance si ella lo confirma: un respaldo leído o el avance apartado.
  const [replacement, setReplacement] = useState<AppState | 'setAside' | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Respaldar no depende de poder leer: lo jugado se tiene que poder sacar del teléfono. Pide una lección, para que
  // nunca salga vacío, y un avance más nuevo no está a la vista.
  const done = lessonsDone(state);
  const canBackUp = done > 0 && !hadNewerState;
  const incoming = replacement === 'setAside' ? setAside : replacement; // lo que entraría al confirmar
  // Un diálogo que quedó abierto ya no podría guardar lo que reemplace: se cierra.
  if (unreadable && replacement) setReplacement(null);

  const change = (patch: Partial<Settings>) => dispatch({ type: 'settingsChanged', patch });

  async function saveBackup() {
    const day = today();
    const file = new File([exportBackup(state, new Date(now()))], backupFileName(day), { type: BACKUP_MIME });
    if (await shareOrDownload(file)) dispatch({ type: 'backupExported', today: day });
  }

  async function read(file: File) {
    setError('');
    // Un archivo que no se deja leer cuenta como dañado.
    const result = importBackup(await file.text().catch(() => ''));
    if (result.ok) setReplacement(result.state);
    else setError(IMPORT_ERRORS[result.reason]);
  }

  function replace() {
    setReplacement(null);
    if (replacement === 'setAside') void adoptSetAside();
    else if (replacement) dispatch({ type: 'imported', state: replacement });
  }

  return (
    <main className="screen">
      <p>{`Racha: ${daysText(streak.current)}`}</p>
      <p>{`Mejor racha: ${daysText(streak.best)}`}</p>

      <h2>Meta diaria</h2>
      <ul className="choices">
        {GOALS.map((goal) => (
          <li key={goal}>
            <Button aria-pressed={settings.dailyGoal === goal} onClick={() => change({ dailyGoal: goal })}>
              {lessonsText(goal)}
            </Button>
          </li>
        ))}
      </ul>

      <Switch label="Ejercicios de escuchar" checked={settings.listen} onChange={(listen) => change({ listen })} />
      <Switch label="Ejercicios de hablar" checked={settings.speak} onChange={(speak) => change({ speak })} />

      <BackupReminder />
      {!persistent && <Notice>Este teléfono puede borrar tu avance. Guarda un respaldo.</Notice>}
      <div className="actions">
        <Button disabled={!canBackUp} onClick={() => void saveBackup()}>
          Guardar respaldo
        </Button>
        <Button disabled={unreadable} onClick={() => fileInput.current!.click()}>
          Recuperar respaldo
        </Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".txt,text/plain"
        data-testid="backup-file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Vacío de nuevo: elegir el mismo archivo otra vez también tiene que avisar.
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      {error && <Notice>{error}</Notice>}
      {setAside && (
        <>
          <p>Hay un avance anterior guardado</p>
          <Button disabled={unreadable} onClick={() => setReplacement('setAside')}>
            Recuperarlo
          </Button>
        </>
      )}

      <p>{`Versión ${__APP_VERSION__}`}</p>

      {incoming && (
        <ConfirmDialog
          question={
            // Dos frases, cada una en su elemento: el aviso y lo que se compara.
            <>
              <span>Esto reemplaza tu avance actual.</span>{' '}
              <span>{`Trae ${lessonsText(lessonsDone(incoming))} y ahora tienes ${done}.`}</span>
            </>
          }
          confirmLabel="Reemplazar"
          onConfirm={replace}
          onCancel={() => setReplacement(null)}
        />
      )}
    </main>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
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
