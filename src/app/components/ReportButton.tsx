// "Esto está mal": manda el ejercicio para que se corrija. No usa el estado de la app.
import { useState } from 'react';
import type { Exercise } from '../../engine/exercises';
import { buildReport, sendReport } from '../report';
import { Button } from './Button';

// Con 'shared' no se dice nada: ya se abrió la hoja de compartir.
const MESSAGES = {
  shared: '',
  copied: 'Copiado. Pégalo en un mensaje para Pablo.',
  failed: 'No se pudo copiar el reporte.',
};

export function ReportButton({ exercise, userAnswer }: { exercise: Exercise; userAnswer: string }) {
  const [message, setMessage] = useState('');

  async function report() {
    const sent = await sendReport(buildReport(exercise, userAnswer, __APP_VERSION__));
    setMessage(MESSAGES[sent]);
  }

  return (
    <div className="report">
      <Button onClick={() => void report()}>Esto está mal</Button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
