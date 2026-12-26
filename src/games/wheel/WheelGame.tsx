// Rosa de los vientos: un disco de ocho rumbos y una aguja fija arriba. El premio se sortea y se guarda al girar; la
// vuelta solo lo muestra y se detiene en él. Volver a entrar lo deja quieto en su rumbo, listo para recibirlo.
import { useEffect, useState } from 'react';
import { Button } from '../../app/components/Button';
import { today } from '../../app/clock';
import { useApp } from '../../app/store';
import type { CatalogItem } from '../../house/shop';
import { BALANCE } from '../../engine/balance';
import { GameHeader } from '../ui/GameHeader';
import { costText, GAME_NAMES, movesText, spinsText } from '../ui/labels';
import { wheelSeed } from '../ui/luck';
import { reducedMotion } from '../ui/motion';
import { useStudy } from '../ui/useStudy';
import type { Prize } from './wheel';

/** Lo que dura la vuelta; la curva de la animación está en games.css. */
export const SPIN_MS = 2200;
const TURNS = 4;

/** Los ocho rumbos, más o menos en la proporción de los premios. */
const SECTORS: Prize['kind'][] = [
  'materials',
  'moves',
  'materials',
  'joker',
  'materials',
  'moves',
  'materials',
  'decor',
];
const SLICE = 360 / SECTORS.length;

const SIGNS: Record<Prize['kind'], React.ReactElement> = {
  // Materiales: tres baldosas.
  materials: <path d="M-8.500 0h7.500v7.500h-7.500zM1 0h7.500v7.500H1zM-3.700-9h7.500v7.500h-7.500z" />,
  // Movimientos: las dos flechas de cambiar.
  moves: <path d="M-8-4H6M2-8l4 4-4 4M8 5H-6M-2 1l-4 4 4 4" />,
  // Comodín de racha: un escudo con visto.
  joker: <path d="M0-10l8 3v6c0 5-3.500 8.500-8 10.500-4.500-2-8-5.500-8-10.500v-6zM-3.500-.5l2.500 2.500 4.500-5" />,
  // Objeto para la casa: una casa.
  decor: <path d="M-10 0L0-9l10 9M-7-2v11H7V-2M-2 9V3h4v6" />,
};

/** Qué significa cada signo del disco. */
const LEGEND: [Prize['kind'], string][] = [
  ['materials', `${BALANCE.wheelMaterials} materiales`],
  ['moves', movesText(BALANCE.wheelMoves)],
  ['joker', 'Comodín de racha'],
  ['decor', 'Objeto para la casa'],
];

const VALUES: Partial<Record<Prize['kind'], number>> = {
  materials: BALANCE.wheelMaterials,
  moves: BALANCE.wheelMoves,
};

/** De los rumbos de ese premio, uno según lo que trae: el mismo premio queda siempre en el mismo. */
function sectorOf(prize: Prize): number {
  const own = SECTORS.flatMap((kind, i) => (kind === prize.kind ? [i] : []));
  return own[JSON.stringify(prize).length % own.length];
}

function prizeText(prize: Prize, catalog: CatalogItem[]): string {
  switch (prize.kind) {
    case 'materials':
      return costText(prize.cost);
    case 'moves':
      return movesText(prize.amount);
    case 'joker':
      return 'un comodín: cuida tu racha un día que no estudies';
    case 'decor':
      return `«${catalog.find(({ id }) => id === prize.itemId)?.nameEs ?? 'un objeto'}» para tu casa`;
    default:
      return prize satisfies never;
  }
}

