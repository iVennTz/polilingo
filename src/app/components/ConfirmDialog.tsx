import { useEffect, useId, useRef } from 'react';
import { Button } from './Button';

/** Un diálogo de la app, no el del navegador. El gesto "atrás" de Android sobre él lo cierra. */
export function ConfirmDialog({
  question,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  question: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const questionId = useId();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={questionId} onCancel={onCancel}>
      <p id={questionId}>{question}</p>
      <Button onClick={onConfirm}>{confirmLabel}</Button>
      <Button onClick={onCancel}>Cancelar</Button>
    </dialog>
  );
}
