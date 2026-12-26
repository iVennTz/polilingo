// Yo: la racha, los ajustes y el respaldo.
import { useRef, useState } from 'react';
import { USE_RECOGNITION } from '../../engine/spoken';
import { voiceCredit } from '../../speech/credits';
import { sttSupported } from '../../speech/stt';
import { getAudioIndex } from '../../speech/tts';
import { importBackup, type ImportResult } from '../../storage/backup';
import { hasProgress, type AppState, type Settings } from '../../storage/state';
import { BackupReminder } from '../components/BackupReminder';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GoalChoices, lessonsText } from '../components/GoalChoices';
import { Notice } from '../components/Notice';
import { useApp } from '../store';
import { useBackup } from '../useBackup';
import { daysText } from './LessonResult';

/** Las lecciones hechas: lo que dice cuánto avance hay. */
const lessonsDone = ({ progress }: AppState) => Object.keys(progress.lessons).length;

const IMPORT_ERRORS: Record<Extract<ImportResult, { ok: false }>['reason'], string> = {
  corrupt: 'Este archivo está dañado.',
  'not-polilingo': 'Este archivo no es de Polilingo.',
  newer: 'Este respaldo es de una versión más nueva. Actualiza la app primero.',
};

export function Me() {
  const { state, persistent, setAside, unreadable, dispatch, adoptSetAside } = useApp();
  const { settings, streak } = state;
  const [error, setError] = useState('');
  // Lo que reemplazaría el avance si ella lo confirma: un respaldo leído o el avance apartado.
  const [replacement, setReplacement] = useState<AppState | 'setAside' | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { canBackUp, saveBackup } = useBackup();
  const done = lessonsDone(state);
  const progressed = hasProgress(state);
  const incoming = replacement === 'setAside' ? setAside : replacement; // lo que entraría al confirmar
  const audio = getAudioIndex();
  // Un diálogo que quedó abierto ya no podría guardar lo que reemplace: se cierra.
  if (unreadable && replacement) setReplacement(null);

  const change = (patch: Partial<Settings>) => dispatch({ type: 'settingsChanged', patch });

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
    <main className="screen me">
      <section className="group">
        <p className="streak">{`Racha: ${daysText(streak.current)}`}</p>
        <p className="quiet">{`Mejor racha: ${daysText(streak.best)}`}</p>
      </section>

      <section className="group">
        <h2>Meta diaria</h2>
        <GoalChoices />
      </section>

      <section className="group">
        <Switch label="Ejercicios de escuchar" checked={settings.listen} onChange={(listen) => change({ listen })} />
        <Switch label="Ejercicios de hablar" checked={settings.speak} onChange={(speak) => change({ speak })} />
        {settings.speak && !(USE_RECOGNITION && sttSupported()) && (
          <p className="quiet">Sin reconocimiento de voz, practicas repitiendo.</p>
        )}
      </section>

      <section className="group">
        <Switch
          label="Ver la casa en modo simple"
          checked={state.houseMode === 'list'}
          onChange={(simple) => dispatch({ type: 'houseModeChanged', mode: simple ? 'list' : 'auto' })}
        />
      </section>

      <section className="group">
        <BackupReminder />
        {/* Sin una lección terminada ni una etapa saltada todavía no hay nada que perder. */}
        {!persistent && progressed && <Notice>Este teléfono puede borrar tu avance. Guarda un respaldo.</Notice>}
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
      </section>

      <div className="about">
        <p>{`Versión ${__APP_VERSION__}`}</p>
        {audio && <p>{voiceCredit(audio.voice)}</p>}
      </div>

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
      <span>{label}</span>
    </label>
  );
}
