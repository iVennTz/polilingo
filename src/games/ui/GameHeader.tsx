// El tope de cada juego: volver a la sección, el nombre del juego y dónde se va.
import { Button } from '../../app/components/Button';
import { useRoute } from '../../app/router';
import { GameIcon } from './GameIcons';
import { leaveGame } from './leave';

export function GameHeader({ title, detail }: { title: string; detail?: string }) {
  const [, navigate] = useRoute();
  return (
    <header className="game-top">
      <Button className="back" onClick={() => leaveGame(() => navigate({ name: 'games' }, { replace: true }))}>
        <GameIcon name="back" />
        Juegos
      </Button>
      {detail && <p>{detail}</p>}
      <h2>{title}</h2>
    </header>
  );
}
