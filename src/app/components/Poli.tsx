// El personaje: un retrato en tinta y grises, con el pañuelo como único color (DESIGN.md). Encuadre fijo: el pelo y el
// pañuelo no cambian; cambian cejas, ojos, boca y, en algunas, las manos.

export type PoliMood = 'neutral' | 'alegre' | 'celebra' | 'piensa' | 'animo' | 'descansa';

const NAMES: Record<PoliMood, string> = {
  neutral: 'Poli',
  alegre: 'Poli contenta',
  celebra: 'Poli celebra',
  piensa: 'Poli piensa',
  animo: 'Poli te da ánimo',
  descansa: 'Poli descansa',
};

const INK = '#263236'; // el pelo y todo el trazo
const SKIN = '#fbfcfb';
const SHADE = '#cdd6d4';
const CLOTH = '#6b797d';
const SHINE = '#55646a';

const line = { fill: 'none', stroke: INK, strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const hand = { fill: SKIN, stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
const sleeve = { fill: 'none', stroke: CLOTH, strokeWidth: 22, strokeLinecap: 'round' } as const;

const BUST = (
  <>
    <path fill={CLOTH} d="M18 240c2-30 26-41 58-49l26-8h36l26 8c32 8 56 19 58 49z M18 240h204v10H18z" />
    {/* el pelo que cae por detrás de la cara y el cuello */}
    <g data-part="pelo-atras">
      <path fill={INK} d="M70 96c0-36 24-46 50-46s50 10 50 46l2 84c-24 9-80 9-104 0z" />
    </g>
    <path fill={SKIN} d="M105 128h30v40c0 14-7 24-15 24s-15-10-15-24z" />
    <path fill={SHADE} d="M105 134c8 11 22 11 30 0v12c-8 8-22 8-30 0z" />
    <path fill={SKIN} d="M88 92c0-36 64-36 64 0 0 27-12 53-32 53S88 119 88 92z" />
    {/* nariz: la misma siempre */}
    <path {...line} strokeWidth={2.4} d="M121 100c1.5 6 3 10 2.5 13-.5 2-3 2.4-5 1.6" />
  </>
);

const HAIR = (
  <g data-part="pelo">
    <path
      fill={INK}
      d="M55 180c8-20 9-44 9-76 0-42 23-66 57-66 35 0 56 24 56 66 0 32 1 56 9 76-7 14-24 20-38 16 5-18 5-36 2-54 5-16 6-34 2-49-6-13-30-13-46-27-3 13-9 21-16 28-4 15-3 32 1 48-3 18-3 36 2 54-14 4-31-2-38-16z"
    />
    <path
      {...line}
      stroke={SHINE}
      strokeWidth={2.6}
      d="M76 104c0-24 9-40 26-47M164 100c0 30 2 52 7 74M72 130c-1 18-4 32-8 44M152 76c5 8 6 16 6 26"
    />
  </g>
);

const SCARF = (
  <g data-part="panuelo">
    <g transform="translate(0 -6)" fill="var(--color-rosa)" stroke={INK} strokeWidth={2.4} strokeLinejoin="round">
      <path d="M94 164c12 11 40 11 52 0 7 4 10 11 9 18-16 14-54 14-70 0-1-7 2-14 9-18z" />
      <path d="m139 184 21 34c3 6-6 11-11 7l-22-30z" />
      <path d="m130 188 4 40c0 7-12 8-14 1l-1-38z" />
      <path d="M121 182c4-6 18-7 22-1 3 6-1 14-9 15-8 0-15-7-13-14z" />
    </g>
    <path
      {...line}
      strokeWidth={2}
      strokeOpacity={0.45}
      transform="translate(0 -6)"
      d="M90 175c16 11 24 12 32 12M100 170c12 6 28 7 42 0M127 197l2 27M140 193l13 25"
    />
  </g>
);

// Ojos abiertos: el párpado y la pupila.
const openEyes = (dx: number, dy: number) => (
  <>
    <path {...line} d="M98.5 101c3.5-3.8 8.5-3.8 12 0M129.5 101c3.5-3.8 8.5-3.8 12 0" />
    <circle fill={INK} cx={104.7 + dx} cy={101.3 + dy} r={2.6} />
    <circle fill={INK} cx={135.3 + dx} cy={101.3 + dy} r={2.6} />
  </>
);
const SMILING_EYES = (
  <path {...line} strokeWidth={3.6} d="M97.500 103c4-6.500 10-6.500 14 0M128.500 103c4-6.500 10-6.500 14 0" />
);

const RIGHT_HAND =
  'M-9 24c-4-10-5-16-5-22l-6-10c-2-5 4-9 7-4l5 8v-18c0-6 7-6 7 0v16l2-19c1-6 8-5 7.500 1L7.500-6l3-15c1.500-6 7.500-4 6.500 2l-3 16 3-8c2-5 8-2 6 3l-6 18c-2 6-5 10-6 14z';

/** Una mano abierta en alto, con su manga. El lado izquierdo es el derecho en espejo. */
const raised = (
  <>
    <path {...sleeve} d="M206 244c2-30-4-50-14-68" />
    <path {...hand} transform="translate(182 153) rotate(12) scale(1.1)" d={RIGHT_HAND} />
  </>
);

const FACES: Record<PoliMood, React.ReactNode> = {
  neutral: (
    <>
      <path {...line} d="M97 90c4-3.600 10-4 14.500-1.800M128.500 88.200c4.500-2.200 10.500-1.800 14.500 1.800" />
      {openEyes(0, 0)}
      <path {...line} d="M111 126c5 3 13 3 18 0" />
    </>
  ),
  alegre: (
    <>
      <path {...line} d="M97 88c4-4 10-4.600 14.500-2.200M128.500 85.800c4.500-2.400 10.500-1.800 14.500 2.200" />
      {SMILING_EYES}
      <path fill={INK} d="M105.500 121c8 3.500 21 3.500 29 0-1.500 9-7.500 14-14.500 14s-13-5-14.500-14z" />
      <path fill={SKIN} d="M110 124.500c6 1.600 14 1.600 20 0l-2 3.500c-5 1.300-11 1.300-16 0z" />
    </>
  ),
  celebra: (
    <>
      <path {...line} d="M96.500 86c4-4.500 10-5 15-2.500M128.500 83.500c5-2.500 11-2 15 2.500" />
      {SMILING_EYES}
      <path fill={INK} d="M104 120c7 2.500 25 2.500 32 0 0 13-7 21-16 21s-16-8-16-21z" />
      <path fill={SKIN} d="M108 123c7 1.600 17 1.600 24 0l-2 4c-6 1.300-14 1.300-20 0z" />
      <path fill={SHADE} d="M111 136c4-4.500 14-4.500 18 0-5 5.500-13 5.500-18 0z" />
      {raised}
      <g transform="translate(240 0) scale(-1 1)">{raised}</g>
    </>
  ),
  piensa: (
    <>
      <path {...line} d="M97 92c4-2 10-2.200 14.500-.5M128.500 85c4.500-4.500 10.500-4 14.500-.5" />
      {/* los ojos arriba y a un lado */}
      <path {...line} d="M98.500 98.500c3.500-3.800 8.500-3.800 12 0M129.500 98.500c3.500-3.800 8.500-3.800 12 0" />
      <circle fill={INK} cx={108} cy={99.5} r={3} />
      <circle fill={INK} cx={139} cy={99.5} r={3} />
      <path {...line} d="M114 128c5 0 9-1.500 14-5" />
      <path {...sleeve} d="M196 248c-4-28-20-48-46-64" />
      {/* el mentón apoyado en la mano cerrada */}
      <path
        {...hand}
        transform="translate(0 -6)"
        d="M112 160c0-9 4-13 9-13 3 0 5 2 6 4 1-4 4-6 8-6s7 2 8 6c2-3 5-4 8-3 4 1 6 4 6 8 4-1 8 2 7 8l-3 12c-2 7-7 12-15 13l-18 1c-10-1-16-10-16-30z"
      />
      <path {...line} strokeWidth={2} d="M127 145v12M143 145v12M157 151l-2 9M114 164c8 4 18 3 24-3" />
    </>
  ),
  animo: (
    <>
      <path {...line} d="M97 89c4-3.500 9.500-4.500 14.500-3M128.500 86c5-1.500 10.500-.500 14.500 3" />
      {/* un guiño */}
      <path {...line} d="M98.500 101c3.500-3.800 8.500-3.800 12 0" />
      <circle fill={INK} cx={104.7} cy={101.3} r={2.6} />
      <path {...line} strokeWidth={3.6} d="M128.500 102c4-6 10-6 14 0" />
      <path {...line} strokeWidth={3.6} d="M108 123c7 7.500 17 7.500 24 0" />
      <path {...sleeve} d="M208 246c0-26-8-42-22-54" />
      <g transform="translate(174 164) scale(1.2)">
        <path
          {...hand}
          d="M-10 22V0c0-4 4-6 7-8 3-4 4-10 4-15 0-7 10-6 10 2 0 5-1 10-2 15h9c7 0 7 10 1 10 6 1 5 10-1 10 5 1 4 9-3 9z"
        />
        <path {...line} strokeWidth={2} d="M8 4h11M8 14h10" />
      </g>
    </>
  ),
  descansa: (
    <>
      <path {...line} d="M97 92c4-2 10-2.400 14.500-1M128.500 91c4.500-1.400 10.500-1 14.500 1" />
      <path {...line} strokeWidth={3.6} d="M97.500 99c4 5.500 10 5.500 14 0M128.500 99c4 5.500 10 5.500 14 0" />
      <path {...line} d="M112 127c5 2.500 11 2.500 16 0" />
      {/* las dos manos juntas bajo la mejilla */}
      <path {...sleeve} d="M200 246c-2-24-10-40-24-54" />
      <g transform="translate(163 159) rotate(-34)">
        <path {...hand} d="M0-34c8 0 10 10 11 22l2 24c1 10-3 16-7 22h-16c-3-10-3-20-1-30l2-24c1-10 3-14 9-14z" />
        <path {...line} strokeWidth={2} d="M1-29V9M-10 11c4-4 6-12 6-19" />
      </g>
    </>
  ),
};

/** El retrato. Sin `title` lo nombra su expresión; con `title=""` es un adorno. */
export function Poli({ mood, size = 96, title = NAMES[mood] }: { mood: PoliMood; size?: number; title?: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      width={size}
      height={size}
      className="poli"
      data-mood={mood}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      style={{ display: 'block', flex: 'none', borderRadius: 'var(--radius)', background: 'var(--color-recess)' }}
    >
      {/* el encuadre: de cerca, para que la cara se lea chica */}
      <g transform="translate(-36 -38) scale(1.3)">
        {BUST}
        {HAIR}
        {SCARF}
        {FACES[mood]}
      </g>
    </svg>
  );
}
