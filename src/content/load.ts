// El contenido real: lo que hay en content/, revisado con el esquema.
import { z } from 'zod';
import type { AudioIndex } from '../speech/audio';
import { parseHouseMap, parseHousePlan } from '../house/schema';
import { parseCatalog } from '../house/shop';
import { parseCourse, parseUnit, type Content } from './schema';

// Las rutas parten de la raíz del proyecto y van escritas aquí mismo: Vite no admite variables en estas llamadas.
// Con `eager` el contenido queda dentro del paquete de la app, así que está disponible sin conexión.
const courseFiles = import.meta.glob('/content/course.json', { eager: true, import: 'default' });
const unitFiles = import.meta.glob('/content/units/*.json', { eager: true, import: 'default' });
const audioFiles = import.meta.glob('/content/audio.json', { eager: true, import: 'default' });

// El índice de audios lo escribe tools/voz/generar.py.
const audioIndexSchema = z.strictObject({
  voice: z.string().min(1).nullable(), // null: todavía no hay voces grabadas
  clips: z.record(
    z.string(),
    z.strictObject({ file: z.string().min(1), stage: z.int().min(0), ms: z.int().positive() }),
  ),
});

const houseFiles = import.meta.glob(['/content/casa.json', '/content/casa-map.json', '/content/catalog.json'], {
  eager: true,
  import: 'default',
});

export function loadContent(): Content {
  return {
    course: parseCourse(courseFiles['/content/course.json']),
    units: Object.values(unitFiles).map((raw) => parseUnit(raw)),
    house: {
      plan: parseHousePlan(houseFiles['/content/casa.json']),
      map: parseHouseMap(houseFiles['/content/casa-map.json']),
      catalog: parseCatalog(houseFiles['/content/catalog.json']),
    },
  };
}

/** Los audios grabados, o null si todavía no hay: entonces todo suena con la voz italiana del teléfono. */
export function loadAudioIndex(): AudioIndex | null {
  const { voice, clips } = audioIndexSchema.parse(audioFiles['/content/audio.json']);
  return voice === null ? null : { voice, clips };
}
