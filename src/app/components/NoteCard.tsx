import type { GrammarNote } from '../../content/schema';

export function NoteCard({ note }: { note: GrammarNote }) {
  return (
    <article className="note">
      <h2>{note.titleEs}</h2>
      <p>{note.bodyEs}</p>
      <ul>
        {note.examples.map((example) => (
          <li key={example.it}>
            <span lang="it">{example.it}</span>
            <br />
            {example.es}
          </li>
        ))}
      </ul>
    </article>
  );
}
