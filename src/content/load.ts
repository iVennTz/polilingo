// El contenido real: lo que hay en content/, revisado con el esquema.
import { parseCourse, parseUnit, type Content } from './schema';

// Las rutas parten de la raíz del proyecto y van escritas aquí mismo: Vite no admite variables en estas llamadas.
// Con `eager` el contenido queda dentro del paquete de la app, así que está disponible sin conexión.
const courseFiles = import.meta.glob('/content/course.json', { eager: true, import: 'default' });
const unitFiles = import.meta.glob('/content/units/*.json', { eager: true, import: 'default' });

export function loadContent(): Content {
  return {
    course: parseCourse(courseFiles['/content/course.json']),
    units: Object.values(unitFiles).map((raw) => parseUnit(raw)),
  };
}
