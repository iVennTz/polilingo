import { useEffect, useId, useRef } from 'react';
import { Button } from './Button';

/** Un diálogo de la app, no el del navegador. El gesto "atrás" de Android sobre él lo cierra. */
export function ConfirmDialog({
  question,
  confirmLabel,
  cancelLabel = 'Cancelar',
  cancelFirst = false,
  onConfirm,
  onCancel,
}: {
  question: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  cancelFirst?: boolean; // va primero y queda enfocado al abrir
  onConfirm: () => void;
  onCancel: () => void; // también es lo que hacen Escape y "atrás"
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const questionId = useId();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  const cancel = <Button onClick={onCancel}>{cancelLabel}</Button>;

  return (
    <dialog ref={dialog} aria-labelledby={questionId} onCancel={onCancel}>
      <p id={questionId}>{question}</p>
      <div className="actions">
        {cancelFirst && cancel}
        <Button onClick={onConfirm}>{confirmLabel}</Button>
        {!cancelFirst && cancel}
      </div>
    </dialog>
  );
}
