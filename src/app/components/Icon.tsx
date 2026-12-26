// Los íconos propios: un solo trazo de 1,9 en 24 px (DESIGN.md). Son adorno: el texto que los acompaña es el que habla.
// `.fill` se rellena en la sección actual de la barra, y `.cut` marca lo que ahí va en el color del fondo.

const PATHS = {
  check: <path d="m5 12.5 4.6 4.5L19 7.5" />,
  cross: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  // La tilde: la marca de «casi».
  almost: <path d="M4.5 14.2c2-4.2 4.8-4.4 7.5-2.4s5.500 1.800 7.500-2.400" />,
  skip: <path d="M6.500 6.500l7 5.500-7 5.500zM17.500 6v12" />,
  info: (
    <>
      <circle cx={12} cy={12} r={8.5} />
      <path d="M12 11v5.500M12 7.800v.01" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" />
      <path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11" />
    </>
  ),
  // Más lento: el mismo parlante, con una sola onda.
  slow: (
    <>
      <path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" />
      <path d="M15.500 9a4 4 0 0 1 0 6" />
    </>
  ),
  mic: (
    <>
      <rect x={9} y={3.5} width={6} height={11} rx={3} />
      <path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v2.500" />
    </>
  ),
  // Lo plegado; abierto, se da vuelta.
  fold: <path d="M6 9.5l6 6 6-6" />,
  chevron: <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />,
  lock: (
    <>
      <path d="M6 11h12v9H6z" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </>
  ),
  // Juegos: cuatro piezas en sus casillas.
  games: (
    <path
      className="fill"
      d="M4 4h6.5v6.5H4zM13.500 4H20v6.5h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"
    />
  ),
  // La Casa de la barra: la puerta va en el color del fondo cuando es la sección actual.
  home: (
    <>
      <path className="fill" d="M4.5 10.5 12 4.5l7.5 6V20h-15z" />
      <path className="cut" d="M10 20v-5.5h4V20" />
    </>
  ),
  // Una caja de mudanza.
  box: (
    <>
      <path d="M4 8 12 4.5 20 8v8.5L12 20l-8-3.5z" />
      <path d="M4 8l8 3.5L20 8M12 11.5V20" />
    </>
  ),
  book: (
    <>
      <path
        className="fill"
        d="M12 6.8C9.8 5.2 7 4.8 3.5 5v13.2c3.5-.2 6.3.2 8.5 1.8 2.2-1.6 5-2 8.5-1.8V5C17 4.8 14.2 5.2 12 6.8z"
      />
      <path className="cut" d="M12 6.8V20" />
    </>
  ),
  person: (
    <>
      <circle className="fill" cx={12} cy={8} r={4} />
      <path className="fill" d="M4.5 20c.4-4.2 3.3-6.3 7.5-6.3s7.1 2.1 7.5 6.3z" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
