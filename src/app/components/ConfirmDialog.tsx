import { useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button';

/** Un diálogo de la app, no el del navegador. El gesto "atrás" de Android sobre él lo cierra. */
export function ConfirmDialog({
  question,
  confirmLabel,
  cancelLabel = 'Cancelar',
  cancelFirst = false,
  ignoreTapsMs = 0,
  onConfirm,
  onCancel,
}: {
  question: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  cancelFirst?: boolean; // va primero y queda enfocado al abrir
  ignoreTapsMs?: number; // recién aparecido, cuánto tardan los botones en hacer caso; Escape y "atrás" no esperan
  onConfirm: () => void;
  onCancel: () => void; // también es lo que hacen Escape y "atrás"
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const questionId = useId();
  // Sin esto, el segundo toque de un doble toque, el mismo que lo abrió, respondería sin que ella lea la pregunta.
  const [deaf, setDeaf] = useState(ignoreTapsMs > 0);

  useEffect(() => {
    const timer = deaf ? setTimeout(() => setDeaf(false), ignoreTapsMs) : undefined;
    return () => clearTimeout(timer);
  }, [deaf, ignoreTapsMs]);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  // Se quita lo que hacen, no se deshabilitan: se verían distintos.
  // Lo que no pierde nada es lo que más se ve.
  const cancel = (
    <Button primary onClick={deaf ? undefined : onCancel}>
      {cancelLabel}
    </Button>
  );

  return (
    <dialog ref={dialog} aria-labelledby={questionId} onCancel={onCancel}>
      <p id={questionId}>{question}</p>
      <div className="actions dialog-actions">
        {cancelFirst && cancel}
        <Button onClick={deaf ? undefined : onConfirm}>{confirmLabel}</Button>
        {!cancelFirst && cancel}
      </div>
    </dialog>
  );
}
