// Los íconos de los juegos, con el mismo trazo que los de la app (Icon.tsx). Son adorno: habla el texto de al lado.
import type { GameId } from '../../app/router';

const PATHS: Record<GameId | 'back', React.ReactElement> = {
  // La despensa: un frasco en su repisa.
  match: (
    <>
      <path d="M8 4h8M9 4v2.5a3 3 0 0 0-2 2.8V17h10V9.3a3 3 0 0 0-2-2.8V4M7 11.5h10M3.5 20.5h17" />
    </>
  ),
  // Tras la persiana: un postigo con sus lamas.
  hidden: <path d="M5.5 3.5h13v17h-13zM8.5 8h7M8.5 12h7M8.5 16h7" />,
  // Rosa de los vientos.
  wheel: <path d="M12 2.5l2.3 7.2 7.2 2.3-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3z" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
};

export function GameIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