export function WheelGame() {
  const { state, content, dispatch } = useApp();
  const study = useStudy();
  const { pending } = state.games.wheel;
  const [spinning, setSpinning] = useState(false);
  // Cuántos giros se han mostrado aquí: cada vuelta suma a la anterior, así siempre gira hacia el mismo lado.
  const [turns, setTurns] = useState(0);
  const [received, setReceived] = useState<Prize | null>(null);
  // Lo que queda bajo la aguja: el premio por recibir o el recién recibido.
  const shown = pending ?? received;
  const sector = shown ? sectorOf(shown) : 0;
  const angle = turns * TURNS * 360 - sector * SLICE;

  useEffect(() => {
    const timer = spinning ? setTimeout(() => setSpinning(false), SPIN_MS) : undefined;
    return () => clearTimeout(timer);
  }, [spinning]);

  function spin() {
    if (spinning || pending || state.wallet.spins < 1) return;
    setReceived(null);
    setTurns((n) => n + 1);
    setSpinning(!reducedMotion());
    dispatch({ type: 'wheelSpun', seed: wheelSeed(state) });
  }

  function claim() {
    if (!pending) return;
    setReceived(pending);
    dispatch({ type: 'wheelClaimed', today: today() });
  }

  const revealed = !spinning && shown !== null;
  const canSpin = !pending && state.wallet.spins > 0;

  return (
    <main className="screen wheel-game">
      <GameHeader title={GAME_NAMES.wheel} detail={`Tienes ${spinsText(state.wallet.spins)}`} />
      <Wheel angle={angle} spinning={spinning} won={revealed ? sector : null} />
      <p className="prize" role="status">
        {revealed && `${pending ? 'Ganaste' : 'Recibiste'} ${prizeText(shown, content.house.catalog)}.`}
      </p>
      <ul className="legend" aria-label="En el disco">
        {LEGEND.map(([kind, label]) => (
          <li key={kind}>
            <svg className="legend-sign" viewBox="-12 -12 24 24" aria-hidden="true">
              <g className="sign">{SIGNS[kind]}</g>
            </svg>
            {label}
          </li>
        ))}
      </ul>
      {!canSpin && !pending && !spinning && <p>Ganas un giro cada vez que cumples tu meta del día.</p>}
      <div className="dock">
        <div className="actions">
          {spinning ? (
            <Button primary disabled>
              Girando
            </Button>
          ) : pending ? (
            // Otra llave que «Girar»: así el segundo toque de un doble toque no cae en un botón recién cambiado.
            <Button key="claim" primary onClick={claim}>
              Recibir
            </Button>
          ) : canSpin ? (
            <Button key="spin" primary onClick={spin}>
              Girar
            </Button>
          ) : (
            <Button primary onClick={study}>
              Hacer una lección
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

/** Un punto del disco a `radius` del centro, con los grados contados desde arriba. */
const point = (degrees: number, radius: number) => {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(rad)).toFixed(2)} ${(radius * Math.sin(rad)).toFixed(2)}`;
};

function Wheel({ angle, spinning, won }: { angle: number; spinning: boolean; won: number | null }) {
  return (
    <div className="wheel" aria-hidden="true">
      <svg className="needle" viewBox="0 0 24 28">
        <path d="M2 2h20L12 26z" />
      </svg>
      <div className={spinning ? 'wheel-disc spinning' : 'wheel-disc'} style={{ rotate: `${angle}deg` }}>
        <svg viewBox="-100 -100 200 200">
          {SECTORS.map((kind, i) => (
            <g key={i} className={won === i ? 'sector won' : 'sector'} data-kind={kind}>
              <path
                className="slice"
                d={`M0 0L${point(i * SLICE - SLICE / 2, 98)}A98 98 0 0 1 ${point(i * SLICE + SLICE / 2, 98)}Z`}
              />
              {/* El contenido gira al revés que el disco, así los números y los signos se leen siempre derechos.
                  La letra va en unidades del dibujo: es parte del disco, y el premio se dice aparte en texto. */}
              <g transform={`translate(${point(i * SLICE, 62)})`}>
                <g className="upright" style={{ rotate: `${-angle}deg` }}>
                  {VALUES[kind] !== undefined && (
                    <text y={-2} fontSize={24} textAnchor="middle">
                      {VALUES[kind]}
                    </text>
                  )}
                  <g className="sign" transform={`translate(0 ${VALUES[kind] === undefined ? 0 : 12})`}>
                    {SIGNS[kind]}
                  </g>
                </g>
              </g>
            </g>
          ))}
          <circle className="hub" r={16} />
        </svg>
      </div>
    </div>
  );
}
