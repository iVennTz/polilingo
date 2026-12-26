// Qué está abierto en la casa. Sale de los eventos del curso y de las cajas que ella abrió: no se guarda aparte.
import type { Course } from '../content/schema';
import type { ProgressEvent } from '../engine/progress';
import type { HouseMap, HousePlan } from './schema';

export interface HouseState {
  openedBoxes: string[];
  owned: string[];
  /** Punto de decoración → objeto puesto en él. */
  placed: Record<string, string>;
}

export const emptyHouse: HouseState = { openedBoxes: [], owned: [], placed: {} };

/** En un lugar cerrado, caja cerrada, caja lista para abrir y mueble puesto. */
export type FurnitureState = 'hidden' | 'sealed' | 'ready' | 'placed';

export interface HouseStatus {
  rooms: Record<string, boolean>;
  furniture: Record<string, FurnitureState>;
}

export function houseStatus(
  plan: HousePlan,
  map: HouseMap,
  course: Course,
  events: ProgressEvent[],
  house: HouseState,
): HouseStatus {
  const skipped = new Set<number>();
  const units = new Set<string>();
  for (const event of events) {
    if (event.type === 'unitCompleted') units.add(event.unitId);
    // Una etapa saltada da por sabidas sus unidades.
    if (event.type === 'stageSkipped') {
      skipped.add(event.stage);
      for (const id of course.stages.find((stage) => stage.id === event.stage)?.unitIds ?? []) units.add(id);
    }
  }
  // Terminada es con todas sus unidades de hoy. `stageCompleted` no basta: quedó anotado con las que la etapa tenía ese
  // día, y la 1 se publicó primero con dos.
  const stages = new Set(
    course.stages
      .filter(({ id, unitIds }) => skipped.has(id) || (unitIds.length > 0 && unitIds.every((unit) => units.has(unit))))
      .map(({ id }) => id),
  );

  const rooms = Object.fromEntries(plan.rooms.map(({ id }) => [id, id === map.startRoom || stages.has(map.rooms[id])]));
  const opened = new Set(house.openedBoxes);
  const stateOf = (id: string, roomId: string): FurnitureState => {
    if (!rooms[roomId]) return 'hidden';
    if (opened.has(id)) return 'placed';
    return units.has(map.furniture[id]) || stages.has(map.stageFurniture[id]) ? 'ready' : 'sealed';
  };
  const furniture = Object.fromEntries(plan.furniture.map(({ id, roomId }) => [id, stateOf(id, roomId)]));
  return { rooms, furniture };
}

/** Abre una caja lista. En cualquier otro caso, también al repetirlo, devuelve el mismo objeto. */
export function openBox(house: HouseState, status: HouseStatus, furnitureId: string): HouseState {
  if (status.furniture[furnitureId] !== 'ready' || house.openedBoxes.includes(furnitureId)) return house;
  return { ...house, openedBoxes: [...house.openedBoxes, furnitureId] };
}
