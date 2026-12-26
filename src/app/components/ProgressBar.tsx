/** En qué ejercicio va, con su texto. Cada ejercicio es un vano: `--total` dice cuántos. */
export function ProgressBar({ current, total }: { current: number; total: number }) {
  const slots: React.CSSProperties & Record<'--total', number> = { '--total': total };

  return (
    <div className="progress">
      <progress aria-hidden="true" value={current} max={total} style={slots} />
      <span>{`${current} de ${total}`}</span>
    </div>
  );
}
