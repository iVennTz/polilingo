// El respaldo: un archivo con el estado y su checksum, para guardarlo fuera del teléfono y recuperarlo.
import { CURRENT_SCHEMA_VERSION, migrate, StateError, type AppState } from './state';

export type ImportResult = { ok: true; state: AppState } | { ok: false; reason: 'not-polilingo' | 'corrupt' | 'newer' };

// Texto plano aunque por dentro sea JSON: Chrome en Android no deja compartir archivos `.json`.
export const BACKUP_MIME = 'text/plain';
const APP = 'polilingo';

export function backupFileName(day: string): string {
  return `polilingo-respaldo-${day}.txt`;
}

export function exportBackup(s: AppState, now: Date): string {
  const state: AppState = { ...s, activeSession: null };
  return JSON.stringify({
    app: APP,
    schemaVersion: state.schemaVersion,
    exportedAt: now.toISOString(),
    checksum: checksum(state),
    state,
  });
}

/** Nunca lanza: lo que no sirve vuelve con su motivo. */
export function importBackup(text: string): ImportResult {
  try {
    const file: Partial<Record<'app' | 'schemaVersion' | 'checksum' | 'state', unknown>> = JSON.parse(text) ?? {};
    if (file.app !== APP) return { ok: false, reason: 'not-polilingo' };
    // Antes que el checksum: una versión más nueva podría calcularlo de otra forma.
    if (typeof file.schemaVersion === 'number' && file.schemaVersion > CURRENT_SCHEMA_VERSION) {
      return { ok: false, reason: 'newer' };
    }
    if (file.checksum !== checksum(file.state)) return { ok: false, reason: 'corrupt' };
    return { ok: true, state: migrate(file.state) };
  } catch (error) {
    return { ok: false, reason: error instanceof StateError ? error.reason : 'corrupt' };
  }
}

/** FNV-1a de 32 bits sobre el JSON del estado, en hexadecimal. */
function checksum(state: unknown): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(JSON.stringify(state))) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
