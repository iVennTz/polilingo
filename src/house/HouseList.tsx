// Los lugares de la casa, uno bajo otro: las cajas por abrir y lo que ya está puesto. Es la casa del modo simple y lo
// que sigue al plano.
import { useRef, useState } from 'react';
import { Button } from '../app/components/Button';
import { Icon } from '../app/components/Icon';
import { isSecondTap, tapOf, type Tap } from '../app/components/tap';
import { useApp } from '../app/store';
import type { Content } from '../content/schema';
import { DecorSheet } from './DecorSheet';
import { slotName } from './labels';
import type { DecorSlot, Furniture, Room } from './schema';
import type { HouseStatus } from './unlocks';

/** El título de un lugar en la lista: a él lleva el plano. */
export const roomHeadingId = (roomId: string) => `lugar-${roomId}`;

// Fuera del componente: así cada una se llama una vez, cuando el elemento aparece.
const bringIntoView = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'center' });
const takeFocus = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

export function HouseList({ status, highlight }: { status: HouseStatus; highlight: string | null }) {
  const { state, content, dispatch } = useApp();
  const lastTap = useRef<Tap>(undefined);
  const [opened, setOpened] = useState<Furniture | null>(null);
  const [decorating, setDecorating] = useState<DecorSlot | null>(null);

  function open(event: React.MouseEvent, piece: Furniture) {
    // El segundo toque de un doble toque caería sobre la caja que quede en ese mismo lugar de la pantalla.
    if (isSecondTap(event, lastTap.current)) return;
    lastTap.current = tapOf(event);
    dispatch({ type: 'boxOpened', furnitureId: piece.id });
    setOpened(piece);
  }

  return (
    <div className="house-list">
      {/* La región existe desde antes: así el lector de pantalla anuncia lo que se abre. */}
      <p className="sr-only" role="status">
        {opened && `Abriste la caja: ${opened.nameIt}, ${opened.nameEs}`}
      </p>
      {content.house.plan.rooms.map((room) => {
        const pieces = content.house.plan.furniture.filter((piece) => piece.roomId === room.id);
        // En el orden del plano: al abrirse una caja, su mueble queda en el mismo renglón.
        const shown = pieces.filter((piece) => ['ready', 'placed'].includes(status.furniture[piece.id]));
        const sealed = pieces.filter((piece) => status.furniture[piece.id] === 'sealed');
        const headingId = roomHeadingId(room.id);
        // Se decora solo lo abierto: las reglas guardan lo que se les pida, así que se filtra aquí.
        const points = status.rooms[room.id] ? content.house.plan.slots.filter((slot) => slot.roomId === room.id) : [];

        return (
          <section key={room.id} className="room" aria-labelledby={headingId}>
            <h3 id={headingId} tabIndex={-1}>
              {room.nameEs}{' '}
              <span className="room-it" lang="it">
                {room.nameIt}
              </span>
            </h3>
            {!status.rooms[room.id] && (
              <p className="quiet room-locked">
                <Icon name="lock" />
                <span>{opensWhen(content, room)}</span>
              </p>
            )}
            {shown.length > 0 && (
              <ul className="things">
                {shown.map((piece) =>
                  status.furniture[piece.id] === 'ready' ? (
                    <li
                      key={piece.id}
                      className={`box box-ready${piece.id === highlight ? ' box-new' : ''}`}
                      ref={piece.id === highlight ? bringIntoView : undefined}
                    >
                      <Button className="open-box" onClick={(event) => open(event, piece)}>
                        <Icon name="box" />
                        <span>
                          Abrir caja<span className="sr-only">{` de ${room.nameEs}`}</span>
                        </span>
                        {piece.id === highlight && <span className="box-tag">Caja nueva</span>}
                      </Button>
                    </li>
                  ) : (
                    <li key={piece.id} className="thing" tabIndex={-1} ref={piece === opened ? takeFocus : undefined}>
                      <span className="thing-it" lang="it">
                        {piece.nameIt}
                      </span>
                      <span className="quiet">{piece.nameEs}</span>
                    </li>
                  ),
                )}
              </ul>
            )}
            {sealed.length > 0 && <p className="quiet">{sealedText(content, sealed)}</p>}
            {points.length > 0 && (
              <>
                <h4 className="decor-head">Decorar</h4>
                <ul className="decor-points">
                  {points.map((slot) => {
                    const item = content.house.catalog.find(({ id }) => id === state.house.placed[slot.id]);
                    const name = slotName(content.house.plan.slots, slot);
                    return (
                      <li key={slot.id}>
                        <button type="button" className="decor-row" onClick={() => setDecorating(slot)}>
                          <span aria-hidden="true">{name}</span>
                          <span className="sr-only">{`${name} de ${room.nameEs}: `}</span>
                          <span className="decor-value">
                            {item ? (
                              <>
                                <span className="thing-it" lang="it">
                                  {item.nameIt}
                                </span>
                                <span className="quiet">{item.nameEs}</span>
                              </>
                            ) : (
                              <span className="decor-empty">Elegir</span>
                            )}
                          </span>
                          {item?.kind === 'color' && (
                            <span className="swatch" style={{ background: item.model }} aria-hidden="true" />
                          )}
                          <Icon name="chevron" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        );
      })}
      {decorating && <DecorSheet slot={decorating} onClose={() => setDecorating(null)} />}
    </div>
  );
}

/** Con qué etapa del curso se abre un lugar cerrado. */
function opensWhen({ course, house }: Content, room: Room): string {
  const number = house.map.rooms[room.id];
  const stage = course.stages.find(({ id }) => id === number);
  return `Se abre al terminar la etapa ${number}${stage ? `: ${stage.titleEs}` : ''}.`;
}

/** Cuántas cajas quedan cerradas en un lugar abierto, y con qué llega la próxima. */
function sealedText({ units, house }: Content, sealed: Furniture[]): string {
  const one = sealed.length === 1;
  const count = one ? '1 caja cerrada.' : `${sealed.length} cajas cerradas.`;
  const arrives = one ? 'Llega' : 'La próxima llega';
  // Primero la de la unidad más cercana; las que trae una etapa del curso, al final.
  const [unitId] = sealed.flatMap((piece) => house.map.furniture[piece.id] ?? []).toSorted();
  const unit = units.find(({ id }) => id === unitId);
  if (unit) return `${count} ${arrives} con «${unit.titleEs}».`;
  const stage = house.map.stageFurniture[sealed[0].id];
  return stage ? `${count} ${arrives} al terminar la etapa ${stage}.` : count;
}
