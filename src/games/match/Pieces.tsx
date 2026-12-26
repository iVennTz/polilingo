// Las piezas de La despensa, dibujadas con las siluetas de DESIGN.md: contorno en tinta y relleno liso, para que se
// distingan aunque se vean en grises. La especial lleva además una marca con su signo; el comodín es un frasco.
import type { ReactElement } from 'react';
import type { Piece, Special } from './board';

export const PIECE_NAMES: Record<Piece, string> = {
  basil: 'Albahaca',
  lemon: 'Limón',
  focaccia: 'Focaccia',
  olive: 'Aceituna',
  tile: 'Azulejo',
  shell: 'Concha',
};

/** Lo que se oye después del nombre de una pieza especial. */
export const SPECIAL_NAMES: Record<Exclude<Special, 'wild'>, string> = {
  lineH: 'limpia la fila',
  lineV: 'limpia la columna',
  burst: 'limpia alrededor',
};

const INK = 'var(--color-text)';
const HOLE = '#8a5a26';
const PETAL = '#f5f7f6';

const SHAPES: Record<Piece, ReactElement> = {
  basil: (
    <>
      <path d="M16 29v-8" fill="none" />
      <path d="M16 22C8 22 3.500 14 4 4c8 1 12 8 12 18zM16 22c8 0 12.500-8 12-18-8 1-12 8-12 18z" fill="#4f7a45" />
    </>
  ),
  lemon: (
    <path
      transform="rotate(-35 16 16)"
      d="M2 16c3-.5 4-3 6-5.500 2-2 5-3.500 8-3.500s6 1.500 8 3.500c2 2.500 3 5 6 5.500-3 .5-4 3-6 5.500-2 2-5 3.500-8 3.500s-6-1.500-8-3.500C6 19 5 16.500 2 16z"
      fill="#e0b93a"
    />
  ),
  focaccia: (
    <>
      <rect x={4} y={4} width={24} height={24} rx={7} fill="#c98f4e" />
      <g fill={HOLE} stroke="none">
        <circle cx={11} cy={11} r={2.4} />
        <circle cx={21} cy={12} r={2.4} />
        <circle cx={12} cy={21} r={2.4} />
        <circle cx={21} cy={21} r={2.4} />
      </g>
    </>
  ),
  olive: (
    <>
      <ellipse cx={16} cy={16} rx={10} ry={13} fill="#5d5a2b" />
      <circle cx={16} cy={16} r={4} fill="var(--color-surface)" />
    </>
  ),
  tile: (
    <>
      <path d="M16 2l14 14-14 14L2 16z" fill="#2f6b99" />
      <g fill={PETAL} stroke="none">
        <ellipse cx={16} cy={10.5} rx={2.4} ry={4} />
        <ellipse cx={16} cy={21.5} rx={2.4} ry={4} />
        <ellipse cx={10.5} cy={16} rx={4} ry={2.4} />
        <ellipse cx={21.5} cy={16} rx={4} ry={2.4} />
      </g>
    </>
  ),
  shell: (
    <>
      <path
        d="M12 29L4 15a4 4 0 013.500-6A4.500 4.500 0 0113 5.500a4 4 0 016 0A4.500 4.500 0 0124.500 9 4 4 0 0128 15l-8 14z"
        fill="#d98f86"
      />
      <path d="M14.500 27L7.500 9M16 27V5.500M17.500 27l7-18" fill="none" strokeWidth={1.2} />
    </>
  ),
};

/** El frasco comodín: junta las de una clase. */
const JAR = (
  <>
    <rect x={10} y={2.5} width={12} height={5} rx={1.5} fill="#b89268" />
    <path
      d="M11 7.500h10v2c4 1.500 5 3 5 6v10a4 4 0 01-4 4H10a4 4 0 01-4-4v-10c0-3 1-4.500 5-6z"
      fill="var(--color-recess)"
    />
    <g strokeWidth={1}>
      <circle cx={12.5} cy={23} r={3} fill="#4f7a45" />
      <circle cx={19.5} cy={23.5} r={3} fill="#2f6b99" />
      <circle cx={16} cy={17} r={3} fill="#e0b93a" />
    </g>
  </>
);

const SIGNS: Record<Exclude<Special, 'wild'>, ReactElement> = {
  lineH: <path d="M19 24h10M21.500 21.500L19 24l2.500 2.500M26.500 21.500L29 24l-2.500 2.500" />,
  lineV: <path d="M24 19v10M21.500 21.500L24 19l2.500 2.500M21.500 26.500L24 29l2.500-2.500" />,
  burst: <path d="M20.500 20.500h7v7h-7zM24 24v.01" />,
};

export function PieceIcon({ piece, special }: { piece: Piece; special?: Special }): ReactElement {
  return (
    <svg
      className="piece-icon"
      data-piece={special === 'wild' ? 'wild' : piece}
      data-special={special}
      viewBox="0 0 32 32"
      aria-hidden="true"
      stroke={INK}
      strokeWidth={2}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {special === 'wild' ? JAR : SHAPES[piece]}
      {special && special !== 'wild' && (
        <>
          <circle cx={24} cy={24} r={7.5} fill="var(--color-surface)" strokeWidth={1.5} />
          <g fill="none" strokeWidth={1.8}>
            {SIGNS[special]}
          </g>
        </>
      )}
    </svg>
  );
}
