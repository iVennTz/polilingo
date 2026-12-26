// La hoja de un punto de la casa: los objetos de su tipo, para comprarlos, ponerlos y quitarlos.
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../app/components/Button';
import { ConfirmDialog } from '../app/components/ConfirmDialog';
import { DOUBLE_TAP_MS, ignoreSecondTap, isHastyTouch, isSecondTap, tapOf, type Tap } from '../app/components/tap';
import { useRoute } from '../app/router';
import { useApp } from '../app/store';
import { MATERIALS, type Cost } from '../engine/materials';
import type { Wallet } from '../engine/rewards';
import { costText, slotName } from './labels';
import type { DecorSlot } from './schema';
import { buy, type CatalogItem } from './shop';

const HOW = 'Los materiales se ganan en los juegos.';

// Fuera del componente: así se llama una vez, cuando el aviso aparece.
const bringIntoView = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' });

export function DecorSheet({ slot, onClose }: { slot: DecorSlot; onClose: () => void }) {
  const { state, content, dispatch } = useApp();
  const [, navigate] = useRoute();
  const dialog = useRef<HTMLDialogElement>(null);
  const lastTap = useRef<Tap>(undefined);
  const settledAt = useRef(0); // cuándo se abrió la hoja o se cerró el último «sí»
  const titleId = useId();
  const [buying, setBuying] = useState<CatalogItem | null>(null); // el que espera su «sí»
  const [short, setShort] = useState<string | null>(null); // el que se intentó comprar sin que alcanzara
  const { plan, catalog } = content.house;
  const roomName = (roomId: string) => plan.rooms.find(({ id }) => id === roomId)?.nameEs ?? '';
  const items = catalog.filter(({ kind }) => kind === slot.kind);
  // Lo que ella tiene de los materiales que pide este tipo de objeto.
  const has: Cost = {};
  for (const material of MATERIALS) {
    if (items.some(({ cost }) => cost[material])) has[material] = state.wallet.materials[material] ?? 0;
  }
  const holdings = costText(has);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    settledAt.current = performance.now();
    return () => element.close();
  }, []);

  // Cerrada estando todavía en la página, el foco vuelve al punto que la abrió.
  function leave() {
    dialog.current!.close();
    // Bajo «Cerrar» está la barra de secciones: el segundo toque cambiaría de pantalla.
    if (lastTap.current) ignoreSecondTap(lastTap.current);
    onClose();
  }

  function play() {
    leave();
    navigate({ name: 'games' });
  }

  // El segundo toque de un doble toque —el que abrió la hoja, o el de un botón que cambió bajo el dedo— no hace nada.
  function guard(event: React.MouseEvent) {
    if (isHastyTouch(event, settledAt.current) || isSecondTap(event, lastTap.current)) event.stopPropagation();
    else lastTap.current = tapOf(event);
  }

  function answer() {
    settledAt.current = performance.now();
    setBuying(null);
  }

  const put = (itemId: string | null) => dispatch({ type: 'decorPlaced', slotId: slot.id, itemId });

  function ask(item: CatalogItem) {
    const affordable = !('error' in buy(state.house, state.wallet, item));
    setShort(affordable ? null : item.id);
    if (affordable) setBuying(item);
  }

  /** Lo que se dice de un objeto y lo que se puede hacer con él. */
  function about(item: CatalogItem): { note?: string; label?: string; act?: () => void } {
    const [where] = Object.entries(state.house.placed).find(([, itemId]) => itemId === item.id) ?? [];
    if (where === slot.id) return { note: 'Puesto aquí', label: 'Quitar', act: () => put(null) };
    if (state.house.owned.includes(item.id)) {
      const other = plan.slots.find(({ id }) => id === where);
      return { note: other && `Está en ${roomName(other.roomId)}.`, label: 'Poner', act: () => put(item.id) };
    }
    if (item.rare) return { note: 'Llega por la ruleta.' };
    return { note: `Cuesta ${costText(item.cost)}.`, label: 'Comprar', act: () => ask(item) };
  }

  return (
    <>
      <dialog
        ref={dialog}
        className="sheet"
        aria-labelledby={titleId}
        onClickCapture={guard}
        onCancel={(event) => {
          event.preventDefault();
          leave();
        }}
      >
        {/* Todo se desliza menos «Cerrar»: con la letra grande, el título no puede quedarse ocupando la hoja. */}
        <div className="sheet-body">
          <h2 id={titleId}>{`${slotName(plan.slots, slot)} en ${roomName(slot.roomId)}`}</h2>
          {holdings && <p>{`Tienes ${holdings}.`}</p>}
          <p className="quiet">{HOW}</p>
          <ul className="decor-items">
            {items.map((item) => {
              const { note, label, act } = about(item);
              return (
                <li key={item.id}>
                  <span className="decor-name">
                    <span className="decor-title">
                      {item.kind === 'color' && (
                        <span className="swatch" style={{ background: item.model }} aria-hidden="true" />
                      )}
                      <span className="thing-it" lang="it">
                        {item.nameIt}
                      </span>
                    </span>
                    <span className="quiet">{item.nameEs}</span>
                    {note && <span className="decor-note">{note}</span>}
                  </span>
                  {label && (
                    // Nombra su objeto para el lector de pantalla: a la vista, el nombre está al lado.
                    <Button onClick={act}>
                      {label}
                      <span className="sr-only">{` ${item.nameEs}`}</span>
                    </Button>
                  )}
                  <div className="decor-short" role="status">
                    {short === item.id && <p>{`${missingText(state.wallet, item.cost)} ${HOW}`}</p>}
                  </div>
                  {short === item.id && (
                    <span className="decor-play" ref={bringIntoView}>
                      <Button onClick={play}>Ir a Juegos</Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <Button primary onClick={leave}>
          Cerrar
        </Button>
      </dialog>
      {buying && (
        <ConfirmDialog
          question={`¿Comprar ${buying.nameEs} por ${costText(buying.cost)}?`}
          confirmLabel="Comprar"
          ignoreTapsMs={DOUBLE_TAP_MS}
          onConfirm={() => {
            dispatch({ type: 'decorBought', itemId: buying.id });
            answer();
          }}
          onCancel={answer}
        />
      )}
    </>
  );
}

/** «Te faltan 4 de madera.»: lo que no alcanza a cubrir la billetera. */
function missingText(wallet: Wallet, cost: Cost): string {
  const missing: Cost = {};
  for (const material of MATERIALS) {
    const amount = (cost[material] ?? 0) - (wallet.materials[material] ?? 0);
    if (amount > 0) missing[material] = amount;
  }
  const one = Object.values(missing).length === 1 && Object.values(missing)[0] === 1;
  return `${one ? 'Te falta' : 'Te faltan'} ${costText(missing)}.`;
}
