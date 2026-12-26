// La sección Juegos: con qué se juega, los tres juegos y los materiales ganados.
import { BALANCE } from '../../engine/balance';
import { MATERIALS } from '../../engine/materials';
import { makeRng } from '../../engine/rng';
import { pickPuzzle } from '../../games/hidden/hidden';
import { GameIcon } from '../../games/ui/GameIcons';
import { GAME_NAMES, MATERIAL_NAMES, movesText, spinsText } from '../../games/ui/labels';
import { openedFromList } from '../../games/ui/leave';
import { Icon } from '../components/Icon';
import { routeHref, type GameId } from '../router';
import { useApp } from '../store';

export function Games() {
  const { state, content } = useApp();
  const { wallet, games } = state;
  const { match, hidden, wheel } = games;
  // La frase sale de lo ya visto: sin eso el juego está cerrado. Con una partida guardada se puede entrar.
  const puzzles = hidden.active !== null || pickPuzzle(Object.keys(state.memory), content.units, makeRng(0)) !== null;

  return (
    <main className="screen games">
      <h2>Juegos</h2>
      <dl className="stock">
        <div data-testid="stock-moves">
          <dt>Movimientos</dt>
          <dd>{wallet.moves}</dd>
        </div>
        <div data-testid="stock-spins">
          <dt>Giros</dt>
          <dd>{wallet.spins}</dd>
        </div>
      </dl>

      <ul className="game-list">
        <Row
          game="match"
          detail={`Nivel ${match.level}${wallet.moves < BALANCE.swapCost ? ', sin movimientos' : ''}`}
          go={match.active || match.quiz ? 'Seguir' : 'Jugar'}
        />
        {puzzles ? (
          <Row
            game="hidden"
            detail={
              hidden.active?.status === 'playing'
                ? 'Tienes una frase a medias'
                : `Cada frase usa ${movesText(BALANCE.hiddenCost)}`
            }
            go={hidden.active?.status === 'playing' ? 'Seguir' : 'Jugar'}
          />
        ) : (
          <li>
            <div className="game-row game-row-closed">
              <Icon name="lock" />
              <span className="game-text">
                <strong>{GAME_NAMES.hidden}</strong>
                <span>Se abre cuando termines tu primera lección.</span>
              </span>
            </div>
          </li>
        )}
        <Row
          game="wheel"
          detail={
            wheel.pending
              ? 'Tienes un premio por recibir'
              : wallet.spins > 0
                ? `Tienes ${spinsText(wallet.spins)}`
                : 'Ganas un giro al cumplir tu meta del día'
          }
          go={wheel.pending ? 'Recibir' : wallet.spins > 0 ? 'Girar' : 'Ver'}
        />
      </ul>

      <section>
        <h3>Tus materiales</h3>
        <dl className="materials">
          {MATERIALS.map((material) => (
            <div key={material} data-testid={`stock-${material}`}>
              <dt>{MATERIAL_NAMES[material]}</dt>
              <dd>{wallet.materials[material] ?? 0}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}

function Row({ game, detail, go }: { game: GameId; detail: string; go: string }) {
  return (
    <li>
      <a className="game-row" href={routeHref({ name: 'game', game })} onClick={openedFromList}>
        <GameIcon name={game} />
        <span className="game-text">
          <strong>{GAME_NAMES[game]}</strong>
          <span>{detail}</span>
        </span>
        <span className="game-go">{go}</span>
      </a>
    </li>
  );
}
