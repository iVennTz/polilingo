/** En qué ejercicio va, con su texto. */
export function ProgressBar({ current, total }: { current: number; total: number }) {
  return (
    <div className="progress">
      <progress aria-hidden="true" value={current} max={total} />
      <span>{`${current} de ${total}`}</span>
    </div>
  );
}
